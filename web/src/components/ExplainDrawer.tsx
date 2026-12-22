"use client";

import React, { useEffect, useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { ExternalLink, X } from "lucide-react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";
import { resolveAnnotationsByIds } from "@/lib/annotations";

function KatexBlock({ tex }: { tex: string }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: true,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return tex;
    }
  }, [tex]);

  return (
    <div
      className="overflow-x-auto rounded border border-[#262B34] bg-[#0F1115] p-3"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function ExplainDrawer() {
  const { explainPayload, closeExplain, bundle } = useCarbonRisk();

  useEffect(() => {
    if (!explainPayload) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeExplain();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [explainPayload, closeExplain]);

  if (!explainPayload) return null;

  const annotations = bundle
    ? resolveAnnotationsByIds(bundle.annotations.items, explainPayload.annotationIds, "all")
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="explain-drawer-title"
      onClick={closeExplain}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-[#262B34] bg-[#161920] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#262B34] pb-4">
          <div>
            <h2 id="explain-drawer-title" className="text-base font-semibold text-[#EDEDEE]">
              {explainPayload.title}
            </h2>
            <p className="mt-0.5 text-xs text-[#8E95A2]">{explainPayload.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={closeExplain}
            aria-label="Close formula drawer"
            className="rounded border border-[#262B34] p-1.5 text-[#8E95A2] hover:bg-[#1E232E] hover:text-[#EDEDEE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#8E95A2]">
              Equation
            </h3>
            <KatexBlock tex={explainPayload.latex} />
          </div>

          <div>
            <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#8E95A2]">
              Substituted values
            </h3>
            <KatexBlock tex={explainPayload.numericSubstitutionLatex} />
          </div>

          {typeof explainPayload.gwpBasisDeltaPct === "number" && (
            <div className="flex items-center justify-between rounded border border-[#262B34] bg-[#0F1115] px-3 py-2 text-xs">
              <span className="text-[#8E95A2]">IPCC Oct 2025 Errata vs Statutory</span>
              <span className="font-mono font-semibold text-[#E8C77B] tabular-nums">
                {explainPayload.gwpBasisDeltaPct >= 0 ? "+" : ""}
                {explainPayload.gwpBasisDeltaPct.toFixed(3)}%
              </span>
            </div>
          )}

          {explainPayload.caveat && (
            <p className="rounded border border-[#3B3325] bg-[#1D1912] p-3 text-xs text-[#E8C77B]">
              {explainPayload.caveat}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            {explainPayload.metrics.map((m) => (
              <div key={m.label} className="rounded border border-[#262B34] bg-[#0F1115] px-3 py-2">
                <div className="text-[11px] text-[#8E95A2]">{m.label}</div>
                <div className="mt-0.5 font-mono text-sm font-medium text-[#EDEDEE] tabular-nums">
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          {annotations.length > 0 && (
            <div>
              <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[#8E95A2]">
                Primary citations (W3C Web Annotations)
              </h3>
              <div className="space-y-2">
                {annotations.map((anno) => (
                  <article
                    key={anno.id}
                    className="rounded border border-[#262B34] bg-[#0F1115] p-3 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-[#8E95A2]">
                        {anno.motivation}
                      </span>
                      <a
                        href={anno.body.source}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[10px] text-[#E8C77B] hover:underline"
                      >
                        Source
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="leading-relaxed text-[#C4C9D4]">{anno.body.value}</p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
