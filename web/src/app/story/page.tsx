"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, AlertTriangle, FlaskConical, Scale, ShieldCheck } from "lucide-react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";
import { formatMoney } from "@/lib/quantClient";

const FAILURE_MODES = [
  {
    id: "01",
    title: "Epistemic Pollution in Automated ESG Literature Synthesis",
    color: "border-rose-500/40 bg-rose-500/5 text-rose-300",
    body: "Unvetted LLMs conflate corporate press releases, grey literature, and peer-reviewed ISO 14067 LCAs. CarbonRisk Live quarantines every candidate missing verbatim substring proof, peer-reviewed DOI, dispersion bounds, functional unit, or RCS ≥ 60.",
  },
  {
    id: "02",
    title: "Statutory Benchmark Conflation (EU ETS vs. EU CBAM)",
    color: "border-cyan-500/40 bg-cyan-500/5 text-cyan-300",
    body: "Domestic EU ETS Phase 4 benchmarks (IR (EU) 2026/1412) and CBAM import adjustment benchmarks (IR (EU) 2025/2620) diverge sharply — hydrogen alone shifts from 7.980 to 5.089 tCO₂e/t (56.81% divergence), far exceeding the 5% statutory materiality threshold.",
  },
  {
    id: "03",
    title: "GWP-100 Metric Drift (Oct 7, 2025 IPCC AR6 Errata)",
    color: "border-amber-500/40 bg-amber-500/5 text-amber-300",
    body: "The IPCC AR6 WGI Table 7.15 Errata shifted CO₂ radiative efficiency from 1.33×10⁻⁵ to 1.39×10⁻⁵ W m⁻² ppb⁻¹, lowering fossil CH₄ from 29.8 to 28.1 (-5.70%), N₂O from 273 to 267 (-2.20%), and NF₃ from 17,400 to 16,800 (-3.45%). Storing raw gas masses eliminates silent drift.",
  },
  {
    id: "04",
    title: "Deterministic Point-Estimate Fragility",
    color: "border-emerald-500/40 bg-emerald-500/5 text-emerald-300",
    body: "Physical inventories diverge from UNFCCC reports by a median 12.7% across 89 countries (Climate TRACE V5.12.0), while EUA prices move dynamically. Joint 10,000-iteration TruncatedNormal × GBM Monte Carlo replaces false precision with VaR 95/99 and CVaR 95.",
  },
];

const HYPOTHESES = [
  {
    id: "H1",
    title: "Epistemic Gate Efficacy",
    threshold: "ΔCV ≥ 30% & Precision ≥ 90% (Gate 1: ≥ 95%)",
    test: "Levene's test + 10,000 BCa bootstrap + 50-paper gold standard",
  },
  {
    id: "H2",
    title: "Benchmark Divergence Materiality",
    threshold: "Sector divergence > 5.0% (Hydrogen: 56.81%)",
    test: "Deterministic analytical decomposition of IR 2026/1412 vs IR 2025/2620",
  },
  {
    id: "H3",
    title: "GWP-100 Errata Sensitivity",
    threshold: "Multi-gas portfolio shift ∈ [2.0%, 6.0%]",
    test: "Paired two-tailed Wilcoxon signed-rank test on raw gas vectors",
  },
  {
    id: "H4",
    title: "Stochastic VaR Calibration",
    threshold: "Coverage ∈ [93%, 97%], Kupiec POF p > 0.05",
    test: "Kupiec POF likelihood ratio test + Christoffersen conditional coverage",
  },
  {
    id: "H5",
    title: "$0 Glass-Box Performance",
    threshold: "Traceability = 100%, FCP < 2.5s, Quota ≤ 20%",
    test: "Headless Chromium profiles + 30-day API quota ledger",
  },
];

export default function StoryPage() {
  const { bundle } = useCarbonRisk();

  return (
    <div className="mx-auto max-w-5xl space-y-6 py-2">
      <section className="rounded-2xl border border-gray-800 bg-gradient-to-br from-[#111827] to-[#0B0F17] p-6 sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 font-mono text-[11px] text-cyan-300">
          <FlaskConical className="h-3.5 w-3.5" />
          Research Narrative · Dec 21, 2026 Blueprint
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Why Carbon-Financial Models Break — and How a $0 Glass-Box Architecture Fixes Them
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-gray-300">
          Enterprise carbon-to-financial tools routinely hide assumptions inside proprietary scoring
          indices and deterministic multipliers. CarbonRisk Live eliminates four compounding failure
          modes using strictly open data, deterministic Python gating, dual-basis atmospheric
          physics, segregated EU legal matrices, and auditable Monte Carlo simulation.
        </p>

        {bundle && (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-800 bg-[#0B0F17]/90 p-3.5">
              <div className="font-mono text-[10px] uppercase text-gray-400">H2 Hydrogen Gap</div>
              <div className="mt-1 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
                {bundle.summary.benchmark_divergences.hydrogen.relative_divergence_pct.toFixed(1)}%
              </div>
              <div className="text-xs text-gray-400">7.980 ETS vs 5.089 CBAM tCO₂e/t</div>
            </div>
            <div className="rounded-xl border border-gray-800 bg-[#0B0F17]/90 p-3.5">
              <div className="font-mono text-[10px] uppercase text-gray-400">H3 Portfolio Errata Δ</div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-300 tabular-nums">
                {bundle.summary.portfolio_gwp_basis_delta_pct.toFixed(2)}%
              </div>
              <div className="text-xs text-gray-400">Pure fossil CH₄ shifts -5.70%</div>
            </div>
            <div className="rounded-xl border border-gray-800 bg-[#0B0F17]/90 p-3.5">
              <div className="font-mono text-[10px] uppercase text-gray-400">ETS vs SCC Contrast</div>
              <div className="mt-1 font-mono text-2xl font-bold text-rose-300 tabular-nums">
                {formatMoney(bundle.summary.total_eu_ets_liability_eur, "EUR")} →{" "}
                {formatMoney(bundle.summary.total_scc_central_usd, "USD")}
              </div>
              <div className="text-xs text-gray-400">Compliance vs full physical externality</div>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-cyan-400"
          >
            Open Live Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/methodology"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-4 py-2 text-xs font-medium text-gray-200 hover:bg-gray-800"
          >
            <Scale className="h-3.5 w-3.5" />
            Inspect Math &amp; ADRs
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {FAILURE_MODES.map((fm) => (
          <article key={fm.id} className={`rounded-xl border p-5 ${fm.color}`}>
            <div className="flex items-center gap-2 font-mono text-xs font-bold">
              <AlertTriangle className="h-4 w-4" />
              FAILURE MODE {fm.id}
            </div>
            <h2 className="mt-2 text-base font-semibold text-white">{fm.title}</h2>
            <p className="mt-2 text-xs leading-relaxed text-gray-300">{fm.body}</p>
          </article>
        ))}
      </section>

      <section className="rounded-xl border border-gray-800 bg-[#111827]/85 p-5">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-white">
            Five Falsifiable Research Hypotheses (H1–H5)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-gray-800 font-mono text-[10px] uppercase text-gray-400">
              <tr>
                <th className="px-3 py-2">ID</th>
                <th className="px-3 py-2">Hypothesis</th>
                <th className="px-3 py-2">Falsifiable Threshold (H₁)</th>
                <th className="px-3 py-2">Validation Protocol</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/70">
              {HYPOTHESES.map((h) => (
                <tr key={h.id}>
                  <td className="px-3 py-2.5 font-mono font-bold text-cyan-300">{h.id}</td>
                  <td className="px-3 py-2.5 font-medium text-white">{h.title}</td>
                  <td className="px-3 py-2.5 font-mono text-emerald-300">{h.threshold}</td>
                  <td className="px-3 py-2.5 text-gray-300">{h.test}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
