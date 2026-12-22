"use client";

import React, { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";

export function LiveTelemetryStrip() {
  const { bundle } = useCarbonRisk();
  const [refreshing, setRefreshing] = useState(false);
  const [liveCo2, setLiveCo2] = useState<{ period: string; value: number } | null>(null);
  const [liveCh4, setLiveCh4] = useState<{ period: string; value: number } | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);
  const [refreshErr, setRefreshErr] = useState<string | null>(null);

  const snap = bundle?.liveSnapshot;
  if (!snap) return null;

  const co2Val = liveCo2?.value ?? snap.noaa_co2_mlo_ppm?.latest_value;
  const co2Period = liveCo2?.period ?? snap.noaa_co2_mlo_ppm?.latest_period;
  const ch4Val = liveCh4?.value ?? snap.noaa_ch4_gl_ppb?.latest_value;
  const ch4Period = liveCh4?.period ?? snap.noaa_ch4_gl_ppb?.latest_period;

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshErr(null);
    try {
      const res = await fetch("/api/live", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        fetched_at: string;
        noaa_co2_mlo_ppm?: { period: string; value: number } | null;
        noaa_ch4_gl_ppb?: { period: string; value: number } | null;
      };
      if (data.noaa_co2_mlo_ppm) setLiveCo2(data.noaa_co2_mlo_ppm);
      if (data.noaa_ch4_gl_ppb) setLiveCh4(data.noaa_ch4_gl_ppb);
      setLastRefreshed(data.fetched_at);
    } catch (err) {
      setRefreshErr(err instanceof Error ? err.message : "Offline");
    } finally {
      setRefreshing(false);
    }
  };

  const t = snap.triangulation_summary;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#262B34] bg-[#161920] px-3.5 py-2 text-[11px]">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-[#EDEDEE]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#6DAE86]" />
          <a
            href="https://gml.noaa.gov/ccgg/trends/"
            target="_blank"
            rel="noreferrer"
            className="text-[#8E95A2] hover:text-[#EDEDEE]"
          >
            NOAA CO₂:
          </a>{" "}
          <strong>{co2Val ? `${co2Val.toFixed(1)} ppm` : "—"}</strong>
          {co2Period && <span className="text-[#6B7280]">({co2Period})</span>}
        </span>

        <span className="text-[#EDEDEE]">
          <a
            href="https://gml.noaa.gov/ccgg/trends_ch4/"
            target="_blank"
            rel="noreferrer"
            className="text-[#8E95A2] hover:text-[#EDEDEE]"
          >
            NOAA CH₄:
          </a>{" "}
          <strong>{ch4Val ? `${ch4Val.toFixed(0)} ppb` : "—"}</strong>
          {ch4Period && <span className="text-[#6B7280]">({ch4Period})</span>}
        </span>

        <span className="text-[#8E95A2]">
          Sources live:{" "}
          <span className="text-[#89C29F]">
            {snap.sources_live_count}/{snap.sources_total_count}
          </span>
        </span>

        <span className="text-[#8E95A2]">
          Triangulation:{" "}
          <span className="text-[#89C29F]">{t.CONFIRMED} confirmed</span>
          {" · "}
          <span className="text-[#C4C9D4]">{t.MODERATE_VARIANCE} moderate</span>
          {" · "}
          <span className="text-[#E8C77B]">{t.DIVERGENT} divergent</span>
          {t.SINGLE_SOURCE > 0 && (
            <>
              {" · "}
              <span className="text-[#8E95A2]">{t.SINGLE_SOURCE} single</span>
            </>
          )}
        </span>
      </div>

      <div className="flex items-center gap-2">
        {refreshErr && <span className="text-[10px] text-[#D99B66]">Retry failed ({refreshErr})</span>}
        <span className="hidden font-mono text-[10px] text-[#6B7280] sm:inline">
          {lastRefreshed ? `Synced ${lastRefreshed.slice(11, 19)} UTC` : `Snapshot ${snap.fetched_at.slice(0, 10)}`}
        </span>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1 rounded border border-[#2F3643] bg-[#0F1115] px-2 py-1 font-mono text-[10px] text-[#EDEDEE] hover:border-[#E8C77B] disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Syncing…" : "Refresh live"}
        </button>
      </div>
    </div>
  );
}
