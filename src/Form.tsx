import React, { useState } from "react";
import { attachment } from "./MobileSync";
import { loadNetwork, type Branch } from "./Network";
import fields from "../mobile/fields.json";
import { ChevronRight, Camera, Paperclip, Send } from "lucide-react";
export type Report = {
  id: string;
  status: string;
  step: number;
  v: Record<string, string>;
  files: File[];
  log: string[];
  result?: string;
  serverId?:number;
  version?:number;
  attachments?:{name:string}[];
};
export function fresh(): Report {
  const now = new Date(),
    local = new Date(+now - now.getTimezoneOffset() * 60000).toISOString();
  return {
    id: crypto.randomUUID(),
    status: "Brouillon",
    step: 0,
    v: { 1: local.slice(0, 10), 2: local.slice(11, 16) },
    files: [],
    log: [],
  };
}
export function Summary({ r }: { r: Report }) {
  return (
    <dl>
      {fields.map(({ label, id }) => (
        <div key={id}>
          <dt>{label}</dt>
          <dd>
            {id === "21"
              ? r.serverId ? (r.attachments?.length?r.attachments.map((file,index)=><button type="button" key={index} onClick={()=>attachment(r.serverId!,index,file.name)}>{file.name}</button>):"—") : r.files.map((f, i) => (
                  <button
                    type="button"
                    key={i}
                    onClick={() => {
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(f);
                      a.download = f.name;
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
                    }}
                  >
                    {f.name}
                  </button>
                ))
              : [r.v[id], r.v[id + "x"]].filter(Boolean).join(" · ") || "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export default function Form({
  r,
  save,
  close,
  connected = false,
  branches,
  lists = {},
}: {
  r: Report;
  save: (r: Report) => void;
  connected?: boolean;
  branches?:Branch[];
  lists?: Record<string, string[]>;
  close: (queue?: boolean) => void;
}) {
  const [error, err] = useState("");
  const { v, step, files } = r;
  const [localNetwork] = useState(() => (connected ? [] : loadNetwork()));
  const network=branches??localNetwork;
  const linked = network.length > 0;
  const stationless = "Sans sous-station";
  const group = fields.filter((f) => f.step === step);
  const choices: Record<string, string[]> = { ...lists };
  if (linked) {
    const position = ["9", "8", "10", "11"];
    if (step === 2)
      group.sort((a, b) => position.indexOf(a.id) - position.indexOf(b.id));
    choices["9"] = [
      ...new Set(network.map((b) => b.station || stationless)),
    ].sort((a, b) => a.localeCompare(b, "fr"));
    const feeders = network.filter(
      (b) => (b.station || stationless) === v["9"],
    );
    choices["8"] = feeders.map((b) => b.feeder);
    choices["10"] = choices["11"] =
      feeders.find((b) => b.feeder === v["8"])?.posts ?? [];
  }
  function change(id: string, value: string) {
    const next = { ...v, [id]: value };
    if (linked && (id === "9" || id === "8")) {
      for (const child of id === "9" ? ["8", "10", "11"] : ["10", "11"]) {
        delete next[child];
        delete next[child + "x"];
      }
    }
    if (!value.split(", ").includes("Autre")) delete next[id + "x"];
    save({ ...r, v: next });
    err("");
  }
  function move(step: number) {
    save({ ...r, step });
    err("");
    window.scrollTo(0, 0);
  }
  function add(e: React.ChangeEvent<HTMLInputElement>) {
    const all = [...files, ...Array.from(e.target.files || [])];
    e.target.value = "";
    if (
      all.length > 10 ||
      all.some(
        (f) =>
          f.size > 100000000 ||
          !["image/jpeg", "image/png", "application/pdf"].includes(f.type),
      )
    )
      return err(
        "10 pièces maximum, 100 Mo chacune. Formats JPEG, PNG et PDF.",
      );
    save({ ...r, files: all });
    err("");
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (
          linked &&
          (step === 2 || step === 6) &&
          ["9", "8", "10", "11"].some((id) => !choices[id].includes(v[id]))
        )
          return err(
            "Vérifiez la sous-station, le feeder et ses deux postes à l’étape 3.",
          );
        if (step === 6) {
          if (
            confirm(
              connected
                ? "Transmettre ce dossier dès que le réseau est disponible ?"
                : "Placer cette intervention en attente locale ? Aucun envoi au serveur en démonstration.",
            )
          ) {
            save({ ...r, status: "En attente" });
            close(true);
          }
          return;
        }
        if (
          group.some(
            (f) =>
              (f.required && !v[f.id]?.trim()) ||
              (v[f.id]?.split(", ").includes("Autre") &&
                !v[f.id + "x"]?.trim()),
          )
        )
          return err(
            "Renseignez les champs obligatoires et précisez chaque choix Autre.",
          );
        move(step + 1);
      }}
    >
      {step < 6 && (
        <>
          <strong>Étape {step + 1} sur 6</strong>
          <progress value={step + 1} max={6} />
        </>
      )}
      <h2>{group[0]?.title || "Récapitulatif"}</h2>
      {step === 6 ? (
        <Summary r={r} />
      ) : (
        group.map(({ type, label, required, id, options }) => {
          if (linked && id === "9") required = true;
          const value = v[id] || "",
            values = value.split(", ").filter(Boolean);
          const props = {
            id,
            required,
            value,
            onChange: (
              e: React.ChangeEvent<
                HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
              >,
            ) => change(id, e.target.value),
          };
          return (
            <div className="field" key={id}>
              <label htmlFor={id}>
                {label}
                {required ? " *" : " (facultatif)"}
              </label>
              {type === "select" ? (
                <>
                  <select
                    {...props}
                    disabled={
                      (connected && id === "7") ||
                      (linked &&
                        ((id === "8" && !v["9"]) ||
                          (["10", "11"].includes(id) && !choices["10"].length)))
                    }
                  >
                    <option value="">
                      {linked && id === "8" && !v["9"]
                        ? "Choisissez une sous-station"
                        : linked &&
                            ["10", "11"].includes(id) &&
                            !choices["10"].length
                          ? v["8"]
                            ? "Aucun poste rattaché à ce feeder"
                            : "Choisissez un feeder"
                          : "Sélectionner"}
                    </option>
                    {value && !(choices[id] ?? options).includes(value) && (
                      <option value={value}>{value} (ancienne valeur)</option>
                    )}{" "}
                    {(choices[id] ?? options).map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                  {linked && id === "8" && v["8"] && !choices["10"].length && (
                    <small role="alert">
                      Aucun poste disponible. Vérifiez le feeder ou complétez
                      ses postes dans Paramétrage → Réseau avant de poursuivre.
                    </small>
                  )}
                </>
              ) : type === "textarea" ? (
                <textarea {...props} rows={4} />
              ) : type === "check" ? (
                <div className="row">
                  {options.map((x) => (
                    <label key={x} className="box">
                      <input
                        type="checkbox"
                        checked={values.includes(x)}
                        onChange={(e) =>
                          change(
                            id,
                            (e.target.checked
                              ? x === "Aucun"
                                ? [x]
                                : [...values.filter((y) => y !== "Aucun"), x]
                              : values.filter((y) => y !== x)
                            ).join(", "),
                          )
                        }
                      />
                      {x}
                    </label>
                  ))}
                </div>
              ) : type === "file" ? (
                <>
                  <div className="row">
                    <label className="primary">
                      <Camera />
                      Prendre une photo
                      <input
                        hidden
                        type="file"
                        accept="image/jpeg,image/png"
                        capture="environment"
                        onChange={add}
                      />
                    </label>
                    <label className="box">
                      <Paperclip />
                      Ajouter un fichier
                      <input
                        hidden
                        multiple
                        type="file"
                        accept="image/jpeg,image/png,application/pdf"
                        onChange={add}
                      />
                    </label>
                  </div>
                  {files.map((f, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() =>
                        save({ ...r, files: files.filter((_, j) => j !== i) })
                      }
                    >
                      {f.name} ×
                    </button>
                  ))}
                </>
              ) : (
                <input
                  {...props}
                  type={type}
                  step={type === "number" ? "any" : undefined}
                />
              )}
              {values.includes("Autre") && (
                <input
                  aria-label={"Préciser " + label}
                  required
                  placeholder="Préciser la valeur et l’unité si applicable"
                  value={v[id + "x"] || ""}
                  onChange={(e) => change(id + "x", e.target.value)}
                />
              )}
            </div>
          );
        })
      )}
      {error && <p role="alert">{error}</p>}
      <div className="row">
        {step > 0 && (
          <button type="button" onClick={() => move(step - 1)}>
            Précédent
          </button>
        )}
        <button className="primary">
          {step === 6 ? (
            <>
              <Send />
              Confirmer la mise en attente
            </>
          ) : (
            <>
              {step === 5 ? "Vérifier et transmettre" : "Suivant"}
              <ChevronRight />
            </>
          )}
        </button>
      </div>
      <button type="button" onClick={() => close()}>
        Enregistrer le brouillon
      </button>
    </form>
  );
}
