"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Code2, Copy, Download } from "lucide-react";

interface LabRow {
  iso3: string;
  name: string;
  region: string;
  co2_mt: number | null;
  co2e_mt: number | null;
  per_capita_t: number | null;
  gdp_intensity: number | null;
  co2_growth_pct: number | null;
  cumulative_co2_gt: number | null;
  population_m: number | null;
  renewable_pct: number | null;
  forest_pct: number | null;
  pm25_ug_m3: number | null;
  methane_share_pct: number | null;
  land_use_co2_mt: number | null;
  spread_pct: number | null;
  grid_intensity: number | null;
  coal_mt: number | null;
  oil_mt: number | null;
  gas_mt: number | null;
  cement_mt: number | null;
}

const PARAMS: Array<{ key: keyof LabRow; label: string; unit: string; sqlCol: string }> = [
  { key: "per_capita_t", label: "CO₂ per capita", unit: "t/person", sqlCol: "co2_per_capita" },
  { key: "co2_mt", label: "Fossil CO₂", unit: "Mt", sqlCol: "co2_mt" },
  { key: "co2e_mt", label: "Total CO₂e (statutory)", unit: "Mt CO₂e", sqlCol: "co2_mt" },
  { key: "renewable_pct", label: "Renewable energy share", unit: "%", sqlCol: "renewable_pct" },
  { key: "grid_intensity", label: "Grid intensity", unit: "gCO₂/kWh", sqlCol: "grid_intensity" },
  { key: "pm25_ug_m3", label: "PM2.5 air exposure", unit: "µg/m³", sqlCol: "pm25_ug_m3" },
  { key: "forest_pct", label: "Forest area", unit: "% land", sqlCol: "forest_pct" },
  { key: "methane_share_pct", label: "Methane share", unit: "%", sqlCol: "methane_mt_co2e" },
  { key: "land_use_co2_mt", label: "LULUCF net CO₂ flux", unit: "Mt", sqlCol: "land_use_change_co2_mt" },
  { key: "co2_growth_pct", label: "CO₂ YoY growth", unit: "%", sqlCol: "co2_growth_pct" },
  { key: "cumulative_co2_gt", label: "Cumulative CO₂", unit: "Gt", sqlCol: "cumulative_co2_mt / 1000.0" },
  { key: "gdp_intensity", label: "GDP carbon intensity", unit: "t/$M", sqlCol: "co2_mt / gdp" },
  { key: "spread_pct", label: "Multi-source spread", unit: "%", sqlCol: "spread_pct" },
  { key: "coal_mt", label: "Coal CO₂", unit: "Mt", sqlCol: "coal_co2_mt" },
  { key: "oil_mt", label: "Oil CO₂", unit: "Mt", sqlCol: "oil_co2_mt" },
  { key: "gas_mt", label: "Gas CO₂", unit: "Mt", sqlCol: "gas_co2_mt" },
  { key: "cement_mt", label: "Cement CO₂", unit: "Mt", sqlCol: "cement_co2_mt" },
  { key: "population_m", label: "Population", unit: "M", sqlCol: "population / 1e6" },
];

const REGIONS = ["All", "Asia", "Europe", "Americas", "Africa", "Middle East", "Eurasia", "Oceania"];

function computeOls(points: Array<{ x: number; y: number }>) {
  const n = points.length;
  if (n < 3) return null;
  const meanX = points.reduce((s, p) => s + p.x, 0) / n;
  const meanY = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return null;
  const slope = num / denX;
  const intercept = meanY - slope * meanX;
  const r = num / Math.sqrt(denX * denY);
  return { n, slope, intercept, r, r2: r * r };
}

export default function LabPage() {
  const [rows, setRows] = useState<LabRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [xKey, setXKey] = useState<keyof LabRow>("renewable_pct");
  const [yKey, setYKey] = useState<keyof LabRow>("per_capita_t");
  const [region, setRegion] = useState("All");
  const [logX, setLogX] = useState(false);
  const [logY, setLogY] = useState(false);
  const [showSql, setShowSql] = useState(false);
  const [selected, setSelected] = useState<LabRow | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    fetch("/data/lab_panel_compact.json")
      .then((r) => r.json())
      .then((data: LabRow[]) => {
        setRows(data);
        setSelected(data.find((d) => d.iso3 === "IND") ?? data[0] ?? null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const xMeta = PARAMS.find((p) => p.key === xKey)!;
  const yMeta = PARAMS.find((p) => p.key === yKey)!;

  const plotted = useMemo(() => {
    const filtered = rows.filter((r) => (region === "All" ? true : r.region === region));
    const pts: Array<{ row: LabRow; rawX: number; rawY: number; x: number; y: number }> = [];
    for (const r of filtered) {
      const rx = r[xKey];
      const ry = r[yKey];
      if (typeof rx !== "number" || typeof ry !== "number") continue;
      if (!Number.isFinite(rx) || !Number.isFinite(ry)) continue;
      if (logX && rx <= 0) continue;
      if (logY && ry <= 0) continue;
      pts.push({
        row: r,
        rawX: rx,
        rawY: ry,
        x: logX ? Math.log10(rx) : rx,
        y: logY ? Math.log10(ry) : ry,
      });
    }
    return pts;
  }, [rows, region, xKey, yKey, logX, logY]);

  const stats = useMemo(() => computeOls(plotted.map((p) => ({ x: p.x, y: p.y }))), [plotted]);

  const outliers = useMemo(() => {
    if (!stats) return [];
    return plotted
      .map((p) => ({
        ...p,
        residual: p.y - (stats.slope * p.x + stats.intercept),
      }))
      .sort((a, b) => Math.abs(b.residual) - Math.abs(a.residual))
      .slice(0, 6);
  }, [plotted, stats]);

  const sqlQuery = `SELECT iso3, country, year,
       ${xMeta.sqlCol} AS x_val,
       ${yMeta.sqlCol} AS y_val
FROM read_parquet('https://cavea.in/data/lake/world_panel_2000_2025.parquet')
WHERE year = 2024
  AND ${xMeta.sqlCol} IS NOT NULL
  AND ${yMeta.sqlCol} IS NOT NULL
ORDER BY y_val DESC;`;

  const exportCsv = () => {
    const header = `iso3,name,region,${String(xKey)},${String(yKey)}\n`;
    const body = plotted
      .map((p) => `${p.row.iso3},"${p.row.name}",${p.row.region},${p.rawX},${p.rawY}`)
      .join("\n");
    const blob = new Blob([header + body], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cavea_lab_${String(xKey)}_vs_${String(yKey)}.csv`;
    a.click();
  };

  // SVG plot geometry
  const W = 720;
  const H = 360;
  const padL = 56;
  const padR = 20;
  const padT = 20;
  const padB = 42;

  const xs = plotted.map((p) => p.x);
  const ys = plotted.map((p) => p.y);
  const minX = xs.length ? Math.min(...xs) : 0;
  const maxX = xs.length ? Math.max(...xs) : 1;
  const minY = ys.length ? Math.min(...ys) : 0;
  const maxY = ys.length ? Math.max(...ys) : 1;
  const sx = (v: number) => padL + ((v - minX) / (maxX - minX || 1)) * (W - padL - padR);
  const sy = (v: number) => H - padB - ((v - minY) / (maxY - minY || 1)) * (H - padT - padB);

  return (
    <div className="space-y-4 py-1">
      <section className="rounded-lg border border-[#262B34] bg-[#161920] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[#EDEDEE]">
              Cross-Domain Lab
            </h1>
            <p className="mt-0.5 text-xs text-[#8E95A2]">
              Compare any two planetary parameters across {rows.length || 163} economies. Uses fast compact JSON on load — Parquet lake available for DuckDB / Python notebooks.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSql((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded border border-[#262B34] bg-[#0F1115] px-2.5 py-1.5 text-[11px] text-[#C4C9D4] hover:border-[#3A4150] hover:text-[#EDEDEE]"
            >
              <Code2 className="h-3.5 w-3.5" />
              Inspect SQL
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded border border-[#262B34] bg-[#0F1115] px-2.5 py-1.5 text-[11px] text-[#C4C9D4] hover:border-[#3A4150] hover:text-[#EDEDEE]"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <a
              href="/data/lake/world_panel_2000_2025.parquet"
              download
              className="inline-flex items-center gap-1.5 rounded border border-[#E8C77B]/30 bg-[#E8C77B]/10 px-2.5 py-1.5 font-mono text-[11px] text-[#E8C77B] hover:bg-[#E8C77B]/20"
            >
              <Download className="h-3.5 w-3.5" />
              Parquet (2000–2025)
            </a>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[11px] text-[#8E95A2]">
            X-Axis Parameter
            <select
              value={String(xKey)}
              onChange={(e) => setXKey(e.target.value as keyof LabRow)}
              className="mt-1 w-full rounded border border-[#262B34] bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#EDEDEE]"
            >
              {PARAMS.map((p) => (
                <option key={String(p.key)} value={String(p.key)}>
                  {p.label} ({p.unit})
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] text-[#8E95A2]">
            Y-Axis Parameter
            <select
              value={String(yKey)}
              onChange={(e) => setYKey(e.target.value as keyof LabRow)}
              className="mt-1 w-full rounded border border-[#262B34] bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#EDEDEE]"
            >
              {PARAMS.map((p) => (
                <option key={String(p.key)} value={String(p.key)}>
                  {p.label} ({p.unit})
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] text-[#8E95A2]">
            Region Filter
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="mt-1 w-full rounded border border-[#262B34] bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#EDEDEE]"
            >
              {REGIONS.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end gap-4 pb-1 text-xs text-[#C4C9D4]">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={logX}
                onChange={(e) => setLogX(e.target.checked)}
                className="accent-[#E8C77B]"
              />
              Log X
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={logY}
                onChange={(e) => setLogY(e.target.checked)}
                className="accent-[#E8C77B]"
              />
              Log Y
            </label>
          </div>
        </div>

        {showSql && (
          <div className="mt-4 rounded border border-[#262B34] bg-[#0F1115] p-3">
            <div className="mb-1.5 flex items-center justify-between text-[10px] text-[#8E95A2]">
              <span>Reproducible DuckDB SQL over Parquet Lake (4,238 rows, 2000–2025)</span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(sqlQuery);
                  setCopiedSql(true);
                  setTimeout(() => setCopiedSql(false), 1500);
                }}
                className="inline-flex items-center gap-1 text-[#E8C77B] hover:underline"
              >
                <Copy className="h-3 w-3" />
                {copiedSql ? "Copied" : "Copy SQL"}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[#C4C9D4]">
              {sqlQuery}
            </pre>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="rounded-lg border border-[#262B34] bg-[#161920] p-4 xl:col-span-8">
          {loading ? (
            <div className="flex h-80 items-center justify-center font-mono text-xs text-[#8E95A2]">
              Loading compact panel…
            </div>
          ) : (
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const gx = padL + t * (W - padL - padR);
                const gy = H - padB - t * (H - padT - padB);
                const xLabel = minX + t * (maxX - minX);
                const yLabel = minY + t * (maxY - minY);
                return (
                  <g key={t}>
                    <line x1={padL} y1={gy} x2={W - padR} y2={gy} stroke="#20242D" strokeWidth={1} />
                    <line x1={gx} y1={padT} x2={gx} y2={H - padB} stroke="#1B1F27" strokeWidth={1} />
                    <text x={padL - 6} y={gy + 3} fontSize={9} fill="#8E95A2" textAnchor="end" fontFamily="monospace">
                      {logY ? (10 ** yLabel).toFixed(1) : yLabel.toFixed(1)}
                    </text>
                    <text x={gx} y={H - padB + 14} fontSize={9} fill="#8E95A2" textAnchor="middle" fontFamily="monospace">
                      {logX ? (10 ** xLabel).toFixed(1) : xLabel.toFixed(1)}
                    </text>
                  </g>
                );
              })}

              {/* OLS fit line */}
              {stats && (
                <line
                  x1={sx(minX)}
                  y1={sy(stats.slope * minX + stats.intercept)}
                  x2={sx(maxX)}
                  y2={sy(stats.slope * maxX + stats.intercept)}
                  stroke="#E8C77B"
                  strokeOpacity={0.45}
                  strokeDasharray="4,4"
                  strokeWidth={1.5}
                />
              )}

              {/* Scatter dots */}
              {plotted.map((p) => {
                const isIndia = p.row.iso3 === "IND";
                const isSel = selected?.iso3 === p.row.iso3;
                return (
                  <g key={p.row.iso3} className="cursor-pointer" onClick={() => setSelected(p.row)}>
                    <circle
                      cx={sx(p.x)}
                      cy={sy(p.y)}
                      r={isSel ? 6 : isIndia ? 5 : 3.5}
                      fill={isIndia || isSel ? "#E8C77B" : "#6DAE86"}
                      fillOpacity={isSel || isIndia ? 1 : 0.72}
                      stroke={isSel ? "#EDEDEE" : "#0F1115"}
                      strokeWidth={isSel ? 1.5 : 0.8}
                    >
                      <title>
                        {p.row.name}: {xMeta.label}={p.rawX}, {yMeta.label}={p.rawY}
                      </title>
                    </circle>
                    {(isIndia || isSel) && (
                      <text
                        x={sx(p.x) + 8}
                        y={sy(p.y) + 3}
                        fontSize={10}
                        fill="#EDEDEE"
                        fontFamily="monospace"
                      >
                        {p.row.iso3}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Axis Labels */}
              <text x={(padL + W - padR) / 2} y={H - 8} fontSize={10} fill="#C4C9D4" textAnchor="middle">
                {xMeta.label} ({xMeta.unit}){logX ? " [log₁₀]" : ""}
              </text>
              <text
                transform={`translate(14, ${(padT + H - padB) / 2}) rotate(-90)`}
                fontSize={10}
                fill="#C4C9D4"
                textAnchor="middle"
              >
                {yMeta.label} ({yMeta.unit}){logY ? " [log₁₀]" : ""}
              </text>
            </svg>
          )}
        </section>

        <section className="space-y-4 rounded-lg border border-[#262B34] bg-[#161920] p-4 xl:col-span-4">
          <div>
            <h2 className="text-xs font-medium text-[#EDEDEE]">Correlation Summary</h2>
            <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs">
              <div className="rounded border border-[#262B34] bg-[#0F1115] p-2.5">
                <div className="text-[10px] text-[#8E95A2]">Pearson r</div>
                <div className="text-base font-semibold text-[#EDEDEE]">
                  {stats ? stats.r.toFixed(3) : "—"}
                </div>
              </div>
              <div className="rounded border border-[#262B34] bg-[#0F1115] p-2.5">
                <div className="text-[10px] text-[#8E95A2]">R²</div>
                <div className="text-base font-semibold text-[#E8C77B]">
                  {stats ? stats.r2.toFixed(3) : "—"}
                </div>
              </div>
              <div className="rounded border border-[#262B34] bg-[#0F1115] p-2.5">
                <div className="text-[10px] text-[#8E95A2]">Sample (n)</div>
                <div className="text-sm font-semibold text-[#EDEDEE]">{plotted.length}</div>
              </div>
              <div className="rounded border border-[#262B34] bg-[#0F1115] p-2.5">
                <div className="text-[10px] text-[#8E95A2]">Slope</div>
                <div className="text-sm font-semibold text-[#EDEDEE]">
                  {stats ? stats.slope.toFixed(3) : "—"}
                </div>
              </div>
            </div>
          </div>

          {selected && (
            <div className="rounded border border-[#262B34] bg-[#0F1115] p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#EDEDEE]">{selected.name}</span>
                <span className="font-mono text-[10px] text-[#E8C77B]">{selected.iso3}</span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1 font-mono text-[11px] text-[#C4C9D4]">
                <div>X: {selected[xKey] ?? "—"}</div>
                <div>Y: {selected[yKey] ?? "—"}</div>
                <div>CO₂: {selected.co2_mt?.toFixed(1) ?? "—"} Mt</div>
                <div>Spread: {selected.spread_pct?.toFixed(1) ?? "—"}%</div>
              </div>
            </div>
          )}

          <div>
            <h3 className="mb-1.5 text-[11px] font-medium text-[#8E95A2]">
              Largest Regression Outliers
            </h3>
            <div className="space-y-1.5">
              {outliers.map((o) => (
                <button
                  key={o.row.iso3}
                  type="button"
                  onClick={() => setSelected(o.row)}
                  className="flex w-full items-center justify-between rounded border border-[#20242D] bg-[#0F1115] px-2.5 py-1.5 text-left text-[11px] hover:border-[#3A4150]"
                >
                  <span className="text-[#EDEDEE]">
                    {o.row.name}{" "}
                    <span className="font-mono text-[10px] text-[#6B7280]">{o.row.iso3}</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#E8C77B]">
                    {o.residual >= 0 ? "+" : ""}
                    {o.residual.toFixed(2)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
