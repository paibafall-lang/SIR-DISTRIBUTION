<?php
$id=(int)($p['idUtilisateur']??0);
switch($action){
case 'LOAD_PROCEDURES_FUNCTIONALITIES':
 $groups=rows('SELECT IDProcedures idProcedure,procedures,reference,details,ACTIF actif FROM procedures ORDER BY procedures');
 foreach($groups as &$g)$g['fonctionnalites']=rows('SELECT IDFonctionnalites idFonctionnalite,nomfonctionnalite,chemin,REFERENCE reference FROM fonctionnalites WHERE IDProcedures=?',[$g['idProcedure']]);
 return ['procedures'=>$groups];
case 'ADD_PROCEDURE':
 $created=saveRow('procedures','IDProcedures',0,['procedures'=>field('procedure',true),'reference'=>field('reference'),'details'=>field('details'),'ACTIF'=>1]);
 return ['message'=>'Procédure enregistrée.','idProcedure'=>$created];
case 'ADD_FUNCTIONALITY':
 $pid=filter_var(field('idProcedure'),FILTER_VALIDATE_INT);
 check($pid>0 && rows('SELECT IDProcedures FROM procedures WHERE IDProcedures=? AND ACTIF=1',[$pid]),'Sélectionnez une procédure existante. Rouvrez le formulaire pour actualiser la liste.');
 check(in_array(field('chemin'),$allowed,true),'Choisissez une page proposée.');
 $next=one('SELECT '.($mysql?'GREATEST':'MAX').'(COALESCE((SELECT MAX(IDFonctionnalites) FROM droitaccess),0),COALESCE((SELECT MAX(IDFonctionnalites) FROM fonctionnalites),0))+1 n')['n'];
 q('INSERT INTO fonctionnalites(IDFonctionnalites,IDProcedures,nomfonctionnalite,REFERENCE,chemin,ACTIF) VALUES(?,?,?,?,?,1)',[$next,$pid,field('nomFonctionnalite',true),field('reference'),field('chemin')]);break;
case 'TARIFS':
 return ['tarifs'=>rows('SELECT * FROM typeessais ORDER BY Designation')];
case 'SAVE_TARIF':
 $price=filter_var(field('prix',true),FILTER_VALIDATE_FLOAT);
 check($price!==false && $price>=0 && is_finite($price),'Tarif invalide.');
 saveRow('typeessais','IDTypeEssais',(int)($p['id']??0),['Designation'=>field('designation',true),'PrixUnitaire'=>$price,'Unites'=>field('unite',true)]);
 break;
case 'CANAL':
case 'CONFIGURER':
 $c=field('page');check(in_array($c,['SMS','SMTP']));
 if($action==='CANAL')return ['config'=>rows('SELECT serveur,port,identifiant,expediteur,mode FROM canaux WHERE canal=?',[$c])[0]??[]];
 $host=field('serveur',true);$port=(int)field('port');$mode=field('mode');
 if($c==='SMS')check(filter_var($host,FILTER_VALIDATE_URL)&&str_starts_with($host,'https://')&&!preg_match('/[?#@]/',$host),'URL HTTPS sans identifiants requise.');
 else check($port>0&&$port<=65535&&in_array($mode,['TLS','STARTTLS']),'Port ou protection invalide.');
 $secret=$p['secret']??'';
 if($secret!==''){$nonce=random_bytes(24);$secret=base64_encode($nonce.sodium_crypto_secretbox($secret,$nonce,hex2bin($key)));}
 else $secret=rows('SELECT secret FROM canaux WHERE canal=?',[$c])[0]['secret']??'';
 q('REPLACE INTO canaux VALUES (?,?,?,?,?,?,?)',[$c,$host,$port,field('identifiant',true),field('expediteur',true),$secret,$mode]);
 return ['message'=>'Configuration enregistrée. Envois désactivés.'];
case 'LOAD_SECURITY_DATA':
 return ['user'=>$user,'users'=>rows('SELECT IDUtilisateurs idUtilisateur,Login login,prenomnom,email,Telephone telephone,CompteActif compteActif,Administrateur administrateur FROM utilisateurs ORDER BY prenomnom')];
case 'LOAD_USER_RIGHTS':
 return ['droits'=>rows("SELECT d.IDDroitAccess idDroitAccess,COALESCE(f.nomfonctionnalite,CONCAT('Droit non identifié ',d.IDFonctionnalites)) nomfonctionnalite,p.procedures FROM droitaccess d LEFT JOIN fonctionnalites f USING(IDFonctionnalites) LEFT JOIN procedures p USING(IDProcedures) WHERE d.IDUtilisateurs=?",[$id]),
 'fonctionnalitesDisponibles'=>rows('SELECT f.IDFonctionnalites idFonctionnalite,f.nomfonctionnalite,p.procedures FROM fonctionnalites f JOIN procedures p USING(IDProcedures) WHERE f.ACTIF=1 AND p.ACTIF=1 AND NOT EXISTS (SELECT 1 FROM droitaccess d WHERE d.IDUtilisateurs=? AND d.IDFonctionnalites=f.IDFonctionnalites)',[$id])];
case 'SAVE_USER':
 $v=['Login'=>field('login',true),'prenomnom'=>field('prenomnom',true),'email'=>field('email'),'Telephone'=>field('telephone'),'CompteActif'=>(int)!empty($p['compteActif']),'Administrateur'=>(int)!empty($p['administrateur'])];
 check($id!=$uid||($v['CompteActif']&&$v['Administrateur']),'Conservez votre accès administrateur.');
 check(!$v['email']||filter_var($v['email'],FILTER_VALIDATE_EMAIL),'Adresse invalide.');
 check(!rows("SELECT IDUtilisateurs FROM utilisateurs WHERE IDUtilisateurs<>? AND (Login=? OR email=? OR (?<>'' AND (Login=? OR email=?)))",[$id,$v['Login'],$v['Login'],$v['email'],$v['email'],$v['email']]),'Identifiant déjà utilisé.');
 $pw=$p['motDePasse']??'';
 if(!$id||$pw!==''){
 check(mb_strlen($pw)>=12&&strlen($pw)<=72,'Minimum 12 caractères, maximum 72 octets.');
 $v['Mdp']=password_hash($pw,PASSWORD_DEFAULT);$v['premiereconnexion']=0;$v['MotPasseCrypte']=null;
 }
 saveRow('utilisateurs','IDUtilisateurs',$id,$v);break;
case 'ADD_USER_RIGHT':
 one('SELECT IDUtilisateurs FROM utilisateurs WHERE IDUtilisateurs=?',[$id]);
 $fid=(int)$p['idFonctionnalite'];
 one('SELECT IDFonctionnalites FROM fonctionnalites f JOIN procedures p USING(IDProcedures) WHERE IDFonctionnalites=? AND f.ACTIF=1 AND p.ACTIF=1',[$fid]);
 check(!rows('SELECT 1 FROM droitaccess WHERE IDUtilisateurs=? AND IDFonctionnalites=?',[$id,$fid]),'Droit déjà attribué.');
 q('INSERT INTO droitaccess(IDUtilisateurs,IDFonctionnalites) VALUES(?,?)',[$id,$fid]);break;
case 'DELETE_USER_RIGHT':
 q('DELETE FROM droitaccess WHERE IDDroitAccess=?',[(int)$p['idDroitAccess']]);break;
case 'DELETE_USER':
 check($uid!=$id);one('SELECT IDUtilisateurs FROM utilisateurs WHERE IDUtilisateurs=?',[$id]);
 q('DELETE FROM droitaccess WHERE IDUtilisateurs=?',[$id]);q('DELETE FROM utilisateurs WHERE IDUtilisateurs=?',[$id]);break;
default:throw new DomainException('Fonction non raccordée.');
}
return ['message'=>'Modification enregistrée.'];
