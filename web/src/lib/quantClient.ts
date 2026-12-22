/**
 * Pure TypeScript display mirrors matching /quant deterministic Python contracts.
 * Enables instant client-side regime / GWP / year / SCC preset recalculation
 * with zero drift from the Python seed contracts.
 */

import type { FacilityRecord, GWPBasis, PricingRegime, SCCPreset } from "./types";

export const GWP_FACTORS = {
  statutory_ghg_protocol_v2: {
    co2: 1.0,
    ch4_fossil: 29.8,
    ch4_biogenic: 27.0,
    n2o: 273.0,
    nf3: 17400.0,
    sf6: 24300.0,
  },
  science_ipcc_ar6_errata_2025: {
    co2: 1.0,
    ch4_fossil: 28.1,
    ch4_biogenic: 27.0,
    n2o: 267.0,
    nf3: 16800.0,
    sf6: 24300.0,
  },
} as const;

export const CBAM_F_FREE: Record<number, number> = {
  2026: 0.975,
  2027: 0.95,
  2028: 0.9,
  2029: 0.775,
  2030: 0.515,
  2031: 0.39,
  2032: 0.265,
  2033: 0.14,
  2034: 0.0,
};

export const SCC_RATES: Record<SCCPreset, number> = {
  central_2pct: 185.0,
  give_3pct: 80.0,
  legacy_3pct: 51.0,
};

export function getFacilityEmissions(facility: FacilityRecord, basis: GWPBasis): number {
  return basis === "statutory_ghg_protocol_v2"
    ? facility.gwp.statutory_tco2e
    : facility.gwp.errata_tco2e;
}

export function getFacilityLiability(
  facility: FacilityRecord,
  regime: PricingRegime,
  basis: GWPBasis,
  sccPreset: SCCPreset,
  year = 2026
): { value: number; currency: "EUR" | "USD"; applicable: boolean } {
  const emissions = getFacilityEmissions(facility, basis);

  if (regime === "EU_ETS_DOMESTIC") {
    if (!facility.valuation_eu_ets) {
      return { value: 0, currency: "EUR", applicable: false };
    }
    const bm = facility.valuation_eu_ets.benchmark_tco2e_per_t;
    const price = facility.valuation_eu_ets.price_eur_per_tco2e;
    const taxable = Math.max(0, emissions - facility.activity_t * bm);
    return { value: taxable * price, currency: "EUR", applicable: true };
  }

  if (regime === "EU_CBAM_BORDER") {
    if (!facility.valuation_eu_cbam) {
      return { value: 0, currency: "EUR", applicable: false };
    }
    const bm = facility.valuation_eu_cbam.benchmark_cbam_tco2e_per_t;
    const fFree = year >= 2034 ? 0 : CBAM_F_FREE[year] ?? 0.975;
    const muPenal =
      facility.is_default_value && facility.product_key_cbam === "grey_clinker"
        ? year === 2026
          ? 0.1
          : 0.2
        : 0.0;
    const see = emissions / Math.max(facility.activity_t, 1e-9);
    const price = facility.valuation_eu_cbam.price_eur_per_tco2e;
    const gross = (see * (1 + muPenal) - bm * fFree) * facility.activity_t * price;
    return {
      value: Math.max(0, gross - facility.third_country_carbon_credit_eur),
      currency: "EUR",
      applicable: true,
    };
  }

  return {
    value: emissions * SCC_RATES[sccPreset],
    currency: "USD",
    applicable: true,
  };
}

export function formatMoney(amount: number, currency: "EUR" | "USD", compact = true): string {
  const sym = currency === "EUR" ? "€" : "$";
  if (!compact) {
    return `${sym}${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  }
  const abs = Math.abs(amount);
  if (abs >= 1e9) return `${sym}${(amount / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sym}${(amount / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sym}${(amount / 1e3).toFixed(1)}K`;
  return `${sym}${amount.toFixed(0)}`;
}

export function formatTonnes(tonnes: number, compact = true): string {
  if (!compact) {
    return `${tonnes.toLocaleString("en-US", { maximumFractionDigits: 0 })} tCO₂e`;
  }
  const abs = Math.abs(tonnes);
  if (abs >= 1e6) return `${(tonnes / 1e6).toFixed(2)} MtCO₂e`;
  if (abs >= 1e3) return `${(tonnes / 1e3).toFixed(1)} ktCO₂e`;
  return `${tonnes.toFixed(0)} tCO₂e`;
}
