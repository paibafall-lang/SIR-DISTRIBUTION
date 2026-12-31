const fs=require('fs'),{spawn,spawnSync}=require('child_process'),crypto=require('crypto'),path=require('path')
const folder=fs.mkdtempSync('artifacts/mobile-isolated-')
fs.cpSync('artifacts/lws/www/SIR-API',folder+'/SIR-API',{recursive:true})
fs.mkdirSync(folder+'/gestion/private',{recursive:true})
fs.copyFileSync('gestion/private/schema.sql',folder+'/schema.sql')
const php='C:/wamp64/bin/php/php8.5.13/php.exe'
const pass=crypto.randomBytes(18).toString('hex')
const env={...process.env,SIR_FIXTURE:pass}
const setup=spawnSync(php,['-r',`$db=new PDO("sqlite:gestion/private/sirdd.sqlite");$db->exec(file_get_contents("schema.sql"));
$db->prepare("INSERT INTO utilisateurs(Login,Mdp,Administrateur) VALUES(?,?,?)")->execute(["field",password_hash(getenv("SIR_FIXTURE"),PASSWORD_DEFAULT),1]);
$db->prepare("INSERT INTO utilisateurs(Login,Mdp,Administrateur) VALUES(?,?,?)")->execute(["limited",password_hash(getenv("SIR_FIXTURE"),PASSWORD_DEFAULT),0]);`],{env,cwd:folder})
if(setup.status!==0)throw Error('fixture')
fs.writeFileSync(folder+'/router.php',`<?php
$_SERVER['HTTPS']='on';
$_GET['sir_route']=substr(parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH),strlen('/api/v1/'));
require __DIR__.'/SIR-API/index.php';`)
const server=spawn(php,['-d','xdebug.mode=off','-S','127.0.0.1:18742','router.php'],{cwd:folder,windowsHide:true,stdio:'ignore'})
async function run(){
 await new Promise(r=>setTimeout(r,500))
 if(server.exitCode!==null)throw Error('port')
 const url='http://127.0.0.1:18742/api/v1/'
 const login=name=>fetch(url+'login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({login:name,password:pass})})
 if((await login('limited')).status!==403) throw Error('Rights')
 const r=await login('field')
 if(!r.ok)throw Error('login '+r.status)
 const {token}=await r.json()
 const headers={Authorization:'Bearer '+token}
 const get=async p=>{const r=await fetch(url+p,{headers});if(!r.ok)throw Error(p+' '+r.status);return r.json()}
 if(JSON.stringify((await get('fields')).fields)!==JSON.stringify(JSON.parse(fs.readFileSync('mobile/fields.json'))))throw Error('catalog')
 const data=Object.fromEntries([...fs.readFileSync('mobile/test/api_test.dart','utf8').matchAll(/'(\d+x?)': '([^']+)'/g)].map(m=>[m[1],m[2]]))
 const bytes=Buffer.from('%PDF-1.4\n%%EOF')
 const body=new FormData()
 body.set('payload',JSON.stringify({answers:data,uuid:crypto.randomUUID(),sha256:[crypto.createHash('sha256').update(bytes).digest('hex')]}))
 body.set('file0',new Blob([bytes],{type:'application/pdf'}),'test.pdf')
 for(const status of [201,200]){
  const res=await fetch(url+'interventions',{method:'POST',headers,body})
  if(res.status!==status)throw Error('submit '+res.status+' '+await res.text())
 }
 const list=await get('interventions')
 if(list.length!==1||(await get('interventions/'+list[0].id)).history.length!==1)throw Error('list')
 const file=await fetch(url+'interventions/'+list[0].id+'/files/0',{headers})
 if(!Buffer.from(await file.arrayBuffer()).equals(bytes))throw Error('attachment')
 await fetch(url+'logout',{method:'POST',headers})
 if((await fetch(url+'me',{headers})).status!==401)throw Error('logout')
 console.log('OK login, rights, fields, submit, retry, history, file, logout')
}
run().finally(()=>server.kill())
