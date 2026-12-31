<?php
// Called after the session, active account and active procedures have been checked.
$manage=$u['admin']||in_array('Equipes',$modules,true);
check($manage||($action==='TEAM_OPTIONS'&&in_array('Interventions',$modules,true)));
$staff=['matricule','prenom','nom','fonction','service'];
$catalog=['chauffeurs'=>$staff,'vehicules'=>['immatriculation','marque','modele','service'],'agents_intervention'=>$staff];
if(!$mysql && !$db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='agents_intervention'")->fetchColumn()){
 $db->exec(file_get_contents(__DIR__.'/equipes.sql'));
}
if($action==='TEAM_OPTIONS'){
 $choices=[];
 foreach(['3'=>'agents_intervention','4'=>'vehicules','5'=>'chauffeurs'] as $number=>$table){
  $car=$number===4;
  $columns=$car?'immatriculation,marque,modele':'matricule,prenom,nom';
  $sort=$car?'immatriculation':'nom,prenom,matricule';
  $choices[$number]=array_map(static fn($r)=>$car
    ? $r['immatriculation'].' · '.$r['marque'].' '.$r['modele']
    : $r['prenom'].' '.$r['nom'].' · '.$r['matricule'],rows("SELECT $columns FROM $table ORDER BY $sort"));
 }
 return ['choices'=>$choices];
}
$table=field('table',true);
check(isset($catalog[$table]),'Catégorie invalide.');
$columns=$catalog[$table];
$keyColumn=$columns[0];
$id=filter_var($p['id']??0,FILTER_VALIDATE_INT);
check($id!==false&&$id>=0);
if($action!=='TEAM_LIST'){
 if($id){
  $revision=filter_var($p['revision']??0,FILTER_VALIDATE_INT);
  check($revision>0);
 }
 if($action==='TEAM_DELETE'){
  check($id>0);
  $changed=q("DELETE FROM $table WHERE id=? AND revision=?",[$id,$revision]);
 }else{
  check($action==='TEAM_SAVE');
  $values=[];
  foreach($columns as $column){
   check(is_string($p[$column]??null),'Champ manquant.');
   $value=trim($p[$column]);
   check($value!==''&&mb_strlen($value)<=120&&!preg_match('/[[:cntrl:]]/u',$value),'Chaque champ doit contenir de 1 à 120 caractères.');
   $values[$column]=$column===$keyColumn?mb_strtoupper($value):$value;
  }
  try{
   if(!$id)saveRow($table,'id',0,$values);
   else{
    $set=implode(',',array_map(static fn($c)=>"$c=?",$columns));
    $changed=q("UPDATE $table SET $set,revision=revision+1 WHERE id=? AND revision=?",[...array_values($values),$id,$revision]);
   }
  }catch(PDOException $e){
   if($e->getCode()==='23000')throw new DomainException($keyColumn==='matricule'?'Ce matricule existe déjà.':'Cette immatriculation existe déjà.');
   throw $e;
  }
 }
 if($id)check($changed->rowCount()===1,'Fiche modifiée ou supprimée ailleurs. Actualisez la liste.');
}
return ['items'=>rows("SELECT * FROM $table ORDER BY $keyColumn")];
