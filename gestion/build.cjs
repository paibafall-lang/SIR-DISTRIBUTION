const fs = require("fs");
const dst = "artifacts/gestion";
fs.mkdirSync(dst, { recursive: true });
for (const p of [
  "pages",
  "index.html",
  "bridge.js",
  "module.css",
  "print.js",
  "senelec.png",
  ".htaccess",
  "api.php",
])
  fs.cpSync("gestion/" + p, dst + "/" + p, { recursive: true });
fs.mkdirSync(dst + "/private", { recursive: true });
for (const f of [
  ".htaccess",
  "service.php",
  "catalog.php",
  "sync.php",
  "equipes.php",
  "equipes.sql",
  "schema.sql",
  "admin.php",
  "factures.php",
  "bulletins.php",
  "transformateurs.php",
])
  fs.copyFileSync("gestion/private/" + f, dst + "/private/" + f);
require("esbuild").buildSync({
  entryPoints: ["gestion/app.jsx"],
  bundle: true,
  minify: true,
  outfile: dst + "/gestion.js",
  define: { "process.env.NODE_ENV": '"production"' },
});
