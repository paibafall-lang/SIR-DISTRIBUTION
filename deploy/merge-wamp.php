<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit(1);
ini_set('display_errors','0');
set_exception_handler(function(Throwable $e){
 $msg=preg_replace("/'[^']*'/","'[redacted]'",$e->getMessage());
 fwrite(STDERR,"Migration stopped at ".$e->getLine().": ".substr($msg,0,150)."\n");exit(1);
});
function ensure($ok,$msg){if(!$ok)throw new RuntimeException($msg);}
$mode=$argv[1]??'test';
ensure(in_array($mode,['test','install'],true),'mode');
$test=$mode==='test';
$base=$test?'sirdd_test_'.bin2hex(random_bytes(6)):'senedisphp';
$dir='C:/wamp64/projets-prives/SIR-DISTRIBUTION';
$source='C:/wamp64/www/SIR-DISTRIBUTION/gestion/private/sirdd.sqlite';
$pdo=new PDO('mysql:host=127.0.0.1;charset=utf8mb4','root','',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$pdo->exec("SET sql_mode='STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION',time_zone='+00:00'");
if($test){
 $pdo->exec("CREATE DATABASE $base CHARACTER SET utf8mb4");
 register_shutdown_function(function()use($pdo,$base){$pdo->exec("DROP DATABASE $base");});
}else{
 ensure(is_file($source),'SQLite missing');
 ensure(!file_exists("$dir/web-storage.php")&&!file_exists("$dir/api-storage.php"),'Storage already configured');
 ensure(!$pdo->query("SELECT COUNT(*) FROM mysql.user WHERE user IN ('sirdd_web','sirdd_api')")->fetchColumn(),'Database accounts already exist');
}
$pdo->exec("USE $base");
ensure(!$pdo->query("SELECT count(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND left(table_name,6)='sirdd_'")->fetchColumn(),'Destination occupied');
$src=new PDO($test?'sqlite::memory:':'sqlite:'.$source);
$schema=file_get_contents(__DIR__.'/../gestion/private/schema.sql');
$schema.="\n".str_replace('CREATE TABLE IF NOT EXISTS ','CREATE TABLE ',file_get_contents(__DIR__.'/../gestion/private/equipes.sql'));
if($test)$src->exec($schema);
$src->exec('BEGIN IMMEDIATE');
$tables=[];
foreach(explode(';',$schema) as $stmt){
 if(!preg_match('/^CREATE TABLE (\w+)\(/',trim($stmt),$m))continue;
 $name=$m[1];
 $tables[]=$name;
 $ddl=strtr(trim($stmt),[
  'CREATE TABLE '=>'CREATE TABLE sirdd_web_',
  'INTEGER PRIMARY KEY AUTOINCREMENT'=>'BIGINT PRIMARY KEY AUTO_INCREMENT',
  'id INTEGER PRIMARY KEY AUTOINCREMENT'=>'id BIGINT PRIMARY KEY AUTO_INCREMENT',
  'id INTEGER PRIMARY KEY'=>'id BIGINT PRIMARY KEY AUTO_INCREMENT',
  'TEXT COLLATE NOCASE'=>'VARCHAR(255) COLLATE utf8mb4_0900_as_ci',
  'TEXT PRIMARY KEY'=>'VARCHAR(255) PRIMARY KEY',
  'TEXT UNIQUE'=>'VARCHAR(255) UNIQUE',
  'TEXT DEFAULT CURRENT_TIMESTAMP'=>'DATETIME DEFAULT CURRENT_TIMESTAMP',
  'NUMERIC'=>'DECIMAL(24,6)','REAL'=>'DOUBLE','Nb INTEGER'=>'Nb VARCHAR(30)'
 ]);
 $pdo->exec($ddl.' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin');
}
$pdo->exec('CREATE TABLE sirdd_web_mesures_a_verifier AS SELECT * FROM sirdd_web_transformateurs_de_mesures WHERE 0');
$pdo->exec('ALTER TABLE sirdd_web_mesures_a_verifier ENGINE=InnoDB, ADD review_id BIGINT AUTO_INCREMENT PRIMARY KEY');
$pdo->exec('CREATE TABLE sirdd_web_imports_mesures(empreinte CHAR(64) PRIMARY KEY,instant DATETIME DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB');
$extra=['mesures_a_verifier','imports_mesures'];
$present=$src->query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")->fetchAll(PDO::FETCH_COLUMN);
ensure(!array_diff($present,$tables,$extra),'Unknown SQLite tables');
$tables=array_merge($tables,$extra);
$api=['principals','interventions','events','file_chunks','denied_operations'];
ensure(count($pdo->query('SHOW TABLES FROM sir_distribution')->fetchAll())===count($api),'API tables changed');
foreach($api as $t){
 $pdo->exec("CREATE TABLE sirdd_api_$t LIKE sir_distribution.$t");
 $pdo->exec("ALTER TABLE sirdd_api_$t ENGINE=InnoDB");
}
$pdo->beginTransaction();
foreach(array_intersect($tables,$present) as $t){
 $read=$src->query("SELECT * FROM $t");
 $cols=array_column($src->query("PRAGMA table_info($t)")->fetchAll(PDO::FETCH_ASSOC),'name');
 $names=implode(',',array_map(fn($c)=>chr(96).$c.chr(96),$cols));
 $marks=implode(',',array_fill(0,count($cols),'?'));
 $insert=$pdo->prepare("INSERT INTO sirdd_web_$t ($names) VALUES ($marks)");
 $n=0;
 while($row=$read->fetch(PDO::FETCH_NUM)){$insert->execute($row);$n++;}
 ensure($n===$pdo->query("SELECT COUNT(*) FROM sirdd_web_$t")->fetchColumn(),"Count $t");
}
if(!$test)foreach($api as $t){
 $n=$pdo->exec("INSERT INTO sirdd_api_$t SELECT * FROM sir_distribution.$t");
 ensure($n===$pdo->query("SELECT COUNT(*) FROM sir_distribution.$t")->fetchColumn(),"Count $t");
}
$pdo->commit();
$src->exec('ROLLBACK');
echo count($tables)." web tables, ".count($api)." API tables verified\n";
$dsn="mysql:host=127.0.0.1;dbname=$base;charset=utf8mb4";
function configFile($path,$config){
 $h=fopen($path,'x');ensure($h,'Config exists');
 $content="<?php return ".var_export($config,true).";\n";
 ensure(fwrite($h,$content)===strlen($content),'Config write');fclose($h);
}
if($test){
 $cfg=sys_get_temp_dir()."/$base.php";
 configFile($cfg,['dsn'=>$dsn,'user'=>'root','password'=>'']);
 register_shutdown_function(fn()=>unlink($cfg));
 putenv("SIRDD_TEST_STORAGE=$cfg");
 passthru('node tests/gestion.mjs',$code);exit($code);
}
foreach(['web'=>$tables,'api'=>$api] as $role=>$names){
 $user='sirdd_'.$role;
 $password=bin2hex(random_bytes(32));
 $pdo->exec("CREATE USER '$user'@'localhost' IDENTIFIED BY '$password'");
 foreach($names as $t)$pdo->exec("GRANT SELECT,INSERT,UPDATE,DELETE ON $base.".$user."_$t TO '$user'@'localhost'");
 $check=new PDO($dsn,$user,$password);
 foreach($names as $t)$check->query("SELECT 1 FROM ".$user."_$t LIMIT 0");
 try{$check->query('SELECT 1 FROM utilisateurs LIMIT 0');throw new RuntimeException('Unexpected Senedis access');}
 catch(PDOException $e){ensure($e->errorInfo[1]===1142,'Unexpected access error');}
 configFile("$dir/$role-storage.php",compact('user','password','dsn')+['name'=>$base,'host'=>'127.0.0.1','prefix'=>$user.'_']);
 echo "$role isolated\n";
}
