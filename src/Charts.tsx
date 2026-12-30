import React from "react";
import { TrendingUp, ChartColumnIncreasing } from "lucide-react";
import type { Report } from "./Form";
import fields from "../mobile/fields.json";
export default function Charts({ rows }: { rows: Report[] }) {
  const counts = Array(7).fill(0);
  const days = new Date(
    new Date().getFullYear(),
    new Date().getMonth() + 1,
    0,
  ).getDate();
  for (const r of rows)
    counts[Math.min(6, Math.ceil((+r.v[1].slice(-2) * 7) / days) - 1)]++;
  const max = Math.max(5, Math.ceil(Math.max(...counts) / 5) * 5);
  const points = counts.map((n, i) => [35 + i * 93, 180 - (n * 160) / max]);
  const bars = fields[6].options
    .map((z) => ({ z, n: rows.filter((r) => r.v[7] === z).length }))
    .filter((b) => b.z !== "Autre" || b.n)
    .sort((a, b) => b.n - a.n);
  return (
    <div className="charts">
      <section>
        <h2>
          <TrendingUp />
          Évolution des interventions
        </h2>
        <svg
          viewBox="0 0 615 213"
          width="100%"
          role="img"
          aria-label="Interventions par septième du mois, jour de fin indiqué"
        >
          <defs>
            <linearGradient id="green" x2="0" y2="1">
              <stop stopColor="#32bd58" stopOpacity=".42" />
              <stop offset="1" stopColor="#00853f" stopOpacity=".07" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <g key={i}>
              <path d={"M35 " + (180 - 32 * i) + "h558"} stroke="#dce5df" />
              <text x="4" y={185 - i * 32}>
                {(max * i) / 5}
              </text>
            </g>
          ))}
          {points.map(([x], i) => (
            <g key={i}>
              <path d={"M" + x + " 20v160"} stroke="#dce5df" />
              <text textAnchor="middle" x={x} y="205">
                {Math.floor(((i + 1) * days) / 7)}
              </text>
            </g>
          ))}
          <polygon
            points={"35,180 " + points.join(" ") + " 593,180"}
            fill="url(#green)"
          />
          <polyline
            fill="none"
            stroke="#00853f"
            strokeWidth="4"
            points={points.join(" ")}
          />
          {points.map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r="5"
              fill="white"
              stroke="#00853f"
              strokeWidth="3"
            >
              <title>{counts[i]} interventions</title>
            </circle>
          ))}
        </svg>
      </section>
      <section>
        <h2>
          <ChartColumnIncreasing />
          Interventions par zone
        </h2>
        {bars.map(({ z, n }) => (
          <div className="bar" key={z}>
            {z}
            <div>
              <i style={{ width: (90 * n) / Math.max(1, bars[0].n) + "%" }} />
              {n}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
