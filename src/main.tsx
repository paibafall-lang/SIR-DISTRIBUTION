/// <reference types="vite/client" />
import { useMobileSync } from "./MobileSync";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { get, set } from "idb-keyval";
import {
  House,
  Wrench,
  MapPin,
  Layers,
  Users,
  ChartColumn,
  Settings,
  Plus,
  LogOut,
  UserRound,
  Bell,
  ChevronDown,
  ClipboardCheck,
  Zap,
  CircleCheck,
  Eye,
  List,
  Calendar,
  Tag,
  RefreshCw,
  File,
  WifiOff,
  Wifi,
  Menu,
} from "lucide-react";

import SettingsPage, { loadLists } from "./SettingsPage";
import Teams, { ApkLink } from "./Teams";
import { Session, request, type Workspace, type Right } from "./Session";
import { Settings as Channels, Tarifs } from "../gestion/settings";
declare global {
  interface Window {
    senedis?: (action: string, payload?: unknown) => Promise<any>;
  }
}
import Form, { fresh, Summary, type Report } from "./Form";
import Charts from "./Charts";
import "./style.css";
import { MapView, exportCsv } from "./Reports";
const nav = [
  "Accueil",
  "Interventions",
  "Cartographie",
  "Paramétrage",
  "Équipes et véhicules",
  "Rapports",
  "Administration",
  "Synchronisation",
  "Profil",
  "Brouillons",
  "À valider",
  "Nouvelle intervention",
  "Fiche d’intervention",
  "Connexion",
];
const icons = [
  House,
  Wrench,
  MapPin,
  Layers,
  Users,
  ChartColumn,
  Settings,
  RefreshCw,
  UserRound,
];
const month = new Date().toISOString().slice(0, 7);
function App({ initial, account, storageKey, logout }: Workspace) {
  const moduleFrame = React.useRef<HTMLIFrameElement>(null);
  const [createAction, setCreateAction] = useState<HTMLButtonElement | null>(null);
  const key = storageKey + ":references";
  const [rights, setRights] = useState(account.droits);
  const [adminTab, setAdminTab] = useState("");
  const [active, open] = useState<Right | null>(null);
  React.useLayoutEffect(() => {
    const frame = moduleFrame.current;
    setCreateAction(null);
    if (!frame) return;
    let watcher: MutationObserver | undefined;
    function connect() {
      watcher?.disconnect();
      const button = frame?.contentDocument?.querySelector<HTMLButtonElement>("#BTN_NOUVEAU, #BTN_NOUVELLE_FACTURE");
      if (!button) return;
      const sync = () => setCreateAction(button.hidden || button.disabled ? null : button);
      watcher = new MutationObserver(sync);
      watcher.observe(button, { attributes: true, attributeFilter: ["hidden", "disabled"] });
      sync();
    }
    frame.addEventListener("load", connect);
    connect();
    return () => { watcher?.disconnect(); frame.removeEventListener("load", connect); };
  }, [active]);
  const [notice, notify] = useState("");
  const native = ["", "Interventions", "Cartographie", "Parametrage", "Equipes", "Rapports"];
  const has = (name: string) => Number(account.admin) === 1 || rights.some(r => r.chemin === name);
  const interventions = has("Interventions");
  const validate = interventions && has("Validation");
  const reset = interventions && has("Reinitialisation");
  const modules = rights.filter(r => ["Transformateur","facturation","bulletinessaie"].includes(r.chemin));
  const admin = rights.filter(r => r.idFonctionnalite >= 2000000000 && Number(account.admin) === 1);
  function allowed(n: number) {
    if (n >= 1 && n <= 5) return has(native[n]);
    if (n === 6) return admin.length > 0;
    if (n === 10) return validate;
    if (n === 12) return interventions || has("Cartographie") || has("Rapports");
    if ([7,9,11].includes(n)) return interventions;
    return [0,8,14].includes(n);
  }
  React.useLayoutEffect(() => {
    window.senedis = async (action, payload) => {
      try {
        if (action === "LOGOUT") {
          await logout();
          return { success: true, action };
        }
        const r = await request(action, payload);
        if (r.page === "connexion") {
          location.reload();
          return r;
        }
        if (r.page === "PROFIL") {
          go(8);
          return r;
        }
        if (r.page) {
          const target = rights.find((x) => x.chemin === r.page);
          if (target && native.includes(target.chemin)) go(native.indexOf(target.chemin));
          else if (target && [...modules,...admin].includes(target)) {
            go(14);
            open(target);
          }
        }
        if (
          action === "ADD_USER_RIGHT" ||
          action === "DELETE_USER_RIGHT" ||
          action === "SAVE_USER"
        ) {
          const profile = await request("LOAD_PROFILE");
          if (profile.success) setRights(profile.droits);
        }
        return r;
      } catch {
        return { action, success: false, message: "Serveur indisponible." };
      }
    };
    return () => {
      delete window.senedis;
    };
  }, [rights, logout]);
  async function launch(r: Right, tab = "") {
    setAdminTab(tab);
    const result = await window.senedis!("OPEN_FUNCTIONALITY", {
      idFonctionnalite: r.idFonctionnalite,
    });
    if (!result.success) notify(result.message || "Accès refusé.");
  }
  const shortcuts = (items: Right[]) =>
    items.map((r) => (
      <button
        key={r.idFonctionnalite}
        className={
          active?.idFonctionnalite === r.idFonctionnalite ? "active" : ""
        }
        onClick={() => launch(r)}
      >
        <Layers size={19} />
        {r.titre}
      </button>
    ));
  const [lists, setLists] = useState(() => loadLists(key));
  const [localRows, update] = useState(initial),
    [page, p] = useState(0),
    [id, pick] = useState(""),
    [filters, filter] = useState(["Ce mois", "", "", "", ""]),
    [offset, skip] = useState(0),
    [menu, toggle] = useState(false),
    [failure, fail] = useState(false),
    [online, network] = useState(navigator.onLine);
  React.useEffect(() => {
    const fn = () => network(navigator.onLine);
    window.addEventListener("online", fn);
    window.addEventListener("offline", fn);
    return () => {
      window.removeEventListener("online", fn);
      window.removeEventListener("offline", fn);
    };
  }, []);
  const mobile=useMobileSync(interventions||has("Parametrage"),page);
  const rows=[...mobile.reports,...localRows];
  const [teamOptions, setTeamOptions] = useState<Record<string,string[]>>({});
  React.useEffect(()=>{
    if(page!==11)return;
    let cancelled=false;
    request("TEAM_OPTIONS").then(r=>{
      if(cancelled)return;
      if(!r.success)throw Error();
      const result:Record<string,string[]>={};
      for(const key of ["3","4","5"]){
        const list:string[]=r.choices[key];
        if(list.length)result[key]=key==="3"?list:[...list,"Autre"];
      }
      setTeamOptions(result);
    }).catch(()=>{if(!cancelled)notify("Équipes indisponibles. Vérifiez votre connexion.")});
    return ()=>{cancelled=true};
  },[page]);
  const choices = (id: string) =>
    Array.from(
      new Set([...(mobile.lists[id]??lists[id]), ...rows.map((x) => x.v[id]).filter(Boolean)]),
    );
  const r = rows.find((x) => x.id === id)!;
  function save(item: Report) {
    const next = localRows.some((x) => x.id === item.id)
      ? localRows.map((x) => (x.id === item.id ? item : x))
      : [item, ...localRows];
    update(next);
    set(storageKey, next)
      .then(() => fail(false))
      .catch(() => fail(true));
  }
  function go(n: number) {
    if (!allowed(n)) return;
    open(null);
    notify("");
    p(n);
    toggle(false);
    skip(0);
    filter([n === 0 ? "Ce mois" : "Toutes les périodes", "", "", "", ""]);
    window.scrollTo(0, 0);
  }
  function create() {
    if (!interventions) return;
    const x = fresh();
    save(x);
    pick(x.id);
    go(11);
  }
  const pending = (x: Report) =>
    ["Transmise", "En validation"].includes(x.status);
  const [period, zone, nature, query, status] = filters;
  const filtered = rows.filter(
    (x) =>
      (page === 7
        ? x.status === "En attente"
        : page === 9
          ? x.status === "Brouillon"
          : page === 10
            ? pending(x)
            : !["En attente", "Brouillon"].includes(x.status)) &&
      (period === "Toutes les périodes" ||
        (period === "Ce mois"
          ? x.v[1].startsWith(month)
          : x.v[1] === new Date().toISOString().slice(0, 10))) &&
      (!zone || x.v[7] === zone) &&
      (!nature || x.v[6] === nature) &&
      (!status || status === x.status) &&
      [x.id, ...Object.values(x.v)]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const home = page === 0;
  const add = interventions && (
    <button className="primary" onClick={create}>
      <Plus />
      Nouvelle intervention
    </button>
  );
  function change(i: number, v: string) {
    skip(0);
    filter(filters.map((x, j) => (j === i ? v : x)));
  }
  function link(n: number) {
    if (!allowed(n)) return null;
    const Icon = icons[n];
    return (
      <button
        key={n}
        className={page === n ? "active" : ""}
        onClick={() => go(n)}
      >
        <Icon />
        {nav[n]}
      </button>
    );
  }
  
 const [resetting,setResetting]=useState(false);
 const resetKey=storageKey+":reset";
 React.useEffect(()=>{
 const sync=(e:StorageEvent)=>{if(e.key===resetKey)location.reload()};
 window.addEventListener("storage",sync);
 return ()=>window.removeEventListener("storage",sync);
 },[resetKey]);
 async function resetInterventions(){
 if(!reset||!localRows.length||resetting)return;
 if(!window.confirm("Supprimer définitivement toutes vos interventions sur ce navigateur ("+localRows.length+"), y compris les brouillons, les dossiers en attente et leurs pièces jointes ? Les filtres ne limitent pas la suppression. Les autres comptes, les transformateurs et les référentiels seront conservés."))return;
 setResetting(true);
 try{
 await set(storageKey,[]);
 update([]);pick("");fail(false);go(1);
 notify("Interventions réinitialisées pour ce compte sur cet appareil.");
 try{localStorage.setItem(resetKey,String(Date.now()))}catch{}
 }catch{fail(true)}finally{setResetting(false)}
 }
 function removeDraft() {
    if (!confirm("Supprimer définitivement ce brouillon local et ses pièces ?"))
      return;
    const next = localRows.filter((x) => x.id !== id);
    set(storageKey, next)
      .then(() => {
        update(next);
        go(9);
      })
      .catch(() => fail(true));
  }
  async function decide(status: string) {
    if (!validate) return;
    const note = prompt(
      status === "Validée"
        ? "Commentaire de validation"
        : "Motif du retour obligatoire",
    );
    if (note === null || (status !== "Validée" && !note.trim())) return;
    if(r.serverId){
      try{
        const res=await request("SYNC_DECIDE",{id:r.serverId,version:r.version,status,note});
        if(!res.success){notify(res.message);return;}
        await mobile.refresh();go(1);notify("Décision enregistrée sur le serveur.");
      }catch{notify("Décision non confirmée. Actualisez les interventions.")}
      return;
    }
    save({
      ...r,
      status,
      log: [
        ...r.log,
        new Date().toLocaleString("fr") +
          " · Responsable technique · " +
          status +
          " · " +
          note,
      ],
    });
  }
  return (
    <>
      <aside className={menu ? "open" : ""}>
        <strong>SIR Distribution</strong>
        <span>Senelec</span>
        {icons.slice(0, 6).map((_, i) => link(i))}
        {modules.length > 0 && (
          <div className="groupLabel">Essais et mesures</div>
        )}
        {shortcuts(modules)}
        {admin.length > 0 && link(6)}
        <ApkLink />
        <button className="exit" onClick={logout}>
          <LogOut />
          Déconnexion
        </button>
      </aside>
      <header>
        <button
          className="mobile"
          onClick={() => toggle(!menu)}
          aria-label="Menu"
        >
          <Menu /> SIR Distribution
        </button>
        <small className="desktop">{mobile.enabled?"Interventions web et mobile":"Interventions locales"}</small>
        {validate && <button aria-label="À valider" onClick={() => go(10)}>
          <Bell />
          <i />
        </button>}
        <button className="profile" onClick={() => go(8)}>
          <UserRound /> {account?.nom || "Mon compte"} <ChevronDown />
        </button>
      </header>
      <main onClick={() => toggle(false)}>
        {failure && (
          <p role="alert">
            Échec de sauvegarde locale. Gardez cette page ouverte.
          </p>
        )}
        {notice && <p role="alert">{notice}</p>}
        {mobile.state.startsWith("Actualisation impossible")&&<p role="alert">{mobile.state}</p>}
        <div className="heading">
          <div>
            <h1>{active?.titre ?? (home ? "Tableau de bord" : nav[page])}</h1>
            {home && interventions && <p>Suivi des interventions réseau</p>}
          </div>
          {active && createAction && (
            <button className="primary" onClick={() => createAction.click()}>
              <Plus /> {createAction.textContent?.replace(/^\s*\+\s*/, "").trim()}
            </button>
          )}
          {page < 2 && <div className={home ? "desktop" : ""}>{add}</div>}
        </div>
        {home && !interventions && <section><h2>Mes accès</h2><div className="accessGrid">{[2,3,4,5,6].map(link)}{shortcuts(modules)}</div>{!modules.length && ![2,3,4,5,6].some(allowed) && <p>Aucun module attribué. Contactez votre administrateur.</p>}</section>}
        {home && interventions && (
          <div className="mobile landing">
            <h1>Bonjour, {account.nom}</h1>
            <p>
              {online ? <Wifi /> : <WifiOff />}
              {online ? "En ligne" : "Hors connexion"}
            </p>
            {add}
            <div className="cards">
              {["Brouillon", "En attente"].map((s, i) => (
                <button key={s} onClick={() => go(i ? 7 : 9)}>
                  {i ? <RefreshCw /> : <File />}
                  {i ? "À synchroniser" : "Brouillons"}
                  <b>{rows.filter((x) => x.status === s).length}</b>
                </button>
              ))}
            </div>
          </div>
        )}
        {(!home || interventions) && [0, 1, 2, 5, 10].includes(page) && (
          <div className={home ? "filters" : "filters listFilters"}>
            {[
              ["Ce mois", "Aujourd’hui", "Toutes les périodes"],
              ["Toutes les zones", ...choices("7")],
              ["Toutes les natures", ...choices("6")],
            ].map((opts, i) => {
              const Icon = [Calendar, Layers, Tag][i];
              return (
                <label key={i}>
                  <Icon />
                  <select
                    aria-label={opts[0]}
                    value={filters[i]}
                    onChange={(e) => change(i, e.target.value)}
                  >
                    {opts.map((x, j) => (
                      <option key={x} value={i && !j ? "" : x}>
                        {x}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>
        )}
        {home && interventions && (
          <div className="desktop">
            <div className="cards">
              {[
                "Interventions",
                "À valider",
                "Défauts localisés",
                "Essais concluants",
              ].map((s, i) => {
                const Icon = [Wrench, ClipboardCheck, Zap, CircleCheck][i];
                return (
                  <article key={s}>
                    <Icon />
                    <div>
                      {s}
                      <b>
                        {
                          filtered.filter(
                            (x) =>
                              !i || (i === 1 ? pending(x) : x.result === s),
                          ).length
                        }
                      </b>
                    </div>
                  </article>
                );
              })}
            </div>
            <Charts zones={choices("7")} rows={filtered} />
          </div>
        )}
        {page === 7 && (
          <section>
            <h2>Synchronisation mobile</h2>
            <p>{mobile.enabled?mobile.reports.length+" intervention(s) mobile(s) sur le serveur.":"Service mobile disponible sur LWS."} {mobile.state}</p>
            <button onClick={mobile.refresh}>Actualiser les interventions</button>
            <p>Les fiches en attente dans ce navigateur restent locales.</p>
          </section>
        )}
        {page === 1 && (
          <div className="row">
            {validate && <button onClick={() => go(10)}>À valider</button>}
            <button onClick={() => go(9)}>Brouillons</button>
            <button onClick={mobile.refresh} title={mobile.state}><RefreshCw/>Actualiser</button>
            {link(7)}{reset && <button className="clearReports" disabled={resetting||!localRows.length} onClick={resetInterventions}>Réinitialiser les interventions</button>}
          </div>
        )}
        {page === 5 && (
          <div className="row">
            <button onClick={() => window.print()}>Imprimer / PDF</button>
            <button
              disabled={!filtered.length}
              onClick={() => exportCsv(filtered)}
            >
              Exporter CSV ({filtered.length})
            </button>
          </div>
        )}
        {(!home || interventions) && [0, 1, 5, 7, 9, 10].includes(page) && (
          <section className="table">
            <h2>
              <List />
              {home
                ? "Dernières interventions"
                : filtered.length + " intervention(s)"}
            </h2>
            {!home && (
              <div className="row">
                <input
                  type="search"
                  placeholder="Numéro, agent, feeder, poste…"
                  value={query}
                  onChange={(e) => change(3, e.target.value)}
                />
                {page === 1 && (
                  <select
                    aria-label="Statut"
                    value={status}
                    onChange={(e) => change(4, e.target.value)}
                  >
                    <option value="">Tous les statuts</option>
                    {["Transmise", "Validée", "À corriger"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                )}
              </div>
            )}
            {!filtered.length ? (
              "Aucune intervention"
            ) : (
              <table>
                <thead>
                  <tr>
                    {[
                      "N° intervention",
                      "Date",
                      "Zone",
                      "Nature",
                      "Statut",
                      "Action",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(offset, offset + (home ? 4 : 10)).map((x) => (
                    <tr key={x.id}>
                      <td>
                        {x.id.startsWith("IR-")
                          ? x.id
                          : "Local · " + x.id.slice(0, 6)}
                      </td>
                      <td>
                        {new Date(x.v[1] + "T12:00").toLocaleDateString("fr", {
                          dateStyle: "medium",
                        })}{" "}
                        {x.v[2]}
                      </td>
                      <td>{x.v[7]}</td>
                      <td>{x.v[6]}</td>
                      <td>
                        <span data-status={x.status}>{x.status}</span>
                      </td>
                      <td>
                        <button
                          onClick={() => {
                            pick(x.id);
                            go(interventions && x.status === "Brouillon" ? 11 : 12);
                          }}
                        >
                          <Eye />
                          {x.status === "Brouillon" ? "Reprendre" : "Consulter"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!home && filtered.length > 10 && (
              <div className="row">
                <button disabled={!offset} onClick={() => skip(offset - 10)}>
                  Précédent
                </button>
                {1 + offset / 10} / {Math.ceil(filtered.length / 10)}
                <button
                  disabled={offset + 10 >= filtered.length}
                  onClick={() => skip(offset + 10)}
                >
                  Suivant
                </button>
              </div>
            )}
          </section>
        )}
        {page === 11 && (
          <button onClick={removeDraft}>Supprimer le brouillon</button>
        )}
        {page === 11 && (
          <Form
            branches={mobile.branches}
            lists={{...lists,...mobile.lists,...teamOptions}}
            r={r}
            save={save}
            close={(queue) => go(queue ? 7 : 9)}
          />
        )}
        {page === 12 && r && (
          <section>
            <h2>
              {r.id} · {r.status}
            </h2>
            <Summary r={r} />
            {r.log.map((x) => (
              <p key={x}>{x}</p>
            ))}
            <div className="row">
              <button onClick={() => window.print()}>Imprimer</button>
              {validate && pending(r) && (
                <>
                  <button onClick={() => decide("À corriger")}>
                    Retourner pour correction
                  </button>
                  <button className="primary" onClick={() => decide("Validée")}>
                    Valider
                  </button>
                </>
              )}
            </div>
          </section>
        )}
        {page === 3 && (
          <SettingsPage shared={mobile.enabled} sharedLists={mobile.lists} sharedNetwork={mobile.branches} refresh={mobile.refresh} lists={lists} storage={key} onSave={setLists} />
        )}
        {page === 4 && <Teams />}
        {page === 2 && (
          <MapView
            rows={filtered}
            open={(key) => {
              pick(key);
              go(12);
            }}
          />
        )}
        {page === 6 && admin.length > 0 && (
          <section>
            <h2>Comptes et configuration</h2>
            <div className="accessGrid">{shortcuts(admin)}</div>
            {admin.filter(r => r.chemin === "GestionUtilisateur").map(r => (
              <div key={r.chemin}>
                <h2>Paramétrer les droits</h2>
                <p>Créez une procédure, rattachez-lui une page puis attribuez cette fonctionnalité aux utilisateurs.</p>
                <div className="accessGrid">
                  <button onClick={() => launch(r,"procedure")}>Ajouter une procédure</button>
                  <button onClick={() => launch(r,"functionality")}>Ajouter une fonctionnalité</button>
                  <button onClick={() => launch(r,"rights")}>Attribuer des droits</button>
                </div>
              </div>
            ))}
            <h2>Journal des décisions locales</h2>
            {rows.flatMap((x) =>
              x.log.map((l) => (
                <p key={x.id + l}>
                  {x.id} · {l}
                </p>
              )),
            )}
          </section>
        )}
        {page === 8 && (
          <section>
            <h2>{account.nom}</h2>
            <p>{account.login}</p>
            <ApkLink />
            <h3>Mes accès</h3>
            <div className="accessGrid">{[1,2,3,4,5].map(link)}{shortcuts([...modules,...admin])}</div>
            <button onClick={logout}>
              <LogOut />
              Déconnexion
            </button>
          </section>
        )}
        {active &&
          (active.chemin === "Tarifs" ? (
            <Tarifs />
          ) : ["SMTP", "SMS"].includes(active.chemin) ? (
            <Channels
              key={active.chemin}
              page={active.chemin}
              go={() => go(6)}
            />
          ) : (
            <iframe
              key={active.chemin}
              ref={moduleFrame}
              className="sirModule"
              title={active.titre}
              src={
                import.meta.env.BASE_URL +
                "gestion/pages/" +
                active.chemin +
                ".html" + (active.chemin === "GestionUtilisateur" && adminTab ? "#" + adminTab : "")
              }
            />
          ))}
      </main>
      <footer>{[0, 1, 7, 8].map(link)}</footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <Session Dashboard={App} />,
);
