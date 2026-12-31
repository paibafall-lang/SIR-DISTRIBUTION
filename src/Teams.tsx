import React, { useEffect, useRef, useState } from "react";
import {
  Car,
  ContactRound,
  HardHat,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  Download,
} from "lucide-react";
import { request } from "./Session";
import "./teams.css";

const people = {
  matricule: "Matricule",
  prenom: "Prénom",
  nom: "Nom",
  fonction: "Fonction",
  service: "Service",
};
const tabs = [
  {
    table: "chauffeurs",
    label: "Chauffeurs",
    singular: "un chauffeur",
    icon: ContactRound,
    fields: people,
  },
  {
    table: "vehicules",
    label: "Véhicules",
    singular: "un véhicule",
    icon: Car,
    fields: {
      immatriculation: "Immatriculation",
      marque: "Marque",
      modele: "Modèle",
      service: "Service",
    },
  },
  {
    table: "agents_intervention",
    label: "Agents d’intervention",
    singular: "un agent d’intervention",
    icon: HardHat,
    fields: people,
  },
];
type RecordData = Record<string, string | number>;
const apkVersion = "0.3.0";
export function ApkLink() {
  return (
    <a
      className="sirDownload"
      href={`https://sirdd.dkrinfos.com/SIR-Distribution-${apkVersion}.apk?v=4`}
      download
    >
      <Download aria-hidden />
      Télécharger l’APK Android · v{apkVersion}
    </a>
  );
}

export default function Teams() {
  const [tab, setTab] = useState(0);
  return (
    <div className="teams">
      <div className="teamTabs">
        {tabs.map(({ icon: Icon, label }, n) => (
          <button
            key={label}
            aria-pressed={n === tab}
            onClick={() => setTab(n)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      <Directory key={tab} config={tabs[tab]} />
    </div>
  );
}

function Directory({ config }: { config: (typeof tabs)[number] }) {
  const { table, label, fields, singular } = config;
  const columns = Object.entries(fields);
  const [items, setItems] = useState<RecordData[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<RecordData>({});
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const seq = useRef(0);
  async function send(action: string, data: RecordData = {}) {
    const call = ++seq.current;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await request(action, { ...data, table });
      if (call !== seq.current) return;
      if (!result.success) {
        setError(result.message || "Accès refusé.");
        return;
      }
      setItems(result.items);
      if (action !== "TEAM_LIST") {
        dialog.current?.close();
        setQuery("");
        setNotice(
          action === "TEAM_DELETE" ? "Fiche supprimée." : "Fiche enregistrée.",
        );
      }
    } catch {
      if (call === seq.current) setError("Serveur indisponible. Réessayez.");
    } finally {
      if (call === seq.current) setBusy(false);
    }
  }
  useEffect(() => {
    void send("TEAM_LIST");
    return () => {
      seq.current++;
    };
  }, []);
  function open(row: RecordData = {}) {
    setDraft(row);
    setError("");
    setNotice("");
    dialog.current?.showModal();
  }
  function remove(row: RecordData) {
    if (
      window.confirm(
        "Supprimer la fiche " +
          row[columns[0][0]] +
          " ? Les interventions existantes seront conservées.",
      )
    )
      void send("TEAM_DELETE", row);
  }
  const filtered = items.filter((row) =>
    columns
      .map(([field]) => row[field])
      .join(" ")
      .toLocaleLowerCase("fr")
      .includes(query.trim().toLocaleLowerCase("fr")),
  );
  return (
    <section>
      <div className="teamBar">
        <h2>
          {label} ({filtered.length})
        </h2>
        <button className="primary" disabled={busy} onClick={() => open()}>
          <Plus />
          Ajouter {singular}
        </button>
      </div>
      <label className="teamSearch">
        <Search />
        <input
          type="search"
          placeholder="Rechercher dans la liste…"
          aria-label={"Rechercher dans " + label}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {notice && <p role="status">{notice}</p>}
      {error && !dialog.current?.open && (
        <p role="alert">
          {error} <button onClick={() => send("TEAM_LIST")}>Actualiser</button>
        </p>
      )}
      {busy && <p role="status">Chargement…</p>}
      {!busy && !error && !filtered.length && (
        <p>{query ? "Aucun résultat." : "Aucune fiche enregistrée."}</p>
      )}
      {!!filtered.length && (
        <div className="teamScroll">
          <table>
            <thead>
              <tr>
                {columns.map(([k, v]) => (
                  <th key={k}>{v}</th>
                ))}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id}>
                  {columns.map(([k]) => (
                    <td key={k} data-label={fields[k as keyof typeof fields]}>
                      {row[k]}
                    </td>
                  ))}
                  <td>
                    <div className="teamActions">
                      <button disabled={busy} onClick={() => open(row)}>
                        <Pencil />
                        Modifier
                      </button>
                      <button disabled={busy} onClick={() => remove(row)}>
                        <Trash2 />
                        Supprimer
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="teamTitle"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => setError("")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void send("TEAM_SAVE", draft);
          }}
        >
          <div className="teamBar">
            <h2 id="teamTitle">
              {draft.id ? "Modifier la fiche" : "Ajouter " + singular}
            </h2>
            <button
              type="button"
              aria-label="Fermer"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <div className="teamGrid">
            {columns.map(([key, name]) => (
              <label key={key}>
                {name}
                <input
                  required
                  maxLength={120}
                  value={draft[key] ?? ""}
                  onChange={(e) =>
                    setDraft({ ...draft, [key]: e.target.value })
                  }
                />
              </label>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="teamActions">
            <button
              type="button"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Annuler
            </button>
            <button type="submit" className="primary" disabled={busy}>
              Enregistrer
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
