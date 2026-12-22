"use client";

import React, { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { CheckCircle2, Cpu, ShieldCheck } from "lucide-react";

function Tex({ formula }: { formula: string }) {
  const html = useMemo(
    () => katex.renderToString(formula, { displayMode: true, throwOnError: false, strict: false }),
    [formula]
  );
  return (
    <div
      className="overflow-x-auto rounded-lg border border-gray-800 bg-[#0B0F17] p-3"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

const ADRS = [
  { id: "ADR-001", decision: "Zero-cost, zero-card open data only (OpenAlex free credit, Crossref Polite Pool, Climate TRACE direct/Zenodo, Ember, EEX, ICAP, World Bank, GreenCalculus)." },
  { id: "ADR-002", decision: "Deterministic Python verification gate (/quant/verify.py) — zero LLM-as-a-Judge scoring." },
  { id: "ADR-003", decision: "Raw multi-gas physical mass storage with dynamic Statutory vs. Oct 7, 2025 IPCC Errata calculation." },
  { id: "ADR-004", decision: "Strictly bifurcated EU ETS (IR 2026/1412) and EU CBAM (IR 2025/2620, 2026/1740, 2026/2498) benchmark matrices." },
  { id: "ADR-005", decision: "GitHub Actions scheduled ETL into Supabase PostGIS (read-only RLS + daily heartbeat) + static local JSON/Parquet seed mode." },
  { id: "ADR-006", decision: "Strict WebGL context lifecycle disposal and automatic 2D fallback on webglcontextlost." },
];

const FMEA = [
  { id: "FM-1", mode: "LLM fabricates CI bounds or sample size n", s: 8, o: 4, d: 2, rpn: 64, mitigation: "Verbatim substring check + quarantine to Research Ledger." },
  { id: "FM-2", mode: "OpenAlex daily virtual credit ($1.00/day) ceiling", s: 5, o: 5, d: 1, rpn: 25, mitigation: "Hard circuit breaker at $0.20/day + Crossref Polite Pool fallback." },
  { id: "FM-3", mode: "Climate TRACE v7 beta outage / 5xx", s: 7, o: 4, d: 2, rpn: 56, mitigation: "5s timeout → local/Zenodo V5.12.0 Parquet snapshot." },
  { id: "FM-4", mode: "Supabase free tier 7-day inactivity pause", s: 9, o: 2, d: 2, rpn: 36, mitigation: "Daily GitHub Actions heartbeat write." },
  { id: "FM-5", mode: "Supabase 500 MB storage ceiling", s: 8, o: 3, d: 2, rpn: 48, mitigation: "storage_health view + 90-day raw abstract archival." },
  { id: "FM-6", mode: "ETS/CBAM benchmark cross-contamination", s: 10, o: 2, d: 1, rpn: 20, mitigation: "CI test_regulatory_tables.py blocks build if merged." },
  { id: "FM-7", mode: "WebGL context loss on low-end GPUs", s: 6, o: 4, d: 2, rpn: 48, mitigation: "webglcontextlost listener switches to 2D accessible view." },
  { id: "FM-8", mode: "Stale carbon compliance price (> 72h)", s: 7, o: 3, d: 2, rpn: 42, mitigation: "Amber STALE_PRICE badge surfaces exact age in hours." },
];

const GATES = [
  { gate: "Gate 1", title: "Epistemic Gold-Standard Audit", criteria: "50-paper corpus, zero hallucinations surviving, precision ≥ 95%." },
  { gate: "Gate 2", title: "Mathematical V&V & Backtesting", criteria: "Seeded Monte Carlo (20261221), GWP deltas exact, Kupiec POF p > 0.05." },
  { gate: "Gate 3", title: "Regulatory & W3C Schema Audit", criteria: "IR 2026/1412 ≠ IR 2025/2620 verified; JSON-LD & canonical schema valid." },
  { gate: "Gate 4", title: "Zero-Budget Quota Stress Test", criteria: "OpenAlex $0.20 breaker, 72h stale price check, lightweight seed payload." },
  { gate: "Gate 5", title: "UX, Accessibility & WebGL Audit", criteria: "Dark WCAG AA contrast, ECharts decals, reduced motion, zero leaks." },
];

export default function MethodologyPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 py-2">
      <div className="rounded-xl border border-gray-800 bg-[#111827]/85 p-6">
        <div className="flex items-center gap-2 font-mono text-xs text-cyan-400">
          <Cpu className="h-4 w-4" />
          Formal Methodology, ADRs &amp; FMEA Matrix
        </div>
        <h1 className="mt-2 text-2xl font-bold text-white">
          Glass-Box Equations &amp; Architectural Governance
        </h1>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <h2 className="mb-1.5 font-mono text-xs text-cyan-300">1. RCS Composite Score (0–100)</h2>
            <Tex formula="\text{RCS} = 0.30 S_{\text{method}} + 0.25 S_{\text{stat}} + 0.25 \min(100, 20\ln(n+1)) + 0.20 S_{\text{open}}" />
          </div>
          <div>
            <h2 className="mb-1.5 font-mono text-xs text-amber-300">2. Dual-Basis GWP-100 Shift</h2>
            <Tex formula="\Delta_{\text{GWP}} = \frac{\text{CO}_2\text{e}_{\text{Errata}} - \text{CO}_2\text{e}_{\text{Stat}}}{\text{CO}_2\text{e}_{\text{Stat}}} \times 100\%" />
          </div>
          <div>
            <h2 className="mb-1.5 font-mono text-xs text-emerald-300">3. CBAM Border Liability (2026–2034)</h2>
            <Tex formula="\text{Liab}_{\text{CBAM}} = \max\!\left(0, \left[\text{SEE}(1+\mu_{\text{penal}}) - \text{BM}_{\text{CBAM}} f_{\text{free}}\right] M P_{\text{CBAM}} - C_{3\text{rd}}\right)" />
          </div>
          <div>
            <h2 className="mb-1.5 font-mono text-xs text-rose-300">4. Joint Monte Carlo Price GBM</h2>
            <Tex formula="P_k(T) = P_0 \exp\!\left((\mu_P - \tfrac{1}{2}\sigma_P^2)T + \sigma_P\sqrt{T}\,Z_k\right)" />
          </div>
        </div>
      </div>

      {/* ADRs */}
      <section className="rounded-xl border border-gray-800 bg-[#111827]/85 p-5">
        <h2 className="mb-3 text-sm font-semibold text-white">Architecture Decision Records (ADR-001 to ADR-006)</h2>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {ADRS.map((a) => (
            <div key={a.id} className="rounded-lg border border-gray-800 bg-[#0B0F17] p-3 text-xs">
              <div className="font-mono font-bold text-cyan-300">{a.id}</div>
              <p className="mt-1 text-gray-300">{a.decision}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FMEA */}
      <section className="rounded-xl border border-gray-800 bg-[#111827]/85 p-5">
        <h2 className="mb-3 text-sm font-semibold text-white">Failure Mode &amp; Effects Analysis (FMEA FM-1 to FM-8)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-[11px]">
            <thead className="border-b border-gray-800 text-[10px] uppercase text-gray-400">
              <tr>
                <th className="px-2 py-2">ID</th>
                <th className="px-2 py-2">Failure Mode</th>
                <th className="px-2 py-2 text-right">S</th>
                <th className="px-2 py-2 text-right">O</th>
                <th className="px-2 py-2 text-right">D</th>
                <th className="px-2 py-2 text-right">RPN</th>
                <th className="px-2 py-2">Automated Recovery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/70 tabular-nums">
              {FMEA.map((row) => (
                <tr key={row.id}>
                  <td className="px-2 py-2 font-bold text-amber-300">{row.id}</td>
                  <td className="px-2 py-2 font-sans text-gray-200">{row.mode}</td>
                  <td className="px-2 py-2 text-right text-gray-400">{row.s}</td>
                  <td className="px-2 py-2 text-right text-gray-400">{row.o}</td>
                  <td className="px-2 py-2 text-right text-gray-400">{row.d}</td>
                  <td className="px-2 py-2 text-right font-bold text-cyan-300">{row.rpn}</td>
                  <td className="px-2 py-2 font-sans text-gray-300">{row.mitigation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Gates */}
      <section className="rounded-xl border border-gray-800 bg-[#111827]/85 p-5">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-white">Five-Gate Architectural Sign-Off Rubric</h2>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {GATES.map((g) => (
            <div key={g.gate} className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
              <div className="flex items-center gap-1.5 font-mono font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {g.gate}
              </div>
              <div className="mt-1 font-semibold text-white">{g.title}</div>
              <p className="mt-1 text-[11px] text-gray-300">{g.criteria}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
