"use client";

import React, { useMemo, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";

type AssetFilter = "industrial_point_source" | "residual_aggregate" | "wildfire_municipality" | "ALL";

export function ClimateTraceAssetsTable() {
  const { bundle } = useCarbonRisk();
  const [query, setQuery] = useState("");
  const [assetClass, setAssetClass] = useState<AssetFilter>("industrial_point_source");

  const rows = useMemo(() => {
    const list = bundle?.climateTraceAssets ?? [];
    const q = query.trim().toLowerCase();
    return list
      .filter((a) => {
        if (assetClass !== "ALL" && (a.asset_class ?? "industrial_point_source") !== assetClass) return false;
        if (!q) return true;
        return (
          a.name.toLowerCase().includes(q) ||
          a.country.toLowerCase().includes(q) ||
          a.sector.toLowerCase().includes(q)
        );
      })
      .slice(0, 25);
  }, [bundle, query, assetClass]);

  if (!bundle || bundle.climateTraceAssets.length === 0) return null;

  const tabs: Array<{ key: AssetFilter; label: string }> = [
    { key: "industrial_point_source", label: "Industrial" },
    { key: "residual_aggregate", label: "Basin Aggregates" },
    { key: "wildfire_municipality", label: "Wildfires" },
    { key: "ALL", label: "All" },
  ];

  return (
    <section
      aria-label="Top Emitting Point-Source Facilities"
      className="rounded-lg border border-[#262B34] bg-[#161920] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262B34] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[#EDEDEE]">
            Top Facilities &amp; Sources (Climate TRACE v6)
          </h2>
          <p className="text-xs text-[#8E95A2]">
            Separated into true industrial point sources, basin residual buckets, and wildfire
            municipalities so non-industrial fluxes never distort facility rankings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#8E95A2]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter facility, sector, ISO…"
              className="rounded border border-[#262B34] bg-[#0F1115] py-1 pl-8 pr-3 text-xs text-[#EDEDEE] placeholder-[#6B7280] focus:border-[#E8C77B] focus:outline-none"
            />
          </div>
          <div className="flex gap-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setAssetClass(t.key)}
                className={`rounded px-2 py-1 text-[11px] transition-colors ${
                  assetClass === t.key
                    ? "bg-[#EDEDEE] font-medium text-[#0F1115]"
                    : "border border-[#262B34] bg-[#0F1115] text-[#8E95A2] hover:text-[#EDEDEE]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-2 max-h-[340px] overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 border-b border-[#262B34] bg-[#161920] text-[11px] text-[#8E95A2]">
            <tr>
              <th className="px-2.5 py-2 font-medium">Facility / Source</th>
              <th className="px-2.5 py-2 font-medium">Country</th>
              <th className="px-2.5 py-2 font-medium">Sector</th>
              <th className="px-2.5 py-2 font-medium">Class</th>
              <th className="px-2.5 py-2 text-right font-medium">MtCO₂e (100yr)</th>
              <th className="px-2.5 py-2 text-right font-medium">Link</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#20242D] font-mono text-[11px] tabular-nums">
            {rows.map((a) => (
              <tr key={`${a.country}-${a.id}-${a.name}`} className="hover:bg-[#1E232E]">
                <td className="max-w-xs truncate px-2.5 py-2 font-sans font-medium text-[#EDEDEE]">
                  {a.name.replaceAll("_", " ")}
                </td>
                <td className="whitespace-nowrap px-2.5 py-2 text-[#C4C9D4]">{a.country}</td>
                <td className="whitespace-nowrap px-2.5 py-2 font-sans text-[#8E95A2]">
                  {a.sector.replaceAll("-", " ")}
                </td>
                <td className="whitespace-nowrap px-2.5 py-2 text-[10px] text-[#8E95A2]">
                  {(a.asset_class ?? "industrial_point_source").replaceAll("_", " ")}
                </td>
                <td className="whitespace-nowrap px-2.5 py-2 text-right text-[#E8C77B]">
                  {a.emissions_mt_co2e_100yr.toFixed(2)}
                </td>
                <td className="whitespace-nowrap px-2.5 py-2 text-right">
                  <a
                    href={a.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-[#8E95A2] hover:text-[#E8C77B]"
                  >
                    Open <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
