import { spawn } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import fs from "node:fs";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
const pw = randomBytes(20).toString("hex"),
  ticket = randomBytes(24).toString("hex");
const target = fs.mkdtempSync("artifacts/gestion-test-");
fs.cpSync("artifacts/web-lws", target, { recursive: true });
fs.cpSync("artifacts/gestion", target + "/gestion", { recursive: true });
fs.writeFileSync(
  target + "/gestion/private/config.php",
  `<?php return ['${randomBytes(32).toString("hex")}','${createHash("sha256").update(ticket).digest("hex")}'];`,
);
const php = "C:/wamp64/bin/php/php8.5.13/php.exe";
if (process.env.SIRDD_TEST_STORAGE) {
  fs.writeFileSync(target+"/gestion/private/storage.php","<?php return require getenv('SIRDD_TEST_STORAGE');");
}
const proc = spawn(
  php,
  ["-d", "xdebug.mode=off", "-S", "127.0.0.1:18726", "-t", target],
  { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] },
);
proc.stderr.on("data", (buf) => {
  if (/SIRDD|Fatal|Warning/.test(buf)) console.error(String(buf));
});
let cookie = "",
  calls = 0;
async function call(action, payload = {}, ok = true) {
  const res = await fetch("http://127.0.0.1:18726/gestion/api.php", {
    method: "POST",
    headers: { cookie, "X-Sirdd": "1", "content-type": "application/json" },
    body: JSON.stringify({ action, payload }),
  });
  cookie = res.headers.get("set-cookie")?.split(";")[0] || cookie;
  const r = await res.json();
  assert.equal(r.success, ok, action + " " + r.message);
  calls++;
  return r;
}
try {
  await sleep(500);
  assert.equal(proc.exitCode, null);
  await call("LOAD_SECURITY_DATA", {}, false);
  const creds = { login: "admin_test", motdepasse: pw, nom: "Test" };
  await call("ACTIVATE", { ...creds, ticket: "invalid" }, false);
  await call("ACTIVATE", { ...creds, ticket });
  await call("ACTIVATE", { ...creds, ticket }, false);
  await call("LOGIN_USER", { ...creds, mode: "ldap" }, false);
  await call("LOGIN_USER", creds);
  for(const [table,key] of [["chauffeurs","5"],["vehicules","4"],["agents_intervention","3"]]){
    const record=table==="vehicules"?{immatriculation:"AB-10",marque:"Test",modele:"A"}:{matricule:"0001",prenom:"Test",nom:"Alpha",fonction:"Test"};
    const data={table,...record,service:"Zone"};
    const [item]=(await call("TEAM_SAVE",data)).items;
    await call("TEAM_SAVE",data,false);
    assert.equal((await call("TEAM_OPTIONS")).choices[key].length,1);
    const [changed]=(await call("TEAM_SAVE",{...item,table,service:"Autre"})).items;
    assert.equal(changed.service,"Autre");
    await call("TEAM_DELETE",{...item,table},false);
    assert.equal((await call("TEAM_DELETE",{...changed,table})).items.length,0);
  }
  await call("TEAM_LIST",{table:"utilisateurs"},false);
  const rights = (await call("LOAD_PROFILE")).droits;
  assert.equal(rights.length, 7);
  await call("SAVE_USER", {
    login: "terrain",
    prenomnom: "Test",
    compteActif: true,
    motDePasse: pw,
  });
  await call("ADD_USER_RIGHT", { idUtilisateur: 2, idFonctionnalite: 1 });
  const feature = {idProcedure:1,nomFonctionnalite:"Carte",reference:"CARTE",chemin:"Cartographie"};
  await call("ADD_FUNCTIONALITY", {...feature,chemin:"GestionUtilisateur"}, false);
  await call("ADD_FUNCTIONALITY", feature);
  const groups = (await call("LOAD_PROCEDURES_FUNCTIONALITIES")).procedures;
  const {idFonctionnalite} = groups.flatMap(g=>g.fonctionnalites).find(f=>f.chemin==="Cartographie");
  await call("ADD_USER_RIGHT", {idUtilisateur:2,idFonctionnalite});
  await call("SAVE_TARIF", { designation: "Essai", prix: "250", unite: "U" });
  const part = async () => {
    await call("SAVE_TRANSFORMATEUR_MESURE", { ntctp: "A", type: "TC" });
    await call("SAVE_TRANSFORMATEUR_MESURE", { ntctp: "A", type: "TC" }, false);
    assert.equal(
      (await call("LOAD_TRANSFORMATEURS_MESURES")).transformateurs.length,
      1,
    );
    const f = await call("SAVE_FACTURE_ESSAI", {
      dateFacture: "2026-12-01",
      numeroFacture: "X",
      doit: "Test",
      objet: "Objet",
      prestation: "Essai",
    });
    const idFacture = f.facture.idFacture;
    await call("SEARCH_FACTURE_ESSAI");
    await call("LOAD_TYPE_ESSAI_OPTIONS");
    const r = await call("SAVE_FACTURE_ESSAI_LINE", {
      idFacture,
      idTypeEssai: 1,
      quantite: 3,
      prixUnitaire: 1,
    });
    assert.equal(r.facture.montant, 750);
    const { idBulletin } = await call("SAVE_BULLETIN_COMPLET", {
      idFacture,
      numeroTC: "A",
      essais: [{ pMasse: "2" }],
    });
    assert.ok(idBulletin > 0, "Identifiant de bulletin déjà référencé");
    await call("DELETE_TRANSFORMATEUR_MESURE", { ntctp: "A" }, false);
    await call(
      "SAVE_BULLETIN_COMPLET",
      { idFacture, idBulletin, numeroTC: "A", essais: [{ pMasse: "9" }, null] },
      false,
    );
    await call("LOAD_BULLETINS_INITIAL");
    await call("SEARCH_TC_BULLETIN", { recherche: "A" });
    assert.equal(
      (await call("LOAD_BULLETIN_FORM", { idFacture, idBulletin })).essais[0]
        .pMasse,
      "2",
    );
    await call("DELETE_FACTURE_ESSAI", { idFacture }, false);
    await call("DELETE_BULLETIN_COMPLET", { idBulletin });

    await call("DELETE_FACTURE_ESSAI_LINE", { idLigne: r.lignes[0].idLigne });
    await call("DELETE_FACTURE_ESSAI", { idFacture });
    await call("DELETE_TRANSFORMATEUR_MESURE", { ntctp: "A" });
    await call("CONFIGURER", {
      page: "SMS",
      serveur: "https://example.org",
      identifiant: "Test",
      expediteur: "Test",
      secret: pw,
    });
    assert.equal(
      (await call("CANAL", { page: "SMS" })).config.secret,
      undefined,
    );
    await call("ADD_PROCEDURE", { procedure: "Deuxieme" });
    await call(
      "ADD_FUNCTIONALITY",
      { idProcedure: 999, chemin: "facturation", nomFonctionnalite: "Refus" },
      false,
    );
  };
  await part();
  await call("LOGOUT");
  await call("LOGIN_USER", { login: "terrain", motdepasse: pw });
  await call("TEAM_LIST",{table:"chauffeurs"},false);
  await call("TEAM_SAVE",{table:"vehicules"},false);
  await call("LOAD_SECURITY_DATA", {}, false);
  assert.equal((await call("OPEN_FUNCTIONALITY",{idFonctionnalite})).page,"Cartographie");
  await call("OPEN_FUNCTIONALITY",{idFonctionnalite:2000000000},false);
  await call("LOAD_TRANSFORMATEURS_MESURES");
  await call("SEARCH_FACTURE_ESSAI", {}, false);
  await call("CONFIGURER", { page: "SMS" }, false);
  await call("LOGOUT");
  console.log("API", calls);
  await browser();
} finally {
  proc.kill();
}
async function browser() {
  const { chromium } = await import(
    "file:///" +
      process.env.USERPROFILE.replaceAll("\\", "/") +
      "/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs"
  );
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const context = await b.newContext();
    const p = await context.newPage();
    p.setDefaultTimeout(4500);
    p.on("pageerror", (e) =>
      console.log("page error", e.message.slice(0, 100)),
    );

    const root = "http://127.0.0.1:18726/";
    await p.goto(root + "gestion/");
    await p.waitForURL(root);
    const button = (name) =>
      p.getByRole("button", { name, exact: true }).first();
    async function login(user) {
      await p.fill("[name=login]", user);
      await p.fill("[name=motdepasse]", pw);
      await button("Se connecter").click();
      await p.getByRole("heading", { name: "Tableau de bord" }).waitFor();
    }
    assert.equal(await p.locator("a.sirDownload").count(),0);
    await login("admin_test");
    const apkLink = p.locator("aside a.sirDownload");
    await apkLink.waitFor();
    const version = fs.readFileSync("mobile/pubspec.yaml","utf8").match(/^version: ([0-9.]+)\+/m)[1];
    assert.ok((await apkLink.innerText()).includes(version));
    assert.ok((await apkLink.getAttribute("href")).includes("SIR-Distribution-"+version+".apk"));
    await button("Équipes et véhicules").click();
    await button("Ajouter un chauffeur").click();
    for(const [k,v] of Object.entries({Matricule:"0008","Prénom":"Test",Nom:"Conducteur",Fonction:"Chauffeur",Service:"Réseau"}))await p.locator("dialog").getByLabel(k,{exact:true}).fill(v);
    await button("Enregistrer").click();
    await p.setViewportSize({width:390,height:844});
    await button("Modifier").click();
    await p.locator("dialog").getByLabel("Service").fill("Distribution");
    await button("Enregistrer").click();
    await p.locator(".teams tbody").getByText("Distribution",{exact:true}).waitFor();
    await p.setViewportSize({width:1280,height:800});
    await button("Accueil").click();
    await button("Nouvelle intervention").click();
    await button("Suivant").click();
    await p.locator('select[id="5"] option').filter({hasText:"0008"}).waitFor({state:"attached"});
    await button("Équipes et véhicules").click();
    p.once("dialog",d=>d.accept());
    await button("Supprimer").click();
    await p.getByText("Fiche supprimée.").waitFor();
    await button("Véhicules").click();
    await button("Ajouter un véhicule").waitFor();
    await p.reload();
    await button("Administration").click();
    await button("Ajouter une procédure").click();
    const frame=p.frameLocator("iframe");
    await frame.locator("#newProcedureName").fill("Exploitation test");
    await frame.locator("#newProcedureRef").fill("EXP");
    await frame.locator('[data-action="save-procedure"]').click();
    await frame.getByText("Exploitation test · Active").waitFor();
    await frame.locator('[data-action="open-functionality"]').click();
    await frame.locator("#newFunctionProcedure").waitFor();
    await frame.locator("#newFunctionProcedure").evaluate(el=>{if(el.selectedOptions[0].textContent!=="Exploitation test")throw Error("Procédure incorrecte")});
    await frame.locator("#newFunctionName").fill("Parc test");
    await frame.locator("#newFunctionRef").fill("PARC");
    await frame.locator("#newFunctionPath").selectOption("Equipes");
    await frame.locator('[data-action="save-functionality"]').click();
    await frame.getByText("Parc test · PARC · Equipes").waitFor();
    await button("Administration").click();
    await button("Attribuer des droits").click();
    await frame.locator('[data-action="select-user"][data-id="2"]').click();
    await frame.locator('[data-action="open-right"]').click();
    await frame.getByText("Parc test",{exact:true}).click();
    await frame.locator("#btnAddRights").click();
    await frame.locator(".right-line").filter({hasText:"Parc test"}).waitFor();
    await button("Administration").click();
    await button("Ajouter une fonctionnalité").click();
    await frame.locator("#newFunctionProcedure").waitFor();
    await button("Administration").click();
    await button("Utilisateurs et droits").click();
    await p.frameLocator("iframe").locator("#usersCount [data-action=new-user]").waitFor();
    for (const name of [
      "Transformateurs de mesure",
      "Facturation des essais",
      "Bulletins d’essai",
    ]) {
      await button(name).click();
      await p.locator('iframe[title="' + name + '"]').waitFor();
      await p.frameLocator("iframe").locator("body").waitFor();
    }
    await button("Administration").click();
    await button("Tarifs des essais").click();
    await p.locator("[name=designation]").first().waitFor();
    await p.setViewportSize({width:1280,height:800});
    await button("Accueil").click();
    await button("Nouvelle intervention").click();
    await p.locator("form").first().waitFor();
    const tab = await p.context().newPage();
    await tab.goto(root);
    await tab.getByText("Tableau de bord", { exact: true }).first().waitFor();
    await button("Déconnexion").click();
    await p.locator("[name=login]").waitFor();
    await tab.locator("[name=login]").waitFor();
    await login("terrain");
    for (const label of ["Interventions","Nouvelle intervention","Paramétrage","Rapports","À valider","Synchronisation"]) assert.equal(await button(label).count(),0);
    await button("Équipes et véhicules").click();
    await button("Cartographie").click();
    await p.getByRole("heading",{name:"Cartographie"}).waitFor();
    assert.equal(await button("Administration").count(), 0);
    assert.equal(await button("Facturation des essais").count(), 0);
    await call("LOGIN_USER",{login:"admin_test",motdepasse:pw});
    const assigned=(await call("LOAD_USER_RIGHTS",{idUtilisateur:2})).droits;
    const grant=assigned.find(d=>d.nomfonctionnalite==="Carte");
    await call("DELETE_USER_RIGHT",{idUtilisateur:2,idDroitAccess:grant.idDroitAccess});
    await call("LOGOUT");
    await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await p.locator("[name=login]").waitFor();
    await login("terrain");
    assert.equal(await button("Cartographie").count(),0);
    await button("Transformateurs de mesure").click();
    await p.locator("iframe").waitFor();
    await button("Déconnexion").click();
    await p.locator("[name=login]").waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      390,
    );
    console.log("Unified session, two profiles, two tabs, mobile OK");
  } finally {
    await b.close();
  }
}
