"use client";

import React, { useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, ExternalLink, ShieldCheck } from "lucide-react";
import type { LiveSnapshot } from "@/lib/types";

interface DiffEvent {
  id: string;
  category: "atmosphere" | "trend_shift" | "discrepancy" | "research";
  severity: "info" | "watch" | "alert" | "positive";
  iso3?: string;
  title: string;
  detail: string;
  source_name: string;
  source_url: string;
  timestamp: string;
}

interface EarthDiff {
  generated_at: string;
  release_tag: string;
  event_count: number;
  events: DiffEvent[];
}

interface ManifestData {
  generated_at: string;
  release_tag?: string;
  panel_rows?: number;
  sanity_gate?: {
    passed: boolean;
    country_count: number;
    year_mismatches: number;
    total_co2_gt: number;
    india_official_boundary: boolean;
  };
  files: Record<string, { bytes: number; sha256: string }>;
}

const CATEGORIES = [
  { key: "all", label: "All" },
  { key: "atmosphere", label: "Atmosphere" },
  { key: "trend_shift", label: "Trend shifts" },
  { key: "discrepancy", label: "Discrepancies" },
  { key: "research", label: "Research" },
] as const;

export default function PulsePage() {
  const [diff, setDiff] = useState<EarthDiff | null>(null);
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [live, setLive] = useState<LiveSnapshot | null>(null);
  const [filter, setFilter] = useState<string>("all");

  useEffect(() => {
    Promise.all([
      fetch("/data/earth_diff.json").then((r) => r.json()).catch(() => null),
      fetch("/data/manifest.json").then((r) => r.json()).catch(() => null),
      fetch("/data/live_snapshot.json").then((r) => r.json()).catch(() => null),
    ]).then(([d, m, l]) => {
      setDiff(d);
      setManifest(m);
      setLive(l);
    });
  }, []);

  const events = (diff?.events ?? []).filter((e) => (filter === "all" ? true : e.category === filter));
  const ageHours = manifest?.generated_at
    ? (Date.now() - Date.parse(manifest.generated_at)) / 36e5
    : 0;
  const isStale = ageHours > 48;

  return (
    <div className="mx-auto max-w-5xl space-y-4 py-1">
      <section className="rounded-lg border border-[#262B34] bg-[#161920] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-[#EDEDEE]">
              <Activity className="h-4 w-4 text-[#E8C77B]" />
              Earth Diff &amp; Release Pulse
            </h1>
            <p className="mt-0.5 text-xs text-[#8E95A2]">
              Automated daily log of atmospheric milestones, top national shifts, source disagreements, freshly indexed papers, and SHA-256 snapshot integrity.
            </p>
          </div>
          {manifest && (
            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[10px] ${
                isStale
                  ? "border-[#634822] bg-[#211B11] text-[#E8C77B]"
                  : "border-[#284E3B] bg-[#122019] text-[#6DAE86]"
              }`}
            >
              {isStale ? <AlertTriangle className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
              {manifest.release_tag ?? "latest"} · {isStale ? `STALE (${ageHours.toFixed(0)}h)` : "FRESH"}
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setFilter(c.key)}
              className={`rounded border px-2.5 py-1 text-[11px] transition-colors ${
                filter === c.key
                  ? "border-[#E8C77B]/50 bg-[#E8C77B]/15 text-[#E8C77B]"
                  : "border-[#262B34] bg-[#0F1115] text-[#8E95A2] hover:text-[#EDEDEE]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="space-y-2.5 lg:col-span-7">
          {events.map((ev) => {
            const barColor =
              ev.severity === "alert"
                ? "bg-[#E07A84]"
                : ev.severity === "watch"
                  ? "bg-[#E8C77B]"
                  : ev.severity === "positive"
                    ? "bg-[#6DAE86]"
                    : "bg-[#6B7280]";
            return (
              <article
                key={ev.id}
                className="flex overflow-hidden rounded-lg border border-[#262B34] bg-[#161920]"
              >
                <div className={`w-1 shrink-0 ${barColor}`} />
                <div className="flex-1 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#8E95A2]">
                    <span className="font-mono uppercase tracking-wider">{ev.category.replace("_", " ")}</span>
                    <span className="font-mono">{ev.source_name}</span>
                  </div>
                  <h2 className="mt-1 text-xs font-medium text-[#EDEDEE]">{ev.title}</h2>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#8E95A2]">{ev.detail}</p>
                  <a
                    href={ev.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 font-mono text-[10px] text-[#E8C77B] hover:underline"
                  >
                    Source
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              </article>
            );
          })}
        </section>

        <section className="space-y-4 lg:col-span-5">
          {manifest?.sanity_gate && (
            <div className="rounded-lg border border-[#262B34] bg-[#161920] p-4">
              <h2 className="mb-2 text-xs font-medium text-[#EDEDEE]">Atomic Sanity Gate</h2>
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                <div className="rounded border border-[#20242D] bg-[#0F1115] p-2">
                  <div className="text-[10px] text-[#8E95A2]">Territories</div>
                  <div className="text-[#EDEDEE]">{manifest.sanity_gate.country_count}</div>
                </div>
                <div className="rounded border border-[#20242D] bg-[#0F1115] p-2">
                  <div className="text-[10px] text-[#8E95A2]">Year mismatches</div>
                  <div className="text-[#6DAE86]">{manifest.sanity_gate.year_mismatches}</div>
                </div>
                <div className="rounded border border-[#20242D] bg-[#0F1115] p-2">
                  <div className="text-[10px] text-[#8E95A2]">Global CO₂</div>
                  <div className="text-[#EDEDEE]">{manifest.sanity_gate.total_co2_gt} Gt</div>
                </div>
                <div className="rounded border border-[#20242D] bg-[#0F1115] p-2">
                  <div className="text-[10px] text-[#8E95A2]">Lake rows</div>
                  <div className="text-[#EDEDEE]">{manifest.panel_rows ?? "—"}</div>
                </div>
              </div>
            </div>
          )}

          {live && (
            <div className="rounded-lg border border-[#262B34] bg-[#161920] p-4">
              <h2 className="mb-2 text-xs font-medium text-[#EDEDEE]">
                Feed Health ({live.sources_live_count}/{live.sources_total_count} live)
              </h2>
              <div className="space-y-1.5">
                {live.source_health.map((s) => (
                  <div
                    key={s.source}
                    className="flex items-center justify-between gap-2 rounded border border-[#20242D] bg-[#0F1115] px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="truncate text-[#C4C9D4]">{s.source}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-[#6DAE86]">
                      <CheckCircle2 className="h-3 w-3" />
                      {s.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {manifest && (
            <div className="rounded-lg border border-[#262B34] bg-[#161920] p-4">
              <h2 className="mb-2 text-xs font-medium text-[#EDEDEE]">SHA-256 Snapshot Manifest</h2>
              <div className="space-y-1.5">
                {Object.entries(manifest.files).map(([name, meta]) => (
                  <div key={name} className="rounded border border-[#20242D] bg-[#0F1115] p-2 font-mono text-[10px]">
                    <div className="flex justify-between text-[#EDEDEE]">
                      <span className="truncate">{name}</span>
                      <span className="text-[#8E95A2]">{Math.max(1, Math.round(meta.bytes / 1024))} KB</span>
                    </div>
                    <div className="mt-0.5 truncate text-[#6B7280]">{meta.sha256}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
