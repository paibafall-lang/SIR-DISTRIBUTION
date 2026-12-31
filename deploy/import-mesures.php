<?php
declare(strict_types=1);
function importMeters(PDO $db,array $rows):array {
 $db->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
 $db->exec('PRAGMA busy_timeout=8000');
 $db->beginTransaction();
 try{
 $db->exec("CREATE TABLE IF NOT EXISTS mesures_a_verifier AS SELECT * FROM transformateurs_de_mesures WHERE 0");
 $db->exec("CREATE TABLE IF NOT EXISTS imports_mesures (empreinte TEXT PRIMARY KEY,instant TEXT DEFAULT CURRENT_TIMESTAMP)");
 $batch=hash('sha256',json_encode($rows,JSON_THROW_ON_ERROR));
 $log=$db->prepare('INSERT INTO imports_mesures(empreinte) VALUES (?) ON CONFLICT DO NOTHING');
 $log->execute([$batch]);
 $count=fn($t)=>(int)$db->query("SELECT count(*) FROM $t")->fetchColumn();
 $before=$count('transformateurs_de_mesures');$pending=$count('mesures_a_verifier');
 $summary=['source'=>count($rows),'before'=>$before,'added'=>0,'review'=>0,'groups'=>0,'already'=>0];
 if($log->rowCount()){
 $lookup=[];
 foreach($db->query('SELECT NTCTP FROM transformateurs_de_mesures') as $row)$lookup[mb_strtoupper(trim($row['NTCTP']))]=true;
 $groups=[];
 foreach($rows as $row){
 if(count($row)!==9||trim((string)$row[0])==='')throw new Exception('Invalid record');
 $groups[mb_strtoupper(trim($row[0]))][]=$row;
 }
 $sql='(NTCTP,TYPE,Nature,ClasseDePrécision,PuissanceTransfo,Fabricant,RT,Provenance,Destination) VALUES(?,?,?,?,?,?,?,?,?)';
 $add=$db->prepare('INSERT INTO transformateurs_de_mesures'.$sql);
 $review=$db->prepare('INSERT INTO mesures_a_verifier'.$sql);
 foreach($groups as $id=>$records){
 if(count($records)>1||isset($lookup[$id])){
 ++$summary['groups'];
 foreach($records as $row){$review->execute($row);++$summary['review'];}
 }else{
 $row=$records[0];$row[0]=trim($row[0]);$add->execute($row);++$summary['added'];
 }
 }
 }else $summary['already']=count($rows);
 $summary['total']=$count('transformateurs_de_mesures');
 $summary['pending']=$count('mesures_a_verifier');
 if($summary['total']-$before!==$summary['added']||$summary['pending']-$pending!==$summary['review']||$summary['added']+$summary['review']+$summary['already']!==count($rows))throw new Exception('Invalid totals');
 $db->commit();return $summary;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
if(PHP_SAPI==='cli' && realpath($_SERVER['SCRIPT_FILENAME'])===__FILE__){
 $src=new PDO('mysql:host=127.0.0.1;dbname=senedisphp;charset=utf8mb4','root','');
 $data=$src->query('SELECT NTCTP,TYPE,Nature,ClasseDePrécision,PuissanceTransfo,Fabricant,RT,Provenance,Destination FROM transformateurs_de_mesures')->fetchAll(PDO::FETCH_NUM);
 sort($data);
 if(!$data)exit(1);
 $json=json_encode($data,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
 $target=$argv[1];
 if($target==='preview'){
 $db=new PDO('sqlite::memory:');$db->exec(file_get_contents(__DIR__.'/../gestion/private/schema.sql'));
 }else{
 if(!is_file($target))exit(2);
 $db=new PDO('sqlite:'.$target);
 }
 echo json_encode(importMeters($db,$data),JSON_THROW_ON_ERROR),PHP_EOL;
 if($target!=='preview' && isset($argv[2]))file_put_contents($argv[2],gzencode($json,9),LOCK_EX);
}