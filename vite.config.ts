import { defineConfig } from "vite";
const proxy = {
  "/api/v1/": { target: "http://127.0.0.1:" + (process.env.SIR_PORT || 8080) },
};
export default defineConfig({
  server: { proxy },
  preview: { proxy },
  plugins: [
    {
      name: "offline-shell",
      apply: "build",
      enforce: "post",
      generateBundle(_, bundle) {
        const urls = [
          "/",
          ...Object.keys(bundle)
            .filter((k) => k.startsWith("assets/"))
            .map((k) => "/" + k),
        ];
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: `
 const urls=${JSON.stringify(urls)}
 const name='sir-shell-'+urls.slice(1).join(',')
 self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(urls))))
 self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('sir-shell-')&&k!==name)await caches.delete(k)
 await self.clients.claim()
 })()))
 self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method==='GET'&&u.origin===location.origin&&urls.includes(u.pathname))
 e.respondWith(caches.open(name).then(async c=>(await c.match(u.pathname))||fetch(e.request)))
 })
 `,
        });
      },
    },
  ],
});
