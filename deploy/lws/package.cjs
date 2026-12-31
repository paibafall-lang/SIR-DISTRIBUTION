const fs=require('node:fs');
const root='artifacts/lws';
for(const d of ['www/SIR-API','www/SIR-API/private/api/public'])fs.mkdirSync(root+'/'+d,{recursive:true});
for(const f of ['index.php','.htaccess'])fs.copyFileSync('deploy/lws/'+f,root+'/www/SIR-API/'+f);
for(const f of ['db.php','access.php','validate.php','public/index.php'])fs.copyFileSync('api/'+f,root+'/www/SIR-API/private/api/'+f);
fs.copyFileSync('mobile/fields.json',root+'/www/SIR-API/private/fields.json');
fs.writeFileSync(root+'/base-neuve.sql',['api/schema.sql','api/002_permissions.sql'].map(f=>fs.readFileSync(f,'utf8').replace(/^USE sir;\s*$/gm,'')).join('\n'));

fs.copyFileSync('deploy/lws/private.htaccess',root+'/www/SIR-API/private/.htaccess');

fs.copyFileSync('deploy/lws/mobile.php',root+'/www/SIR-API/private/api/mobile.php');
