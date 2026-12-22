import type { GlobalCountryRecord, ResearchPaperRecord, SourceEstimate } from "./types";

export type ClaimMetric =
  | "co2"
  | "co2_growth"
  | "per_capita"
  | "grid_intensity"
  | "renewable_share"
  | "methane"
  | "land_use"
  | "forest_area"
  | "pm25";

export type ClaimDirection = "rise" | "fall" | "flat" | "high" | "low" | "sink" | "unknown";
export type ClaimTimeframe = "yoy" | "5y" | "10y" | "latest";
export type ClaimScope = "fossil" | "lulucf" | "all_ghg" | "unspecified";
export type Verdict =
  | "SUPPORTED"
  | "CONTESTED"
  | "SCOPE_TRAP"
  | "OUTDATED"
  | "INSUFFICIENT_DATA"
  | "REFUTED";

export interface ParsedClaim {
  raw_claim: string;
  entity_iso3: string;
  entity_name: string;
  metric: ClaimMetric;
  direction: ClaimDirection;
  timeframe: ClaimTimeframe;
  scope: ClaimScope;
  parser_mode: "deterministic" | "gemini" | "groq";
}

export interface EvidenceCard {
  id: string;
  label: string;
  value: string;
  year: string;
  source_name: string;
  url: string;
  status: "aligned" | "divergent" | "caveat" | "verified_paper" | "quarantined_paper";
}

export interface ReceiptStep {
  step: number;
  title: string;
  status: "pass" | "warn" | "fail" | "info";
  detail: string;
}

export interface ClaimVerificationResult {
  claim: string;
  parsed: ParsedClaim;
  verdict: Verdict;
  verdict_label: string;
  confidence_score: number;
  summary: string;
  citation_verified: boolean;
  stripped_citations: string[];
  headline_metric: {
    label: string;
    value: string;
    delta_label: string;
  };
  series: Array<{ year: number; value: number }>;
  series_unit: string;
  sources: SourceEstimate[];
  scope_trap_note: string | null;
  matched_papers: Array<{
    id: string;
    title: string;
    doi: string | null;
    rcs_score: number;
    status: "VERIFIED" | "UNVERIFIED_QUALITATIVE";
    year: number;
    sector: string;
  }>;
  evidence_cards: EvidenceCard[];
  receipt_steps: ReceiptStep[];
  release_tag: string;
  evaluated_at: string;
  copyable_citation: string;
}

export const STARTER_CLAIMS: Array<{ label: string; claim: string }> = [
  {
    label: "India CO₂ trend",
    claim: "India's CO2 emissions increased over the last 5 years",
  },
  {
    label: "India vs US per capita",
    claim: "India has low per capita CO2 emissions",
  },
  {
    label: "China coal/CO₂ peak",
    claim: "China's CO2 emissions fell over the last 5 years",
  },
  {
    label: "USA CO₂ decline",
    claim: "United States CO2 emissions decreased over the last 10 years",
  },
  {
    label: "Brazil LULUCF trap",
    claim: "Brazil's CO2 emissions are low because of renewable energy",
  },
  {
    label: "Saudi methane & oil",
    claim: "Saudi Arabia has high per capita CO2 emissions",
  },
  {
    label: "South Africa grid",
    claim: "South Africa has high grid emissions intensity",
  },
  {
    label: "Germany decline",
    claim: "Germany's CO2 emissions fell over the last 5 years",
  },
  {
    label: "Indonesia forest trap",
    claim: "Indonesia is a net carbon sink",
  },
  {
    label: "Global CO₂ growth",
    claim: "Global CO2 emissions decreased over the last 5 years",
  },
];

const ENTITY_ALIASES: Array<{ pattern: RegExp; iso3: string }> = [
  { pattern: /\b(global|world|earth|planet|worldwide)\b/i, iso3: "GLB" },
  { pattern: /\b(united states|u\.s\.a?\.?|usa|america|american)\b/i, iso3: "USA" },
  { pattern: /\b(united kingdom|u\.k\.?|britain|british|england)\b/i, iso3: "GBR" },
  { pattern: /\b(south korea|korea, rep|rok)\b/i, iso3: "KOR" },
  { pattern: /\b(russia|russian federation)\b/i, iso3: "RUS" },
  { pattern: /\b(uae|united arab emirates|emirates)\b/i, iso3: "ARE" },
  { pattern: /\b(turkey|türkiye|turkiye)\b/i, iso3: "TUR" },
  { pattern: /\b(iran|islamic republic of iran)\b/i, iso3: "IRN" },
  { pattern: /\b(saudi|saudi arabia|ksa)\b/i, iso3: "SAU" },
  { pattern: /\b(south africa)\b/i, iso3: "ZAF" },
  { pattern: /\b(india|indian|bharat)\b/i, iso3: "IND" },
  { pattern: /\b(china|chinese|prc)\b/i, iso3: "CHN" },
  { pattern: /\b(brazil|brazilian)\b/i, iso3: "BRA" },
  { pattern: /\b(indonesia|indonesian)\b/i, iso3: "IDN" },
  { pattern: /\b(germany|german)\b/i, iso3: "DEU" },
  { pattern: /\b(france|french)\b/i, iso3: "FRA" },
  { pattern: /\b(japan|japanese)\b/i, iso3: "JPN" },
  { pattern: /\b(australia|australian)\b/i, iso3: "AUS" },
  { pattern: /\b(canada|canadian)\b/i, iso3: "CAN" },
];

export function parseClaimDeterministic(
  rawClaim: string,
  countries: GlobalCountryRecord[]
): ParsedClaim {
  const text = rawClaim.trim();
  const lower = text.toLowerCase();

  let iso3 = "GLB";
  let entityName = "Global (163-nation aligned sum)";

  for (const alias of ENTITY_ALIASES) {
    if (alias.pattern.test(text)) {
      iso3 = alias.iso3;
      break;
    }
  }
  if (iso3 === "GLB") {
    // Fallback exact/substring match against all 163 country names
    const sorted = [...countries].sort((a, b) => b.name.length - a.name.length);
    for (const c of sorted) {
      if (lower.includes(c.name.toLowerCase()) || new RegExp(`\\b${c.iso3}\\b`, "i").test(text)) {
        iso3 = c.iso3;
        break;
      }
    }
  }

  if (iso3 !== "GLB") {
    const found = countries.find((c) => c.iso3 === iso3);
    if (found) entityName = found.name;
  }

  // Metric detection
  let metric: ClaimMetric = "co2";
  if (/\b(per capita|per person|average person|per-capita)\b/i.test(text)) {
    metric = "per_capita";
  } else if (/\b(grid|power intensity|electricity intensity|gco2\/kwh|carbon intensity of electricity)\b/i.test(text)) {
    metric = "grid_intensity";
  } else if (/\b(renewable|solar|wind|clean energy|clean power)\b/i.test(text)) {
    metric = "renewable_share";
  } else if (/\b(methane|ch4)\b/i.test(text)) {
    metric = "methane";
  } else if (/\b(pm2\.?5|air quality|air pollution|particulate)\b/i.test(text)) {
    metric = "pm25";
  } else if (/\b(net carbon sink|carbon sink|lulucf|land use|deforestation)\b/i.test(text)) {
    metric = "land_use";
  } else if (/\b(forest cover|forest area|trees)\b/i.test(text)) {
    metric = "forest_area";
  } else if (/\b(growth rate|yoy|year over year|year-over-year)\b/i.test(text)) {
    metric = "co2_growth";
  }

  // Direction detection
  let direction: ClaimDirection = "unknown";
  if (/\b(net carbon sink|carbon sink|net negative|net-negative|absorbs more)\b/i.test(text)) {
    direction = "sink";
  } else if (/\b(fell|fall|falling|declin\w*|decreas\w*|drop\w*|reduc\w*|cut|down|shrink\w*|peaked)\b/i.test(text)) {
    direction = "fall";
  } else if (/\b(rose|rise|rising|increas\w*|grow\w*|grew|surg\w*|jump\w*|climb\w*|higher|up)\b/i.test(text)) {
    direction = "rise";
  } else if (/\b(flat|stagnant|stable|plateau\w*|unchanged)\b/i.test(text)) {
    direction = "flat";
  } else if (/\b(low|clean|small|minimal|lowest|below average)\b/i.test(text)) {
    direction = "low";
  } else if (/\b(high|largest|biggest|top|dirty|pollut\w*|highest|above average|major)\b/i.test(text)) {
    direction = "high";
  }

  // Special case: "low because of renewable" -> check co2 + scope trap
  if (metric === "renewable_share" && /\b(emissions?|co2)\b/i.test(text)) {
    metric = "co2";
  }

  // Timeframe detection
  let timeframe: ClaimTimeframe = "latest";
  if (/\b(10\s*years?|ten\s*years?|decade|since\s*201[45])\b/i.test(text)) {
    timeframe = "10y";
  } else if (/\b(5\s*years?|five\s*years?|last\s*five|recent\s*years?|since\s*2019|since\s*2020)\b/i.test(text)) {
    timeframe = "5y";
  } else if (/\b(last\s*year|yoy|2024|annual|this\s*year)\b/i.test(text)) {
    timeframe = "yoy";
  }

  // Scope detection
  let scope: ClaimScope = "unspecified";
  if (/\b(fossil|industrial|coal|oil|gas)\b/i.test(text)) {
    scope = "fossil";
  } else if (/\b(lulucf|land use|forest|sink|deforestation)\b/i.test(text)) {
    scope = "lulucf";
  } else if (/\b(all ghg|total ghg|co2e|greenhouse gas)\b/i.test(text)) {
    scope = "all_ghg";
  }

  return {
    raw_claim: text,
    entity_iso3: iso3,
    entity_name: entityName,
    metric,
    direction,
    timeframe,
    scope,
    parser_mode: "deterministic",
  };
}

function buildGlobalSeries(countries: GlobalCountryRecord[]): Array<{ year: number; value: number }> {
  const byYear = new Map<number, number>();
  for (const c of countries) {
    for (const pt of c.co2_series ?? []) {
      if (pt.year >= 2015 && pt.year <= 2024) {
        byYear.set(pt.year, (byYear.get(pt.year) ?? 0) + pt.co2_mt);
      }
    }
  }
  return Array.from(byYear.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, val]) => ({ year, value: Math.round((val / 1000) * 100) / 100 }));
}

export function postVerifySummary(
  summary: string,
  validIds: Set<string>
): { cleanSummary: string; citationVerified: boolean; stripped: string[] } {
  const stripped: string[] = [];
  const cleanSummary = summary.replace(/\[(E\d+)\]/g, (match, id: string) => {
    if (validIds.has(id)) return match;
    stripped.push(id);
    return "";
  });
  return {
    cleanSummary: cleanSummary.replace(/\s{2,}/g, " ").trim(),
    citationVerified: stripped.length === 0,
    stripped,
  };
}

function matchResearchPapers(
  ledger: ResearchPaperRecord[],
  entityName: string,
  metric: ClaimMetric
): ClaimVerificationResult["matched_papers"] {
  const keywords: string[] = [entityName.toLowerCase()];
  if (metric === "co2" || metric === "co2_growth" || metric === "per_capita") {
    keywords.push("co2", "emission", "steel", "cement", "carbon", "industrial");
  } else if (metric === "grid_intensity" || metric === "renewable_share") {
    keywords.push("power", "grid", "electricity", "renewable", "solar", "hydrogen");
  } else if (metric === "methane") {
    keywords.push("methane", "ch4", "gas", "flaring");
  } else if (metric === "land_use" || metric === "forest_area") {
    keywords.push("land", "forest", "lulucf", "biomass");
  } else if (metric === "pm25") {
    keywords.push("air", "pm2.5", "pollution");
  }

  const scored = ledger
    .map((p) => {
      const hay = `${p.title} ${p.sector} ${p.evidence_quote}`.toLowerCase();
      let hits = 0;
      for (const kw of keywords) {
        if (kw && kw.length >= 3 && hay.includes(kw)) hits += 1;
      }
      if (p.verification_status === "VERIFIED") hits += 0.5;
      return { paper: p, hits };
    })
    .filter((x) => x.hits >= 1)
    .sort((a, b) => b.hits - a.hits || b.paper.rcs_score - a.paper.rcs_score)
    .slice(0, 4);

  return scored.map(({ paper }) => ({
    id: paper.record_id,
    title: paper.title,
    doi: paper.doi,
    rcs_score: paper.rcs_score,
    status: paper.verification_status,
    year: paper.year,
    sector: paper.sector,
  }));
}

function verdictLabel(v: Verdict): string {
  switch (v) {
    case "SUPPORTED":
      return "Supported";
    case "REFUTED":
      return "Refuted by data";
    case "CONTESTED":
      return "Contested across sources";
    case "SCOPE_TRAP":
      return "Scope Trap";
    case "OUTDATED":
      return "Outdated trend";
    case "INSUFFICIENT_DATA":
      return "Insufficient time-series";
  }
}

export function evaluateClaim(
  parsed: ParsedClaim,
  countries: GlobalCountryRecord[],
  ledger: ResearchPaperRecord[],
  releaseTag = "data-v2026-12-22"
): ClaimVerificationResult {
  const evaluatedAt = new Date().toISOString();
  const isGlobal = parsed.entity_iso3 === "GLB";
  const country = isGlobal ? null : countries.find((c) => c.iso3 === parsed.entity_iso3) ?? null;

  const evidenceCards: EvidenceCard[] = [];
  const receiptSteps: ReceiptStep[] = [];
  const sources: SourceEstimate[] = country?.triangulation?.estimates ?? [];

  receiptSteps.push({
    step: 1,
    title: "Structured claim parsed",
    status: "pass",
    detail: `Entity: ${parsed.entity_name} (${parsed.entity_iso3}) · Metric: ${parsed.metric} · Direction: ${parsed.direction} · Timeframe: ${parsed.timeframe} · Parser: ${parsed.parser_mode}`,
  });

  // Fallback if unknown country
  if (!isGlobal && !country) {
    return {
      claim: parsed.raw_claim,
      parsed,
      verdict: "INSUFFICIENT_DATA",
      verdict_label: verdictLabel("INSUFFICIENT_DATA"),
      confidence_score: 0,
      summary: `No matching territory record found for "${parsed.entity_name}" in the 163-nation aligned ledger.`,
      citation_verified: true,
      stripped_citations: [],
      headline_metric: { label: "Coverage", value: "—", delta_label: "Not in 163-nation panel" },
      series: [],
      series_unit: "",
      sources: [],
      scope_trap_note: null,
      matched_papers: [],
      evidence_cards: [],
      receipt_steps: [
        ...receiptSteps,
        { step: 2, title: "Entity lookup", status: "fail", detail: "Territory not present in aligned dataset." },
      ],
      release_tag: releaseTag,
      evaluated_at: evaluatedAt,
      copyable_citation: `Cavea.in Claim Verifier (${releaseTag}). Unresolved entity: ${parsed.raw_claim}`,
    };
  }

  // Time series for CO2 trends
  let series: Array<{ year: number; value: number }> = [];
  let seriesUnit = "Mt CO₂";
  if (isGlobal) {
    series = buildGlobalSeries(countries);
    seriesUnit = "Gt CO₂";
  } else if (country?.co2_series?.length) {
    series = country.co2_series
      .filter((pt) => pt.year >= 2015 && pt.year <= 2024)
      .sort((a, b) => a.year - b.year)
      .map((pt) => ({ year: pt.year, value: pt.co2_mt }));
  }

  const startYear = parsed.timeframe === "10y" ? 2015 : parsed.timeframe === "yoy" ? 2023 : 2019;
  const startPt = series.find((s) => s.year >= startYear) ?? series[0];
  const endPt = series[series.length - 1];
  const pctChange =
    startPt && endPt && startPt.value > 0
      ? ((endPt.value - startPt.value) / startPt.value) * 100
      : null;

  // Compute global benchmark stats for "high" / "low" comparisons
  const validPerCap = countries
    .map((c) => c.per_capita_tco2e)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const avgPerCap = validPerCap.reduce((a, b) => a + b, 0) / Math.max(1, validPerCap.length);
  const totalGlobalCo2Mt = countries.reduce((acc, c) => acc + (c.mass_co2_mt ?? 0), 0);
  const totalGlobalLulucfMt = countries.reduce((acc, c) => acc + (c.land_use_change_co2_mt ?? 0), 0);

  let headlineLabel = "2024 Aligned CO₂";
  let headlineValue = "—";
  let headlineDelta = "";
  let scopeTrapNote: string | null = null;
  let verdict: Verdict = "INSUFFICIENT_DATA";
  let confidence = 65;
  let summary = "";

  // Add source evidence cards
  if (country && country.triangulation) {
    const tri = country.triangulation;
    sources.forEach((src, i) => {
      evidenceCards.push({
        id: `E${i + 1}`,
        label: src.source_name,
        value: `${src.value_mt_co2.toFixed(1)} Mt CO₂`,
        year: String(src.year ?? tri.aligned_year ?? 2024),
        source_name: src.source_name,
        url: src.url,
        status: tri.agreement_status === "DIVERGENT" ? "divergent" : "aligned",
      });
    });

    receiptSteps.push({
      step: 2,
      title: "Same-year multi-source alignment",
      status: tri.year_aligned === false ? "fail" : tri.agreement_status === "DIVERGENT" ? "warn" : "pass",
      detail: `${tri.source_count} sources aligned to ${tri.aligned_year ?? 2024} · Agreement: ${tri.agreement_status}${tri.spread_pct != null ? ` (${tri.spread_pct.toFixed(1)}% spread)` : ""}`,
    });
  } else if (isGlobal) {
    evidenceCards.push({
      id: "E1",
      label: "163-nation aligned CO₂ sum (2024)",
      value: `${(totalGlobalCo2Mt / 1000).toFixed(2)} Gt CO₂`,
      year: "2024",
      source_name: "Global Carbon Project / OWID",
      url: "https://globalcarbonbudget.org/",
      status: "aligned",
    });
    evidenceCards.push({
      id: "E2",
      label: "Global LULUCF net flux (2024)",
      value: `${totalGlobalLulucfMt >= 0 ? "+" : ""}${(totalGlobalLulucfMt / 1000).toFixed(2)} Gt CO₂`,
      year: "2024",
      source_name: "Global Carbon Budget / OWID",
      url: "https://globalcarbonbudget.org/",
      status: "caveat",
    });
    receiptSteps.push({
      step: 2,
      title: "Global panel aggregation",
      status: "pass",
      detail: `Aggregated ${countries.length} aligned countries · Total 2024 fossil CO₂: ${(totalGlobalCo2Mt / 1000).toFixed(2)} Gt`,
    });
  }

  // Scope trap detection (country-level)
  if (country) {
    const fossil = country.mass_co2_mt ?? 0;
    const lulucf = country.land_use_change_co2_mt ?? 0;
    const totalGhg = country.statutory_mtco2e ?? 0;
    const lulucfRatio = fossil > 0 ? Math.abs(lulucf) / fossil : 0;

    if (lulucfRatio >= 0.35 && Math.abs(lulucf) >= 80) {
      scopeTrapNote = `${country.name} has a very large LULUCF/land-use CO₂ flux (${lulucf >= 0 ? "+" : ""}${lulucf.toFixed(0)} Mt vs ${fossil.toFixed(0)} Mt fossil CO₂ — ${(lulucfRatio * 100).toFixed(0)}% ratio). Counting fossil-only vs. total net land-use emissions drastically changes the ranking.`;
      evidenceCards.push({
        id: `E${evidenceCards.length + 1}`,
        label: "LULUCF / Land-Use CO₂ Flux",
        value: `${lulucf >= 0 ? "+" : ""}${lulucf.toFixed(0)} Mt CO₂`,
        year: "2024",
        source_name: "OWID / GCP",
        url: `https://ourworldindata.org/co2/country/${country.name.toLowerCase().replace(/\s+/g, "-")}`,
        status: "caveat",
      });
    } else if (parsed.scope === "fossil" && totalGhg > fossil * 1.4 && country.methane_share_pct >= 20) {
      scopeTrapNote = `Methane & N₂O represent ${country.methane_share_pct.toFixed(1)}% + ${country.n2o_share_pct.toFixed(1)}% of ${country.name}'s CO₂e total (${totalGhg.toFixed(0)} Mt CO₂e vs ${fossil.toFixed(0)} Mt fossil CO₂).`;
    }

    receiptSteps.push({
      step: 3,
      title: "Scope-trap audit (fossil vs LULUCF vs CH₄)",
      status: scopeTrapNote ? "warn" : "pass",
      detail: scopeTrapNote ?? `Fossil CO₂: ${fossil.toFixed(0)} Mt · LULUCF: ${lulucf >= 0 ? "+" : ""}${lulucf.toFixed(0)} Mt · Total CO₂e: ${totalGhg.toFixed(0)} Mt`,
    });
  } else {
    receiptSteps.push({
      step: 3,
      title: "Scope-trap audit",
      status: "pass",
      detail: `Global fossil CO₂: ${(totalGlobalCo2Mt / 1000).toFixed(2)} Gt · LULUCF flux: ${totalGlobalLulucfMt >= 0 ? "+" : ""}${(totalGlobalLulucfMt / 1000).toFixed(2)} Gt`,
    });
  }

  // Metric-specific deterministic evaluation
  if (parsed.metric === "co2" || parsed.metric === "co2_growth") {
    if (isGlobal) {
      headlineLabel = "Global 2024 Fossil CO₂";
      headlineValue = `${(totalGlobalCo2Mt / 1000).toFixed(2)} Gt`;
      headlineDelta = pctChange != null ? `${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(1)}% (${startPt?.year}–${endPt?.year})` : "2024";
      confidence = 90;
      if (parsed.direction === "fall" && pctChange != null && pctChange > 1) {
        verdict = "REFUTED";
        summary = `Global fossil CO₂ did not fall over ${startPt?.year}–${endPt?.year}: aligned national emissions moved ${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(1)}% to ${(totalGlobalCo2Mt / 1000).toFixed(2)} Gt CO₂ [E1]. Including net LULUCF flux adds ${totalGlobalLulucfMt >= 0 ? "+" : ""}${(totalGlobalLulucfMt / 1000).toFixed(2)} Gt CO₂ [E2].`;
      } else if (parsed.direction === "rise" && pctChange != null && pctChange > 0.5) {
        verdict = "SUPPORTED";
        summary = `Aligned global fossil CO₂ rose ${pctChange.toFixed(1)}% between ${startPt?.year} and ${endPt?.year}, reaching ${(totalGlobalCo2Mt / 1000).toFixed(2)} Gt CO₂ [E1].`;
      } else {
        verdict = "CONTESTED";
        summary = `Aligned global fossil CO₂ stands at ${(totalGlobalCo2Mt / 1000).toFixed(2)} Gt CO₂ (${pctChange != null ? `${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(1)}%` : "flat"} since ${startPt?.year}) [E1].`;
      }
    } else if (country) {
      const fossil = country.mass_co2_mt;
      const spread = country.triangulation?.spread_pct ?? null;
      const status = country.triangulation?.agreement_status ?? "SINGLE_SOURCE";
      headlineLabel = `${country.name} 2024 CO₂`;
      headlineValue = `${fossil.toFixed(1)} Mt`;
      headlineDelta = pctChange != null ? `${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(1)}% (${startPt?.year}–${endPt?.year})` : `${country.co2_growth_pct ?? "—"}% YoY`;
      confidence = country.triangulation?.confidence_score ?? 65;

      // Special scope trap: Brazil/Indonesia "low CO2 because of renewables" or huge LULUCF
      if (scopeTrapNote && (parsed.direction === "low" || parsed.direction === "sink")) {
        verdict = "SCOPE_TRAP";
        summary = `${country.name}'s fossil-only CO₂ is ${fossil.toFixed(1)} Mt [E1], which appears modest compared to its renewable share (${country.renewable_share_pct ?? "—"}%). However, land-use change (LULUCF) adds ${country.land_use_change_co2_mt != null ? `${country.land_use_change_co2_mt >= 0 ? "+" : ""}${country.land_use_change_co2_mt.toFixed(0)} Mt CO₂` : "major emissions"}, materially shifting the total balance.`;
      } else if (pctChange != null && (parsed.direction === "rise" || parsed.direction === "fall" || parsed.direction === "flat")) {
        const matchesDir =
          (parsed.direction === "rise" && pctChange > 1.5) ||
          (parsed.direction === "fall" && pctChange < -1.5) ||
          (parsed.direction === "flat" && Math.abs(pctChange) <= 2.0);
        if (matchesDir && status === "DIVERGENT" && (spread ?? 0) > 20) {
          verdict = "CONTESTED";
          summary = `The reported ${startPt?.year}–${endPt?.year} trend (${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(1)}%) matches the claim's direction, but aligned 2024 inventories disagree by ${spread?.toFixed(1)}% [E1].`;
        } else if (matchesDir) {
          verdict = "SUPPORTED";
          summary = `${country.name}'s CO₂ emissions changed ${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(1)}% from ${startPt?.year} (${startPt?.value.toFixed(1)} Mt) to ${endPt?.year} (${endPt?.value.toFixed(1)} Mt) [E1]. Source agreement status: ${status}.`;
        } else if (Math.abs(pctChange) <= 1.5) {
          verdict = "CONTESTED";
          summary = `${country.name}'s ${startPt?.year}–${endPt?.year} CO₂ change is nearly flat (${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(1)}%) rather than clearly ${parsed.direction}ing [E1].`;
        } else {
          verdict = "REFUTED";
          summary = `Data contradicts the claim: ${country.name}'s CO₂ shifted ${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(1)}% from ${startPt?.year} (${startPt?.value.toFixed(1)} Mt) to ${endPt?.year} (${endPt?.value.toFixed(1)} Mt) [E1].`;
        }
      } else if (status === "DIVERGENT") {
        verdict = "CONTESTED";
        summary = `${country.name}'s 2024 CO₂ is ${fossil.toFixed(1)} Mt [E1], with ${spread?.toFixed(1) ?? "significant"}% spread across independent inventories.`;
      } else {
        verdict = "SUPPORTED";
        summary = `${country.name}'s aligned 2024 fossil CO₂ is ${fossil.toFixed(1)} Mt (${pctChange != null ? `${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(1)}% since ${startPt?.year}` : "2024 snapshot"}) [E1].`;
      }
    }
  } else if (parsed.metric === "per_capita" && country) {
    const pc = country.per_capita_tco2e;
    headlineLabel = `${country.name} CO₂ per Capita`;
    headlineValue = pc != null ? `${pc.toFixed(2)} t` : "—";
    headlineDelta = `163-nation mean: ${avgPerCap.toFixed(2)} t`;
    if (pc == null) {
      verdict = "INSUFFICIENT_DATA";
      confidence = 20;
      summary = `Per-capita CO₂ is not reported for ${country.name} in the current aligned panel.`;
    } else {
      evidenceCards.push({
        id: `E${evidenceCards.length + 1}`,
        label: "Per-capita CO₂ (2024)",
        value: `${pc.toFixed(2)} t CO₂ / person`,
        year: "2024",
        source_name: "OWID / GCP",
        url: `https://ourworldindata.org/co2/country/${country.name.toLowerCase().replace(/\s+/g, "-")}`,
        status: "aligned",
      });
      confidence = 88;
      const isLow = pc < avgPerCap * 0.7;
      const isHigh = pc > avgPerCap * 1.5;
      if (parsed.direction === "low") {
        verdict = isLow ? "SUPPORTED" : isHigh ? "REFUTED" : "CONTESTED";
      } else if (parsed.direction === "high") {
        verdict = isHigh ? "SUPPORTED" : isLow ? "REFUTED" : "CONTESTED";
      } else {
        verdict = "SUPPORTED";
      }
      summary = `${country.name} emits ${pc.toFixed(2)} t CO₂/person versus the 163-nation simple average of ${avgPerCap.toFixed(2)} t [E1]. Total national CO₂ is ${country.mass_co2_mt.toFixed(1)} Mt.`;
    }
  } else if (parsed.metric === "grid_intensity" && country) {
    const gi = country.grid_intensity_gco2_kwh;
    headlineLabel = `${country.name} Grid Carbon Intensity`;
    headlineValue = gi != null ? `${gi.toFixed(0)} g/kWh` : "—";
    headlineDelta = "Global benchmark ~445 g/kWh";
    if (gi == null) {
      verdict = "INSUFFICIENT_DATA";
      confidence = 25;
      summary = `Grid intensity (gCO₂/kWh) is not available for ${country.name} in the current snapshot.`;
    } else if (parsed.timeframe === "5y" || parsed.timeframe === "10y") {
      verdict = "INSUFFICIENT_DATA";
      confidence = 45;
      summary = `Latest grid intensity for ${country.name} is ${gi.toFixed(0)} gCO₂/kWh, but multi-year grid-intensity history is not yet in the fast JSON slice — check the 2015–2024 total CO₂ trend or /lab once Ember history is loaded.`;
    } else {
      confidence = 82;
      const isHigh = gi >= 550;
      const isLow = gi <= 250;
      verdict =
        parsed.direction === "high"
          ? isHigh ? "SUPPORTED" : isLow ? "REFUTED" : "CONTESTED"
          : parsed.direction === "low"
            ? isLow ? "SUPPORTED" : isHigh ? "REFUTED" : "CONTESTED"
            : "SUPPORTED";
      summary = `${country.name}'s latest electricity grid intensity is ${gi.toFixed(0)} gCO₂/kWh (high threshold ≥550, low ≤250 gCO₂/kWh) [E1]. Renewable energy share: ${country.renewable_share_pct ?? "—"}%.`;
    }
  } else if (parsed.metric === "land_use" && country) {
    const lu = country.land_use_change_co2_mt;
    headlineLabel = `${country.name} LULUCF Net Flux`;
    headlineValue = lu != null ? `${lu >= 0 ? "+" : ""}${lu.toFixed(0)} Mt` : "—";
    headlineDelta = `Fossil CO₂: ${country.mass_co2_mt.toFixed(0)} Mt`;
    if (lu == null) {
      verdict = "INSUFFICIENT_DATA";
      confidence = 20;
      summary = `LULUCF net land-use flux is not reported for ${country.name}.`;
    } else {
      const netTotal = country.mass_co2_mt + lu;
      confidence = 80;
      if (parsed.direction === "sink") {
        if (netTotal < 0) {
          verdict = "SUPPORTED";
          summary = `${country.name} is a net CO₂ sink (${netTotal.toFixed(0)} Mt net: ${country.mass_co2_mt.toFixed(0)} Mt fossil ${lu.toFixed(0)} Mt LULUCF) [E1].`;
        } else if (lu < 0 && netTotal > 0) {
          verdict = "SCOPE_TRAP";
          summary = `Scope Trap: ${country.name}'s land sector absorbs ${lu.toFixed(0)} Mt CO₂, but fossil emissions (${country.mass_co2_mt.toFixed(0)} Mt) exceed the sink, leaving a net source of +${netTotal.toFixed(0)} Mt CO₂ [E1].`;
        } else {
          verdict = "REFUTED";
          summary = `${country.name} is NOT a net carbon sink: fossil CO₂ is ${country.mass_co2_mt.toFixed(0)} Mt and LULUCF adds ${lu >= 0 ? "+" : ""}${lu.toFixed(0)} Mt (net ${netTotal >= 0 ? "+" : ""}${netTotal.toFixed(0)} Mt CO₂) [E1].`;
        }
      } else {
        verdict = "SUPPORTED";
        summary = `${country.name}'s LULUCF net flux is ${lu >= 0 ? "+" : ""}${lu.toFixed(0)} Mt CO₂ alongside ${country.mass_co2_mt.toFixed(0)} Mt fossil CO₂ [E1].`;
      }
    }
  } else if (parsed.metric === "renewable_share" && country) {
    const ren = country.renewable_share_pct;
    headlineLabel = `${country.name} Renewable Share`;
    headlineValue = ren != null ? `${ren.toFixed(1)}%` : "—";
    headlineDelta = "Final energy consumption (WDI)";
    verdict = ren == null ? "INSUFFICIENT_DATA" : parsed.direction === "high" ? (ren >= 35 ? "SUPPORTED" : "CONTESTED") : "SUPPORTED";
    confidence = ren == null ? 20 : 80;
    summary = ren == null
      ? `Renewable share is not reported for ${country.name}.`
      : `${country.name} derives ${ren.toFixed(1)}% of final energy consumption from renewables (World Bank WDI) [E1].`;
  } else if (parsed.metric === "methane" && country) {
    const share = country.methane_share_pct;
    headlineLabel = `${country.name} Methane Share`;
    headlineValue = `${share.toFixed(1)}%`;
    headlineDelta = `Split: ${country.ch4_split_method ?? "unsplit_default"}`;
    verdict = "SUPPORTED";
    confidence = country.ch4_split_method === "subsector_derived" ? 84 : 60;
    summary = `Methane represents ${share.toFixed(1)}% of ${country.name}'s statutory CO₂e total (${country.mass_ch4_fossil_mt.toFixed(2)} Mt fossil CH₄, ${country.mass_ch4_biogenic_mt.toFixed(2)} Mt biogenic CH₄; split method: ${country.ch4_split_method ?? "unsplit_default"}) [E1].`;
  } else if (parsed.metric === "forest_area" && country) {
    const fa = country.forest_area_pct;
    headlineLabel = `${country.name} Forest Cover`;
    headlineValue = fa != null ? `${fa.toFixed(1)}%` : "—";
    headlineDelta = "Land area % (WDI)";
    verdict = fa == null ? "INSUFFICIENT_DATA" : "SUPPORTED";
    confidence = fa == null ? 20 : 85;
    summary = fa == null ? `Forest cover is not reported for ${country.name}.` : `Forest covers ${fa.toFixed(1)}% of ${country.name}'s land area (World Bank WDI) [E1].`;
  } else if (parsed.metric === "pm25" && country) {
    const pm = country.pm25_ug_m3;
    headlineLabel = `${country.name} PM2.5 Exposure`;
    headlineValue = pm != null ? `${pm.toFixed(1)} µg/m³` : "—";
    headlineDelta = "WHO guideline: 5 µg/m³";
    verdict = pm == null ? "INSUFFICIENT_DATA" : "SUPPORTED";
    confidence = pm == null ? 20 : 80;
    summary = pm == null ? `PM2.5 is not reported for ${country.name}.` : `${country.name}'s annual mean PM2.5 exposure is ${pm.toFixed(1)} µg/m³ vs the WHO 5 µg/m³ guideline [E1].`;
  } else {
    verdict = "INSUFFICIENT_DATA";
    confidence = 30;
    summary = "Insufficient aligned series to score this claim deterministically.";
  }

  // Matched literature
  const matchedPapers = matchResearchPapers(ledger, parsed.entity_name, parsed.metric);
  const verifiedCount = matchedPapers.filter((p) => p.status === "VERIFIED").length;
  receiptSteps.push({
    step: 4,
    title: "Peer-reviewed literature cross-check",
    status: verifiedCount > 0 ? "pass" : "info",
    detail: `${matchedPapers.length} related paper(s) matched (${verifiedCount} VERIFIED at RCS ≥ 60, ${matchedPapers.length - verifiedCount} quarantined/contextual).`,
  });

  // Citation post-verifier
  const validIds = new Set(evidenceCards.map((c) => c.id));
  const { cleanSummary, citationVerified, stripped } = postVerifySummary(summary, validIds);
  receiptSteps.push({
    step: 5,
    title: "Citation post-verification",
    status: citationVerified ? "pass" : "warn",
    detail: citationVerified
      ? "Every [ID] citation in the summary matches a retrieved evidence card."
      : `Stripped unsupported citation(s): ${stripped.join(", ")}`,
  });

  const copyableCitation = `Cavea.in (${releaseTag}). Deterministic verification of "${parsed.raw_claim}" → Verdict: ${verdictLabel(verdict)} (${headlineLabel}: ${headlineValue}). Evaluated ${evaluatedAt.slice(0, 10)}. https://cavea.in/verify`;

  return {
    claim: parsed.raw_claim,
    parsed,
    verdict,
    verdict_label: verdictLabel(verdict),
    confidence_score: Math.round(confidence),
    summary: cleanSummary,
    citation_verified: citationVerified,
    stripped_citations: stripped,
    headline_metric: {
      label: headlineLabel,
      value: headlineValue,
      delta_label: headlineDelta,
    },
    series,
    series_unit: seriesUnit,
    sources,
    scope_trap_note: scopeTrapNote,
    matched_papers: matchedPapers,
    evidence_cards: evidenceCards,
    receipt_steps: receiptSteps,
    release_tag: releaseTag,
    evaluated_at: evaluatedAt,
    copyable_citation: copyableCitation,
  };
}
