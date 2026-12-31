<?php
$table='transformateurs_de_mesures';
if($action==='LOAD_TRANSFORMATEURS_MESURES'){
 $review=!empty($p['review']);
 if($review){
 if(!$mysql&&!rows("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mesures_a_verifier'"))return ['total'=>0,'page'=>1,'transformateurs'=>[]];
 $table='mesures_a_verifier';
 }
 $s='%'.field('recherche').'%';$nature=field('nature');
 $page=max(1,(int)($p['page']??1));
 $offset=($page-1)*100;
 $where=" WHERE (?='' OR Nature=?) AND (?='%%' OR NTCTP LIKE ? OR TYPE LIKE ? OR Fabricant LIKE ? OR Destination LIKE ? OR RT LIKE ? OR Provenance LIKE ?)";
 $params=[$nature,$nature,$s,$s,$s,$s,$s,$s,$s];
 $total=one("SELECT COUNT(*) n FROM $table$where",$params)['n'];
 return ['total'=>$total,'page'=>$page,'transformateurs'=>rows("SELECT NTCTP ntctp,TYPE type,Nature nature,ClasseDePrécision classePrecision,PuissanceTransfo puissanceTransfo,Fabricant fabricant,RT rt,Provenance provenance,Destination destination FROM $table$where ORDER BY NTCTP,TYPE,Fabricant".($mysql?($review?",review_id":""):",rowid")." LIMIT 100 OFFSET $offset",$params)];
}
$id=field('ntctp',true);
$old=$action==='DELETE_TRANSFORMATEUR_MESURE'?$id:field('ancienNTCTP');
if($old){
 one("SELECT NTCTP FROM $table WHERE NTCTP=?",[$old]);
 if($id!==$old||$action==='DELETE_TRANSFORMATEUR_MESURE')check(!rows('SELECT 1 FROM bulletinessai WHERE NTCTP=? UNION SELECT 1 FROM essais WHERE NTCTP=?',[$old,$old]),'Ce transformateur est utilisé.');
}
if($action==='DELETE_TRANSFORMATEUR_MESURE'){q("DELETE FROM $table WHERE NTCTP=?",[$id]);return ['message'=>'Transformateur supprimé.'];}
check($action==='SAVE_TRANSFORMATEUR_MESURE');
if($id!==$old)check(!rows("SELECT NTCTP FROM $table WHERE NTCTP=?",[$id]),'Numéro déjà utilisé.');
$values=[$id,field('type',true),field('nature'),field('classePrecision'),field('puissanceTransfo')?:0,field('fabricant'),field('rt'),field('provenance'),field('destination')];
$set='NTCTP=?,TYPE=?,Nature=?,ClasseDePrécision=?,PuissanceTransfo=?,Fabricant=?,RT=?,Provenance=?,Destination=?';
if($old)q("UPDATE $table SET $set WHERE NTCTP=?",[...$values,$old]);
else q("INSERT INTO $table(NTCTP,TYPE,Nature,ClasseDePrécision,PuissanceTransfo,Fabricant,RT,Provenance,Destination) VALUES(?,?,?,?,?,?,?,?,?)",$values);
return ['message'=>'Transformateur enregistré.'];