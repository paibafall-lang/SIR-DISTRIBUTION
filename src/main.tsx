/// <reference types="vite/client" />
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
import fields from "../mobile/fields.json";
import Connected from "./Connected";
import Form, { fresh, Summary, type Report } from "./Form";
import Charts from "./Charts";
import "./style.css";
import { MapView, exportCsv } from "./Reports";
const demoOnly = import.meta.env.MODE === "demo";
const storageKey = demoOnly ? "sir-distribution-demo-v1" : "sir-v1";
const nav = [
  "Accueil",
  "Interventions",
  "Cartographie",
  "Référentiels",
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
const zones = fields[6].options,
  natures = fields[5].options;
const month = new Date().toISOString().slice(0, 7);
const days = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate();
const demo: Report[] = Array.from({ length: 128 }, (_, i) => {
  const z =
    [0, 4, 1, 3][i] ??
    [31, 54, 74, 91, 107, 128].findIndex((end) => ((i - 4) * 37) % 124 < end);
  const bucket = [22, 53, 77, 93, 111, 122, 128].findIndex((end) => i < end);
  const day = Math.floor(((7 - bucket) * days) / 7);
  return {
    id: "IR-" + month.slice(0, 4) + "-" + String(128 - i).padStart(6, "0"),
    step: 6,
    files: [],
    log: [],
    status: i === 2 ? "À corriger" : i % 7 === 1 ? "Transmise" : "Validée",
    result: i < 46 ? "Défauts localisés" : i < 109 ? "Essais concluants" : "",
    v: {
      1: month + "-" + String(day).padStart(2, "0"),
      2: ["10:24", "08:47", "16:03", "09:31"][i % 4],
      3: "Agent " + "ABC"[i % 3],
      4: fields[3].options[i % 9],
      6: natures[i % 5],
      7: zones[z],
      ...(i < 46
        ? {
            20: "Autre",
            "20x":
              (14.68 + ((i * 17) % 47) * 0.002).toFixed(4) +
              ", " +
              (-17.48 + ((i * 13) % 47) * 0.004).toFixed(4),
          }
        : {}),
      8: "F0" + (1 + (i % 3)),
    },
  };
});
function App({ initial }: { initial: Report[] }) {
  const [rows, update] = useState(initial),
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
  const r = rows.find((x) => x.id === id)!;
  function save(item: Report) {
    const next = rows.some((x) => x.id === item.id)
      ? rows.map((x) => (x.id === item.id ? item : x))
      : [item, ...rows];
    update(next);
    set(storageKey, next)
      .then(() => fail(false))
      .catch(() => fail(true));
  }
  function go(n: number) {
    p(n);
    toggle(false);
    skip(0);
    filter([n === 0 ? "Ce mois" : "Toutes les périodes", "", "", "", ""]);
    window.scrollTo(0, 0);
  }
  function create() {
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
  const add = (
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
  function removeDraft() {
    if (!confirm("Supprimer définitivement ce brouillon local et ses pièces ?"))
      return;
    const next = rows.filter((x) => x.id !== id);
    set(storageKey, next)
      .then(() => {
        update(next);
        go(9);
      })
      .catch(() => fail(true));
  }
  function decide(status: string) {
    const note = prompt(
      status === "Validée"
        ? "Commentaire de validation administrative (simulation)"
        : "Motif du retour obligatoire",
    );
    if (note === null || (status !== "Validée" && !note.trim())) return;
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
  if (page === 13)
    return (
      <section className="login">
        <h1>SIR Distribution</h1>
        <p>
          Session de démonstration fermée. Les données restent sur cet appareil.
        </p>
        <button className="primary" onClick={() => go(0)}>
          Ouvrir la démonstration
        </button>
      </section>
    );
  return (
    <>
      <aside className={menu ? "open" : ""}>
        <strong>SIR Distribution</strong>
        <span>Senelec</span>
        {icons.slice(0, 7).map((_, i) => link(i))}
        <button className="exit" onClick={() => go(13)}>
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
        <small className="desktop">Démo locale</small>
        {demoOnly ? (
          <small>Données fictives uniquement</small>
        ) : (
          <a href="#api">Connexion API</a>
        )}
        <button aria-label="À valider" onClick={() => go(10)}>
          <Bell />
          <i />
        </button>
        <button className="profile" onClick={() => go(8)}>
          <UserRound /> Responsable technique <ChevronDown />
        </button>
      </header>
      <main onClick={() => toggle(false)}>
        {failure && (
          <p role="alert">
            Échec de sauvegarde locale. Gardez cette page ouverte.
          </p>
        )}
        <div className="heading">
          <div>
            <h1>{home ? "Tableau de bord" : nav[page]}</h1>
            {home && <p>Suivi des interventions réseau</p>}
          </div>
          {page < 2 && <div className={home ? "desktop" : ""}>{add}</div>}
        </div>
        {home && (
          <div className="mobile landing">
            <h1>Bonjour, Agent</h1>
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
        {[0, 1, 2, 5, 10].includes(page) && (
          <div className={home ? "filters" : "filters listFilters"}>
            {[
              ["Ce mois", "Aujourd’hui", "Toutes les périodes"],
              ["Toutes les zones", ...zones],
              ["Toutes les natures", ...natures],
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
        {home && (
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
            <Charts rows={filtered} />
          </div>
        )}
        {page === 7 && (
          <section>
            File locale · {online ? "En ligne" : "Hors connexion"} ·
            Transmission indisponible dans cette démonstration.
          </section>
        )}
        {page === 1 && (
          <div className="row">
            <button onClick={() => go(10)}>À valider</button>
            <button onClick={() => go(9)}>Brouillons</button>
            {link(7)}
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
        {[0, 1, 5, 7, 9, 10].includes(page) && (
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
                            go(x.status === "Brouillon" ? 11 : 12);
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
          <Form r={r} save={save} close={(queue) => go(queue ? 7 : 9)} />
        )}
        {page === 12 && (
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
              {pending(r) && (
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
        {[3, 4].includes(page) && (
          <section>
            {fields
              .filter((f) =>
                (page === 3 ? [6, 7, 8, 9, 10, 16] : [3, 4, 5]).includes(+f.id),
              )
              .map((f) => (
                <details key={f.id}>
                  <summary>{f.label}</summary>
                  {f.options.map((o) => (
                    <p key={o}>{o}</p>
                  ))}
                </details>
              ))}
          </section>
        )}
        {page === 2 && (
          <MapView
            rows={filtered}
            open={(key) => {
              pick(key);
              go(12);
            }}
          />
        )}
        {page === 6 && (
          <section>
            <h2>Journal des décisions locales</h2>
            {rows.flatMap((x) =>
              x.log.map((l) => (
                <p key={x.id + l}>
                  {x.id} · {l}
                </p>
              )),
            )}
            Les habilitations restent à valider.
          </section>
        )}
        {page === 8 && (
          <section>
            <h2>Responsable technique</h2>Profil de démonstration · Données
            fictives uniquement
            <button onClick={() => go(13)}>Déconnexion</button>
          </section>
        )}
      </main>
      <footer>{[0, 1, 7, 8].map(link)}</footer>
    </>
  );
}
window.addEventListener("hashchange", () => window.location.reload());
if (demoOnly && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register(import.meta.env.BASE_URL + "sw.js")
    .catch(() => console.warn("Cache hors ligne indisponible"));
const root = createRoot(document.getElementById("root")!);
if (!demoOnly && location.hash === "#api") root.render(<Connected />);
else
  get<Report[]>(storageKey)
    .then((data) => root.render(<App initial={data || demo} />))
    .catch(() =>
      root.render(
        <p role="alert">
          Stockage local inaccessible. Autorisez IndexedDB et rechargez.
        </p>,
      ),
    );
