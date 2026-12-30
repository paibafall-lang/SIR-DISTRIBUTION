
 const urls=["/SIR-DISTRIBUTION/","/SIR-DISTRIBUTION/assets/index-BgzvpTfA.css","/SIR-DISTRIBUTION/assets/index-bhLq_0Zn.js"]
 const prefix="sir-shell:"+urls[0]+":"; const name=prefix+urls.slice(1).join(',')
 self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(urls))))
 self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==name)await caches.delete(k)
 await self.clients.claim()
 })()))
 self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method==='GET'&&u.origin===location.origin&&urls.includes(u.pathname))
 e.respondWith(caches.open(name).then(async c=>(await c.match(u.pathname))||fetch(e.request)))
 })
 