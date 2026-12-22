import type {
  FacilityRecord,
  GlobalCountryRecord,
  GlobalPricingRegime,
  GridIntensityRecord,
  LiveSnapshot,
  PolicyTimelineRow,
  PortfolioSummary,
  PriceRecord,
  ResearchPaperRecord,
  W3CAnnotationCollection,
} from "./types";

export interface ClimateTraceAsset {
  id: number | string;
  name: string;
  country: string;
  sector: string;
  asset_class?: "industrial_point_source" | "residual_aggregate" | "wildfire_municipality";
  asset_type: string;
  emissions_mt_co2e_100yr: number;
  lon: number | null;
  lat: number | null;
  source_url: string;
}

export interface DataManifest {
  generated_at: string;
  aligned_year: number;
  files: Record<string, { bytes: number; sha256: string }>;
}

export interface CarbonRiskBundle {
  facilities: FacilityRecord[];
  researchLedger: ResearchPaperRecord[];
  summary: PortfolioSummary;
  policyTimeline: PolicyTimelineRow[];
  prices: PriceRecord[];
  annotations: W3CAnnotationCollection;
  gridIntensities: GridIntensityRecord[];
  globalCountries: GlobalCountryRecord[];
  globalPricingRegimes: GlobalPricingRegime[];
  liveSnapshot: LiveSnapshot | null;
  climateTraceAssets: ClimateTraceAsset[];
  manifest: DataManifest | null;
  dataMode: "local_seed" | "supabase";
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load ${url}: HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function loadCarbonRiskBundle(): Promise<CarbonRiskBundle> {
  const [
    facilities,
    researchLedger,
    summary,
    policyTimeline,
    prices,
    annotations,
    gridIntensities,
    globalCountries,
    globalPricingRegimes,
    liveSnapshot,
    climateTraceAssetsRaw,
    manifest,
  ] = await Promise.all([
    fetchJson<FacilityRecord[]>("/data/facilities.json"),
    fetchJson<ResearchPaperRecord[]>("/data/research_ledger.json"),
    fetchJson<PortfolioSummary>("/data/portfolio_summary.json"),
    fetchJson<PolicyTimelineRow[]>("/data/policy_timeline.json"),
    fetchJson<PriceRecord[]>("/data/prices.json"),
    fetchJson<W3CAnnotationCollection>("/data/annotations.jsonld"),
    fetchJson<GridIntensityRecord[]>("/data/grid_intensities.json"),
    fetchJson<GlobalCountryRecord[]>("/data/global_countries.json"),
    fetchJson<GlobalPricingRegime[]>("/data/global_pricing_regimes.json"),
    fetchJson<LiveSnapshot>("/data/live_snapshot.json").catch(() => null),
    fetchJson<{ assets: ClimateTraceAsset[] }>("/data/climate_trace_assets.json").catch(() => ({ assets: [] })),
    fetchJson<DataManifest>("/data/manifest.json").catch(() => null),
  ]);

  return {
    facilities,
    researchLedger,
    summary,
    policyTimeline,
    prices,
    annotations,
    gridIntensities,
    globalCountries,
    globalPricingRegimes,
    liveSnapshot,
    climateTraceAssets: climateTraceAssetsRaw.assets ?? [],
    manifest,
    dataMode: "local_seed",
  };
}
