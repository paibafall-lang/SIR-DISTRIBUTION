<?php
declare(strict_types=1);
function referenceSchema(PDO $web):void {
 $web->exec('CREATE TABLE IF NOT EXISTS shared_catalog (name TEXT PRIMARY KEY, body TEXT NOT NULL)');
}
function referenceData(PDO $web,string $private):array {
 $data=['lists'=>[],'branches'=>[]];
 $tables=$web->query("SELECT name FROM sqlite_master WHERE type='table'")->fetchAll(PDO::FETCH_COLUMN);
 if(in_array('shared_catalog',$tables,true)){
  foreach($web->query('SELECT name,body FROM shared_catalog') as $row){
   $records=json_decode($row['body'],true,flags:JSON_THROW_ON_ERROR);
   if($row['name']==='network')$data['branches']=$records;
   else $data['lists'][$row['name']]=$records;
  }
 }
 if(!isset($records)||!$web->query("SELECT 1 FROM shared_catalog WHERE name='network'")->fetchColumn()){
  if(is_file($private.'/reseau.php')){
   if(!defined('SIR_NETWORK'))define('SIR_NETWORK',true);
   $cfg=require $private.'/reseau.php';
   $data['branches']=$cfg['branches']??[];
  }
 }
 foreach([3=>'agents_intervention',4=>'vehicules',5=>'chauffeurs'] as $id=>$table){
  if(!in_array($table,$tables,true))continue;
  $query=$id===4?'immatriculation,marque,modele FROM vehicules ORDER BY immatriculation':"matricule,prenom,nom FROM $table ORDER BY nom,prenom,matricule";
  $items=[];
  foreach($web->query("SELECT $query") as $r)$items[]=$id===4?$r['immatriculation'].' · '.$r['marque'].' '.$r['modele']:$r['prenom'].' '.$r['nom'].' · '.$r['matricule'];
  if($items)$data['lists'][$id]=$id===3?$items:[...$items,'Autre'];
 }
 if(isset($data['lists'][10]))$data['lists'][11]=$data['lists'][10];
 $data['lists']=(object)$data['lists'];
 return $data;
}
function allowReferences(array &$fields,array $data):void {
 $opts=(array)$data['lists'];
 foreach($data['branches'] as $b){
  $opts[9][]=$b['station']?:'Sans sous-station';
  $opts[8][]=$b['feeder'];
  foreach($b['posts'] as $post){$opts[10][]=$post;$opts[11][]=$post;}
 }
 foreach($fields as &$field){
  $optsForField=$opts[$field['id']]??[];
  if($optsForField)$field['options']=array_values(array_unique([...$field['options'],...$optsForField]));
 }
}
