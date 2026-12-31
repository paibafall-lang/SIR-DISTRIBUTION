<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
if($_SERVER['REQUEST_METHOD']!=='POST'||($_SERVER['HTTP_X_SIRDD']??'')!=='1'||($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin')!=='same-origin'){http_response_code(403);exit('{"success":false}');}
$secure=!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off';
if(!$secure && !in_array($_SERVER['REMOTE_ADDR'],['127.0.0.1','::1'],true)){http_response_code(403);exit;}
session_name('sirdd_local');
session_start(['use_strict_mode'=>1,'cookie_httponly'=>1,'cookie_samesite'=>'Strict','cookie_secure'=>$secure,'cookie_path'=>str_starts_with($_SERVER['REQUEST_URI'],'/SIR-DISTRIBUTION/')?'/SIR-DISTRIBUTION/gestion/':($secure?'/gestion/':'/')]);
function check($ok,$message='Accès refusé'){if(!$ok)throw new DomainException($message);}
function q($sql,$params=[]){global $db,$mysql;
 if($mysql){
  // SQL templates only. Values are always bound after table qualification.
  $sql=preg_replace('/\b(FROM|INTO|UPDATE|JOIN)\s+(utilisateurs|procedures|fonctionnalites|droitaccess|canaux|tentatives|journal_web|transformateurs_de_mesures|essais|facturesessai|typeessais|lignefacture|bulletinessai|essaicontroles|mesures_a_verifier|chauffeurs|vehicules|agents_intervention)\b/i','$1 sirdd_web_$2',$sql);
 }
 $st=$db->prepare($sql);$st->execute($params);return $st;}
function rows($sql,$params=[]){return q($sql,$params)->fetchAll(PDO::FETCH_ASSOC);}
function one($sql,$params=[]){$r=rows($sql,$params);check(count($r)===1,'Enregistrement absent ou ambigu.');return $r[0];}
function field($name,$required=false){global $p;$v=trim((string)($p[$name]??''));check(!$required||$v!=='','Champ obligatoire manquant.');return $v;}
function saveRow($table,$pk,$id,$values){
 global $db;
 $set=implode(',',array_map(fn($c)=>chr(96).$c.chr(96).'=?',array_keys($values)));
 if($id){one("SELECT $pk FROM $table WHERE $pk=?",[$id]);q("UPDATE $table SET $set WHERE $pk=?",[...array_values($values),$id]);return $id;}
 $names=implode(',',array_keys($values));$marks=implode(',',array_fill(0,count($values),'?'));
 q("INSERT INTO $table ($names) VALUES ($marks)",array_values($values));return (int)$db->lastInsertId();
}
function audit($ok){global $action,$uid;q('INSERT INTO journal_web(utilisateur,operation,succes) VALUES(?,?,?)',[$uid,$action,(int)$ok]);}
function logout(){$_SESSION=[];session_regenerate_id(true);return ['page'=>'connexion'];}
function run(){
 global $action,$p,$db,$uid,$key,$activation,$mysql;
 $select='SELECT IDUtilisateurs id,email,prenomnom nom,Login login,Administrateur admin,Mdp,CompteActif,DoubleAuthentificationActive,premiereconnexion FROM utilisateurs ';
 if($action==='ACTIVATE'){
  check(!$uid && hash_equals($activation,hash('sha256',field('ticket',true))));
  $login=field('login',true);$pw=$p['motdepasse']??'';
  check(is_string($pw)&&mb_strlen($pw)>=12&&strlen($pw)<=72&&strlen($login)<=100,'Identifiant ou mot de passe invalide.');
  $db->beginTransaction();
  check(!rows('SELECT 1 FROM utilisateurs LIMIT 1'),'Activation déjà effectuée.');
  q('INSERT INTO utilisateurs(Login,prenomnom,Mdp,Administrateur) VALUES(?,?,?,1)',[$login,field('nom',true),password_hash($pw,PASSWORD_DEFAULT)]);
  q('INSERT INTO droitaccess(IDUtilisateurs,IDFonctionnalites) SELECT ?,IDFonctionnalites FROM fonctionnalites',[(int)$db->lastInsertId()]);
  return ['page'=>'connexion','message'=>'Compte créé. Connectez-vous.'];
 }
 if($action==='LOGIN_USER'){
  check(($p['mode']??'local')==='local');
  $login=field('login',true);$password=$p['motdepasse']??'';
  $bucket=hash_hmac('sha256',$_SERVER['REMOTE_ADDR'],$key);
  if($mysql){
   $now=time();
   q('INSERT INTO tentatives VALUES(?,?,1) ON DUPLICATE KEY UPDATE n=IF(debut<?,1,n+1),debut=IF(debut<?,?,debut)',[$bucket,$now,$now-300,$now-300,$now]);
  }else q('INSERT INTO tentatives VALUES(?,?,1) ON CONFLICT(cle) DO UPDATE SET n=CASE WHEN debut<excluded.debut-300 THEN 1 ELSE n+1 END,debut=CASE WHEN debut<excluded.debut-300 THEN excluded.debut ELSE debut END',[$bucket,time()]);
  check(one('SELECT n FROM tentatives WHERE cle=?',[$bucket])['n']<=10,'Réessayez dans cinq minutes.');
  $list=rows($select.'WHERE Login=? OR email=?',[$login,$login]);
  $u=$list[0]??[];
  check(is_string($password)&&strlen($password)<=72&&count($list)===1&&password_verify($password,$u['Mdp'])&&$u['CompteActif']&&!$u['premiereconnexion']&&!$u['DoubleAuthentificationActive'],'Identifiant ou mot de passe incorrect.');
  q('DELETE FROM tentatives WHERE cle=?',[$bucket]);
  session_regenerate_id(true);$uid=$u['id'];$_SESSION=['id'=>$uid,'ts'=>time(),'version'=>hash('sha256',$u['Mdp'])];
  return ['page'=>'PROFIL'];
 }
 if($action==='LOGOUT')return logout();
 if(!$uid&&$action==='SESSION')return ['user'=>null];
 if(!$uid&&$action==='PAGE')return ['page'=>'connexion'];
 if(!$uid||time()-($_SESSION['ts']??0)>1800)return logout()+['success'=>$action==='PAGE','message'=>'Session expirée.'];
 $u=one($select.'WHERE IDUtilisateurs=?',[$uid]);
 if(!$u['CompteActif']||$u['DoubleAuthentificationActive']||$u['premiereconnexion']||hash('sha256',(string)$u['Mdp'])!==$_SESSION['version'])return logout()+['success'=>false];
 if(!in_array($action,['SESSION','SYNC_READ'],true))$_SESSION['ts']=time();
 $user=array_intersect_key($u,array_flip(['id','nom','login','admin']));

 if(in_array($action,['PAGE','RETURN_PROFILE','LOAD_DASHBOARD']))return ['page'=>'PROFIL'];
 $modules=[];$rights=[];
 $add=function($id,$page,$title,$group)use(&$modules,&$rights){
 $modules[$id]=$page;$rights[]=['idFonctionnalite'=>$id,'titre'=>$title,'procedure'=>$group,'chemin'=>$page];};
 if($u['admin']){
 foreach(['GestionUtilisateur'=>'Utilisateurs et droits','SMTP'=>'Configuration SMTP','SMS'=>'Configuration SMS','Tarifs'=>'Tarifs des essais'] as $name=>$title)$add(2000000000+count($modules),$name,$title,'Administration');
 }
 $allowed=['Transformateur','facturation','bulletinessaie','Interventions','Cartographie','Parametrage','Equipes','Rapports','Validation','Reinitialisation'];
 foreach(rows('SELECT DISTINCT f.IDFonctionnalites id,f.chemin,f.nomfonctionnalite titre,p.procedures groupe FROM droitaccess d JOIN fonctionnalites f ON f.IDFonctionnalites=d.IDFonctionnalites JOIN procedures p ON p.IDProcedures=f.IDProcedures WHERE d.IDUtilisateurs=? AND f.ACTIF=1 AND p.ACTIF=1',[$uid]) as $m){
 $page=preg_replace('/^PAGE_/i','',pathinfo((string)$m['chemin'],PATHINFO_FILENAME));
 if(strtolower($page)==='bulletinessai')$page='bulletinessaie';
 foreach($allowed as $name)if(strcasecmp($name,$page)===0&&$m['id']<2000000000)$add($m['id'],$name,$m['titre'],$m['groupe']);
 }
 if(in_array($action,['LOAD_PROFILE','SESSION','TOUCH'],true))return ['user'=>$user,'droits'=>$rights];
 if($action==='OPEN_FUNCTIONALITY'){check(isset($modules[$p['idFonctionnalite']]));return ['page'=>$modules[$p['idFonctionnalite']]];}
 if($action==='OPEN_BULLETIN_ESSAI'){check(in_array('bulletinessaie',$modules));return ['page'=>'bulletinessaie'];}
 $db->beginTransaction();
 if(in_array($action,['SYNC_READ','SYNC_PUBLISH','SYNC_DECIDE','SYNC_FILE'],true))return require __DIR__.'/sync.php';
 if(in_array($action,['TEAM_LIST','TEAM_SAVE','TEAM_DELETE','TEAM_OPTIONS'],true))return require __DIR__.'/equipes.php';
 if(str_contains($action,'TRANSFORMATEUR')){check(in_array('Transformateur',$modules));return require __DIR__.'/transformateurs.php';}
 if(str_contains($action,'BULLETIN')){check(in_array('bulletinessaie',$modules));return require __DIR__.'/bulletins.php';}
 if(str_contains($action,'FACTURE')||$action==='LOAD_TYPE_ESSAI_OPTIONS'){check(in_array('facturation',$modules));return require __DIR__.'/factures.php';}
 check($u['admin']);return require __DIR__.'/admin.php';
}
$uid=$_SESSION['id']??null;$action='INVALID';
try{
 [$key,$activation]=require __DIR__.'/config.php';
 $mysql=is_file(__DIR__.'/storage.php');
 if($mysql){
  $cfg=require __DIR__.'/storage.php';
  $db=new PDO($cfg['dsn'],$cfg['user'],$cfg['password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
  $db->exec("SET time_zone='+00:00',sql_mode='STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'");
 }else{
 $db=new PDO('sqlite:'.__DIR__.'/sirdd.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
 $db->exec('PRAGMA busy_timeout=5000');
 $db->sqliteCreateFunction('CONCAT',static fn($a,$b)=>$a.$b,2);
 $db->sqliteCreateFunction('DATE_FORMAT',static fn($v,$fmt)=>$v?substr($v,0,4).'-'.substr($v,4,2).'-'.substr($v,6,2):null,2);
 if(!$db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='utilisateurs'")->fetchColumn()){
   $db->beginTransaction();$db->exec(file_get_contents(__DIR__.'/schema.sql'));$db->commit();
 }
 }
 $request=json_decode(file_get_contents('php://input',false,null,0,4194305),true,32,JSON_THROW_ON_ERROR);
 check(preg_match('/^[A-Z_]{2,75}$/D',$request['action']??''));
 $action=$request['action'];$p=$request['payload']??[];
 $out=run();
 if(!in_array($action,['PAGE','SESSION','TOUCH','SYNC_READ'],true))audit($out['success']??true);
 if($db->inTransaction())$db->commit();
}catch(Throwable $e){
 if(isset($db)&&$db->inTransaction())$db->rollBack();
 try{if(isset($db))audit(false);}catch(Throwable){}
 if(!$e instanceof DomainException)error_log('SIRDD '.$action.' '.$e->getCode().' '.basename($e->getFile()).' '.$e->getLine());
 $out=['success'=>false,'message'=>$e instanceof DomainException?$e->getMessage():'Opération impossible. Consultez le journal serveur.'];
}
echo json_encode($out+['action'=>$action,'success'=>true],JSON_INVALID_UTF8_SUBSTITUTE);
