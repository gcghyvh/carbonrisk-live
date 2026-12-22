import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  evaluateClaim,
  parseClaimDeterministic,
  type ClaimDirection,
  type ClaimMetric,
  type ClaimScope,
  type ClaimTimeframe,
  type ParsedClaim,
} from "@/lib/claimVerifier";
import type { GlobalCountryRecord, ResearchPaperRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_METRICS = new Set<ClaimMetric>([
  "co2",
  "co2_growth",
  "per_capita",
  "grid_intensity",
  "renewable_share",
  "methane",
  "land_use",
  "forest_area",
  "pm25",
]);
const VALID_DIRS = new Set<ClaimDirection>(["rise", "fall", "flat", "high", "low", "sink", "unknown"]);
const VALID_TF = new Set<ClaimTimeframe>(["yoy", "5y", "10y", "latest"]);
const VALID_SCOPES = new Set<ClaimScope>(["fossil", "lulucf", "all_ghg", "unspecified"]);

async function tryLlmDecompose(claim: string, fallback: ParsedClaim): Promise<ParsedClaim> {
  const prompt = `Extract a JSON object classifying this factual climate/energy claim. Return ONLY valid JSON with keys: entity_iso3 (3-letter ISO3 or "GLB"), metric (one of: co2, co2_growth, per_capita, grid_intensity, renewable_share, methane, land_use, forest_area, pm25), direction (one of: rise, fall, flat, high, low, sink, unknown), timeframe (one of: yoy, 5y, 10y, latest), scope (one of: fossil, lulucf, all_ghg, unspecified). Claim: "${claim}"`;

  const applyParsed = (rawText: string, mode: "gemini" | "groq"): ParsedClaim | null => {
    try {
      const match = rawText.match(/\{[\s\S]*\}/);
      if (!match) return null;
      const obj = JSON.parse(match[0]) as Record<string, unknown>;
      const iso = typeof obj.entity_iso3 === "string" ? obj.entity_iso3.toUpperCase() : fallback.entity_iso3;
      const metric = VALID_METRICS.has(obj.metric as ClaimMetric) ? (obj.metric as ClaimMetric) : fallback.metric;
      const direction = VALID_DIRS.has(obj.direction as ClaimDirection) ? (obj.direction as ClaimDirection) : fallback.direction;
      const timeframe = VALID_TF.has(obj.timeframe as ClaimTimeframe) ? (obj.timeframe as ClaimTimeframe) : fallback.timeframe;
      const scope = VALID_SCOPES.has(obj.scope as ClaimScope) ? (obj.scope as ClaimScope) : fallback.scope;
      return {
        ...fallback,
        entity_iso3: /^[A-Z]{3}$/.test(iso) ? iso : fallback.entity_iso3,
        metric,
        direction,
        timeframe,
        scope,
        parser_mode: mode,
      };
    } catch {
      return null;
    }
  };

  // 1) Optional Gemini Free Tier
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.0, responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(5000),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        const parsed = applyParsed(text, "gemini");
        if (parsed) return parsed;
      }
    } catch {
      // Fall through cleanly to Groq or deterministic parser
    }
  }

  // 2) Optional Groq Free Tier
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: "llama-3.1-8b-instant",
          temperature: 0,
          messages: [{ role: "user", content: prompt }],
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content ?? "";
        const parsed = applyParsed(text, "groq");
        if (parsed) return parsed;
      }
    } catch {
      // Fall through cleanly to deterministic parser
    }
  }

  // 3) Guaranteed deterministic fallback (zero keys, zero outage)
  return fallback;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { claim?: string };
    const claim = (body?.claim ?? "").trim();
    if (!claim || claim.length < 4 || claim.length > 400) {
      return NextResponse.json(
        { error: "Please enter a claim between 4 and 400 characters." },
        { status: 400 }
      );
    }

    const dataDir = path.join(process.cwd(), "public", "data");
    const [countriesRaw, ledgerRaw, manifestRaw] = await Promise.all([
      fs.readFile(path.join(dataDir, "global_countries.json"), "utf-8"),
      fs.readFile(path.join(dataDir, "research_ledger.json"), "utf-8"),
      fs.readFile(path.join(dataDir, "manifest.json"), "utf-8").catch(() => "{}"),
    ]);

    const countries = JSON.parse(countriesRaw) as GlobalCountryRecord[];
    const ledger = JSON.parse(ledgerRaw) as ResearchPaperRecord[];
    const manifest = JSON.parse(manifestRaw) as { release_tag?: string };

    const deterministic = parseClaimDeterministic(claim, countries);
    const parsed = await tryLlmDecompose(claim, deterministic);
    // Keep canonical entity display name resolved from our dataset
    if (parsed.entity_iso3 === "GLB") {
      parsed.entity_name = "Global (163-nation aligned sum)";
    } else {
      const found = countries.find((c) => c.iso3 === parsed.entity_iso3);
      if (found) parsed.entity_name = found.name;
    }

    const result = evaluateClaim(parsed, countries, ledger, manifest.release_tag ?? "data-v2026-12-22");
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to verify claim." },
      { status: 500 }
    );
  }
}
