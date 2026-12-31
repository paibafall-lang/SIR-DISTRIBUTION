<?php
$private=dirname(__DIR__,2).'/SIR-API/private';
$view=$u['admin']||in_array('Interventions',$modules,true);
$review=$u['admin']||($view&&in_array('Validation',$modules,true));
$manage=$u['admin']||in_array('Parametrage',$modules,true);
$enabled=!$mysql&&is_file($private.'/mobile.sqlite');
if($action==='SYNC_READ'){
 check($view||$manage);
 if(!$enabled)return ['enabled'=>false,'reports'=>[]];
 require_once __DIR__.'/catalog.php';
 $data=referenceData($db,$private);
 if(!$view)return $data+['enabled'=>true,'reports'=>[]];
}else{
 check($enabled,'Synchronisation disponible sur la plateforme en ligne.');
}
if($action==='SYNC_PUBLISH'){
 check($manage);
 require_once __DIR__.'/catalog.php';
 $values=$p['values']??null;
 check(is_array($values)&&count($values)>0&&count($values)<=7);

 referenceSchema($db);
 $valid=static fn($s)=>is_string($s)&&mb_strlen($s)<=500&&trim($s)!=='';
 foreach($values as $key=>$list){
  check(in_array((string)$key,['6','7','8','9','10','16','network'],true)&&is_array($list)&&array_is_list($list));
  if($key!=='network')check(count($list)>0&&count(array_unique($list))===count($list));
  foreach($list as $item){
   if($key!=='network'){check($valid($item));continue;}
   check(is_array($item)&&is_string($item['station']??null)&&mb_strlen($item['station'])<=500&&$valid($item['feeder']??null)&&is_array($item['posts']??null)&&array_is_list($item['posts']));
   foreach($item['posts'] as $post)check($valid($post));
  }
  q('INSERT INTO shared_catalog VALUES(?,?) ON CONFLICT(name) DO UPDATE SET body=excluded.body',[(string)$key,json_encode($list,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE)]);
 }
 return ['published'=>true];
}
check($view);
$store=new PDO('sqlite:'.$private.'/mobile.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$store->exec('PRAGMA busy_timeout=5000');
$run=static function($sql,$args=[])use($store){$st=$store->prepare($sql);$st->execute($args);return $st;};
$filter=$review?'1=1':'owner_id=?';
$args=$review?[]:[$uid];
if($action==='SYNC_READ'){
 $reports=[];
 foreach($run("SELECT id,number,version,answers,files,state,created_at FROM interventions WHERE $filter ORDER BY id DESC",$args) as $r){
  $reports[]=['id'=>$r['number'],'serverId'=>$r['id'],'version'=>$r['version'],'status'=>$r['state'],'v'=>json_decode($r['answers'],true),'attachments'=>json_decode($r['files'],true),'files'=>[],'step'=>6,'log'=>['Mobile · '.$r['created_at'].' UTC']];
 }
 return $data+['enabled'=>true,'reports'=>$reports];
}
$id=(int)($p['id']??0);
if($action==='SYNC_FILE'){
 $r=$run("SELECT files FROM interventions WHERE id=? AND $filter",[$id,...$args])->fetch();
 $i=filter_var($p['index']??-1,FILTER_VALIDATE_INT);
 check($r&&$i!==false&&$i>=0);
 $file=json_decode($r['files'],true)[$i]??null;
 check($file);
 session_write_close();
 header('Content-Type: application/octet-stream');
 header('Content-Disposition: attachment');
 header('Content-Length: '.$file['size']);
 $chunks=$run('SELECT content FROM file_chunks WHERE report_id=? AND revision=? AND position_no=? ORDER BY chunk_no',[$id,$file['revision'],$i]);
 while(($c=$chunks->fetchColumn())!==false)echo $c;
 exit;
}
check($review&&$action==='SYNC_DECIDE');
$state=field('status',true);$note=field('note');$v=(int)($p['version']??0);
check(in_array($state,['Validée','À corriger'],true)&&mb_strlen($note)<=1000&&($state!=='À corriger'||$note!==''));
$store->beginTransaction();
$changed=$run("UPDATE interventions SET version=version+1,state=? WHERE id=? AND version=? AND state IN ('Transmise','En validation')",[$state,$id,$v]);
check($changed->rowCount()===1,'Intervention modifiée. Actualisez la liste.');
$run('INSERT INTO events(report_id,version,actor,state,comment_text,request_hash) VALUES(?,?,?,?,?,?)',[$id,$v+1,$uid,$state,$note,hash('sha256',json_encode([$id,$uid,$v,$state,$note]))]);
$store->commit();
return ['version'=>$v+1];
