"use client";

import React from "react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";

export function KpiStrip() {
  const { bundle } = useCarbonRisk();
  if (!bundle) return null;

  const { globalCountries, summary, liveSnapshot, manifest } = bundle;
  const totalCo2Mt = globalCountries.reduce((acc, c) => acc + c.mass_co2_mt, 0);
  const totalCo2eMt = globalCountries.reduce((acc, c) => acc + c.statutory_mtco2e, 0);
  const confirmedCount = liveSnapshot?.triangulation_summary.CONFIRMED ?? 0;
  const co2Ppm = liveSnapshot?.noaa_co2_mlo_ppm?.latest_value;
  const ch4Ppb = liveSnapshot?.noaa_ch4_gl_ppb?.latest_value;
  const shaShort = manifest?.files?.["global_countries.json"]?.sha256?.slice(0, 8);

  const cards = [
    {
      label: `Aligned 2024 CO₂ (${globalCountries.length} nations)`,
      value: `${(totalCo2Mt / 1000).toFixed(2)} GtCO₂`,
      sub: `CO₂e w/ CH₄+N₂O: ${(totalCo2eMt / 1000).toFixed(2)} Gt`,
    },
    {
      label: "Same-year confirmed (2024)",
      value: `${confirmedCount} / ${globalCountries.length}`,
      sub: "≤15% spread across CT, EDGAR & GCP",
    },
    {
      label: "Atmospheric CO₂ / CH₄",
      value: co2Ppm ? `${co2Ppm.toFixed(1)} ppm` : "—",
      sub: ch4Ppb ? `Global CH₄ ${ch4Ppb.toFixed(0)} ppb (NOAA GML)` : "NOAA GML baseline",
    },
    {
      label: "Snapshot & research gate",
      value: `${summary.verified_literature_count} / ${summary.total_literature_count}`,
      sub: shaShort ? `SHA-256: ${shaShort}…` : `${summary.quarantined_literature_count} quarantined`,
    },
  ];

  return (
    <section
      aria-label="Key global metrics"
      className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-[#262B34] bg-[#262B34] sm:grid-cols-2 lg:grid-cols-4"
    >
      {cards.map((card) => (
        <div key={card.label} className="bg-[#161920] px-4 py-3.5">
          <div className="text-xs text-[#8E95A2]">{card.label}</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tracking-tight text-[#EDEDEE] tabular-nums">
            {card.value}
          </div>
          <div className="mt-1 font-mono text-[10px] text-[#8E95A2]">{card.sub}</div>
        </div>
      ))}
    </section>
  );
}
