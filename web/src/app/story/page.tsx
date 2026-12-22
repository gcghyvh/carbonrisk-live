"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";
import { downloadStoryPosterPng } from "@/lib/exportCard";
import type { GlobalCountryRecord } from "@/lib/types";

const PALETTES = [
  { id: "gold", label: "Matte Gold", accent: "#E8C77B", secondary: "#3A4958", dim: "#26303B" },
  { id: "terracotta", label: "Terracotta", accent: "#E07A5F", secondary: "#4E413E", dim: "#2E2726" },
  { id: "monsoon", label: "Monsoon Teal", accent: "#5CB8B2", secondary: "#2E4A4D", dim: "#1F2E31" },
] as const;

type Palette = (typeof PALETTES)[number];

function PixelRatioGrid({
  count,
  accent,
  label,
}: {
  count: number;
  accent: string;
  label: string;
}) {
  const full = Math.max(1, Math.min(24, Math.round(count)));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: full }).map((_, i) => (
          <span
            key={i}
            className="inline-block h-4 w-4 rounded-[3px] transition-transform hover:scale-110"
            style={{ backgroundColor: accent, opacity: 0.78 + (i % 3) * 0.08 }}
          />
        ))}
      </div>
      <div className="font-mono text-[10px] text-[#8E95A2]">{label}</div>
    </div>
  );
}

function CompareBar({
  label,
  valA,
  valB,
  unit,
  nameA,
  nameB,
  accent,
}: {
  label: string;
  valA: number | null;
  valB: number | null;
  unit: string;
  nameA: string;
  nameB: string;
  accent: string;
}) {
  const a = valA ?? 0;
  const b = valB ?? 0;
  const max = Math.max(Math.abs(a), Math.abs(b), 1e-6);
  const wA = valA != null ? Math.max(2, (Math.abs(a) / max) * 100) : 0;
  const wB = valB != null ? Math.max(2, (Math.abs(b) / max) * 100) : 0;

  return (
    <div className="space-y-1.5 rounded-md border border-[#20242D] bg-[#0F1115] p-3">
      <div className="flex items-center justify-between text-[11px] text-[#8E95A2]">
        <span>{label}</span>
        <span className="font-mono text-[10px]">{unit}</span>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-[11px]">
          <span className="w-20 shrink-0 truncate font-medium text-[#EDEDEE]">{nameA}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-[2px] bg-[#1B2029]">
            <div className="h-full rounded-[2px]" style={{ width: `${wA}%`, backgroundColor: accent }} />
          </div>
          <span className="w-16 shrink-0 text-right font-mono tabular-nums text-[#EDEDEE]">
            {valA != null ? valA.toFixed(1) : "—"}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="w-20 shrink-0 truncate text-[#C4C9D4]">{nameB}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-[2px] bg-[#1B2029]">
            <div className="h-full rounded-[2px] bg-[#4C5C6E]" style={{ width: `${wB}%` }} />
          </div>
          <span className="w-16 shrink-0 text-right font-mono tabular-nums text-[#C4C9D4]">
            {valB != null ? valB.toFixed(1) : "—"}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function StoryPage() {
  const { bundle } = useCarbonRisk();
  const [paletteId, setPaletteId] = useState<Palette["id"]>("gold");
  const [isoA, setIsoA] = useState("IND");
  const [isoB, setIsoB] = useState("USA");

  const palette = PALETTES.find((p) => p.id === paletteId) ?? PALETTES[0];

  const derived = useMemo(() => {
    if (!bundle) return null;
    const all = bundle.globalCountries;
    const byIso = (iso: string) => all.find((c) => c.iso3 === iso);
    const ind = byIso("IND");
    const usa = byIso("USA");
    const chn = byIso("CHN");
    const bra = byIso("BRA");
    const idn = byIso("IDN");
    const deu = byIso("DEU");
    const gbr = byIso("GBR");
    const rus = byIso("RUS");
    const jpn = byIso("JPN");
    const zaf = byIso("ZAF");
    const fra = byIso("FRA");

    const totalCo2 = all.reduce((s, c) => s + (c.mass_co2_mt ?? 0), 0);
    const totalCum = all.reduce((s, c) => s + (c.cumulative_co2_gt ?? 0), 0);

    const perCapPeers = [usa, chn, rus, deu, jpn, gbr, bra, ind].filter(Boolean) as GlobalCountryRecord[];
    const maxPc = Math.max(...perCapPeers.map((c) => c.per_capita_tco2e ?? 0), 1);

    const lulucfPeers = [bra, idn, usa, rus, chn, ind].filter(Boolean) as GlobalCountryRecord[];
    const maxLuAbs = Math.max(
      ...lulucfPeers.map((c) => Math.max(Math.abs(c.mass_co2_mt ?? 0), Math.abs(c.land_use_change_co2_mt ?? 0))),
      1
    );

    const gridPeers = [zaf, ind, chn, usa, deu, gbr, bra, fra]
      .filter((c): c is GlobalCountryRecord => Boolean(c && c.grid_intensity_gco2_kwh != null))
      .sort((a, b) => (b.grid_intensity_gco2_kwh ?? 0) - (a.grid_intensity_gco2_kwh ?? 0));
    const maxGrid = Math.max(...gridPeers.map((c) => c.grid_intensity_gco2_kwh ?? 0), 1);

    const spreadPeers = [...all]
      .filter((c) => (c.mass_co2_mt ?? 0) >= 150 && c.triangulation?.spread_pct != null)
      .sort((a, b) => (b.triangulation?.spread_pct ?? 0) - (a.triangulation?.spread_pct ?? 0))
      .slice(0, 6);
    const maxSpread = Math.max(...spreadPeers.map((c) => c.triangulation?.spread_pct ?? 0), 1);

    const cumulativePeers = [usa, chn, rus, deu, gbr, ind, jpn, bra]
      .filter((c): c is GlobalCountryRecord => Boolean(c && c.cumulative_co2_gt != null))
      .sort((a, b) => (b.cumulative_co2_gt ?? 0) - (a.cumulative_co2_gt ?? 0));

    const ratioUsaInd =
      usa?.per_capita_tco2e && ind?.per_capita_tco2e
        ? usa.per_capita_tco2e / ind.per_capita_tco2e
        : 6.3;

    const sortedByCo2 = [...all].sort((a, b) => b.mass_co2_mt - a.mass_co2_mt);
    const indRankTotal = sortedByCo2.findIndex((c) => c.iso3 === "IND") + 1;
    const sortedByPc = [...all]
      .filter((c) => c.per_capita_tco2e != null)
      .sort((a, b) => (b.per_capita_tco2e ?? 0) - (a.per_capita_tco2e ?? 0));
    const indRankPc = sortedByPc.findIndex((c) => c.iso3 === "IND") + 1;

    return {
      all,
      ind,
      usa,
      chn,
      bra,
      idn,
      totalCo2,
      totalCum,
      perCapPeers,
      maxPc,
      lulucfPeers,
      maxLuAbs,
      gridPeers,
      maxGrid,
      spreadPeers,
      maxSpread,
      cumulativePeers,
      ratioUsaInd,
      indRankTotal,
      indRankPc,
    };
  }, [bundle]);

  if (!bundle || !derived) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center font-mono text-xs text-[#8E95A2]">
        Loading visual essays…
      </div>
    );
  }

  const countryA = derived.all.find((c) => c.iso3 === isoA) ?? derived.ind ?? derived.all[0];
  const countryB = derived.all.find((c) => c.iso3 === isoB) ?? derived.usa ?? derived.all[1];

  const sortedOptions = [...derived.all].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-5xl space-y-6 py-2">
      {/* Editorial Hero */}
      <section className="rounded-lg border border-[#262B34] bg-[#161920] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em]" style={{ color: palette.accent }}>
            <span className="inline-block h-1.5 w-6" style={{ backgroundColor: palette.accent }} />
            Visual Data Essays · 163 Nations Aligned (2024)
          </div>

          {/* Handcrafted palette switcher (iipmaps-inspired) */}
          <div className="flex items-center gap-1.5 text-[10px] text-[#8E95A2]">
            <span>Palette</span>
            {PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.label}
                onClick={() => setPaletteId(p.id)}
                className={`h-4 w-4 rounded-full border transition-transform ${
                  paletteId === p.id ? "scale-110 border-[#EDEDEE]" : "border-[#262B34]"
                }`}
                style={{ backgroundColor: p.accent }}
              />
            ))}
          </div>
        </div>

        <h1 className="mt-4 max-w-3xl text-2xl font-bold leading-tight tracking-tight text-[#EDEDEE] sm:text-4xl">
          One planet, 163 economies — <span style={{ color: palette.accent }}>six stories</span> hidden inside the raw carbon numbers.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#8E95A2]">
          Inspired by editorial cartography and human-scale storytelling. Every card below is computed live from aligned 2024 Climate TRACE, EDGAR, and OWID/GCP snapshots — click{" "}
          <strong className="text-[#C4C9D4]">Download Card</strong> on any story for a ready-to-share PNG poster.
        </p>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold text-[#0F1115] transition-opacity hover:opacity-90"
            style={{ backgroundColor: palette.accent }}
          >
            Explore Global Atlas
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/verify"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#262B34] bg-[#0F1115] px-3.5 py-2 text-xs font-medium text-[#EDEDEE] hover:border-[#3A4150]"
          >
            Verify a Claim
          </Link>
        </div>
      </section>

      {/* STORY 1: Per-Capita Pixel Ratio */}
      <article className="rounded-lg border border-[#262B34] bg-[#161920] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: palette.accent }}>
              Story 01 · Human Scale
            </div>
            <h2 className="mt-1.5 text-xl font-bold tracking-tight text-[#EDEDEE] sm:text-2xl">
              1 average American emits as much CO₂ as{" "}
              <span className="font-mono" style={{ color: palette.accent }}>
                {derived.ratioUsaInd.toFixed(1)}
              </span>{" "}
              average Indians.
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#8E95A2]">
              India ranks <strong className="text-[#EDEDEE]">#{derived.indRankTotal}</strong> in total annual CO₂ ({derived.ind?.mass_co2_mt.toFixed(0)} Mt), yet falls to{" "}
              <strong className="text-[#EDEDEE]">#{derived.indRankPc}</strong> per person ({derived.ind?.per_capita_tco2e?.toFixed(2)} t vs USA&apos;s {derived.usa?.per_capita_tco2e?.toFixed(2)} t). Headlines rarely separate population size from individual footprint.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadStoryPosterPng("cavea-story-per-capita.png", {
                kicker: "Story 01 · Human Scale (2024)",
                headline: `1 average American emits as much CO₂ as ${derived.ratioUsaInd.toFixed(1)} Indians`,
                bigNumber: `${derived.ratioUsaInd.toFixed(1)}×`,
                bigUnit: "USA vs India per-capita CO₂",
                subline: `India ranks #${derived.indRankTotal} in total CO₂ (${derived.ind?.mass_co2_mt.toFixed(0)} Mt), yet #${derived.indRankPc} per person.`,
                rows: derived.perCapPeers.slice(0, 6).map((c) => ({
                  label: c.name,
                  value: `${c.per_capita_tco2e?.toFixed(1) ?? "—"} t`,
                  ratio: (c.per_capita_tco2e ?? 0) / derived.maxPc,
                  highlight: c.iso3 === "IND" || c.iso3 === "USA",
                })),
                footerSource: "OWID / Global Carbon Project (2024 aligned)",
                accent: palette.accent,
              })
            }
            className="inline-flex items-center gap-1.5 rounded border border-[#262B34] bg-[#0F1115] px-2.5 py-1.5 text-[11px] text-[#C4C9D4] hover:border-[#3A4150] hover:text-[#EDEDEE]"
          >
            <Download className="h-3.5 w-3.5" />
            Download Card
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12">
          <div className="flex flex-col justify-center rounded-md border border-[#20242D] bg-[#0F1115] p-4 md:col-span-5">
            <div className="text-[11px] text-[#8E95A2]">1 person in the United States</div>
            <div className="mt-2 font-mono text-2xl font-bold text-[#EDEDEE]">
              {derived.usa?.per_capita_tco2e?.toFixed(2)} t CO₂ / yr
            </div>
            <div className="my-3 h-px bg-[#262B34]" />
            <div className="mb-2 text-[11px] text-[#8E95A2]">
              Equals ~{Math.round(derived.ratioUsaInd)} pixels (people) in India:
            </div>
            <PixelRatioGrid
              count={derived.ratioUsaInd}
              accent={palette.accent}
              label={`Each square = 1 person in India (${derived.ind?.per_capita_tco2e?.toFixed(2)} t CO₂/yr)`}
            />
          </div>

          <div className="space-y-2 md:col-span-7">
            {derived.perCapPeers.map((c) => {
              const v = c.per_capita_tco2e ?? 0;
              const isFocus = c.iso3 === "IND";
              return (
                <div key={c.iso3} className="flex items-center gap-3 text-xs">
                  <span className={`w-24 shrink-0 truncate ${isFocus ? "font-semibold text-[#EDEDEE]" : "text-[#C4C9D4]"}`}>
                    {c.name}
                  </span>
                  <div className="h-4 flex-1 overflow-hidden rounded-[2px] bg-[#0F1115]">
                    <div
                      className="h-full rounded-[2px]"
                      style={{
                        width: `${Math.max(2, (v / derived.maxPc) * 100)}%`,
                        backgroundColor: isFocus ? palette.accent : c.iso3 === "USA" ? "#EDEDEE" : palette.secondary,
                      }}
                    />
                  </div>
                  <span className="w-14 shrink-0 text-right font-mono tabular-nums text-[#EDEDEE]">
                    {v.toFixed(1)} t
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </article>

      {/* STORY 2: India vs Any Country Face-Off */}
      <article className="rounded-lg border border-[#262B34] bg-[#161920] p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: palette.accent }}>
              Story 02 · Interactive Face-Off
            </div>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#EDEDEE]">
              {countryA.name} vs {countryB.name}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={isoA}
              onChange={(e) => setIsoA(e.target.value)}
              className="rounded border border-[#262B34] bg-[#0F1115] px-2 py-1 text-xs text-[#EDEDEE]"
            >
              {sortedOptions.map((c) => (
                <option key={c.iso3} value={c.iso3}>{c.name}</option>
              ))}
            </select>
            <span className="font-mono text-[10px] text-[#8E95A2]">vs</span>
            <select
              value={isoB}
              onChange={(e) => setIsoB(e.target.value)}
              className="rounded border border-[#262B34] bg-[#0F1115] px-2 py-1 text-xs text-[#EDEDEE]"
            >
              {sortedOptions.map((c) => (
                <option key={c.iso3} value={c.iso3}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <CompareBar label="Annual Fossil CO₂" valA={countryA.mass_co2_mt} valB={countryB.mass_co2_mt} unit="Mt" nameA={countryA.iso3} nameB={countryB.iso3} accent={palette.accent} />
          <CompareBar label="Per-Capita CO₂" valA={countryA.per_capita_tco2e} valB={countryB.per_capita_tco2e} unit="t/person" nameA={countryA.iso3} nameB={countryB.iso3} accent={palette.accent} />
          <CompareBar label="Cumulative CO₂" valA={countryA.cumulative_co2_gt ?? null} valB={countryB.cumulative_co2_gt ?? null} unit="Gt" nameA={countryA.iso3} nameB={countryB.iso3} accent={palette.accent} />
          <CompareBar label="Renewable Energy" valA={countryA.renewable_share_pct} valB={countryB.renewable_share_pct} unit="%" nameA={countryA.iso3} nameB={countryB.iso3} accent={palette.accent} />
          <CompareBar label="Grid Intensity" valA={countryA.grid_intensity_gco2_kwh} valB={countryB.grid_intensity_gco2_kwh} unit="g/kWh" nameA={countryA.iso3} nameB={countryB.iso3} accent={palette.accent} />
          <CompareBar label="PM2.5 Air Exposure" valA={countryA.pm25_ug_m3 ?? null} valB={countryB.pm25_ug_m3 ?? null} unit="µg/m³" nameA={countryA.iso3} nameB={countryB.iso3} accent={palette.accent} />
        </div>
      </article>

      {/* STORY 3 & 4 side by side */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Story 3: Cumulative History vs Today */}
        <article className="rounded-lg border border-[#262B34] bg-[#161920] p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: palette.accent }}>
                Story 03 · Historical Responsibility
              </div>
              <h2 className="mt-1 text-lg font-bold leading-snug text-[#EDEDEE]">
                Cumulative sky share vs today&apos;s annual share
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadStoryPosterPng("cavea-story-cumulative.png", {
                  kicker: "Story 03 · Cumulative CO₂",
                  headline: "Who put today's carbon into the atmosphere?",
                  bigNumber: `${((derived.usa?.cumulative_co2_gt ?? 0) / Math.max(derived.totalCum, 1) * 100).toFixed(0)}%`,
                  bigUnit: "USA share of cumulative panel CO₂",
                  subline: `India emitted ${derived.ind?.cumulative_co2_gt?.toFixed(1) ?? "—"} Gt historically vs USA's ${derived.usa?.cumulative_co2_gt?.toFixed(1) ?? "—"} Gt.`,
                  rows: derived.cumulativePeers.slice(0, 6).map((c) => ({
                    label: c.name,
                    value: `${c.cumulative_co2_gt?.toFixed(0) ?? "—"} Gt`,
                    ratio: (c.cumulative_co2_gt ?? 0) / Math.max(derived.usa?.cumulative_co2_gt ?? 1, 1),
                    highlight: c.iso3 === "IND" || c.iso3 === "USA",
                  })),
                  footerSource: "OWID / Global Carbon Project",
                  accent: palette.accent,
                })
              }
              className="rounded border border-[#262B34] bg-[#0F1115] p-1.5 text-[#C4C9D4] hover:text-[#EDEDEE]"
              title="Download PNG card"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 space-y-2.5 text-[11px]">
            {derived.cumulativePeers.slice(0, 7).map((c) => {
              const cumPct = ((c.cumulative_co2_gt ?? 0) / Math.max(derived.totalCum, 1)) * 100;
              const nowPct = (c.mass_co2_mt / Math.max(derived.totalCo2, 1)) * 100;
              return (
                <div key={c.iso3} className="space-y-1">
                  <div className="flex justify-between">
                    <span className={c.iso3 === "IND" ? "font-semibold text-[#EDEDEE]" : "text-[#C4C9D4]"}>
                      {c.name}
                    </span>
                    <span className="font-mono text-[10px] text-[#8E95A2] tabular-nums">
                      Hist {cumPct.toFixed(1)}% · 2024 {nowPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <div className="h-2 overflow-hidden rounded-[2px] bg-[#0F1115]">
                      <div className="h-full" style={{ width: `${Math.min(100, cumPct * 3.2)}%`, backgroundColor: palette.accent }} />
                    </div>
                    <div className="h-2 overflow-hidden rounded-[2px] bg-[#0F1115]">
                      <div className="h-full bg-[#6DAE86]" style={{ width: `${Math.min(100, nowPct * 3.2)}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex gap-4 pt-1 text-[10px] text-[#8E95A2]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[1px]" style={{ backgroundColor: palette.accent }} /> Cumulative share
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[1px] bg-[#6DAE86]" /> 2024 annual share
              </span>
            </div>
          </div>
        </article>

        {/* Story 4: LULUCF Forest Trap */}
        <article className="rounded-lg border border-[#262B34] bg-[#161920] p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: palette.accent }}>
                Story 04 · Scope Trap
              </div>
              <h2 className="mt-1 text-lg font-bold leading-snug text-[#EDEDEE]">
                Fossil CO₂ vs land-use &amp; deforestation flux
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadStoryPosterPng("cavea-story-lulucf.png", {
                  kicker: "Story 04 · Scope Trap (LULUCF)",
                  headline: "Why fossil-only charts hide land-use emissions",
                  bigNumber: `+${Math.round(derived.bra?.land_use_change_co2_mt ?? 0)}`,
                  bigUnit: "Mt CO₂ from Brazil LULUCF (2024)",
                  subline: `Brazil fossil CO₂ is ${derived.bra?.mass_co2_mt.toFixed(0)} Mt — land-use flux shifts the picture completely.`,
                  rows: derived.lulucfPeers.slice(0, 6).map((c) => ({
                    label: c.name,
                    value: `${(c.land_use_change_co2_mt ?? 0) >= 0 ? "+" : ""}${Math.round(c.land_use_change_co2_mt ?? 0)} Mt`,
                    ratio: Math.abs(c.land_use_change_co2_mt ?? 0) / derived.maxLuAbs,
                    highlight: c.iso3 === "BRA" || c.iso3 === "IDN",
                  })),
                  footerSource: "OWID / GCP (2024 LULUCF vs Fossil)",
                  accent: palette.accent,
                })
              }
              className="rounded border border-[#262B34] bg-[#0F1115] p-1.5 text-[#C4C9D4] hover:text-[#EDEDEE]"
              title="Download PNG card"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 space-y-2.5 text-[11px]">
            {derived.lulucfPeers.map((c) => {
              const fossil = c.mass_co2_mt;
              const lu = c.land_use_change_co2_mt ?? 0;
              return (
                <div key={c.iso3} className="space-y-1">
                  <div className="flex justify-between">
                    <span className={c.iso3 === "BRA" || c.iso3 === "IDN" ? "font-semibold text-[#EDEDEE]" : "text-[#C4C9D4]"}>
                      {c.name}
                    </span>
                    <span className="font-mono text-[10px] text-[#8E95A2] tabular-nums">
                      Fossil {fossil.toFixed(0)} · Land {lu >= 0 ? "+" : ""}{lu.toFixed(0)} Mt
                    </span>
                  </div>
                  <div className="flex h-2.5 overflow-hidden rounded-[2px] bg-[#0F1115]">
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.min(100, (fossil / derived.maxLuAbs) * 70)}%`,
                        backgroundColor: palette.secondary,
                      }}
                    />
                    {lu > 0 && (
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.min(100, (lu / derived.maxLuAbs) * 70)}%`,
                          backgroundColor: palette.accent,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
            <p className="pt-1 text-[10px] text-[#8E95A2]">
              Gold segment = net positive land-use flux (adds CO₂ on top of fossil fuels).
            </p>
          </div>
        </article>
      </div>

      {/* STORY 5 & 6 side by side */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Story 5: Grid Intensity */}
        <article className="rounded-lg border border-[#262B34] bg-[#161920] p-5">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: palette.accent }}>
            Story 05 · Electricity Cleanliness
          </div>
          <h2 className="mt-1 text-lg font-bold text-[#EDEDEE]">
            One kilowatt-hour isn&apos;t the same everywhere
          </h2>
          <p className="mt-1 text-xs text-[#8E95A2]">
            Grams of CO₂ emitted per kWh of electricity generated (Ember baseline).
          </p>
          <div className="mt-4 space-y-2 text-[11px]">
            {derived.gridPeers.map((c) => {
              const g = c.grid_intensity_gco2_kwh ?? 0;
              return (
                <div key={c.iso3} className="flex items-center gap-2.5">
                  <span className="w-24 shrink-0 truncate text-[#C4C9D4]">{c.name}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-[2px] bg-[#0F1115]">
                    <div
                      className="h-full"
                      style={{
                        width: `${(g / derived.maxGrid) * 100}%`,
                        backgroundColor: g >= 550 ? palette.accent : g <= 200 ? "#6DAE86" : palette.secondary,
                      }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right font-mono tabular-nums text-[#EDEDEE]">
                    {g.toFixed(0)} g
                  </span>
                </div>
              );
            })}
          </div>
        </article>

        {/* Story 6: Source Disagreement */}
        <article className="rounded-lg border border-[#262B34] bg-[#161920] p-5">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: palette.accent }}>
            Story 06 · Why Corroboration Matters
          </div>
          <h2 className="mt-1 text-lg font-bold text-[#EDEDEE]">
            Biggest disagreements across official 2024 inventories
          </h2>
          <p className="mt-1 text-xs text-[#8E95A2]">
            Climate TRACE v6 vs EDGAR vs OWID/GCP (economies ≥ 150 Mt CO₂).
          </p>
          <div className="mt-4 space-y-2 text-[11px]">
            {derived.spreadPeers.map((c) => {
              const sp = c.triangulation?.spread_pct ?? 0;
              return (
                <div key={c.iso3} className="flex items-center gap-2.5">
                  <span className="w-24 shrink-0 truncate text-[#C4C9D4]">{c.name}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-[2px] bg-[#0F1115]">
                    <div
                      className="h-full"
                      style={{
                        width: `${(sp / derived.maxSpread) * 100}%`,
                        backgroundColor: sp > 30 ? "#E07A84" : palette.accent,
                      }}
                    />
                  </div>
                  <span className="w-14 shrink-0 text-right font-mono tabular-nums text-[#EDEDEE]">
                    {sp.toFixed(1)}%
                  </span>
                </div>
              );
            })}
          </div>
        </article>
      </div>
    </div>
  );
}
