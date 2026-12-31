<?php
declare(strict_types=1);
// Only the HTTPS gateway can load this file. The website owns the accounts.
$private=dirname(__DIR__);
$accounts=dirname($private,2).'/gestion/private/sirdd.sqlite';
check(is_file($accounts),'Comptes indisponibles',503);
$options=[PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION];
$web=new PDO('sqlite:'.$accounts,null,null,$options);
$web->exec('PRAGMA query_only=ON; PRAGMA busy_timeout=5000');
$db=new PDO('sqlite:'.$private.'/mobile.sqlite',null,null,$options);
$db->exec("PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS mobile_sessions(digest TEXT PRIMARY KEY,uid INTEGER NOT NULL,stamp TEXT NOT NULL,expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS limits(bucket TEXT PRIMARY KEY,started INTEGER,n INTEGER);
CREATE TABLE IF NOT EXISTS interventions(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL,client_uuid TEXT NOT NULL,number TEXT UNIQUE,zone TEXT NOT NULL,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,answers TEXT NOT NULL,files TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(owner_id,client_uuid));
CREATE INDEX IF NOT EXISTS own ON interventions(owner_id,id);
CREATE TABLE IF NOT EXISTS events(report_id INTEGER REFERENCES interventions(id),version INTEGER,actor INTEGER,state TEXT,comment_text TEXT,request_hash TEXT,snapshot TEXT,happened_at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(report_id,version));
CREATE TABLE IF NOT EXISTS file_chunks(report_id INTEGER,revision INTEGER,position_no INTEGER,chunk_no INTEGER,content BLOB,PRIMARY KEY(report_id,revision,position_no,chunk_no),FOREIGN KEY(report_id,revision) REFERENCES events(report_id,version));");
$fields=json_decode(file_get_contents($private.'/fields.json'),true,flags:JSON_THROW_ON_ERROR);
function sql(string $q,array $args=[]):PDOStatement{
 global $db;
 $s=$db->prepare($q);
 foreach($args as $i=>$arg){
  $type=is_int($arg)?PDO::PARAM_INT:($arg===null?PDO::PARAM_NULL:PDO::PARAM_STR);
  if($i===4&&str_starts_with($q,'INSERT INTO file_chunks'))$type=PDO::PARAM_LOB;
  $s->bindValue($i+1,$arg,$type);
 }
 $s->execute();return $s;
}
function accountQuery(string $q,array $params=[]):array{
 global $web;
 $s=$web->prepare($q);$s->execute($params);return $s->fetchAll();
}
function mobileUser():array{
 global $web;
 $path=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH);
 $method=$_SERVER['REQUEST_METHOD'];
 if($path==='/api/v1/health'&&$method==='GET'){
  accountQuery('SELECT IDUtilisateurs FROM utilisateurs LIMIT 1');
  sql('SELECT id FROM interventions LIMIT 1');
  respond(['service'=>'SIR Distribution','version'=>1,'status'=>'ok']);
 }
 $login=$path==='/api/v1/login'&&$method==='POST';
 if($login){
  $payload=payload();
  $name=$payload['login']??null;$password=$payload['password']??null;
  check(is_string($name)&&strlen(trim($name))>0&&strlen($name)<=254&&is_string($password)&&strlen($password)<=72,'Identifiants requis',400);
  $ip=hash('sha256',$_SERVER['REMOTE_ADDR']);
  sql('DELETE FROM limits WHERE started<?',[time()-300]);
  sql('INSERT INTO limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET n=n+1',[$ip,time()]);
  check(sql('SELECT n FROM limits WHERE bucket=?',[$ip])->fetchColumn()<=10,'Réessayez dans cinq minutes',429);
  $rows=accountQuery('SELECT * FROM utilisateurs WHERE Login=? OR email=?',[trim($name),trim($name)]);
  check(count($rows)===1&&password_verify($password,$rows[0]['Mdp']),'Identifiant ou mot de passe incorrect',401);
  sql('DELETE FROM limits WHERE bucket=?',[$ip]);
 }else{
  check(preg_match('/^Bearer ([a-f0-9]{64})$/D',$_SERVER['HTTP_AUTHORIZATION']??'',$match)===1,'Connexion requise',401);
  $digest=hash('sha256',$match[1]);
  if($path==='/api/v1/logout'&&$method==='POST'){
   sql('DELETE FROM mobile_sessions WHERE digest=?',[$digest]);respond(['success'=>true]);
  }
  $session=sql('SELECT * FROM mobile_sessions WHERE digest=? AND expires_at>CURRENT_TIMESTAMP',[$digest])->fetch();
  check((bool)$session,'Session expirée',401);
  $rows=accountQuery('SELECT * FROM utilisateurs WHERE IDUtilisateurs=?',[$session['uid']]);
 }
 $a=$rows[0]??null;
 check($a&&$a['CompteActif']&&!$a['premiereconnexion']&&!$a['DoubleAuthentificationActive'],'Connexion indisponible pour ce compte',401);
 $id=(int)$a['IDUtilisateurs'];$stamp=hash('sha256',$a['Mdp']);
 if(!$login)check(hash_equals($session['stamp'],$stamp),'Reconnectez-vous',401);
 $allowed=$a['Administrateur']||accountQuery("SELECT 1 FROM droitaccess d JOIN fonctionnalites f USING(IDFonctionnalites) JOIN procedures p USING(IDProcedures) WHERE d.IDUtilisateurs=? AND f.ACTIF=1 AND p.ACTIF=1 AND lower(f.chemin)='interventions'",[$id]);
 check($allowed,'Droit Interventions requis',403);
 if($login){
  $token=bin2hex(random_bytes(32));
  sql('DELETE FROM mobile_sessions WHERE expires_at<=CURRENT_TIMESTAMP');
  sql('INSERT INTO mobile_sessions VALUES(?,?,?,?)',[hash('sha256',$token),$id,$stamp,gmdate('Y-m-d H:i:s',time()+604800)]);
  respond(['token'=>$token]);
 }
 return ['id'=>$id,'name'=>$a['Login'],'zone'=>'*','capability'=>'submit','permissions'=>['read','files','submit','resubmit'],'expires_at'=>$session['expires_at']];
}
