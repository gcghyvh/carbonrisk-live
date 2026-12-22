"use client";

import React, { useMemo, useState } from "react";
import { ArrowUpDown, Download, Search } from "lucide-react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";
import type { GlobalCountryRecord } from "@/lib/types";

type SortKey =
  | "statutory_mtco2e"
  | "spread_pct"
  | "per_capita_tco2e"
  | "renewable_share_pct"
  | "forest_area_pct"
  | "pm25_ug_m3"
  | "methane_share_pct";

const REGIONS = ["All", "Americas", "Europe", "Eurasia", "Middle East", "Africa", "Asia", "Oceania"] as const;

export function GlobalCountryTable() {
  const { bundle, gwpBasis, selectedCountry, setSelectedCountry } = useCarbonRisk();
  const [region, setRegion] = useState<(typeof REGIONS)[number]>("All");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("statutory_mtco2e");
  const [desc, setDesc] = useState(true);

  const rows = useMemo(() => {
    if (!bundle) return [];
    const q = search.trim().toLowerCase();
    const list = bundle.globalCountries.filter((c) => {
      if (region !== "All" && c.region !== region) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.iso3.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q) ||
        c.pricing_system.toLowerCase().includes(q)
      );
    });
    const getSortVal = (c: GlobalCountryRecord): number => {
      if (sortKey === "statutory_mtco2e") {
        return gwpBasis === "statutory_ghg_protocol_v2" ? c.statutory_mtco2e : c.errata_mtco2e;
      }
      if (sortKey === "spread_pct") {
        return c.triangulation?.spread_pct ?? -1;
      }
      const v = c[sortKey];
      return v == null ? -1 : v;
    };
    return list.sort((a, b) => (desc ? getSortVal(b) - getSortVal(a) : getSortVal(a) - getSortVal(b)));
  }, [bundle, region, search, sortKey, desc, gwpBasis]);

  if (!bundle) return null;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setDesc((d) => !d);
    else {
      setSortKey(key);
      setDesc(true);
    }
  };

  const th = (key: SortKey, label: string) => (
    <th className="whitespace-nowrap px-2.5 py-2 text-right">
      <button
        type="button"
        onClick={() => toggleSort(key)}
        className={`inline-flex items-center gap-1 font-medium hover:text-[#EDEDEE] ${
          sortKey === key ? "text-[#E8C77B]" : "text-[#8E95A2]"
        }`}
      >
        {label}
        <ArrowUpDown className="h-2.5 w-2.5" />
      </button>
    </th>
  );

  const exportCsv = () => {
    const headers = [
      "iso3", "name", "region", "aligned_year", "agreement_status", "spread_pct",
      "co2_aligned_mt", "provisional_2025_co2_mt", "co2e_statutory_mt", "per_capita_t",
      "renewable_pct", "forest_pct", "pm25_ug_m3", "methane_share_pct", "ch4_split_method",
      "completeness_pct", "sources",
    ];
    const lines = [headers.join(",")];
    for (const c of rows) {
      const urls = (c.triangulation?.estimates ?? []).map((e) => `${e.source_name}:${e.url}`).join(" | ");
      lines.push(
        [
          c.iso3,
          `"${c.name.replaceAll('"', '""')}"`,
          `"${c.region}"`,
          c.triangulation?.aligned_year ?? "",
          c.triangulation?.agreement_status ?? "",
          c.triangulation?.spread_pct ?? "",
          c.mass_co2_mt,
          c.provisional_2025_co2_mt ?? "",
          c.statutory_mtco2e,
          c.per_capita_tco2e ?? "",
          c.renewable_share_pct ?? "",
          c.forest_area_pct ?? "",
          c.pm25_ug_m3 ?? "",
          c.methane_share_pct,
          c.ch4_split_method ?? "",
          c.completeness_pct ?? "",
          `"${urls.replaceAll('"', '""')}"`,
        ].join(",")
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `carbonrisk_countries_2024_${region.toLowerCase().replaceAll(" ", "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label="Global country emissions and source verification matrix"
      className="rounded-lg border border-[#262B34] bg-[#161920] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262B34] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[#EDEDEE]">
            Country Matrix ({rows.length} of {bundle.globalCountries.length})
          </h2>
          <p className="text-xs text-[#8E95A2]">
            Strictly 2024-aligned CO₂ across Climate TRACE v6, World Bank/EDGAR &amp; OWID/GCP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#8E95A2]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter country or ISO..."
              className="rounded border border-[#262B34] bg-[#0F1115] py-1 pl-8 pr-3 text-xs text-[#EDEDEE] placeholder-[#6B7280] focus:border-[#E8C77B] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1 rounded border border-[#2F3643] bg-[#0F1115] px-2.5 py-1 text-[11px] text-[#EDEDEE] hover:border-[#E8C77B]"
          >
            <Download className="h-3 w-3" />
            Export CSV
          </button>

          <div className="flex flex-wrap gap-1">
            {REGIONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRegion(r)}
                className={`rounded px-2 py-1 text-[11px] transition-colors ${
                  region === r
                    ? "bg-[#EDEDEE] font-medium text-[#0F1115]"
                    : "border border-[#262B34] bg-[#0F1115] text-[#8E95A2] hover:text-[#EDEDEE]"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-2 max-h-[440px] overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 border-b border-[#262B34] bg-[#161920] text-[11px]">
            <tr>
              <th className="px-2.5 py-2 font-medium text-[#8E95A2]">Country</th>
              <th className="px-2.5 py-2 font-medium text-[#8E95A2]">Region</th>
              <th className="px-2.5 py-2 font-medium text-[#8E95A2]">Auth</th>
              {th("spread_pct", "Spread")}
              {th("statutory_mtco2e", "Emissions")}
              {th("per_capita_tco2e", "t/Cap")}
              {th("renewable_share_pct", "Renew.")}
              {th("forest_area_pct", "Forest")}
              {th("pm25_ug_m3", "PM2.5")}
              {th("methane_share_pct", "CH₄ %")}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#20242D] font-mono text-[11px] tabular-nums">
            {rows.map((c) => {
              const selected = selectedCountry?.iso3 === c.iso3;
              const em =
                gwpBasis === "statutory_ghg_protocol_v2" ? c.statutory_mtco2e : c.errata_mtco2e;
              const st = c.triangulation?.agreement_status ?? "UNAVAILABLE";
              const stColor =
                st === "CONFIRMED"
                  ? "text-[#89C29F]"
                  : st === "MODERATE_VARIANCE"
                  ? "text-[#C4C9D4]"
                  : st === "DIVERGENT"
                  ? "text-[#E8C77B]"
                  : "text-[#6B7280]";
              return (
                <tr
                  key={c.iso3}
                  onClick={() => setSelectedCountry(c)}
                  className={`cursor-pointer transition-colors hover:bg-[#1E232E] ${
                    selected ? "bg-[#232A36]" : ""
                  }`}
                >
                  <td className="whitespace-nowrap px-2.5 py-2 font-sans font-medium text-[#EDEDEE]">
                    {c.name}{" "}
                    <span className="font-mono text-[10px] text-[#6B7280]">{c.iso3}</span>
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 font-sans text-[#8E95A2]">
                    {c.region}
                  </td>
                  <td className={`whitespace-nowrap px-2.5 py-2 text-[10px] ${stColor}`}>
                    {c.triangulation?.source_count ?? 0}/3{" "}
                    {st === "CONFIRMED"
                      ? "OK"
                      : st === "MODERATE_VARIANCE"
                      ? "MOD"
                      : st === "DIVERGENT"
                      ? "DIV"
                      : "1SRC"}
                  </td>
                  <td className="px-2.5 py-2 text-right text-[#C4C9D4]">
                    {c.triangulation?.spread_pct != null
                      ? `${c.triangulation.spread_pct.toFixed(1)}%`
                      : "—"}
                  </td>
                  <td className="px-2.5 py-2 text-right text-[#EDEDEE]">
                    {em >= 1000 ? `${(em / 1000).toFixed(2)} Gt` : `${em < 10 ? em.toFixed(1) : Math.round(em)} Mt`}
                  </td>
                  <td className="px-2.5 py-2 text-right text-[#C4C9D4]">
                    {c.per_capita_tco2e != null ? c.per_capita_tco2e.toFixed(1) : "—"}
                  </td>
                  <td className="px-2.5 py-2 text-right text-[#89C29F]">
                    {c.renewable_share_pct != null ? `${c.renewable_share_pct}%` : "—"}
                  </td>
                  <td className="px-2.5 py-2 text-right text-[#C4C9D4]">
                    {c.forest_area_pct != null ? `${c.forest_area_pct.toFixed(0)}%` : "—"}
                  </td>
                  <td className="px-2.5 py-2 text-right text-[#E8C77B]">
                    {c.pm25_ug_m3 != null ? `${c.pm25_ug_m3.toFixed(1)}` : "—"}
                  </td>
                  <td className="px-2.5 py-2 text-right text-[#C4C9D4]">
                    {c.methane_share_pct.toFixed(1)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
