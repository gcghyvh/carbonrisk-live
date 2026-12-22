"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download } from "lucide-react";
import { geoCentroid, geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import worldAtlas from "world-atlas/countries-110m.json";
import { useCarbonRisk } from "@/context/CarbonRiskContext";
import { downloadSvgMapPosterPng } from "@/lib/exportCard";
import type { GlobalCountryRecord, MapMetricKey } from "@/lib/types";

interface MetricConfig {
  key: MapMetricKey;
  label: string;
  description: string;
  logScale?: boolean;
  getValue: (c: GlobalCountryRecord) => number | null;
  format: (v: number) => string;
}

const METRICS: MetricConfig[] = [
  {
    key: "emissions",
    label: "Total emissions (MtCO₂e)",
    description: "Triangulated annual CO₂ + multi-gas total across 163 nations (log brightness scale).",
    logScale: true,
    getValue: (c) => c.statutory_mtco2e,
    format: (v) => `${v >= 1000 ? `${(v / 1000).toFixed(2)} Gt` : `${v < 10 ? v.toFixed(1) : Math.round(v)} Mt`}`,
  },
  {
    key: "corroboration_spread_pct",
    label: "Source disagreement (%)",
    description: "Spread across Climate TRACE v6, World Bank/EDGAR, and OWID/GCP.",
    getValue: (c) => c.triangulation?.spread_pct ?? null,
    format: (v) => `${v.toFixed(1)}%`,
  },
  {
    key: "per_capita_tco2e",
    label: "Per-capita CO₂ (t/person)",
    description: "Annual CO₂ emissions per resident (OWID / Global Carbon Project).",
    logScale: true,
    getValue: (c) => c.per_capita_tco2e,
    format: (v) => `${v.toFixed(1)} t`,
  },
  {
    key: "renewable_share_pct",
    label: "Renewable energy share (%)",
    description: "Renewable share of total final energy consumption (World Bank live).",
    getValue: (c) => c.renewable_share_pct,
    format: (v) => `${Math.round(v)}%`,
  },
  {
    key: "forest_area_pct",
    label: "Forest cover (% of land)",
    description: "National forest land share (World Bank live).",
    getValue: (c) => c.forest_area_pct ?? null,
    format: (v) => `${Math.round(v)}%`,
  },
  {
    key: "pm25_ug_m3",
    label: "PM2.5 air pollution (µg/m³)",
    description: "Mean annual population-weighted PM2.5 exposure (World Bank live).",
    getValue: (c) => c.pm25_ug_m3 ?? null,
    format: (v) => `${v.toFixed(1)} µg/m³`,
  },
  {
    key: "cumulative_co2_gt",
    label: "Cumulative historical CO₂ (Gt)",
    description: "Cumulative fossil & cement CO₂ emissions (OWID / GCP).",
    logScale: true,
    getValue: (c) => c.cumulative_co2_gt ?? null,
    format: (v) => `${v.toFixed(1)} Gt`,
  },
  {
    key: "co2_growth_pct",
    label: "Year-over-year CO₂ growth (%)",
    description: "Latest annual CO₂ growth rate (OWID / GCP).",
    getValue: (c) => c.co2_growth_pct ?? null,
    format: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`,
  },
  {
    key: "land_use_change_co2_mt",
    label: "Land-use change CO₂ (Mt)",
    description: "Net LULUCF CO₂ flux (explains satellite vs fossil gaps).",
    getValue: (c) => c.land_use_change_co2_mt ?? null,
    format: (v) => `${v >= 0 ? "+" : ""}${Math.round(v)} Mt`,
  },
  {
    key: "methane_share_pct",
    label: "Methane share (%)",
    description: "CH₄ share of total CO₂e inventory.",
    getValue: (c) => c.methane_share_pct,
    format: (v) => `${v.toFixed(1)}%`,
  },
  {
    key: "grid_intensity_gco2_kwh",
    label: "Grid intensity (gCO₂/kWh)",
    description: "Electricity carbon intensity (Ember baseline; partial coverage).",
    getValue: (c) => c.grid_intensity_gco2_kwh,
    format: (v) => `${Math.round(v)} g/kWh`,
  },
  {
    key: "domestic_carbon_price_usd",
    label: "Domestic carbon price ($/t)",
    description: "National/regional compliance carbon price where mapped.",
    getValue: (c) => c.domestic_carbon_price_usd,
    format: (v) => (v > 0 ? `$${v.toFixed(1)}` : "None"),
  },
];

const MAP_PALETTES = [
  {
    id: "luminance",
    label: "Luminance Gold",
    swatch: "#E8C77B",
    stops: [
      [0.0, [26, 36, 48]],
      [0.22, [34, 71, 88]],
      [0.45, [52, 118, 119]],
      [0.68, [109, 174, 134]],
      [0.86, [202, 214, 120]],
      [1.0, [246, 233, 184]],
    ] as Array<[number, [number, number, number]]>,
  },
  {
    id: "terracotta",
    label: "Warm Terracotta",
    swatch: "#E07A5F",
    stops: [
      [0.0, [28, 28, 34]],
      [0.3, [76, 49, 49]],
      [0.6, [154, 79, 64]],
      [0.85, [224, 122, 95]],
      [1.0, [246, 206, 175]],
    ] as Array<[number, [number, number, number]]>,
  },
  {
    id: "monsoon",
    label: "Monsoon Teal",
    swatch: "#5CB8B2",
    stops: [
      [0.0, [22, 30, 38]],
      [0.3, [30, 62, 74]],
      [0.6, [54, 122, 126]],
      [0.85, [92, 184, 178]],
      [1.0, [206, 240, 232]],
    ] as Array<[number, [number, number, number]]>,
  },
] as const;

function sampleRampColor(t: number, stops: Array<[number, [number, number, number]]>): string {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i - 1];
    const [t2, c2] = stops[i];
    if (clamped <= t2) {
      const f = (clamped - t1) / Math.max(t2 - t1, 1e-6);
      const r = Math.round(c1[0] + (c2[0] - c1[0]) * f);
      const g = Math.round(c1[1] + (c2[1] - c1[1]) * f);
      const b = Math.round(c1[2] + (c2[2] - c1[2]) * f);
      return `rgb(${r}, ${g}, ${b})`;
    }
  }
  const last = stops[stops.length - 1][1];
  return `rgb(${last[0]}, ${last[1]}, ${last[2]})`;
}

const SVG_WIDTH = 960;
const SVG_HEIGHT = 480;

export function GlobalChoroplethMap() {
  const { bundle, mapMetric, setMapMetric, selectedCountry, setSelectedCountry, setSelectedCoords } = useCarbonRisk();
  const [indiaOfficial, setIndiaOfficial] = useState<Feature<Geometry> | null>(null);
  const [paletteId, setPaletteId] = useState<(typeof MAP_PALETTES)[number]["id"]>("luminance");
  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePalette = MAP_PALETTES.find((p) => p.id === paletteId) ?? MAP_PALETTES[0];
  const [hovered, setHovered] = useState<{
    name: string;
    record?: GlobalCountryRecord;
    x: number;
    y: number;
  } | null>(null);

  // Load official complete India composite boundary (incl. Jammu & Kashmir, Ladakh, Aksai Chin, Arunachal Pradesh)
  useEffect(() => {
    fetch("/data/india_official.geojson")
      .then((r) => (r.ok ? r.json() : null))
      .then((fc: FeatureCollection<Geometry> | null) => {
        if (fc?.features?.[0]) setIndiaOfficial(fc.features[0]);
      })
      .catch(() => {});
  }, []);

  const metricCfg = METRICS.find((m) => m.key === mapMetric) ?? METRICS[0];

  const { features, projection, pathGen } = useMemo(() => {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection<{ name?: string }> }>;
    const fc = feature(topo, topo.objects.countries) as FeatureCollection<Geometry, { name?: string }>;
    // Exclude Antarctica (010) and Natural Earth's cropped India polygon (356); render official India boundary on top
    const filtered: FeatureCollection<Geometry, { name?: string }> = {
      type: "FeatureCollection",
      features: fc.features.filter((f) => String(f.id) !== "010"),
    };
    const proj = geoNaturalEarth1().fitExtent(
      [
        [10, 12],
        [SVG_WIDTH - 10, SVG_HEIGHT - 12],
      ],
      filtered
    );
    return {
      features: filtered.features.filter((f) => String(f.id) !== "356"),
      projection: proj,
      pathGen: geoPath(proj),
    };
  }, []);

  const { byNumericId, minVal, maxVal, reportedCount } = useMemo(() => {
    const map = new Map<string, GlobalCountryRecord>();
    if (!bundle) return { byNumericId: map, minVal: 0, maxVal: 1, reportedCount: 0 };
    let lo = Infinity;
    let hi = -Infinity;
    let count = 0;
    for (const c of bundle.globalCountries) {
      map.set(c.numeric_id.padStart(3, "0"), c);
      const v = metricCfg.getValue(c);
      if (v === null || !Number.isFinite(v)) continue;
      count += 1;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return {
      byNumericId: map,
      minVal: Number.isFinite(lo) ? lo : 0,
      maxVal: Number.isFinite(hi) && hi > lo ? hi : 1,
      reportedCount: count,
    };
  }, [bundle, metricCfg]);

  const normalize = (v: number): number => {
    if (metricCfg.logScale) {
      const a = Math.log1p(Math.max(0, minVal));
      const b = Math.log1p(Math.max(0, maxVal));
      return b > a ? (Math.log1p(Math.max(0, v)) - a) / (b - a) : 0;
    }
    const cappedHi = metricCfg.key === "corroboration_spread_pct" ? Math.min(maxVal, 80) : maxVal;
    return cappedHi > minVal ? (Math.min(v, cappedHi) - minVal) / (cappedHi - minVal) : 0;
  };

  if (!bundle) return null;

  const indiaRec = byNumericId.get("356");
  const indiaVal = indiaRec ? metricCfg.getValue(indiaRec) : null;
  const indiaFill =
    indiaVal !== null && Number.isFinite(indiaVal)
      ? sampleRampColor(normalize(indiaVal), activePalette.stops)
      : "#181C23";
  const indiaSelected = Boolean(indiaRec && selectedCountry?.iso3 === "IND");

  const labeledCountries = bundle.globalCountries.filter(
    (c) => c.show_label && c.label_lon != null && c.label_lat != null
  );
  const gradientCss = `linear-gradient(90deg, ${activePalette.stops
    .map(([pos, [r, g, b]]) => `rgb(${r},${g},${b}) ${Math.round(pos * 100)}%`)
    .join(", ")})`;

  const topCountry = useMemo(() => {
    let best: { name: string; val: number } | null = null;
    for (const c of bundle.globalCountries) {
      const v = metricCfg.getValue(c);
      if (v == null || !Number.isFinite(v)) continue;
      if (!best || v > best.val) best = { name: c.name, val: v };
    }
    return best;
  }, [bundle, metricCfg]);

  const offsetMap: Record<string, [number, number]> = {
    SAU: [-8, 2],
    ARE: [22, 4],
    KOR: [-12, 6],
    JPN: [20, -2],
    GBR: [-14, -4],
    DEU: [4, -4],
    ETH: [6, 3],
    ZAF: [0, 6],
    PAK: [-8, -2],
  };

  return (
    <section
      aria-label="Global Carbon Luminance Choropleth"
      className="flex flex-col rounded-lg border border-[#262B34] bg-[#161920] p-4"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-[#EDEDEE]">{metricCfg.label}</h2>
            {topCountry && (
              <span className="rounded bg-[#0F1115] px-1.5 py-0.5 font-mono text-[10px] text-[#E8C77B]">
                Highest: {topCountry.name} ({metricCfg.format(topCountry.val)})
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#8E95A2]">
            {indiaVal != null ? `India: ${metricCfg.format(indiaVal)} · ` : ""}
            {metricCfg.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1" title="Color ramp palette">
            {MAP_PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={p.label}
                title={p.label}
                onClick={() => setPaletteId(p.id)}
                className={`h-3.5 w-3.5 rounded-full border transition-transform ${
                  paletteId === p.id ? "scale-110 border-[#EDEDEE]" : "border-[#2F3643]"
                }`}
                style={{ backgroundColor: p.swatch }}
              />
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#8E95A2]">
            <span className="sr-only">Select map parameter</span>
            <select
              value={mapMetric}
              onChange={(e) => setMapMetric(e.target.value as MapMetricKey)}
              className="rounded border border-[#2F3643] bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#EDEDEE] focus:border-[#E8C77B] focus:outline-none"
            >
              {METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            title="Download poster PNG"
            onClick={() => {
              if (!svgRef.current) return;
              downloadSvgMapPosterPng(
                svgRef.current,
                `cavea-atlas-${mapMetric}.png`,
                metricCfg.label,
                metricCfg.description,
                `Range: ${metricCfg.format(minVal)} → ${metricCfg.format(maxVal)} · ${reportedCount}/${bundle.globalCountries.length} reporting`
              );
            }}
            className="inline-flex items-center gap-1 rounded border border-[#2F3643] bg-[#0F1115] px-2 py-1.5 text-[11px] text-[#C4C9D4] hover:border-[#3A4150] hover:text-[#EDEDEE]"
          >
            <Download className="h-3 w-3" />
            <span className="hidden sm:inline">PNG</span>
          </button>
        </div>
      </div>

      <div
        className="relative overflow-hidden rounded-md border border-[#222730] bg-[#0F1115]"
        onMouseLeave={() => setHovered(null)}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="block h-auto w-full select-none"
          role="img"
          aria-label={`World map colored by brightness representing ${metricCfg.label}`}
        >
          {/* All countries except India (rendered cleanly on top with official full boundary) */}
          <g>
            {features.map((feat, idx) => {
              const id = String(feat.id ?? "").padStart(3, "0");
              const rec = byNumericId.get(id);
              const d = pathGen(feat) ?? "";
              const isSelected = Boolean(rec && selectedCountry?.numeric_id === rec.numeric_id);
              const val = rec ? metricCfg.getValue(rec) : null;
              const fill =
                val !== null && Number.isFinite(val)
                  ? sampleRampColor(normalize(val), activePalette.stops)
                  : "#181C23";
              const fallbackName = feat.properties?.name ?? "Unmonitored territory";

              return (
                <path
                  key={`${id}-${idx}`}
                  d={d}
                  fill={fill}
                  stroke={isSelected ? "#FFFFFF" : "#0F1115"}
                  strokeWidth={isSelected ? 1.5 : 0.55}
                  className={rec ? "cursor-pointer transition-opacity hover:opacity-85" : "opacity-90"}
                  onClick={() => {
                    if (rec) {
                      setSelectedCountry(rec);
                      const [lon, lat] = geoCentroid(feat);
                      if (Number.isFinite(lat) && Number.isFinite(lon)) {
                        setSelectedCoords([Number(lat.toFixed(2)), Number(lon.toFixed(2))]);
                      }
                    }
                  }}
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    if (!rect) return;
                    setHovered({
                      name: rec ? rec.name : fallbackName,
                      record: rec,
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }}
                />
              );
            })}
          </g>

          {/* Official complete India boundary (incl. Jammu & Kashmir, Ladakh, Aksai Chin, Arunachal Pradesh) */}
          {indiaOfficial && (
            <path
              d={pathGen(indiaOfficial) ?? ""}
              fill={indiaFill}
              stroke={indiaSelected ? "#FFFFFF" : "#0F1115"}
              strokeWidth={indiaSelected ? 1.6 : 0.7}
              className="cursor-pointer transition-opacity hover:opacity-90"
              onClick={() => {
                if (indiaRec) {
                  setSelectedCountry(indiaRec);
                  setSelectedCoords([22.0, 79.0]);
                }
              }}
              onMouseMove={(e) => {
                const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                if (!rect) return;
                setHovered({
                  name: "India",
                  record: indiaRec,
                  x: e.clientX - rect.left,
                  y: e.clientY - rect.top,
                });
              }}
            />
          )}

          {/* Clean English Labels */}
          <g className="pointer-events-none">
            {labeledCountries.map((c) => {
              const pt = projection([c.label_lon as number, c.label_lat as number]);
              if (!pt) return null;
              const [dx, dy] = offsetMap[c.iso3] ?? [0, 0];
              const rawV = metricCfg.getValue(c);
              const bright = rawV !== null && normalize(rawV) > 0.65;
              const labelText =
                c.iso3 === "USA"
                  ? "USA"
                  : c.iso3 === "ARE"
                  ? "UAE"
                  : c.iso3 === "GBR"
                  ? "UK"
                  : c.iso3 === "KOR"
                  ? "S. Korea"
                  : c.iso3 === "COD"
                  ? "DRC"
                  : c.name;

              return (
                <text
                  key={c.iso3}
                  x={pt[0] + dx}
                  y={pt[1] + dy}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={c.iso3 === "ARE" || c.iso3 === "GBR" || c.iso3 === "KOR" ? 7 : 8}
                  fontWeight={selectedCountry?.iso3 === c.iso3 ? 700 : 500}
                  fill={bright ? "#0F1115" : "#E5E7EB"}
                  stroke={bright ? "rgba(246,233,184,0.35)" : "rgba(15,17,21,0.85)"}
                  strokeWidth={bright ? 1.5 : 2.2}
                  paintOrder="stroke"
                >
                  {labelText}
                </text>
              );
            })}
          </g>
        </svg>

        {hovered && (
          <div
            className="pointer-events-none absolute z-20 min-w-[200px] rounded border border-[#343B48] bg-[#111318]/95 px-2.5 py-2 text-[11px] shadow-lg"
            style={{
              left: Math.min(hovered.x + 14, 520),
              top: Math.max(8, hovered.y - 12),
            }}
          >
            <div className="font-semibold text-[#EDEDEE]">{hovered.name}</div>
            {hovered.record ? (
              <div className="mt-1 space-y-0.5 font-mono text-[10px] text-[#C4C9D4] tabular-nums">
                <div className="flex justify-between gap-4">
                  <span className="text-[#8E95A2]">Value:</span>
                  <span className="font-semibold text-[#F5E9B8]">
                    {metricCfg.getValue(hovered.record) !== null
                      ? metricCfg.format(metricCfg.getValue(hovered.record) as number)
                      : "Not reported"}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#8E95A2]">Sources:</span>
                  <span>
                    {hovered.record.triangulation?.source_count ?? 0}/3 (
                    {hovered.record.triangulation?.agreement_status ?? "UNAVAILABLE"})
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-0.5 text-[10px] text-[#8E95A2]">Outside sovereign feed</div>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[#8E95A2] tabular-nums">{metricCfg.format(minVal)}</span>
          <div className="h-2.5 w-44 rounded-sm border border-[#262B34]" style={{ background: gradientCss }} />
          <span className="font-mono text-[#F5E9B8] tabular-nums">
            {metricCfg.key === "corroboration_spread_pct" && maxVal > 80
              ? "80%+"
              : metricCfg.format(maxVal)}
          </span>
          {metricCfg.logScale && <span className="text-[10px] text-[#8E95A2]">(log)</span>}
        </div>
        <span className="text-[10px] text-[#8E95A2]">
          {reportedCount}/{bundle.globalCountries.length} reporting · Official India composite boundary
        </span>
      </div>
    </section>
  );
}
