"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";

interface LiveCountryReading {
  fetched_at: string;
  open_meteo: {
    url: string;
    carbon_dioxide_ppm: number | null;
    methane_ug_m3: number | null;
    nitrogen_dioxide_ug_m3: number | null;
    pm2_5_ug_m3: number | null;
    observed_at: string | null;
  } | null;
}

const APPROX_COORDS: Record<string, [number, number]> = {
  AFG: [34.5, 69.2], DZA: [36.7, 3.0], AGO: [-8.8, 13.2], ARG: [-34.6, -58.4],
  AUS: [-33.9, 151.2], AUT: [48.2, 16.4], AZE: [40.4, 49.9], BGD: [23.8, 90.4],
  BEL: [50.8, 4.3], BOL: [-16.5, -68.1], BRA: [-23.5, -46.6], BGR: [42.7, 23.3],
  CAN: [43.7, -79.4], CHL: [-33.4, -70.6], CHN: [39.9, 116.4], COL: [4.7, -74.1],
  COD: [-4.3, 15.3], CZE: [50.1, 14.4], DNK: [55.7, 12.6], EGY: [30.0, 31.2],
  ETH: [9.0, 38.7], FIN: [60.2, 24.9], FRA: [48.9, 2.3], DEU: [52.5, 13.4],
  GHA: [5.6, -0.2], GRC: [38.0, 23.7], HUN: [47.5, 19.0], IND: [28.6, 77.2],
  IDN: [-6.2, 106.8], IRN: [35.7, 51.4], IRQ: [33.3, 44.4], IRL: [53.3, -6.3],
  ISR: [32.1, 34.8], ITA: [41.9, 12.5], JPN: [35.7, 139.7], KAZ: [51.1, 71.4],
  KEN: [-1.3, 36.8], KWT: [29.4, 47.9], LBY: [32.9, 13.2], MYS: [3.1, 101.7],
  MEX: [19.4, -99.1], MNG: [47.9, 106.9], MAR: [34.0, -6.8], NLD: [52.4, 4.9],
  NZL: [-41.3, 174.8], NGA: [6.5, 3.4], NOR: [59.9, 10.7], OMN: [23.6, 58.4],
  PAK: [33.7, 73.0], PER: [-12.0, -77.0], PHL: [14.6, 121.0], POL: [52.2, 21.0],
  PRT: [38.7, -9.1], QAT: [25.3, 51.5], ROU: [44.4, 26.1], RUS: [55.8, 37.6],
  SAU: [24.7, 46.7], ZAF: [-26.2, 28.0], KOR: [37.6, 127.0], ESP: [40.4, -3.7],
  LKA: [6.9, 79.9], SDN: [15.6, 32.5], SWE: [59.3, 18.1], CHE: [46.9, 7.4],
  TWN: [25.0, 121.5], TZA: [-6.8, 39.3], THA: [13.8, 100.5], TUN: [36.8, 10.2],
  TUR: [39.9, 32.9], UKR: [50.4, 30.5], ARE: [24.5, 54.4], GBR: [51.5, -0.1],
  USA: [38.9, -77.0], UZB: [41.3, 69.2], VEN: [10.5, -66.9], VNM: [21.0, 105.8],
  YEM: [15.4, 44.2], ZMB: [-15.4, 28.3], ZWE: [-17.8, 31.1],
};

function fmt(val: number | null | undefined, suffix = "", digits = 1): string {
  if (val == null || !Number.isFinite(val)) return "—";
  return `${val.toFixed(digits)}${suffix}`;
}

export function CountryInspector() {
  const { selectedCountry, selectedCoords } = useCarbonRisk();
  const [liveReading, setLiveReading] = useState<LiveCountryReading | null>(null);
  const [fetchingLive, setFetchingLive] = useState(false);

  useEffect(() => {
    if (!selectedCountry) return setLiveReading(null);
    const coords =
      selectedCountry.label_lat != null && selectedCountry.label_lon != null
        ? ([selectedCountry.label_lat, selectedCountry.label_lon] as [number, number])
        : APPROX_COORDS[selectedCountry.iso3] ?? selectedCoords;
    if (!coords) return setLiveReading(null);

    let cancelled = false;
    setFetchingLive(true);
    fetch(`/api/live?lat=${coords[0]}&lon=${coords[1]}&iso3=${encodeURIComponent(selectedCountry.iso3)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: LiveCountryReading | null) => {
        if (!cancelled) setLiveReading(data);
      })
      .catch(() => {
        if (!cancelled) setLiveReading(null);
      })
      .finally(() => {
        if (!cancelled) setFetchingLive(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCountry, selectedCoords]);

  if (!selectedCountry) {
    return (
      <aside className="flex h-full items-center justify-center rounded-lg border border-[#262B34] bg-[#161920] p-6 text-xs text-[#8E95A2]">
        Click any country on the map or table to inspect parameters and verified sources.
      </aside>
    );
  }

  const c = selectedCountry;
  const tri = c.triangulation;
  const fuel = c.fuel_breakdown_mt;

  const statusColor =
    tri?.agreement_status === "CONFIRMED"
      ? "text-[#89C29F]"
      : tri?.agreement_status === "MODERATE_VARIANCE"
      ? "text-[#C4C9D4]"
      : "text-[#E8C77B]";

  const metrics = [
    { label: "Per capita CO₂", val: fmt(c.per_capita_tco2e, " t", 2) },
    { label: "YoY CO₂ growth", val: c.co2_growth_pct != null ? `${c.co2_growth_pct >= 0 ? "+" : ""}${c.co2_growth_pct.toFixed(1)}%` : "—" },
    { label: "Share of world", val: fmt(c.share_global_co2_pct, "%", 2) },
    { label: "Cumulative CO₂", val: fmt(c.cumulative_co2_gt, " Gt", 2) },
    { label: "Population", val: fmt(c.population_m, "M", 1) },
    { label: "GDP intensity", val: c.gdp_intensity_t_musd != null ? `${c.gdp_intensity_t_musd} t/$M` : "—" },
    { label: "Renewables", val: fmt(c.renewable_share_pct, "%", 1) },
    { label: "Forest cover", val: fmt(c.forest_area_pct, "%", 1) },
    { label: "PM2.5 avg", val: fmt(c.pm25_ug_m3, " µg", 1) },
    { label: "Primary energy", val: fmt(c.primary_energy_twh, " TWh", 0) },
    { label: "Land-use CO₂", val: c.land_use_change_co2_mt != null ? `${c.land_use_change_co2_mt >= 0 ? "+" : ""}${Math.round(c.land_use_change_co2_mt)} Mt` : "—" },
    {
      label: c.ch4_split_method === "subsector_derived" ? "CH₄ (subsector)" : "CH₄ (default)",
      val: `${c.methane_share_pct.toFixed(1)}%`,
    },
    { label: "Grid intensity", val: c.grid_intensity_gco2_kwh != null ? `${c.grid_intensity_gco2_kwh} g/kWh` : "—" },
    { label: "Completeness", val: c.completeness_pct != null ? `${c.completeness_pct}%` : "—" },
  ];

  const series = c.co2_series ?? [];
  let sparkPath = "";
  if (series.length >= 2) {
    const vals = series.map((p) => p.co2_mt);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(maxV - minV, 1e-6);
    sparkPath = series
      .map((p, idx) => {
        const x = (idx / (series.length - 1)) * 220;
        const y = 34 - ((p.co2_mt - minV) / span) * 28;
        return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }

  const fuels = [
    { label: "Coal", val: fuel?.coal },
    { label: "Oil", val: fuel?.oil },
    { label: "Gas", val: fuel?.gas },
    { label: "Cement", val: fuel?.cement },
    { label: "Flaring", val: fuel?.flaring },
  ];

  return (
    <aside className="flex h-full flex-col justify-between gap-3 rounded-lg border border-[#262B34] bg-[#161920] p-4">
      <div className="space-y-2.5">
        <div className="border-b border-[#262B34] pb-2">
          <div className="text-[11px] text-[#8E95A2]">
            {c.region} · {c.iso3}
          </div>
          <h3 className="text-lg font-semibold text-[#EDEDEE]">{c.name}</h3>
        </div>

        {/* Live Atmospheric Reading */}
        <div className="rounded border border-[#262B34] bg-[#0F1115] px-2.5 py-1.5 text-[11px]">
          <div className="flex items-center justify-between text-[#8E95A2]">
            <span>Live air column (CAMS)</span>
            <a
              href="https://open-meteo.com/en/docs/air-quality-api"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[10px] hover:text-[#E8C77B]"
            >
              Open-Meteo <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 font-mono text-[11px] tabular-nums">
            {fetchingLive ? (
              <span className="text-[10px] text-[#6B7280]">Loading live reading…</span>
            ) : liveReading?.open_meteo ? (
              <>
                <span className="text-[#EDEDEE]">CO₂ {liveReading.open_meteo.carbon_dioxide_ppm ?? "—"} ppm</span>
                <span className="text-[#C4C9D4]">CH₄ {liveReading.open_meteo.methane_ug_m3 ?? "—"} µg/m³</span>
                <span className="text-[#8E95A2]">PM2.5 {liveReading.open_meteo.pm2_5_ug_m3 ?? "—"}</span>
              </>
            ) : (
              <span className="text-[10px] text-[#6B7280]">Unavailable for this coordinate</span>
            )}
          </div>
        </div>

        {/* 2015-2025 CO2 Trend Sparkline */}
        {series.length >= 2 && (
          <div className="rounded border border-[#262B34] bg-[#0F1115] px-2.5 py-1.5">
            <div className="mb-1 flex items-center justify-between text-[10px] text-[#8E95A2]">
              <span>
                CO₂ trend ({series[0].year}–{series[series.length - 1].year})
              </span>
              <span className="font-mono text-[#EDEDEE] tabular-nums">
                {series[0].co2_mt.toFixed(0)} → {series[series.length - 1].co2_mt.toFixed(0)} Mt
              </span>
            </div>
            <svg viewBox="0 0 220 38" className="h-9 w-full" role="img" aria-label={`CO2 trend for ${c.name}`}>
              <path d={sparkPath} fill="none" stroke="#6DAE86" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        )}

        {/* Core Parameters */}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
          {metrics.map((m) => (
            <div key={m.label} className="flex items-baseline justify-between gap-1 border-b border-[#222730] pb-0.5">
              <dt className="text-[#8E95A2]">{m.label}</dt>
              <dd className={`font-mono tabular-nums ${m.val === "—" ? "text-[#525A68]" : "text-[#EDEDEE]"}`}>
                {m.val}
              </dd>
            </div>
          ))}
        </dl>

        {/* Fuel Breakdown (OWID/GCP live) */}
        <div className="rounded border border-[#262B34] bg-[#0F1115] px-2.5 py-1.5">
          <div className="mb-1 text-[10px] uppercase tracking-wider text-[#8E95A2]">
            Fuel &amp; process CO₂ (Mt)
          </div>
          <div className="grid grid-cols-5 gap-1 text-center font-mono text-[10px] tabular-nums">
            {fuels.map((f) => (
              <div key={f.label}>
                <div className="text-[#6B7280]">{f.label}</div>
                <div className="text-[#EDEDEE]">{f.val != null ? Math.round(f.val) : "—"}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Climate TRACE v6 Ranking & Top Subsectors */}
        {c.climate_trace && (
          <div className="rounded border border-[#262B34] bg-[#0F1115] px-2.5 py-2">
            <div className="mb-1 flex items-center justify-between text-[10px]">
              <span className="uppercase tracking-wider text-[#8E95A2]">
                Climate TRACE v6 · Rank #{c.climate_trace.rank ?? "—"}
              </span>
              <span className="font-mono text-[#C4C9D4] tabular-nums">
                100yr {c.climate_trace.co2e_100yr_mt.toFixed(0)} · 20yr {c.climate_trace.co2e_20yr_mt.toFixed(0)} Mt
              </span>
            </div>
            {c.climate_trace.top_subsectors.length > 0 && (
              <div className="mt-1.5 space-y-1">
                {c.climate_trace.top_subsectors.slice(0, 4).map((s) => {
                  const maxEm = c.climate_trace!.top_subsectors[0].emissions_mt || 1;
                  const pct = Math.min(100, Math.round((s.emissions_mt / maxEm) * 100));
                  return (
                    <div key={s.sector} className="text-[10px]">
                      <div className="flex justify-between gap-2 text-[#C4C9D4]">
                        <span className="truncate capitalize">{s.sector.replaceAll("-", " ")}</span>
                        <span className="font-mono text-[#E8C77B] tabular-nums">
                          {s.emissions_mt.toFixed(1)} Mt
                        </span>
                      </div>
                      <div className="mt-0.5 h-1 w-full rounded bg-[#1C2029]">
                        <div className="h-1 rounded bg-[#6DAE86]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Multi-Source Authentication Matrix */}
      <div className="rounded border border-[#262B34] bg-[#0F1115] p-2.5 text-[11px]">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-wider text-[#8E95A2]">
            CO₂ Sources (Verified Links)
          </span>
          <span className={`font-mono text-[10px] font-semibold ${statusColor}`}>
            {tri?.agreement_status ?? "UNAVAILABLE"}
            {tri?.spread_pct != null && tri.source_count >= 2 ? ` · ${tri.spread_pct.toFixed(1)}%` : ""}
          </span>
        </div>

        {tri && tri.estimates.length > 0 ? (
          <div className="space-y-1 font-mono text-[10px] tabular-nums">
            {tri.estimates.map((e) => (
              <div key={e.source_id} className="flex items-center justify-between gap-2">
                <a
                  href={e.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 truncate text-[#C4C9D4] hover:text-[#E8C77B]"
                >
                  {e.source_name}
                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                </a>
                <span className="whitespace-nowrap text-[#EDEDEE]">
                  {e.value_mt_co2.toFixed(1)} Mt <span className="text-[#6B7280]">({e.year ?? "—"})</span>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[10px] text-[#6B7280]">No source data matched this ISO.</p>
        )}
      </div>
    </aside>
  );
}
