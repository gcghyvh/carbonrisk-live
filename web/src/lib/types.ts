export type PricingRegime = "EU_ETS_DOMESTIC" | "EU_CBAM_BORDER" | "SCC_RFF_GIVE";
export type GWPBasis = "statutory_ghg_protocol_v2" | "science_ipcc_ar6_errata_2025";
export type AnnotationFilter = "all" | "legal-compliance" | "scientific-errata" | "minimal";
export type SCCPreset = "central_2pct" | "give_3pct" | "legacy_3pct";
export type LatencyClass = "monthly_inventory" | "daily_literature" | "daily_market_price";

export interface RawGasMasses {
  mass_co2_t: number;
  mass_ch4_fossil_t: number;
  mass_ch4_biogenic_t: number;
  mass_n2o_t: number;
  mass_nf3_t: number;
  mass_sf6_t: number;
}

export interface DualBasisGWP {
  statutory_tco2e: number;
  errata_tco2e: number;
  delta_tco2e: number;
  gwp_basis_delta_pct: number;
  statutory_breakdown_tco2e: Record<string, number>;
  errata_breakdown_tco2e: Record<string, number>;
  annotation_ref: string;
}

export interface ETSValuation {
  regime: "EU_ETS_DOMESTIC";
  product_key: string;
  year: number;
  actual_emissions_tco2e: number;
  activity_t: number;
  benchmark_tco2e_per_t: number;
  free_allocation_tco2e: number;
  taxable_emissions_tco2e: number;
  price_eur_per_tco2e: number;
  liability_eur: number;
  annotation_refs: string[];
}

export interface CBAMValuation {
  regime: "EU_CBAM_BORDER";
  product_key: string;
  year: number;
  import_mass_t: number;
  see_tco2e_per_t: number;
  is_default_value: boolean;
  mu_penal: number;
  benchmark_cbam_tco2e_per_t: number;
  f_free: number;
  effective_embedded_per_t: number;
  free_deduction_per_t: number;
  gross_liability_eur: number;
  third_country_credit_eur: number;
  liability_eur: number;
  price_eur_per_tco2e: number;
  annotation_refs: string[];
}

export interface SCCValuation {
  regime: "SCC_RFF_GIVE";
  preset: SCCPreset;
  discount_rate: number;
  emissions_tco2e: number;
  price_usd_per_tco2: number;
  liability_usd: number;
  caveat_annotation_ref: string;
  annotation_refs: string[];
}

export interface FacilityRecord {
  record_id: string;
  record_type: "facility_emission";
  name: string;
  sector: string;
  subsector: string;
  country_iso3: string;
  coordinates: { lon: number; lat: number };
  activity_t: number;
  activity_unit: string;
  product_key_ets: string | null;
  product_key_cbam: string | null;
  cn_code: string | null;
  is_eu_domestic: boolean;
  is_default_value: boolean;
  third_country_carbon_credit_eur: number;
  raw_gas_masses_t: RawGasMasses;
  ci_rel_half_width: number;
  sparkline_2026: number[];
  source_name: string;
  source_release_date: string;
  ingested_at: string;
  latency_class: LatencyClass;
  verification_status: "VERIFIED" | "UNVERIFIED_QUALITATIVE";
  gwp: DualBasisGWP;
  valuation_eu_ets: ETSValuation | null;
  valuation_eu_cbam: CBAMValuation | null;
  valuation_scc: {
    central_2pct: SCCValuation;
    give_3pct: SCCValuation;
    legacy_3pct: SCCValuation;
  };
  annotation_refs: string[];
}

export interface ResearchPaperRecord {
  record_id: string;
  title: string;
  doi: string | null;
  year: number;
  sector: string;
  publication_type: string;
  reported_ef: number;
  numeric_value_str: string;
  functional_unit: string | null;
  ci_lower: number | null;
  ci_upper: number | null;
  sample_size_n: number;
  evidence_quote: string;
  method_tier: string;
  stat_tier: string;
  has_open_data_doi: boolean;
  has_open_code_repo: boolean;
  citation_percentile: number;
  rcs_score: number;
  rcs_breakdown: {
    s_method: number;
    s_stat: number;
    s_sample: number;
    s_open: number;
    rcs_score: number;
  };
  substring_numeric_ok: boolean;
  substring_quote_ok: boolean;
  doi_valid: boolean;
  has_dispersion: boolean;
  has_functional_unit: boolean;
  verification_status: "VERIFIED" | "UNVERIFIED_QUALITATIVE";
  failure_reasons: string[];
  source_name: string;
  source_release_date: string;
  ingested_at: string;
  latency_class: LatencyClass;
  annotation_refs: string[];
}

export interface HistogramBin {
  bin_start: number;
  bin_end: number;
  bin_center: number;
  count: number;
  density: number;
}

export interface VaRDistribution {
  seed: number;
  iterations: number;
  horizon_years: number;
  expected_cost: number;
  p50: number;
  var_95: number;
  var_99: number;
  cvar_95: number;
  std_cost: number;
  min_cost: number;
  max_cost: number;
  histogram: HistogramBin[];
}

export interface PortfolioSummary {
  generated_at: string;
  seed: number;
  iterations: number;
  facility_count: number;
  total_statutory_tco2e: number;
  total_errata_tco2e: number;
  portfolio_gwp_basis_delta_pct: number;
  total_eu_ets_liability_eur: number;
  total_eu_cbam_liability_eur: number;
  total_scc_central_usd: number;
  npv_5yr_ets_eur: number;
  verified_literature_count: number;
  quarantined_literature_count: number;
  total_literature_count: number;
  var_distributions: Record<PricingRegime, VaRDistribution>;
  benchmark_divergences: Record<
    string,
    {
      bm_ets: number;
      bm_cbam: number;
      absolute_delta: number;
      relative_divergence_pct: number;
      exceeds_5pct_materiality: boolean;
    }
  >;
}

export interface PolicyTimelineRow {
  year: number;
  f_free: number;
  cbam_covered_pct: number;
  cement_mu_penal_pct: number;
  eua_price_proj_eur: number;
  cbam_price_proj_eur: number;
  milestone: string | null;
  annotation_ref: string | null;
}

export interface PriceRecord {
  id: string;
  regime: PricingRegime;
  instrument: string;
  currency: "EUR" | "USD";
  price_per_tco2e: number;
  source_name: string;
  license: string;
  source_release_date: string;
  ingested_at: string;
  latency_class: LatencyClass;
  stale_price: boolean;
  age_hours: number;
  annotation_ref: string;
  note?: string;
}

export interface W3CAnnotation {
  "@context": string;
  id: string;
  type: "Annotation";
  motivation: "legal-compliance" | "scientific-errata" | "provenance-audit";
  created: string;
  creator: { id: string; type?: string; name: string };
  body: { type: string; value: string; format: string; source: string };
  target: { source: string; selector?: { type: string; value: string } };
}

export interface W3CAnnotationCollection {
  "@context": string;
  id: string;
  type: "AnnotationCollection";
  label: string;
  total: number;
  items: W3CAnnotation[];
}

export interface GridIntensityRecord {
  country_iso3: string;
  region: string;
  intensity_gco2_kwh: number;
  source_release_date: string;
}

export type MapMetricKey =
  | "emissions"
  | "corroboration_spread_pct"
  | "per_capita_tco2e"
  | "grid_intensity_gco2_kwh"
  | "renewable_share_pct"
  | "forest_area_pct"
  | "pm25_ug_m3"
  | "cumulative_co2_gt"
  | "co2_growth_pct"
  | "land_use_change_co2_mt"
  | "methane_share_pct"
  | "domestic_carbon_price_usd";

export type AgreementStatus =
  | "CONFIRMED"
  | "MODERATE_VARIANCE"
  | "DIVERGENT"
  | "SINGLE_SOURCE"
  | "UNAVAILABLE";

export interface SourceEstimate {
  source_id: string;
  source_name: string;
  methodology: string;
  value_mt_co2: number;
  year: number | null;
  url: string;
  license: string;
  fetched_at: string;
}

export interface TriangulationSummary {
  source_count: number;
  aligned_year?: number | null;
  year_aligned?: boolean;
  agreement_status: AgreementStatus;
  median_mt_co2: number | null;
  min_mt_co2: number | null;
  max_mt_co2: number | null;
  spread_pct: number | null;
  confidence_score: number;
  estimates: SourceEstimate[];
}

export interface GlobalCountryRecord {
  numeric_id: string;
  iso3: string;
  name: string;
  region: "Americas" | "Europe" | "Eurasia" | "Middle East" | "Africa" | "Asia" | "Oceania";
  label_lon: number | null;
  label_lat: number | null;
  show_label: boolean;
  statutory_mtco2e: number;
  errata_mtco2e: number;
  gwp_basis_delta_pct: number;
  mass_co2_mt: number;
  provisional_2025_co2_mt?: number | null;
  mass_ch4_fossil_mt: number;
  mass_ch4_biogenic_mt: number;
  ch4_fossil_share_pct?: number;
  ch4_split_method?: "subsector_derived" | "unsplit_default";
  mass_n2o_kt: number;
  methane_share_pct: number;
  n2o_share_pct: number;
  co2_series?: Array<{ year: number; co2_mt: number }>;
  completeness_pct?: number;
  per_capita_tco2e: number | null;
  gdp_intensity_t_musd: number | null;
  co2_growth_pct?: number | null;
  cumulative_co2_gt?: number | null;
  population_m?: number | null;
  primary_energy_twh?: number | null;
  energy_per_capita_kwh?: number | null;
  land_use_change_co2_mt?: number | null;
  forest_area_pct?: number | null;
  pm25_ug_m3?: number | null;
  grid_intensity_gco2_kwh: number | null;
  renewable_share_pct: number | null;
  domestic_carbon_price_usd: number | null;
  price_coverage_pct: number | null;
  cbam_export_exposure_pct: number | null;
  ndc_2030_reduction_pct: number | null;
  net_zero_year: number | null;
  main_sector: string;
  pricing_system: string;
  priced_liability_bn_usd: number;
  scc_central_bn_usd: number;
  fuel_breakdown_mt?: {
    coal: number | null;
    oil: number | null;
    gas: number | null;
    cement: number | null;
    flaring: number | null;
  };
  share_global_co2_pct?: number | null;
  triangulation?: TriangulationSummary;
  climate_trace?: {
    rank: number | null;
    previous_rank: number | null;
    co2e_100yr_mt: number;
    co2e_20yr_mt: number;
    world_share_100yr_pct: number | null;
    top_subsectors: Array<{ sector: string; emissions_mt: number; asset_count: number }>;
    explore_url: string;
    inventory_url: string;
    fetched_at: string;
  };
  coverage_tier?: "full" | "partial_live" | "minimal";
  latency_class: LatencyClass;
  source_release_date: string;
  ingested_at: string;
  data_basis: string;
}

export interface LiveSourceHealth {
  source: string;
  url: string;
  status: "live" | "error";
  http_code?: number;
  countries?: number;
  locations?: number;
  verified_dois?: number;
  total_dois?: number;
  upstream_updated?: string;
  fetched_at: string;
  license: string;
  error?: string;
}

export interface LiveSnapshot {
  fetched_at: string;
  noaa_co2_mlo_ppm: {
    latest_value?: number;
    latest_period?: string;
    yoy_delta?: number;
    series_24m?: Array<{ period: string; value: number }>;
  };
  noaa_ch4_gl_ppb: {
    latest_value?: number;
    latest_period?: string;
    yoy_delta?: number;
    series_24m?: Array<{ period: string; value: number }>;
  };
  open_meteo_hubs: Array<{
    iso3: string;
    city: string;
    lat: number;
    lon: number;
    carbon_dioxide_ppm: number | null;
    methane_ug_m3: number | null;
    nitrogen_dioxide_ug_m3: number | null;
    pm2_5_ug_m3: number | null;
    observed_at: string | null;
  }>;
  crossref_verified_dois: Array<{
    doi: string;
    label: string;
    title?: string;
    publisher?: string;
    cited_by_count?: number;
    url: string;
    verified: boolean;
  }>;
  source_health: LiveSourceHealth[];
  sources_live_count: number;
  sources_total_count: number;
  triangulation_summary: Record<AgreementStatus, number>;
  total_countries: number;
}

export interface GlobalPricingRegime {
  id: string;
  label: string;
  region: string;
  price_usd: number;
  native_price: string;
  kind: string;
  coverage_pct: number;
  source: string;
}

export interface ExplainPayload {
  title: string;
  subtitle: string;
  latex: string;
  numericSubstitutionLatex: string;
  gwpBasisDeltaPct?: number;
  metrics: Array<{ label: string; value: string }>;
  annotationIds: string[];
  caveat?: string;
}
