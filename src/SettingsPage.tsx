import { request } from "./Session";
import { NetworkPanel, loadNetwork, type Branch } from "./Network";
import ImportList from "./ImportList";
import React, { useState } from "react";
import { Pencil, Trash2, Plus, Check } from "lucide-react";
import fields from "../mobile/fields.json";

const groups = fields.filter((f) =>
  ["6", "7", "8", "9", "10", "16"].includes(String(f.id)),
);
export type Lists = Record<string, string[]>;
export function loadLists(key: string): Lists {
  const defaults = Object.fromEntries(groups.map((f) => [f.id, f.options]));
  try {
    const stored = JSON.parse(localStorage.getItem(key) || "null");
    if (
      stored &&
      groups.every(
        (f) =>
          Array.isArray(stored[f.id]) &&
          stored[f.id].length &&
          stored[f.id].every((x: unknown) => typeof x === "string"),
      )
    )
      return stored;
  } catch {}
  return defaults;
}

export default function SettingsPage({
  lists,
  storage,
  shared, sharedLists,sharedNetwork,refresh, onSave,
}: {
  lists: Lists;
  storage: string;
  sharedLists: Lists; sharedNetwork?:Branch[];shared:boolean;refresh:()=>Promise<void>;
  onSave: (lists: Lists) => void;
}) {
  const [publication,published]=useState("");
  const queue=React.useRef(Promise.resolve());
  function publish(values:Record<string,unknown>){
    if(!shared)return;
    published("Publication en cours…");
    queue.current=queue.current.then(async()=>{
      const r=await request("SYNC_PUBLISH",{values});
      if(!r.success)throw Error();
      await refresh();
      published("Publié. Les téléphones recevront les listes à la prochaine synchronisation.");
    }).catch(()=>published("Non publié. Vérifiez la connexion et les droits puis réessayez."));
  }
  const [override, setNetwork] = useState<Branch[]>();
  const network=override??sharedNetwork??loadNetwork();
  const [changes,mark]=useState<Lists>({});
  const currentLists=Object.fromEntries(groups.map(f=>[f.id,changes[f.id]??sharedLists[f.id]??lists[f.id]]));
  const [id, select] = useState(String(groups[0].id));
  const [editing, edit] = useState<string | null>(null);
  const [text, change] = useState("");
  const [message, notify] = useState("");
  const input = React.useRef<HTMLInputElement>(null);
  const linked = ["8", "9", "10"].includes(id);
  const values:string[] = currentLists[id] ?? [];
  const label = groups.find((f) => String(f.id) === id)?.label;
  function reset(value: string | null = null) {
    edit(value);
    change(value ?? "");
    notify("");
  }
  function commit(next: string[], status: string) {
    const updated = { ...lists, [id]: next };
    mark({...changes,[id]:next});
    try {
      localStorage.setItem(storage, JSON.stringify(updated));
    } catch {
      notify(
        "Enregistrement impossible. Vérifiez le stockage de ce navigateur.",
      );
      return false;
    }
    onSave(updated);
    publish({[id]:next});
    reset();
    notify(status);
    return true;
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = text.trim().replace(/\s+/g, " ");
    if (!name) return notify("Saisissez un libellé.");
    if (name.toLowerCase() === "autre" || /(^|, )Autre(, |$)/.test(name))
      return notify("Le choix « Autre » est réservé au formulaire.");
    if (
      values.some(
        (v) =>
          v !== editing &&
          v.localeCompare(name, "fr", { sensitivity: "base" }) === 0,
      )
    )
      return notify("Ce libellé existe déjà.");
    const next = values.slice();
    if (editing !== null) next[next.indexOf(editing)] = name;
    else
      next.splice(
        next.includes("Autre") ? next.indexOf("Autre") : next.length,
        0,
        name,
      );
    commit(
      next,
      editing === null ? "Valeur ajoutée." : "Modification enregistrée.",
    );
  }
  return (
    <section className="refs">
      <h2>Référentiels</h2>
      <p>
        {shared?"Les changements sont publiés pour les interventions web et mobiles.":"Les modifications sont conservées dans ce navigateur."} Les anciennes fiches conservent leurs libellés.
      </p>
      {shared&&<button onClick={()=>{if(confirm("Remplacer les listes partagées par les listes de ce navigateur ? Le réseau est inclus seulement s’il est renseigné."))publish({...lists,...(loadNetwork().length?{network:loadNetwork()}:{})})}}>Publier mes listes locales</button>}
      {publication&&<p role="status">{publication}</p>}
      <div className="refTabs">
        <button
          aria-pressed={id === "network"}
          onClick={() => {
            select("network");
            reset();
          }}
        >
          Réseau
        </button>
        {groups.map((f) => (
          <button
            key={f.id}
            aria-pressed={String(f.id) === id}
            onClick={() => {
              select(String(f.id));
              reset();
            }}
          >
            {f.label}
          </button>
        ))}
      </div>
      {id === "network" ? (
        <NetworkPanel network={network} apply={data=>{setNetwork(data);publish({network:data})}} />
      ) : (
        <>
          {linked && (
            <button
              className="primary"
              onClick={() => {
                select("network");
                reset();
              }}
            >
              Gérer les rattachements du réseau
            </button>
          )}
          {linked && network.length > 0 ? (
            <p>
              Le réseau est actif. Les listes indépendantes sont conservées.
              Utilisez Réseau pour modifier les rattachements.
            </p>
          ) : (
            <>
              {" "}
              <h3>
                {label} · {values.length}
              </h3>
              {editing === null && (
                <ImportList
                  key={id}
                  values={values}
                  label={label!}
                  save={(items) => {
                    const next = values.slice();
                    next.splice(
                      next.includes("Autre")
                        ? next.indexOf("Autre")
                        : next.length,
                      0,
                      ...items,
                    );
                    return commit(
                      next,
                      items.length === 1
                        ? "Une valeur importée."
                        : items.length + " valeurs importées.",
                    );
                  }}
                />
              )}
              <form onSubmit={submit}>
                <input
                  ref={input}
                  aria-label="Libellé"
                  placeholder="Nouveau libellé"
                  maxLength={120}
                  value={text}
                  onChange={(e) => {
                    change(e.target.value);
                    notify("");
                  }}
                />
                <button className="primary">
                  {editing === null ? <Plus /> : <Check />}
                  {editing === null ? "Ajouter" : "Enregistrer"}
                </button>
                {editing !== null && (
                  <button type="button" onClick={() => reset()}>
                    Annuler
                  </button>
                )}
              </form>
              <div role="status">{message}</div>
              {values.map((v) => (
                <div className="refLine" key={v}>
                  <span>{v}</span>
                  {v === "Autre" ? (
                    <small>Choix réservé</small>
                  ) : (
                    <>
                      <button
                        aria-label={"Modifier " + v}
                        onClick={() => {
                          reset(v);
                          input.current?.focus();
                        }}
                      >
                        <Pencil size={17} />
                        Modifier
                      </button>
                      <button
                        aria-label={"Supprimer " + v}
                        disabled={
                          values.filter((o) => o !== "Autre").length <= 1
                        }
                        onClick={() => {
                          if (
                            confirm(
                              "Supprimer « " + v + " » des choix futurs ?",
                            )
                          )
                            commit(
                              values.filter((o) => o !== v),
                              "Valeur supprimée.",
                            );
                        }}
                      >
                        <Trash2 size={17} />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
