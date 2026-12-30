import React, { useState } from "react";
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
              ? r.files.map((f, i) => (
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
}: {
  r: Report;
  save: (r: Report) => void;
  connected?: boolean;
  close: (queue?: boolean) => void;
}) {
  const [error, err] = useState("");
  const { v, step, files } = r;
  const group = fields.filter((f) => f.step === step);
  function change(id: string, value: string) {
    const next = { ...v, [id]: value };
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
                <select {...props} disabled={connected && id === "7"}>
                  <option value="">Sélectionner</option>
                  {options.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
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
