<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit(1);
ini_set('display_errors','0');
set_exception_handler(function(Throwable $e){fwrite(STDERR,'Stopped at '.$e->getLine().' code '.$e->getCode().' '.substr(preg_replace("/'[^']*'/","'...'", $e->getMessage()),0,130)."\n");exit(1);});
function ensure($v,$message){if(!$v)throw new RuntimeException($message);}
$apply=($argv[1]??'preview')==='apply';
$db=new PDO('mysql:host=127.0.0.1;dbname=senedisphp;charset=utf8mb4','root','',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->exec("SET sql_mode='STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION,NO_AUTO_VALUE_ON_ZERO'");
function scalar($q){global $db;return $db->query($q)->fetchColumn();}
function cols($t){global $db;return $db->query("SHOW COLUMNS FROM $t")->fetchAll(PDO::FETCH_COLUMN);}
function names($arr){return implode(',',array_map(fn($c)=>chr(96).$c.chr(96),$arr));}
function put($dst,$query,$expected){
 global $db;
 $n=$db->exec("INSERT INTO sirdd_web_$dst $query");
 ensure($n===$expected,"count mismatch $dst");
 echo "$dst $n\n";
}
$normal=['typeessais','facturesessai','lignefacture','bulletinessai','essaicontroles','essais'];
$meters='transformateurs_de_mesures';
$review='mesures_a_verifier';
$archives=['fabricant'=>'fabricant','transformateurs_mesures_espace'=>'transformateurs_mesures_espace','bulletinessai_source'=>'bulletinessai'];
$active=[...$normal,$meters,$review];
ensure(scalar("SELECT GET_LOCK('sirdd_import_metier',5)")==1,'busy');
foreach($active as $t)ensure(!scalar("SELECT COUNT(*) FROM sirdd_web_$t"),"occupied $t");
foreach($archives as $t=>$source){
 $exists=scalar("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='sirdd_web_$t'");
 if($exists)ensure(!scalar("SELECT COUNT(*) FROM sirdd_web_$t"),"occupied $t");
 if(!$apply||!$exists){
  $db->exec('CREATE '.($apply?'':'TEMPORARY ')."TABLE sirdd_web_$t LIKE $source");
  $db->exec("ALTER TABLE sirdd_web_$t ENGINE=InnoDB");
 }
}
if(!$apply)foreach($active as $t){
 $db->exec("CREATE TEMPORARY TABLE preview_$t LIKE sirdd_web_$t");
}
$db->beginTransaction();
foreach($archives as $t=>$source)put($t,"SELECT * FROM $source",scalar("SELECT COUNT(*) FROM $source"));
foreach($normal as $t){
 $fields=names(cols("sirdd_web_$t"));
 $src=$t==='bulletinessai'?'sirdd_web_bulletinessai_source':$t;
 $dst=$apply?"sirdd_web_$t":"preview_$t";
 $n=$db->exec("INSERT INTO $dst ($fields) SELECT $fields FROM $src");
 ensure($n===scalar("SELECT COUNT(*) FROM $src"),"count $t");
 echo "$t $n\n";
}
$fields=cols($meters);
$list=names($fields);
$rest=names(array_slice($fields,1));
$all=scalar("SELECT COUNT(*) FROM $meters");
$sum=0;
foreach([$meters=>'copies=1 AND TRIM(NTCTP)<>\'\'',$review=>'copies>1 OR TRIM(NTCTP)=\'\''] as $t=>$where){
 $dst=$apply?"sirdd_web_$t":"preview_$t";
 $id=$t===$meters?'TRIM(NTCTP)':'NTCTP';
 $n=$db->exec("INSERT INTO $dst ($list) SELECT $id,$rest FROM (SELECT *,COUNT(*) OVER(PARTITION BY TRIM(NTCTP) COLLATE utf8mb4_0900_as_ci) copies FROM $meters) ranked WHERE $where");
 $sum+=$n;echo "$t $n\n";
}
ensure($sum===$all,'meter count');
$p=$apply?'sirdd_web_':'preview_';
foreach(['lignefacture'=>['facturesessai'=>'IDFacturesEssai','typeessais'=>'IDTypeEssais'],'bulletinessai'=>['facturesessai'=>'IDFacturesEssai'],'essaicontroles'=>['bulletinessai'=>'IDBulletinEssai']] as $child=>$links)foreach($links as $parent=>$key){
 $q=fn($pre)=>"SELECT COUNT(*) FROM $pre$child c LEFT JOIN $pre$parent b USING($key) WHERE b.$key IS NULL";
 $n=scalar($q($p));ensure($n===scalar($q('')),'link mismatch');if($n)echo "$child orphan $n\n";
}
foreach(['typeessais'=>['IDTypeEssais','PrixUnitaire'],'facturesessai'=>['IDFacturesEssai','Montant'],'lignefacture'=>['IDLigneFacture','PrixUnitaire']] as $t=>[$id,$amount])
 ensure(!scalar("SELECT COUNT(*) FROM $t a JOIN $p$t b USING($id) WHERE NOT(a.$amount <=> b.$amount)"),"amount $t");
if($apply){
 $db->commit();
 foreach($archives as $t=>$src)$db->exec("GRANT SELECT ON senedisphp.sirdd_web_$t TO 'sirdd_web'@'localhost'");
 echo "COMMITTED\n";
}else{$db->rollBack();echo "PREVIEW OK\n";}
