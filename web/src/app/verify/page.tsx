"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  HelpCircle,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  STARTER_CLAIMS,
  type ClaimVerificationResult,
  type Verdict,
} from "@/lib/claimVerifier";

const VERDICT_STYLE: Record<
  Verdict,
  { bg: string; border: string; text: string; icon: React.ReactNode }
> = {
  SUPPORTED: {
    bg: "bg-[#122019]",
    border: "border-[#284E3B]",
    text: "text-[#6DAE86]",
    icon: <CheckCircle2 className="h-4 w-4 text-[#6DAE86]" />,
  },
  REFUTED: {
    bg: "bg-[#221416]",
    border: "border-[#54282E]",
    text: "text-[#E07A84]",
    icon: <XCircle className="h-4 w-4 text-[#E07A84]" />,
  },
  CONTESTED: {
    bg: "bg-[#211B11]",
    border: "border-[#564220]",
    text: "text-[#E8C77B]",
    icon: <AlertTriangle className="h-4 w-4 text-[#E8C77B]" />,
  },
  SCOPE_TRAP: {
    bg: "bg-[#211B11]",
    border: "border-[#634822]",
    text: "text-[#E8C77B]",
    icon: <AlertTriangle className="h-4 w-4 text-[#E8C77B]" />,
  },
  OUTDATED: {
    bg: "bg-[#1B1D24]",
    border: "border-[#38404E]",
    text: "text-[#C4C9D4]",
    icon: <HelpCircle className="h-4 w-4 text-[#8E95A2]" />,
  },
  INSUFFICIENT_DATA: {
    bg: "bg-[#1B1D24]",
    border: "border-[#38404E]",
    text: "text-[#C4C9D4]",
    icon: <HelpCircle className="h-4 w-4 text-[#8E95A2]" />,
  },
};

function MiniTrendChart({
  series,
  unit,
}: {
  series: Array<{ year: number; value: number }>;
  unit: string;
}) {
  if (series.length < 2) return null;
  const w = 440;
  const h = 112;
  const padX = 28;
  const padY = 16;
  const values = series.map((s) => s.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const xStep = (w - padX * 2) / (series.length - 1);

  const points = series.map((pt, i) => {
    const x = padX + i * xStep;
    const y = h - padY - ((pt.value - min) / span) * (h - padY * 2);
    return { ...pt, x, y };
  });

  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <div className="rounded-md border border-[#262B34] bg-[#0F1115] p-3">
      <div className="mb-1.5 flex items-center justify-between text-[10px] text-[#8E95A2]">
        <span>Aligned Trajectory ({first.year}–{last.year})</span>
        <span className="font-mono">{unit}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full">
        <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="#262B34" strokeWidth={1} />
        <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="#1D222B" strokeDasharray="3,3" strokeWidth={1} />
        <path d={d} fill="none" stroke="#E8C77B" strokeWidth={2} strokeLinejoin="round" />
        {points.map((p) => (
          <circle key={p.year} cx={p.x} cy={p.y} r={2.4} fill="#E8C77B" />
        ))}
        <text x={first.x} y={h - 3} fontSize={9} fill="#8E95A2" textAnchor="middle">
          {first.year}
        </text>
        <text x={last.x} y={h - 3} fontSize={9} fill="#8E95A2" textAnchor="middle">
          {last.year}
        </text>
        <text x={first.x + 2} y={Math.max(11, first.y - 6)} fontSize={9} fill="#C4C9D4" fontFamily="monospace">
          {first.value.toFixed(1)}
        </text>
        <text x={last.x - 2} y={Math.max(11, last.y - 6)} fontSize={9} fill="#E8C77B" textAnchor="end" fontFamily="monospace">
          {last.value.toFixed(1)}
        </text>
      </svg>
    </div>
  );
}

export default function VerifyPage() {
  const [input, setInput] = useState(STARTER_CLAIMS[0].claim);
  const [result, setResult] = useState<ClaimVerificationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const runVerify = async (claimText: string) => {
    const trimmed = claimText.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claim: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? `HTTP ${res.status}`);
      } else {
        setResult(data as ClaimVerificationResult);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification request failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runVerify(STARTER_CLAIMS[0].claim);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVerify(input);
  };

  const handleCopy = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.copyable_citation);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const vStyle = result ? VERDICT_STYLE[result.verdict] : VERDICT_STYLE.INSUFFICIENT_DATA;

  return (
    <div className="mx-auto max-w-5xl space-y-4 py-1">
      <section className="rounded-lg border border-[#262B34] bg-[#161920] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[#EDEDEE]">
              Claim Verifier
            </h1>
            <p className="mt-0.5 text-xs text-[#8E95A2]">
              Test any climate or energy statement against aligned 2024 inventories, scope-trap checks, and peer-reviewed papers. Verdicts are computed deterministically.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded border border-[#262B34] bg-[#0F1115] px-2 py-1 font-mono text-[10px] text-[#8E95A2]">
            <ShieldCheck className="h-3 w-3 text-[#6DAE86]" />
            Deterministic evaluator
          </span>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g., India's CO2 emissions increased over the last 5 years"
              className="w-full rounded-md border border-[#262B34] bg-[#0F1115] py-2 pl-9 pr-3 text-xs text-[#EDEDEE] placeholder-[#5F6672] focus:border-[#E8C77B]/60 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-md border border-[#E8C77B]/40 bg-[#E8C77B]/15 px-4 py-2 text-xs font-medium text-[#E8C77B] transition-colors hover:bg-[#E8C77B]/25 disabled:opacity-50"
          >
            {loading ? "Checking…" : "Verify claim"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {STARTER_CLAIMS.map((sc) => (
            <button
              key={sc.label}
              type="button"
              onClick={() => {
                setInput(sc.claim);
                void runVerify(sc.claim);
              }}
              className="rounded border border-[#262B34] bg-[#0F1115] px-2 py-1 text-[11px] text-[#8E95A2] transition-colors hover:border-[#3A4150] hover:text-[#EDEDEE]"
            >
              {sc.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-3 rounded border border-[#54282E] bg-[#221416] px-3 py-2 text-xs text-[#E07A84]">
            {error}
          </div>
        )}
      </section>

      {result && (
        <div className="space-y-4">
          {/* Verdict Banner */}
          <section className={`rounded-lg border p-5 ${vStyle.bg} ${vStyle.border}`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  {vStyle.icon}
                  <span className={`font-mono text-xs font-semibold uppercase tracking-wide ${vStyle.text}`}>
                    {result.verdict_label}
                  </span>
                  <span className="font-mono text-[10px] text-[#8E95A2]">
                    Confidence {result.confidence_score}/100 · {result.release_tag}
                  </span>
                </div>
                <p className="max-w-3xl text-sm leading-relaxed text-[#EDEDEE]">
                  {result.summary}
                </p>
              </div>
              <div className="min-w-[140px] rounded border border-[#262B34] bg-[#0F1115]/80 px-3 py-2 text-right">
                <div className="text-[10px] text-[#8E95A2]">{result.headline_metric.label}</div>
                <div className="font-mono text-lg font-semibold text-[#EDEDEE]">
                  {result.headline_metric.value}
                </div>
                <div className="font-mono text-[10px] text-[#8E95A2]">
                  {result.headline_metric.delta_label}
                </div>
              </div>
            </div>

            {result.scope_trap_note && (
              <div className="mt-3 rounded border border-[#634822] bg-[#0F1115]/70 px-3 py-2 text-xs text-[#E8C77B]">
                <strong className="font-medium">Scope check:</strong> {result.scope_trap_note}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[10px] text-[#8E95A2]">
              <span className="font-mono">
                Parser: {result.parsed.parser_mode} · Citations verified:{" "}
                {result.citation_verified ? "yes" : `stripped ${result.stripped_citations.join(",")}`}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded border border-[#262B34] bg-[#0F1115] px-2 py-1 text-[10px] text-[#C4C9D4] hover:text-[#EDEDEE]"
              >
                <Copy className="h-3 w-3" />
                {copied ? "Copied citation" : "Copy citation"}
              </button>
            </div>
          </section>

          {/* Chart + Receipt Graph */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <section className="space-y-3 rounded-lg border border-[#262B34] bg-[#161920] p-4 lg:col-span-7">
              <h2 className="text-xs font-medium text-[#EDEDEE]">Evidence &amp; Trajectory</h2>
              {result.series.length >= 2 ? (
                <MiniTrendChart series={result.series} unit={result.series_unit} />
              ) : (
                <div className="rounded border border-[#262B34] bg-[#0F1115] p-3 text-xs text-[#8E95A2]">
                  No multi-year series available for this claim slice.
                </div>
              )}

              <div>
                <h3 className="mb-2 text-[11px] font-medium text-[#8E95A2]">
                  Aligned Evidence Cards
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {result.evidence_cards.map((card) => (
                    <a
                      key={card.id}
                      href={card.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex flex-col justify-between rounded border border-[#262B34] bg-[#0F1115] p-2.5 transition-colors hover:border-[#3A4150]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-[#E8C77B]">[{card.id}]</span>
                        <span className="font-mono text-[10px] text-[#8E95A2]">{card.year}</span>
                      </div>
                      <div className="mt-1 text-xs font-medium text-[#EDEDEE]">{card.value}</div>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#8E95A2]">
                        <span className="truncate">{card.label}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-[#262B34] bg-[#161920] p-4 lg:col-span-5">
              <h2 className="mb-3 text-xs font-medium text-[#EDEDEE]">Audit Receipt Graph</h2>
              <ol className="space-y-2.5">
                {result.receipt_steps.map((s) => {
                  const dotColor =
                    s.status === "pass"
                      ? "bg-[#6DAE86]"
                      : s.status === "warn"
                        ? "bg-[#E8C77B]"
                        : s.status === "fail"
                          ? "bg-[#E07A84]"
                          : "bg-[#8E95A2]";
                  return (
                    <li
                      key={s.step}
                      className="rounded border border-[#262B34] bg-[#0F1115] p-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                        <span className="text-[11px] font-medium text-[#EDEDEE]">
                          {s.step}. {s.title}
                        </span>
                      </div>
                      <p className="mt-1 pl-4 text-[11px] leading-relaxed text-[#8E95A2]">
                        {s.detail}
                      </p>
                    </li>
                  );
                })}
              </ol>

              {result.matched_papers.length > 0 && (
                <div className="mt-4 border-t border-[#262B34] pt-3">
                  <h3 className="mb-2 text-[11px] font-medium text-[#8E95A2]">
                    Matched Research Ledger Papers
                  </h3>
                  <div className="space-y-2">
                    {result.matched_papers.map((p) => (
                      <div
                        key={p.id}
                        className="rounded border border-[#20242D] bg-[#0F1115] p-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono text-[9px] ${
                              p.status === "VERIFIED" ? "text-[#6DAE86]" : "text-[#8E95A2]"
                            }`}
                          >
                            {p.status} · RCS {p.rcs_score}
                          </span>
                          <span className="font-mono text-[9px] text-[#6B7280]">{p.year}</span>
                        </div>
                        <div className="mt-0.5 text-[#C4C9D4]">{p.title}</div>
                        {p.doi && (
                          <a
                            href={`https://doi.org/${p.doi}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-[#E8C77B] hover:underline"
                          >
                            {p.doi}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
