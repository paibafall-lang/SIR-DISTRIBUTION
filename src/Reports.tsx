import React, { useState } from "react";
import type { Report } from "./Form";

export function exportCsv(rows: Report[]) {
  const cell = (s: string) => {
    const safe = /^[\s]*[=+@-]/.test(s) ? "'" + s : s;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const data = [
    [
      "Référence",
      "Date",
      "Heure",
      "Zone",
      "Nature",
      "Feeder",
      "Statut",
      "Résultat",
    ],
    ...rows.map((r) => [
      r.id,
      r.v[1],
      r.v[2],
      r.v[7],
      r.v[6],
      r.v[8],
      r.status,
      r.result ?? "",
    ]),
  ];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(
      [
        "\uFEFF",
        data
          .map((row) => row.map((value) => cell(value ?? "")).join(";"))
          .join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  link.download = "interventions.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

function coordinates(r: Report) {
  const m = r.v["20x"]?.match(
    /^\s*(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)\s*$/,
  );
  if (!m || Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) return [];
  return [{ r, lat: +m[1], lon: +m[2] }];
}

export function MapView({
  rows,
  open,
}: {
  rows: Report[];
  open: (id: string) => void;
}) {
  const points = rows.flatMap(coordinates);
  const [id, select] = useState("");
  const current = points.find((p) => p.r.id === id) ?? points[0];
  const bounds = (values: number[]) => {
    const low = Math.min(...values),
      high = Math.max(...values);
    const span = Math.max(high - low, 0.001);
    return (v: number) => 50 + (88 * (v - (high + low) / 2)) / span;
  };
  const x = bounds(points.map((p) => p.lon)),
    y = bounds(points.map((p) => p.lat));
  return (
    <section>
      <h2>
        Points de défaut · {points.length} sur {rows.length}
      </h2>
      <p>
        Repère local sans fond de carte. Nord en haut, échelles ajustées. Les
        positions de démonstration sont fictives.
      </p>
      {current ? (
        <>
          <div className="geo">
            {points.map((p) => (
              <button
                type="button"
                key={p.r.id}
                aria-label={p.r.id}
                aria-pressed={p === current}
                title={p.r.id + " · " + p.r.v[7]}
                onClick={() => select(p.r.id)}
                style={{ left: x(p.lon) + "%", bottom: y(p.lat) + "%" }}
              />
            ))}
          </div>
          <div className="row">
            <select
              aria-label="Point de défaut"
              value={current.r.id}
              onChange={(e) => select(e.target.value)}
            >
              {points.map(({ r }) => (
                <option key={r.id} value={r.id}>
                  {r.id} · {r.v[7]}
                </option>
              ))}
            </select>
            <span>
              {current.lat}°, {current.lon}° · {current.r.status}
            </span>
            <button className="primary" onClick={() => open(current.r.id)}>
              Consulter la fiche
            </button>
          </div>
        </>
      ) : (
        <p>Aucune coordonnée exploitable pour ces filtres.</p>
      )}
    </section>
  );
}
