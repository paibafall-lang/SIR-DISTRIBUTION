<?php
$bid=(int)($p['idBulletin']??0);$fid=(int)($p['idFacture']??0);
$cols='b.IDBulletinEssai idBulletin,b.NTCTP numeroTC,b.AppareilUtilises appareilUtilise,b.Date dateEssai,b.NuméroEssai numeroEssai,b.Primaire primaire,b.Secondaire1 secondaire1,b.Secondaire2 secondaire2,b.Classe1 classe1,b.Classe2 classe2,b.PVA1 pva1,b.PVA2 pva2,b.TensionIsolement tensionIsolement,b.ClasseSurtensite classeSurtensite,b.Observations observations';
$invoice='f.IDFacturesEssai idFacture,f.Numerofacture numeroFacture,f.Doit client';
$maps=['PetMasse'=>'pMasse','UnSMasse'=>'s1Masse','DeuxSMasse'=>'s2Masse','Pet1S'=>'pS1','Pet2S'=>'pS2','Uessai'=>'uEssai','P11S1'=>'concordance','P12S1'=>'concordance2','PSurS'=>'rapport','PSur2S'=>'rapport2','Observation'=>'observation'];
switch($action){
case 'SEARCH_TC_BULLETIN':
 $s='%'.field('recherche',true).'%';
 return ['tcs'=>rows('SELECT NTCTP numeroTC, TYPE typeEquipement,Fabricant fabricant,RT rapportTransformation,ClasseDePrécision classePrecision FROM transformateurs_de_mesures WHERE NTCTP LIKE ? OR Fabricant LIKE ? ORDER BY NTCTP LIMIT 100',[$s,$s])];
case 'LOAD_BULLETINS_INITIAL':
 $s='%'.field('recherche').'%';
 return ['factures'=>rows("SELECT $invoice,$cols FROM facturesessai f LEFT JOIN bulletinessai b USING(IDFacturesEssai) WHERE f.DATE BETWEEN ? AND ? AND (f.Doit LIKE ? OR f.Numerofacture LIKE ? OR b.NTCTP LIKE ?) ORDER BY f.IDFacturesEssai DESC",[str_replace('-','',field('dateDebut')),str_replace('-','',field('dateFin'))?:'99991231',$s,$s,$s])];
case 'LOAD_BULLETIN_FORM':
 $facture=one("SELECT $invoice FROM facturesessai f WHERE IDFacturesEssai=?",[$fid]);
 $b=$bid?one("SELECT $cols FROM bulletinessai b WHERE IDBulletinEssai=? AND IDFacturesEssai=?",[$bid,$fid]):[];
 $select=implode(',',array_map(fn($k)=>$k.' AS '.$maps[$k],array_keys($maps)));
 return ['facture'=>$facture,'bulletin'=>$b,'essais'=>$bid?rows("SELECT $select FROM essaicontroles WHERE IDBulletinEssai=? ORDER BY IDEssaiControles",[$bid]):[]];
case 'DELETE_BULLETIN_COMPLET':
 one('SELECT IDBulletinEssai FROM bulletinessai WHERE IDBulletinEssai=?',[$bid]);
 q('DELETE FROM essaicontroles WHERE IDBulletinEssai=?',[$bid]);q('DELETE FROM bulletinessai WHERE IDBulletinEssai=?',[$bid]);return ['message'=>'Bulletin supprimé.'];
case 'SAVE_BULLETIN_COMPLET':
 $f=one('SELECT Numerofacture FROM facturesessai WHERE IDFacturesEssai=?',[$fid]);
 if($bid)one('SELECT IDBulletinEssai FROM bulletinessai WHERE IDBulletinEssai=? AND IDFacturesEssai=?',[$bid,$fid]);
 $v=['IDFacturesEssai'=>$fid,'NFacture'=>$f['Numerofacture'],'NTCTP'=>field('numeroTC',true),'Date'=>field('dateEssai'),'NuméroEssai'=>field('numeroEssai'),'AppareilUtilises'=>field('appareilUtilise')];
 foreach(['Primaire','Secondaire1','Secondaire2','Classe1','Classe2','PVA1','PVA2','TensionIsolement','ClasseSurtensite','Observations'] as $k)$v[$k]=field(str_starts_with($k,'PVA')?strtolower($k):lcfirst($k));
 check(is_array($p['essais']??null),'Contrôles absents.');
 if($bid){
  saveRow('bulletinessai','IDBulletinEssai',$bid,$v);
  q('DELETE FROM essaicontroles WHERE IDBulletinEssai=?',[$bid]);
 }else{
  // Les mesures importées peuvent référencer un bulletin absent.
  do{
   $bid=saveRow('bulletinessai','IDBulletinEssai',0,$v);
   if(!rows('SELECT 1 FROM essaicontroles WHERE IDBulletinEssai=? LIMIT 1',[$bid]))break;
   q('DELETE FROM bulletinessai WHERE IDBulletinEssai=?',[$bid]);
  }while(true);
 }
 foreach($p['essais'] as $test){
 check(is_array($test));$v=['IDBulletinEssai'=>$bid];foreach($maps as $k=>$prop)$v[$k]=$test[$prop]??'';
 saveRow('essaicontroles','IDEssaiControles',0,$v);
 }
 return ['message'=>'Bulletin enregistré.','idBulletin'=>$bid];
default:throw new DomainException('Action inconnue.');
}
