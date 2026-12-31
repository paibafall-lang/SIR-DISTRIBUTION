import React, { useState } from "react";
import readExcel from "read-excel-file";
import { Upload } from "lucide-react";

export type Branch = { station: string; feeder: string; posts: string[] };
const storage = "sir-distribution:" + import.meta.env.BASE_URL + ":network-v1";
const clean = (x: unknown) =>
  String(x ?? "")
    .trim()
    .replace(/\s+/g, " ");
const key = (x: unknown) => clean(x).normalize("NFC").toUpperCase();
const header = (x: unknown) => key(x).replace(/[ _-]/g, "");

let defaults: Branch[] = [];
function valid(data: unknown): data is Branch[] {
  return (
    Array.isArray(data) &&
    data.every(
      (b) =>
        typeof b?.station === "string" &&
        typeof b.feeder === "string" &&
        Array.isArray(b.posts) &&
        b.posts.every((x: unknown) => typeof x === "string"),
    )
  );
}
function stored(k: string) {
  try {
    const value = JSON.parse(localStorage.getItem(k) ?? "null");
    if (valid(value)) return value;
  } catch {}
}
export async function prepareNetwork() {
  const endpoint = import.meta.env.VITE_DEFAULT_NETWORK;
  if (!endpoint) return;
  const cache = storage + ":default";
  defaults = stored(cache) ?? [];
  try {
    const response = await fetch(import.meta.env.BASE_URL + endpoint, {
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = await response.json();
    if (valid(data) && data.length) {
      defaults = data;
      localStorage.setItem(cache, JSON.stringify(data));
    }
  } catch {}
}
export function loadNetwork(): Branch[] {
  return stored(storage) ?? defaults;
}
const order = (a: string, b: string) =>
  a.localeCompare(b, "fr", { numeric: true });
export function parseNetwork(tables: unknown[][][]) {
  const sheets = tables.map(([first = [], ...rows]) => ({
    heads: first.map(header),
    rows,
  }));
  function pairs(a: string, b: string) {
    const sheet = sheets.find(
      (s) => s.heads.includes(a) && s.heads.includes(b),
    );
    if (!sheet)
      throw Error(
        "Sélectionnez ensemble Feeder.xlsx (Feeder, SousStation) et Poste.xlsx (Poste, Feeder).",
      );
    const i = sheet.heads.indexOf(a),
      j = sheet.heads.indexOf(b);
    return sheet.rows.map((r) => [clean(r[i]), clean(r[j])]);
  }
  const branches = new Map<string, Branch>(),
    stations = new Map<string, string>(),
    unknown = new Set<string>();
  let missing = 0,
    empty = 0,
    duplicates = 0,
    orphans = 0;
  for (const [feeder, station] of pairs("FEEDER", "SOUSSTATION")) {
    if (!feeder) {
      empty++;
      continue;
    }
    if (!station) missing++;
    const old = branches.get(key(feeder));
    if (old && old.station && station && key(old.station) !== key(station))
      throw Error(
        "Plusieurs sous-stations pour le feeder " +
          feeder +
          ". Corrigez ce conflit avant l’import.",
      );
    if (old) duplicates++;
    if (!stations.has(key(station))) stations.set(key(station), station);
    branches.set(key(feeder), {
      station: old?.station || stations.get(key(station))!,
      feeder: old?.feeder || feeder,
      posts: [],
    });
  }
  const seen = new Set<string>();
  for (const [post, feeder] of pairs("POSTE", "FEEDER")) {
    if (!post || !feeder) {
      empty++;
      continue;
    }
    const branch = branches.get(key(feeder));
    if (!branch) {
      orphans++;
      unknown.add(feeder);
      continue;
    }
    const pair = JSON.stringify([key(feeder), key(post)]);
    if (seen.has(pair)) {
      duplicates++;
      continue;
    }
    seen.add(pair);
    branch.posts.push(post);
  }
  if (!seen.size)
    throw Error("Aucun poste rattaché. Vérifiez les noms des feeders.");
  const data = [...branches.values()].sort((a, b) => order(a.feeder, b.feeder));
  data.forEach((b) => b.posts.sort(order));
  return { data, empty, missing, orphans, duplicates, unknown: [...unknown] };
}
export function NetworkPanel({
  network,
  apply,
}: {
  network: Branch[];
  apply: (data: Branch[]) => void;
}) {
  const [preview, setPreview] = useState<ReturnType<
    typeof parseNetwork
  > | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [chosen, choose] = useState("");
  const [station, setStation] = useState("");
  const [posts, setPosts] = useState("");
  const current = preview?.data ?? network;
  function show(name: string, items = current) {
    const line = items.find((b) => b.feeder === name);
    choose(name);
    setStation(line?.station ?? "");
    setPosts(line?.posts.join("\n") ?? "");
  }
  async function inspect(files: File[]) {
    setPreview(null);
    show("");
    setMessage("");
    setBusy(true);
    try {
      if (
        files.length !== 2 ||
        files.some(
          (f) =>
            !f.name.toLowerCase().endsWith(".xlsx") || f.size > 5 * 1024 * 1024,
        )
      )
        throw Error(
          "Choisissez les deux classeurs .xlsx ensemble, 5 Mo maximum chacun.",
        );
      const result = parseNetwork(
        await Promise.all(files.map((f) => readExcel(f))),
      );
      setPreview(result);
      show(result.data.find((b) => b.posts.length)?.feeder || "", result.data);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Lecture impossible.");
    } finally {
      setBusy(false);
    }
  }
  function save(data: Branch[]) {
    try {
      localStorage.setItem(storage, JSON.stringify(data));
    } catch {
      setMessage("Espace local insuffisant. Aucun changement enregistré.");
      return;
    }
    apply(data);
    setPreview(null);
    show("", []);
    setMessage(
      data.length
        ? "Réseau enregistré dans ce navigateur."
        : "Listes indépendantes réactivées.",
    );
  }
  return (
    <div className="importList network">
      <strong>Sous-station → Feeder → Postes A et B</strong>
      {!preview &&
        defaults.length > 0 &&
        (network === defaults ? (
          <span>Réseau par défaut chargé depuis ce poste.</span>
        ) : (
          <button
            disabled={busy}
            onClick={() => {
              if (
                !confirm(
                  "Remplacer les rattachements de ce navigateur par le réseau par défaut ?",
                )
              )
                return;
              try {
                localStorage.removeItem(storage);
              } catch {
                setMessage("Impossible de restaurer le réseau.");
                return;
              }
              apply(defaults);
              show("", defaults);
              setMessage("Réseau par défaut rétabli.");
            }}
          >
            Rétablir le réseau par défaut
          </button>
        ))}
      {import.meta.env.VITE_DEFAULT_NETWORK && !defaults.length && (
        <span role="alert">
          Le réseau par défaut est indisponible. Vérifiez Wamp et rechargez la
          page.
        </span>
      )}
      <label>
        Sélectionnez ensemble Feeder.xlsx et Poste.xlsx. Seuls les noms et les
        rattachements sont importés.
        <input
          aria-label="Classeurs du réseau"
          type="file"
          multiple
          accept=".xlsx"
          disabled={busy}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) void inspect(files);
          }}
        />
      </label>
      <div role="status">{busy ? "Lecture des deux fichiers…" : message}</div>
      {!!current.length && (
        <>
          <strong>
            {preview ? "Aperçu" : "Réseau actif"} —{" "}
            {new Set(current.map((b) => b.station).filter(Boolean)).size}{" "}
            sous-stations, {current.length} feeders,{" "}
            {current.reduce((n, b) => n + b.posts.length, 0)} rattachements de
            postes
          </strong>
          {current.some((b) => !b.posts.length) && (
            <div>
              {current.filter((b) => !b.posts.length).length} feeders sans
              poste. Pour les compléter après import, choisissez un feeder et
              renseignez ses postes.
            </div>
          )}
          {preview && (
            <>
              <div>
                {preview.missing} lignes sans sous-station, accessibles sous «
                Sans sous-station ».{" "}
                {preview.empty === 1
                  ? "Une ligne incomplète ignorée."
                  : preview.empty + " lignes incomplètes ignorées."}{" "}
                {preview.duplicates} doublons ignorés.
              </div>
              {!!preview.orphans && (
                <div role="alert">
                  {preview.orphans} postes ignorés car leur feeder est absent du
                  classeur Feeder ({preview.unknown.join(", ")}).
                </div>
              )}
              <p>
                La confirmation remplace le réseau actif. Les anciennes
                interventions et les listes indépendantes restent enregistrées.
              </p>
            </>
          )}
          <label>
            Consulter un feeder
            <select value={chosen} onChange={(e) => show(e.target.value)}>
              <option value="">Choisir un feeder</option>
              {current.map((b) => (
                <option key={b.feeder} value={b.feeder}>
                  {b.feeder} — {b.station || "Sans sous-station"} (
                  {b.posts.length})
                </option>
              ))}
            </select>
          </label>
          {chosen && (
            <>
              <label>
                Sous-station
                <input
                  value={station}
                  readOnly={!!preview}
                  onChange={(e) => setStation(e.target.value)}
                />
              </label>
              <label>
                Postes du feeder, un par ligne
                <textarea
                  rows={6}
                  value={posts}
                  readOnly={!!preview}
                  onChange={(e) => setPosts(e.target.value)}
                />
              </label>
              {!preview && (
                <button
                  className="primary"
                  onClick={() => {
                    const names = [
                      ...new Map(
                        posts
                          .split("\n")
                          .map(clean)
                          .filter(Boolean)
                          .map((p) => [key(p), p]),
                      ).values(),
                    ].sort(order);
                    save(
                      current.map((b) =>
                        b.feeder === chosen
                          ? { ...b, station: clean(station), posts: names }
                          : b,
                      ),
                    );
                  }}
                >
                  Enregistrer les rattachements
                </button>
              )}
            </>
          )}
          {preview ? (
            <div className="row">
              <button className="primary" onClick={() => save(current)}>
                <Upload size={17} />
                Confirmer le réseau
              </button>
              <button
                onClick={() => {
                  setPreview(null);
                  show("");
                }}
              >
                Annuler
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                if (
                  confirm(
                    "Supprimer les rattachements locaux et revenir aux listes indépendantes ?",
                  )
                )
                  save([]);
              }}
            >
              Revenir aux listes indépendantes
            </button>
          )}
        </>
      )}
    </div>
  );
}
