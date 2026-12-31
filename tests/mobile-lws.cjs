const fs=require('fs'),{spawn,spawnSync}=require('child_process'),crypto=require('crypto'),path=require('path')
const folder=fs.mkdtempSync('artifacts/mobile-isolated-')
fs.cpSync('artifacts/lws/www/SIR-API',folder+'/SIR-API',{recursive:true})
fs.cpSync('artifacts/web-lws',folder,{recursive:true})
fs.cpSync('artifacts/gestion',folder+'/gestion',{recursive:true})
fs.writeFileSync(folder+'/gestion/private/config.php',`<?php return ['${crypto.randomBytes(32).toString('hex')}','disabled'];`)
fs.writeFileSync(folder+'/SIR-API/private/reseau.php',`<?php if(!defined('SIR_NETWORK'))exit;return ['branches'=>[['station'=>'SS','feeder'=>'Feed','posts'=>['PA','PB']]]];`)
fs.copyFileSync('gestion/private/catalog.php',folder+'/gestion/private/catalog.php')
fs.copyFileSync('gestion/private/schema.sql',folder+'/schema.sql')
const php='C:/wamp64/bin/php/php8.5.13/php.exe'
const pass=crypto.randomBytes(18).toString('hex')
const env={...process.env,SIR_FIXTURE:pass}
const setup=spawnSync(php,['-r',`$db=new PDO("sqlite:gestion/private/sirdd.sqlite");$db->exec(file_get_contents("schema.sql"));
$db->prepare("INSERT INTO utilisateurs(Login,Mdp,Administrateur) VALUES(?,?,?)")->execute(["field",password_hash(getenv("SIR_FIXTURE"),PASSWORD_DEFAULT),1]);
$db->prepare("INSERT INTO utilisateurs(Login,Mdp,Administrateur) VALUES(?,?,?)")->execute(["limited",password_hash(getenv("SIR_FIXTURE"),PASSWORD_DEFAULT),0]);`],{env,cwd:folder})
if(setup.status!==0)throw Error('fixture')
fs.writeFileSync(folder+'/router.php',`<?php
if($_SERVER['REQUEST_URI']==='/'||preg_match('~^/assets/[A-Za-z0-9_-]+[.](js|css)$~D',$_SERVER['REQUEST_URI']))return false;
if($_SERVER['REQUEST_URI']==='/gestion/api.php'){require __DIR__.'/gestion/api.php';return;}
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
 let cookie=''
 const web=async(action,payload={},success=true)=>{
  const r=await fetch('http://127.0.0.1:18742/gestion/api.php',{method:'POST',headers:{'X-Sirdd':'1','content-type':'application/json',cookie},body:JSON.stringify({action,payload})})
  cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie
  if(action==='SYNC_FILE')return Buffer.from(await r.arrayBuffer())
  const result=await r.json()
  if(result.success!==success)throw Error(action+' '+result.message)
  return result
 }
 await web('LOGIN_USER',{login:'field',motdepasse:pass})
 await web('TEAM_SAVE',{table:'chauffeurs',matricule:'009',nom:'Test',prenom:'Agent',service:'Essai',fonction:'Chauffeur'})
 await web('SYNC_PUBLISH',{values:{7:['Zone Test']}})
 const catalog=await get('catalog')
 if(!catalog.lists[5][0].includes('009')||catalog.branches[0].posts.length!==2)throw Error('catalog sync')
 await web('SYNC_PUBLISH',{values:{network:[{station:'Centre',feeder:'Feed',posts:['PA','PB']}]}})
 const data=Object.fromEntries([...fs.readFileSync('mobile/test/api_test.dart','utf8').matchAll(/'(\d+x?)': '([^']+)'/g)].map(m=>[m[1],m[2]]))
 Object.assign(data,{5:catalog.lists[5][0],7:'Zone Test',8:'Feed',9:'Centre',10:'PA',11:'PB'})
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
 const result=await web('SYNC_READ')
 if(result.reports.length!==1||result.reports[0].v['9']!=='Centre')throw Error('missing on web')
 const id=list[0].id
 if(!(await web('SYNC_FILE',{id,index:0})).equals(bytes))throw Error('web file')
 const {chromium}=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
 const browser=await chromium.launch({channel:'msedge'})
 try{
  const page=await browser.newPage()
  page.setDefaultTimeout(7000)
  await page.goto('http://127.0.0.1:18742/')
  await page.fill('[name=login]','field')
  await page.fill('[name=motdepasse]',pass)
  const click=name=>page.getByRole('button',{name,exact:true}).first().click()
  await click('Se connecter')
  await click('Interventions')
  await page.getByText(list[0].number,{exact:true}).waitFor()
  await click('Consulter')
  await page.getByRole('button',{name:'test.pdf'}).waitFor()
  await click('Paramétrage')
  await click('Réseau')
  await page.getByText(/Feed/).first().waitFor({state:'attached'})
  console.log('Edge: mobile report visible on dashboard, file, network OK')
 }finally{await browser.close()}
 await web('SYNC_DECIDE',{id,version:1,status:'À corriger',note:'Test'})
 if((await get('interventions'))[0].state!=='À corriger')throw Error('return')
 await web('LOGOUT')
 await web('LOGIN_USER',{login:'limited',motdepasse:pass})
 await web('SYNC_READ',{},false)
 await web('SYNC_PUBLISH',{values:{7:['Zone']}},false)
 await web('SYNC_FILE',{id,index:0},false).then(b=>{if(b.equals(bytes))throw Error('unauthorized')})
 console.log('Web, mobile, references, decisions, permissions OK')
 await fetch(url+'logout',{method:'POST',headers})
 if((await fetch(url+'me',{headers})).status!==401)throw Error('logout')
 console.log('OK login, rights, fields, submit, retry, history, file, logout')
}
run().finally(()=>server.kill())
