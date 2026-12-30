import { defineConfig } from "vite";
const proxy = {
  "/api/v1/": { target: "http://127.0.0.1:" + (process.env.SIR_PORT || 8080) },
};
export default defineConfig(({ mode }) => {
  const base = mode === "demo" ? "/SIR-DISTRIBUTION/" : "/";
  return {
    base,
    server: { proxy },
    preview: { proxy },
    plugins: [
      {
        name: "offline-shell",
        apply: "build",
        enforce: "post",
        generateBundle(_, bundle) {
          const urls = [
            base,
            ...Object.keys(bundle)
              .filter((k) => k.startsWith("assets/"))
              .map((k) => base + k),
          ];
          this.emitFile({
            type: "asset",
            fileName: "sw.js",
            source: `
 const urls=${JSON.stringify(urls)}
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
 `,
          });
        },
      },
    ],
  };
});
