"use client";

import React, { useEffect, useRef } from "react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";
import { formatMoney, SCC_RATES } from "@/lib/quantClient";

export function VarDensityChart() {
  const ref = useRef<HTMLDivElement | null>(null);
  const { bundle, regime, sccPreset } = useCarbonRisk();

  useEffect(() => {
    const el = ref.current;
    if (!el || !bundle) return;

    let disposed = false;
    const dist = bundle.summary.var_distributions[regime];
    const scale = regime === "SCC_RFF_GIVE" ? SCC_RATES[sccPreset] / 185.0 : 1.0;
    const currency: "EUR" | "USD" = regime === "SCC_RFF_GIVE" ? "USD" : "EUR";
    const sym = currency === "EUR" ? "€" : "$";

    const x = dist.histogram.map((b) => (b.bin_center * scale) / 1e9);
    const y = dist.histogram.map((b) => b.count);
    const p50 = (dist.p50 * scale) / 1e9;
    const var95 = (dist.var_95 * scale) / 1e9;
    const var99 = (dist.var_99 * scale) / 1e9;

    import("plotly.js-dist-min").then((mod) => {
      if (disposed || !el) return;
      const Plotly = mod.default ?? mod;
      const colors = x.map((xv) => {
        if (xv >= var99) return "#E8C77B";
        if (xv >= var95) return "#A7B47F";
        return "#3B6B78";
      });

      Plotly.newPlot(
        el,
        [
          {
            type: "bar",
            x,
            y,
            marker: { color: colors, line: { color: "#161920", width: 0.5 } },
            hovertemplate: `${sym}%{x:.2f}B: %{y} runs<extra></extra>`,
          },
        ],
        {
          paper_bgcolor: "rgba(0,0,0,0)",
          plot_bgcolor: "rgba(0,0,0,0)",
          margin: { l: 42, r: 16, t: 24, b: 36 },
          font: { color: "#8E95A2", family: "monospace", size: 10 },
          xaxis: {
            title: { text: `Annual liability (${sym}B)`, font: { size: 10 } },
            gridcolor: "#222730",
          },
          yaxis: {
            title: { text: "Runs", font: { size: 10 } },
            gridcolor: "#222730",
          },
          shapes: [
            { type: "line", x0: p50, x1: p50, y0: 0, y1: 1, yref: "paper", line: { color: "#D4D7DD", width: 1, dash: "dot" } },
            { type: "line", x0: var95, x1: var95, y0: 0, y1: 1, yref: "paper", line: { color: "#A7B47F", width: 1.5, dash: "dash" } },
            { type: "line", x0: var99, x1: var99, y0: 0, y1: 1, yref: "paper", line: { color: "#E8C77B", width: 1.5 } },
          ],
          annotations: [
            { x: p50, y: 1.05, yref: "paper", text: "P50", showarrow: false, font: { color: "#D4D7DD", size: 9 } },
            { x: var95, y: 1.05, yref: "paper", text: "VaR 95", showarrow: false, font: { color: "#A7B47F", size: 9 } },
            { x: var99, y: 1.05, yref: "paper", text: "VaR 99", showarrow: false, font: { color: "#E8C77B", size: 9 } },
          ],
          showlegend: false,
        },
        { responsive: true, displayModeBar: false }
      );
    });

    return () => {
      disposed = true;
      import("plotly.js-dist-min")
        .then((mod) => (mod.default ?? mod).purge(el))
        .catch(() => {});
    };
  }, [bundle, regime, sccPreset]);

  const dist = bundle?.summary.var_distributions[regime];
  const scale = regime === "SCC_RFF_GIVE" ? SCC_RATES[sccPreset] / 185.0 : 1.0;
  const currency: "EUR" | "USD" = regime === "SCC_RFF_GIVE" ? "USD" : "EUR";

  return (
    <div className="rounded-lg border border-[#262B34] bg-[#161920] p-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#EDEDEE]">Monte Carlo Tail Distribution</h3>
        {dist && (
          <span className="font-mono text-[11px] text-[#8E95A2] tabular-nums">
            CVaR 95%: {formatMoney(dist.cvar_95 * scale, currency)} · seed {dist.seed}
          </span>
        )}
      </div>
      <div ref={ref} className="h-[270px] w-full" aria-label="Monte Carlo VaR density chart" />
    </div>
  );
}
