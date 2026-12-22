"use client";

import React, { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";

export function ResearchLedger() {
  const { bundle, selectedPaper, setSelectedPaper } = useCarbonRisk();
  const [statusFilter, setStatusFilter] = useState<"ALL" | "VERIFIED" | "UNVERIFIED_QUALITATIVE">(
    "ALL"
  );

  const filtered = useMemo(() => {
    if (!bundle) return [];
    return bundle.researchLedger.filter((p) =>
      statusFilter === "ALL" ? true : p.verification_status === statusFilter
    );
  }, [bundle, statusFilter]);

  if (!bundle) return null;

  return (
    <section
      aria-label="Research verification ledger"
      className="rounded-lg border border-[#262B34] bg-[#161920] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262B34] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[#EDEDEE]">Literature Verification Ledger</h2>
          <p className="text-xs text-[#8E95A2]">
            Studies pass only when RCS ≥ 60, dispersion bounds exist, and numeric quote matches
            source text verbatim.
          </p>
        </div>

        <div className="flex gap-1">
          {(["ALL", "VERIFIED", "UNVERIFIED_QUALITATIVE"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded px-2 py-1 text-[11px] transition-colors ${
                statusFilter === st
                  ? "bg-[#EDEDEE] font-medium text-[#0F1115]"
                  : "border border-[#262B34] bg-[#0F1115] text-[#8E95A2] hover:text-[#EDEDEE]"
              }`}
            >
              {st === "UNVERIFIED_QUALITATIVE" ? "Quarantined" : st === "VERIFIED" ? "Verified" : "All"}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#262B34] text-[11px] text-[#8E95A2]">
            <tr>
              <th className="px-2 py-2 font-medium">Status</th>
              <th className="px-2 py-2 font-medium">Study / DOI</th>
              <th className="px-2 py-2 font-medium">Sector</th>
              <th className="px-2 py-2 text-right font-medium">EF</th>
              <th className="px-2 py-2 text-right font-medium">RCS</th>
              <th className="px-2 py-2 font-medium">Gate result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#20242D]">
            {filtered.map((paper) => {
              const verified = paper.verification_status === "VERIFIED";
              const active = selectedPaper?.record_id === paper.record_id;
              return (
                <tr
                  key={paper.record_id}
                  onClick={() => setSelectedPaper(paper)}
                  className={`cursor-pointer transition-colors hover:bg-[#1E232E] ${
                    active ? "bg-[#232A36]" : ""
                  }`}
                >
                  <td className="whitespace-nowrap px-2 py-2 font-mono text-[10px]">
                    <span className={verified ? "text-[#89C29F]" : "text-[#D99B66]"}>
                      {verified ? "VERIFIED" : "QUARANTINED"}
                    </span>
                  </td>
                  <td className="max-w-sm px-2 py-2">
                    <div className="font-medium text-[#EDEDEE]">{paper.title}</div>
                    {paper.doi ? (
                      <a
                        href={`https://doi.org/${paper.doi}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 font-mono text-[10px] text-[#8E95A2] hover:text-[#E8C77B]"
                      >
                        {paper.doi}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ) : (
                      <span className="font-mono text-[10px] text-[#D99B66]">No DOI</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-[#8E95A2]">{paper.sector}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[#EDEDEE] tabular-nums">
                    {paper.numeric_value_str}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono font-semibold tabular-nums text-[#EDEDEE]">
                    {paper.rcs_score.toFixed(1)}
                  </td>
                  <td className="max-w-xs px-2 py-2 text-[11px] text-[#8E95A2]">
                    {verified ? (
                      <span className="line-clamp-1 italic">&ldquo;{paper.evidence_quote}&rdquo;</span>
                    ) : (
                      <span className="font-mono text-[10px] text-[#D99B66]">
                        {paper.failure_reasons[0]}
                      </span>
                    )}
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
