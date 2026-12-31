const fs = require("fs");
if (!fs.existsSync("mobile/android/app/src/main/AndroidManifest.xml"))
  throw Error("Générez le projet Android avant cette étape.");
const base = "mobile/android/app/src/";
for (const variant of ["main", "debug"]) {
  const path = base + variant + "/AndroidManifest.xml";
  let s = fs.readFileSync(path, "utf8");
  if (!s.includes("android.permission.INTERNET"))
    s = s.replace(
      "<application",
      '<uses-permission android:name="android.permission.INTERNET"/>\n    <application',
    );
  if (variant === "debug" && !s.includes("networkSecurityConfig"))
    s = s.replace(
      "</manifest>",
      '<application android:networkSecurityConfig="@xml/sir_debug_network" />\n</manifest>',
    );
  fs.writeFileSync(path, s);
}
fs.mkdirSync(base + "debug/res/xml", { recursive: true });
fs.writeFileSync(
  base + "debug/res/xml/sir_debug_network.xml",
  '<network-security-config><domain-config cleartextTrafficPermitted="true"><domain>127.0.0.1</domain></domain-config></network-security-config>',
);
const gradle = "mobile/android/build.gradle.kts";
const content = fs.readFileSync(gradle, "utf8");
if (!content.includes("file-picker-sdk.gradle"))
  fs.writeFileSync(
    gradle,
    'apply(from = "../file-picker-sdk.gradle")\n' + content,
  );
