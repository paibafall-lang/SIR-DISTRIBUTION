import React, { useState } from "react";
import { Upload, Download } from "lucide-react";
import Papa from "papaparse";
import readExcel from "read-excel-file";

const compare = new Intl.Collator("fr", { sensitivity: "base" }).compare;
async function read(file: File) {
  if (file.size > 2 * 1024 * 1024) throw Error("Le fichier dépasse 2 Mo.");
  let rows: unknown[][];
  if (/\.xlsx$/i.test(file.name)) {
    try {
      rows = await readExcel(file);
    } catch {
      throw Error(
        "Classeur illisible. Vérifiez le format XLSX et la première feuille.",
      );
    }
  } else if (/\.csv$/i.test(file.name)) {
    const bytes = await file.arrayBuffer();
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1252").decode(bytes);
    }
    const parsed = Papa.parse<string[]>(text, {
      delimitersToGuess: [";", ",", "\t"],
      skipEmptyLines: "greedy",
    });
    if (parsed.errors.some((e) => e.code !== "UndetectableDelimiter"))
      throw Error("CSV illisible. Vérifiez les guillemets et les séparateurs.");
    rows = parsed.data;
  } else throw Error("Choisissez un fichier CSV ou XLSX.");
  if (rows.length > 2001) throw Error("Limitez le fichier à 2 000 valeurs.");
  if (rows.some((row) => row.slice(1).some((v) => String(v ?? "").trim())))
    throw Error(
      "Gardez une seule colonne de libellés. Pour un CSV, entourez les textes contenant des virgules de guillemets.",
    );
  const names = rows
    .map((r) =>
      String(r[0] ?? "")
        .trim()
        .replace(/\s+/g, " "),
    )
    .filter(Boolean);
  if (!names.length) throw Error("La première colonne est vide.");
  return names;
}
export default function ImportList({
  values,
  label,
  save,
}: {
  values: string[];
  label: string;
  save: (items: string[]) => boolean;
}) {
  const [rows, setRows] = useState<string[]>([]);
  const [skip, setSkip] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const file = React.useRef<HTMLInputElement>(null);
  async function choose(f: File) {
    setRows([]);
    setBusy(true);
    setStatus("Lecture du fichier…");
    try {
      const names = await read(f);
      setSkip(
        ["Libellé", "Nom", "Valeur", label].some(
          (h) => compare(h, names[0]) === 0,
        ),
      );
      setRows(names);
      setStatus(f.name);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Lecture impossible.");
    } finally {
      setBusy(false);
    }
  }
  function clear() {
    setRows([]);
    setStatus("");
  }
  const { added, duplicates, rejected } = React.useMemo(() => {
    const added: string[] = [],
      rejected: string[] = [];
    let duplicates = 0;
    const existing = new Set(
      values.map((v) =>
        v.toLocaleLowerCase("fr").normalize("NFD").replace(/\p{M}/gu, ""),
      ),
    );
    for (const v of rows.slice(skip ? 1 : 0)) {
      const key = v
        .toLocaleLowerCase("fr")
        .normalize("NFD")
        .replace(/\p{M}/gu, "");
      if (v.length > 120 || /(^|, )autre(, |$)/.test(key) || v.includes("\0"))
        rejected.push(v);
      else if (existing.has(key)) duplicates++;
      else {
        added.push(v);
        existing.add(key);
      }
    }
    return { added, duplicates, rejected };
  }, [rows, skip, values]);
  return (
    <div className="importList">
      <div className="row">
        <input
          hidden
          type="file"
          ref={file}
          accept=".csv,.xlsx"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void choose(f);
          }}
        />
        <button disabled={busy} onClick={() => file.current?.click()}>
          <Upload size={18} />
          Importer Excel ou CSV
        </button>
        <a
          download
          href={
            import.meta.env.BASE_URL +
            "modeles/" +
            label
              .normalize("NFD")
              .replace(/\p{M}/gu, "")
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-") +
            ".xlsx"
          }
        >
          <Download size={16} />
          Modèle Excel
        </a>
        <a
          download="modele-referentiel.csv"
          href={
            "data:text/csv;charset=utf-8," +
            encodeURIComponent("\uFEFFLibellé\r\n")
          }
        >
          <Download size={16} />
          Modèle CSV
        </a>
      </div>
      <small>
        Dans le modèle Excel, gardez le titre et saisissez un libellé par ligne
        à partir de A2. Première feuille Excel (.xlsx) ou CSV, 2 Mo et 2 000
        valeurs maximum.
      </small>
      <div aria-live="polite">{status}</div>
      {!!rows.length && (
        <>
          <label>
            <input
              type="checkbox"
              checked={skip}
              onChange={(e) => setSkip(e.target.checked)}
            />{" "}
            Ignorer la première ligne (« {rows[0].slice(0, 80)} »)
          </label>
          <strong>Aperçu · {label}</strong>
          <div>
            {added.length} à ajouter · Doublons ignorés : {duplicates} · Valeurs
            refusées : {rejected.length}
          </div>
          {!!rejected.length && (
            <small>
              Valeurs refusées (120 caractères maximum, « Autre » réservé) :{" "}
              {rejected
                .slice(0, 5)
                .map((x) => x.slice(0, 60))
                .join(" · ")}
            </small>
          )}
          {!!added.length && (
            <ul>
              {added.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          <div className="row">
            <button
              className="primary"
              disabled={!added.length || added.length > 2000}
              onClick={() => {
                if (save(added)) clear();
              }}
            >
              Confirmer l’import
            </button>
            <button onClick={clear}>Annuler l’import</button>
          </div>
        </>
      )}
    </div>
  );
}
