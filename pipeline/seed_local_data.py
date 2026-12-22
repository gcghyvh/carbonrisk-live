"""Local zero-credential seed generator for CarbonRisk Live.

Runs the deterministic /quant engines (verify, gwp, valuation, var_engine) across
curated representative global facilities, literature ledger entries (verified + quarantined),
policy milestones (2026-2034), and Ember grid intensities, emitting:
- web/public/data/facilities.json
- web/public/data/research_ledger.json
- web/public/data/portfolio_summary.json
- web/public/data/policy_timeline.json
- web/public/data/prices.json
- web/public/data/annotations.jsonld
- web/public/data/grid_intensities.json
- web/public/data/climate_trace_v5_12_seed.parquet
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pyarrow as pa
import pyarrow.parquet as pq

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from pipeline.ember_client import SEED_GRID_INTENSITIES
from pipeline.price_feed_client import load_reference_prices
from quant.gwp import GWPBasisEngine, RawGasMasses
from quant.valuation import (
    EUCBAMValuation,
    EUETSValuation,
    SCCValuation,
    compute_benchmark_divergence,
    compute_npv,
)
from quant.var_engine import DEFAULT_ITERATIONS, DEFAULT_SEED, CarbonVaREngine
from quant.verify import VerificationCandidate, verify_candidate

CONTRACTS_DIR = ROOT_DIR / "contracts"
OUT_DIR = ROOT_DIR / "web" / "public" / "data"

# Representative multi-gas & CBAM/ETS covered industrial facilities
SEED_FACILITIES: list[dict[str, Any]] = [
    {
        "record_id": "trace-deu-steel-001",
        "name": "Duisburg Integrated Steel Works",
        "sector": "Iron & Steel",
        "subsector": "BF/BOF Integrated",
        "country_iso3": "DEU",
        "coordinates": {"lon": 6.7623, "lat": 51.4344},
        "activity_t": 4_200_000,
        "activity_unit": "t hot metal",
        "product_key_ets": "hot_metal",
        "product_key_cbam": "steel_cn7208_bf_bof",
        "cn_code": "7208",
        "is_eu_domestic": True,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 7_420_000, "mass_ch4_fossil_t": 14_200, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 310, "mass_nf3_t": 0, "mass_sf6_t": 0},
        "ci_rel_half_width": 0.11,
        "sparkline_2026": [7.51, 7.46, 7.62, 7.58, 7.49, 7.42],
    },
    {
        "record_id": "trace-fra-cement-002",
        "name": "Gargenville Grey Clinker Kiln",
        "sector": "Cement & Clinker",
        "subsector": "Grey Clinker",
        "country_iso3": "FRA",
        "coordinates": {"lon": 1.8102, "lat": 48.9918},
        "activity_t": 1_850_000,
        "activity_unit": "t grey clinker",
        "product_key_ets": "grey_clinker",
        "product_key_cbam": "grey_clinker",
        "cn_code": "25231000",
        "is_eu_domestic": True,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 1_490_000, "mass_ch4_fossil_t": 2_100, "mass_ch4_biogenic_t": 450, "mass_n2o_t": 120, "mass_nf3_t": 0, "mass_sf6_t": 0},
        "ci_rel_half_width": 0.09,
        "sparkline_2026": [1.54, 1.51, 1.50, 1.48, 1.49, 1.49],
    },
    {
        "record_id": "trace-nld-h2-003",
        "name": "Rotterdam Industrial Hydrogen Hub",
        "sector": "Hydrogen & Chemicals",
        "subsector": "SMR Hydrogen",
        "country_iso3": "NLD",
        "coordinates": {"lon": 4.1325, "lat": 51.9482},
        "activity_t": 310_000,
        "activity_unit": "t hydrogen",
        "product_key_ets": "hydrogen",
        "product_key_cbam": "hydrogen",
        "cn_code": "28041000",
        "is_eu_domestic": True,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 2_690_000, "mass_ch4_fossil_t": 18_400, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 85, "mass_nf3_t": 0, "mass_sf6_t": 0},
        "ci_rel_half_width": 0.14,
        "sparkline_2026": [2.72, 2.75, 2.71, 2.68, 2.70, 2.69],
    },
    {
        "record_id": "trace-deu-alum-004",
        "name": "Neuss Primary Aluminium Smelter",
        "sector": "Aluminium",
        "subsector": "Unwrought Unalloyed",
        "country_iso3": "DEU",
        "coordinates": {"lon": 6.6939, "lat": 51.1980},
        "activity_t": 480_000,
        "activity_unit": "t aluminium",
        "product_key_ets": "aluminium",
        "product_key_cbam": None,
        "cn_code": "7601",
        "is_eu_domestic": True,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 810_000, "mass_ch4_fossil_t": 620, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 95, "mass_nf3_t": 1.8, "mass_sf6_t": 2.4},
        "ci_rel_half_width": 0.13,
        "sparkline_2026": [0.84, 0.83, 0.82, 0.80, 0.81, 0.81],
    },
    {
        "record_id": "trace-tur-cement-005",
        "name": "Marmara Export Clinker Plant (Default)",
        "sector": "Cement & Clinker",
        "subsector": "CBAM Default Import",
        "country_iso3": "TUR",
        "coordinates": {"lon": 29.0600, "lat": 40.7667},
        "activity_t": 1_200_000,
        "activity_unit": "t grey clinker",
        "product_key_ets": "grey_clinker",
        "product_key_cbam": "grey_clinker",
        "cn_code": "25231000",
        "is_eu_domestic": False,
        "is_default_value": True,
        "third_country_carbon_credit_eur": 1_250_000.0,
        "raw_gas_masses_t": {"mass_co2_t": 1_045_000, "mass_ch4_fossil_t": 1_800, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 110, "mass_nf3_t": 0, "mass_sf6_t": 0},
        "ci_rel_half_width": 0.18,
        "sparkline_2026": [1.08, 1.07, 1.06, 1.04, 1.05, 1.045],
    },
    {
        "record_id": "trace-ind-steel-006",
        "name": "Odisha BF/BOF Flat Steel Exporter",
        "sector": "Iron & Steel",
        "subsector": "CN 7208 BF/BOF",
        "country_iso3": "IND",
        "coordinates": {"lon": 85.8245, "lat": 20.9517},
        "activity_t": 2_400_000,
        "activity_unit": "t hot-rolled steel",
        "product_key_ets": "hot_metal",
        "product_key_cbam": "steel_cn7208_bf_bof",
        "cn_code": "7208",
        "is_eu_domestic": False,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 4_820_000, "mass_ch4_fossil_t": 22_000, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 420, "mass_nf3_t": 0, "mass_sf6_t": 0},
        "ci_rel_half_width": 0.15,
        "sparkline_2026": [4.91, 4.88, 4.85, 4.80, 4.83, 4.82],
    },
    {
        "record_id": "trace-egy-h2-007",
        "name": "Suez Canal Grey/Blue Hydrogen Export",
        "sector": "Hydrogen & Chemicals",
        "subsector": "CN 2804 Hydrogen",
        "country_iso3": "EGY",
        "coordinates": {"lon": 32.5498, "lat": 29.9668},
        "activity_t": 190_000,
        "activity_unit": "t hydrogen",
        "product_key_ets": "hydrogen",
        "product_key_cbam": "hydrogen",
        "cn_code": "28041000",
        "is_eu_domestic": False,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 1_510_000, "mass_ch4_fossil_t": 19_500, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 65, "mass_nf3_t": 0, "mass_sf6_t": 0},
        "ci_rel_half_width": 0.17,
        "sparkline_2026": [1.55, 1.54, 1.53, 1.50, 1.52, 1.51],
    },
    {
        "record_id": "trace-usa-steel-008",
        "name": "Louisiana DRI/EAF Steel Complex",
        "sector": "Iron & Steel",
        "subsector": "CN 7208 DRI/EAF",
        "country_iso3": "USA",
        "coordinates": {"lon": -90.9612, "lat": 30.0897},
        "activity_t": 1_600_000,
        "activity_unit": "t hot-rolled steel",
        "product_key_ets": "hot_metal",
        "product_key_cbam": "steel_cn7208_dri_eaf",
        "cn_code": "7208",
        "is_eu_domestic": False,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 1_190_000, "mass_ch4_fossil_t": 12_800, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 90, "mass_nf3_t": 0, "mass_sf6_t": 0},
        "ci_rel_half_width": 0.12,
        "sparkline_2026": [1.22, 1.21, 1.20, 1.18, 1.19, 1.19],
    },
    {
        "record_id": "trace-esp-steel-009",
        "name": "Bilbao Scrap/EAF Low-Carbon Mill",
        "sector": "Iron & Steel",
        "subsector": "CN 7208 Scrap/EAF",
        "country_iso3": "ESP",
        "coordinates": {"lon": -2.9350, "lat": 43.2630},
        "activity_t": 1_400_000,
        "activity_unit": "t hot-rolled steel",
        "product_key_ets": "hot_metal",
        "product_key_cbam": "steel_cn7208_scrap_eaf",
        "cn_code": "7208",
        "is_eu_domestic": True,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 225_000, "mass_ch4_fossil_t": 480, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 45, "mass_nf3_t": 0, "mass_sf6_t": 0.3},
        "ci_rel_half_width": 0.08,
        "sparkline_2026": [0.24, 0.23, 0.23, 0.22, 0.225, 0.225],
    },
    {
        "record_id": "trace-pol-coal-010",
        "name": "Silesia Fugitive Methane Basin",
        "sector": "Upstream Gas & Coal",
        "subsector": "Coal-Mine Methane",
        "country_iso3": "POL",
        "coordinates": {"lon": 19.0238, "lat": 50.2649},
        "activity_t": 9_500_000,
        "activity_unit": "t ROM coal",
        "product_key_ets": None,
        "product_key_cbam": None,
        "cn_code": None,
        "is_eu_domestic": True,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 190_000, "mass_ch4_fossil_t": 118_000, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 18, "mass_nf3_t": 0, "mass_sf6_t": 0},
        "ci_rel_half_width": 0.22,
        "sparkline_2026": [3.81, 3.74, 3.69, 3.72, 3.70, 3.71],
    },
    {
        "record_id": "trace-chn-steel-011",
        "name": "Hebei Coastal BF/BOF Mill",
        "sector": "Iron & Steel",
        "subsector": "CN 7208 BF/BOF",
        "country_iso3": "CHN",
        "coordinates": {"lon": 118.1802, "lat": 39.6309},
        "activity_t": 3_100_000,
        "activity_unit": "t hot-rolled steel",
        "product_key_ets": "hot_metal",
        "product_key_cbam": "steel_cn7208_bf_bof",
        "cn_code": "7208",
        "is_eu_domestic": False,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 8_600_000.0,
        "raw_gas_masses_t": {"mass_co2_t": 5_980_000, "mass_ch4_fossil_t": 16_500, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 380, "mass_nf3_t": 0, "mass_sf6_t": 0},
        "ci_rel_half_width": 0.14,
        "sparkline_2026": [6.12, 6.09, 6.04, 5.99, 6.01, 5.98],
    },
    {
        "record_id": "trace-bra-agri-012",
        "name": "Mato Grosso Nitrogen Fertilizer & Agri Hub",
        "sector": "Agriculture & N2O",
        "subsector": "Upstream N2O / CH4",
        "country_iso3": "BRA",
        "coordinates": {"lon": -56.0979, "lat": -15.6014},
        "activity_t": 2_100_000,
        "activity_unit": "t ammonia/fertilizer",
        "product_key_ets": None,
        "product_key_cbam": None,
        "cn_code": "3102",
        "is_eu_domestic": False,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 420_000, "mass_ch4_fossil_t": 4_200, "mass_ch4_biogenic_t": 16_500, "mass_n2o_t": 4_950, "mass_nf3_t": 0, "mass_sf6_t": 0},
        "ci_rel_half_width": 0.19,
        "sparkline_2026": [2.35, 2.38, 2.34, 2.31, 2.33, 2.34],
    },
    {
        "record_id": "trace-ita-semi-013",
        "name": "Catania Semiconductor & Electronics Fab",
        "sector": "Electronics & F-Gas",
        "subsector": "NF3 / SF6 Etch",
        "country_iso3": "ITA",
        "coordinates": {"lon": 15.0873, "lat": 37.5079},
        "activity_t": 120_000,
        "activity_unit": "t wafer eq.",
        "product_key_ets": None,
        "product_key_cbam": None,
        "cn_code": None,
        "is_eu_domestic": True,
        "is_default_value": False,
        "third_country_carbon_credit_eur": 0.0,
        "raw_gas_masses_t": {"mass_co2_t": 115_000, "mass_ch4_fossil_t": 190, "mass_ch4_biogenic_t": 0, "mass_n2o_t": 140, "mass_nf3_t": 54.0, "mass_sf6_t": 8.2},
        "ci_rel_half_width": 0.16,
        "sparkline_2026": [1.31, 1.30, 1.29, 1.27, 1.28, 1.29],
    },
]

# Seeded Research Ledger (mix of VERIFIED peer-reviewed LCAs and quarantined hallucinations/grey lit)
SEED_LITERATURE: list[dict[str, Any]] = [
    {
        "record_id": "lit-001",
        "title": "ISO 14067 Cradle-to-Gate Carbon Footprint of European BF/BOF Flat Steel",
        "doi": "10.1016/j.jclepro.2026.142101",
        "year": 2026,
        "sector": "Iron & Steel",
        "publication_type": "article",
        "raw_source_text": "Across n = 48 European BF/BOF mills, the cradle-to-gate emission factor averaged 1.84 tCO2e/t steel (95% CI: 1.62 to 2.06 tCO2e/t).",
        "evidence_quote": "emission factor averaged 1.84 tCO2e/t steel (95% CI: 1.62 to 2.06 tCO2e/t).",
        "numeric_value_str": "1.84",
        "numeric_value": 1.84,
        "method_tier": "iso_14067",
        "stat_tier": "ci_95_dist",
        "sample_size_n": 48,
        "has_open_data_doi": True,
        "has_open_code_repo": True,
        "citation_percentile": 89.0,
        "has_dispersion": True,
        "has_functional_unit": True,
        "functional_unit": "tCO2e/t steel",
        "ci_lower": 1.62,
        "ci_upper": 2.06,
        "source_name": "OpenAlex API",
        "source_release_date": "2026-11-18T00:00:00Z",
    },
    {
        "record_id": "lit-002",
        "title": "Process-Based LCA of Mediterranean Grey Clinker Kilns with Bootstrapped CIs",
        "doi": "10.1021/acs.est.5c08821",
        "year": 2026,
        "sector": "Cement & Clinker",
        "publication_type": "article",
        "raw_source_text": "Measured across n = 31 rotary kilns, grey clinker direct emissions were 0.84 tCO2e/t clinker (95% CI: 0.77 to 0.91).",
        "evidence_quote": "grey clinker direct emissions were 0.84 tCO2e/t clinker (95% CI: 0.77 to 0.91).",
        "numeric_value_str": "0.84",
        "numeric_value": 0.84,
        "method_tier": "process_lca_bounded",
        "stat_tier": "ci_95_dist",
        "sample_size_n": 31,
        "has_open_data_doi": True,
        "has_open_code_repo": False,
        "citation_percentile": 78.0,
        "has_dispersion": True,
        "has_functional_unit": True,
        "functional_unit": "tCO2e/t clinker",
        "ci_lower": 0.77,
        "ci_upper": 0.91,
        "source_name": "OpenAlex API",
        "source_release_date": "2026-10-29T00:00:00Z",
    },
    {
        "record_id": "lit-003",
        "title": "Hybrid IO-LCA of Global Steam Methane Reforming Hydrogen Hubs",
        "doi": "10.1038/s41560-026-01944-x",
        "year": 2026,
        "sector": "Hydrogen & Chemicals",
        "publication_type": "article",
        "raw_source_text": "Evaluated over n = 64 SMR facilities, well-to-gate intensity reached 9.62 tCO2e/t H2 (SD ± 1.41 tCO2e/t).",
        "evidence_quote": "well-to-gate intensity reached 9.62 tCO2e/t H2 (SD ± 1.41 tCO2e/t).",
        "numeric_value_str": "9.62",
        "numeric_value": 9.62,
        "method_tier": "hybrid_io_lca",
        "stat_tier": "sd_se",
        "sample_size_n": 64,
        "has_open_data_doi": True,
        "has_open_code_repo": True,
        "citation_percentile": 94.0,
        "has_dispersion": True,
        "has_functional_unit": True,
        "functional_unit": "tCO2e/t H2",
        "ci_lower": 8.21,
        "ci_upper": 11.03,
        "source_name": "OpenAlex API",
        "source_release_date": "2026-12-03T00:00:00Z",
    },
    {
        "record_id": "lit-004",
        "title": "PAS 2050 Verification of Scrap-Fed Electric Arc Furnace Steel in Iberia",
        "doi": "10.1007/s11367-026-02418-2",
        "year": 2026,
        "sector": "Iron & Steel",
        "publication_type": "article",
        "raw_source_text": "For n = 22 scrap-EAF mills, total scope 1+2 intensity was 0.34 tCO2e/t HRC (95% CI: 0.28 to 0.40).",
        "evidence_quote": "total scope 1+2 intensity was 0.34 tCO2e/t HRC (95% CI: 0.28 to 0.40).",
        "numeric_value_str": "0.34",
        "numeric_value": 0.34,
        "method_tier": "pas_2050",
        "stat_tier": "ci_95_dist",
        "sample_size_n": 22,
        "has_open_data_doi": False,
        "has_open_code_repo": True,
        "citation_percentile": 76.0,
        "has_dispersion": True,
        "has_functional_unit": True,
        "functional_unit": "tCO2e/t HRC",
        "ci_lower": 0.28,
        "ci_upper": 0.40,
        "source_name": "Crossref Polite Pool",
        "source_release_date": "2026-11-05T00:00:00Z",
    },
    {
        "record_id": "lit-005",
        "title": "Fugitive Coal-Mine Methane Measurements Under IPCC AR6 Oct 2025 Errata",
        "doi": "10.5194/acp-26-4412-2026",
        "year": 2026,
        "sector": "Upstream Gas & Coal",
        "publication_type": "article",
        "raw_source_text": "Tower inversions over n = 55 European coal shafts observed 12.4 kg CH4/t coal (95% CI: 9.8 to 15.0).",
        "evidence_quote": "observed 12.4 kg CH4/t coal (95% CI: 9.8 to 15.0).",
        "numeric_value_str": "12.4",
        "numeric_value": 12.4,
        "method_tier": "process_lca_bounded",
        "stat_tier": "ci_95_dist",
        "sample_size_n": 55,
        "has_open_data_doi": True,
        "has_open_code_repo": True,
        "citation_percentile": 84.0,
        "has_dispersion": True,
        "has_functional_unit": True,
        "functional_unit": "kg CH4/t coal",
        "ci_lower": 9.8,
        "ci_upper": 15.0,
        "source_name": "OpenAlex API",
        "source_release_date": "2026-12-08T00:00:00Z",
    },
    {
        "record_id": "lit-006",
        "title": "Global Smelter Survey of NF3 and SF6 Abatement in Semiconductor Fabs",
        "doi": "10.1021/acs.est.6c01105",
        "year": 2026,
        "sector": "Electronics & F-Gas",
        "publication_type": "article",
        "raw_source_text": "Audit of n = 19 wafer fabs reported 0.45 g NF3/cm2 equivalent (SE = 0.08 g/cm2).",
        "evidence_quote": "reported 0.45 g NF3/cm2 equivalent (SE = 0.08 g/cm2).",
        "numeric_value_str": "0.45",
        "numeric_value": 0.45,
        "method_tier": "process_lca_bounded",
        "stat_tier": "sd_se",
        "sample_size_n": 19,
        "has_open_data_doi": True,
        "has_open_code_repo": False,
        "citation_percentile": 81.0,
        "has_dispersion": True,
        "has_functional_unit": True,
        "functional_unit": "g NF3/cm2",
        "ci_lower": 0.29,
        "ci_upper": 0.61,
        "source_name": "OpenAlex API",
        "source_release_date": "2026-11-28T00:00:00Z",
    },
    # Quarantined records demonstrating Gate 1 failure modes:
    {
        "record_id": "lit-q01",
        "title": "Corporate Net-Zero Green Steel Vision Press Release",
        "doi": None,
        "year": 2026,
        "sector": "Iron & Steel",
        "publication_type": "report",
        "raw_source_text": "We aim to reduce our steel footprint dramatically toward 0.20 tCO2e/t over the next decade through green partnerships.",
        "evidence_quote": "toward 0.20 tCO2e/t over the next decade",
        "numeric_value_str": "0.20",
        "numeric_value": 0.20,
        "method_tier": "qualitative",
        "stat_tier": "point_only",
        "sample_size_n": 1,
        "has_open_data_doi": False,
        "has_open_code_repo": False,
        "citation_percentile": 12.0,
        "has_dispersion": False,
        "has_functional_unit": True,
        "functional_unit": "tCO2e/t",
        "ci_lower": None,
        "ci_upper": None,
        "source_name": "OpenAlex API",
        "source_release_date": "2026-12-01T00:00:00Z",
    },
    {
        "record_id": "lit-q02",
        "title": "Hallucinated LLM Extraction — Numeric Value Absent from Abstract",
        "doi": "10.1016/j.energy.2025.130222",
        "year": 2025,
        "sector": "Hydrogen & Chemicals",
        "publication_type": "article",
        "raw_source_text": "Blue hydrogen pathways show high methane leakage sensitivity across upstream gas basins.",
        "evidence_quote": "Blue hydrogen intensity equals 3.12 tCO2e/t H2 with 95% CI.",
        "numeric_value_str": "3.12",
        "numeric_value": 3.12,
        "method_tier": "iso_14067",
        "stat_tier": "ci_95_dist",
        "sample_size_n": 40,
        "has_open_data_doi": True,
        "has_open_code_repo": True,
        "citation_percentile": 80.0,
        "has_dispersion": True,
        "has_functional_unit": True,
        "functional_unit": "tCO2e/t H2",
        "ci_lower": 2.6,
        "ci_upper": 3.6,
        "source_name": "OpenAlex API",
        "source_release_date": "2025-09-14T00:00:00Z",
    },
    {
        "record_id": "lit-q03",
        "title": "Single-Plant Cement Commentary Without Statistical Dispersion",
        "doi": "10.1080/14693062.2026.2389100",
        "year": 2026,
        "sector": "Cement & Clinker",
        "publication_type": "article",
        "raw_source_text": "One plant in Northern Europe reported clinker emissions of 0.72 tCO2e/t product during an annual audit.",
        "evidence_quote": "reported clinker emissions of 0.72 tCO2e/t product",
        "numeric_value_str": "0.72",
        "numeric_value": 0.72,
        "method_tier": "pure_ioa",
        "stat_tier": "point_only",
        "sample_size_n": 1,
        "has_open_data_doi": False,
        "has_open_code_repo": False,
        "citation_percentile": 45.0,
        "has_dispersion": False,
        "has_functional_unit": True,
        "functional_unit": "tCO2e/t product",
        "ci_lower": None,
        "ci_upper": None,
        "source_name": "Crossref Polite Pool",
        "source_release_date": "2026-10-12T00:00:00Z",
    },
    {
        "record_id": "lit-q04",
        "title": "Preprint Note Missing Functional Unit and Peer Review",
        "doi": "10.31223/x59x0v",
        "year": 2026,
        "sector": "Agriculture & N2O",
        "publication_type": "preprint",
        "raw_source_text": "Preliminary regional totals suggested 4.8 Mt N2O equivalent with ±15% error across five provinces.",
        "evidence_quote": "suggested 4.8 Mt N2O equivalent with ±15% error",
        "numeric_value_str": "4.8",
        "numeric_value": 4.8,
        "method_tier": "pure_ioa",
        "stat_tier": "sd_se",
        "sample_size_n": 5,
        "has_open_data_doi": False,
        "has_open_code_repo": False,
        "citation_percentile": 30.0,
        "has_dispersion": True,
        "has_functional_unit": False,
        "functional_unit": None,
        "ci_lower": 4.08,
        "ci_upper": 5.52,
        "source_name": "OpenAlex API",
        "source_release_date": "2026-11-22T00:00:00Z",
    },
]


def build_policy_timeline(cbam: EUCBAMValuation) -> list[dict[str, Any]]:
    """Build 2026-2034 statutory phase-out timeline with W3C legal annotation pins."""
    rows = []
    for year in range(2026, 2035):
        f_free = cbam.get_f_free(year)
        mu_penal = cbam.get_mu_penal("grey_clinker", year, is_default_value=True)
        eua_proj = round(80.86 * ((1.045) ** (year - 2026)), 2)
        cbam_proj = round(82.32 * ((1.045) ** (year - 2026)), 2)
        annotation_ref = None
        milestone = None
        if year == 2026:
            milestone = "CBAM Definitive Regime & IR 2026/1412 Start (+10% cement default)"
            annotation_ref = "urn:carbonrisk:anno:2026:eu-ets-ir-2026-1412"
        elif year == 2027:
            milestone = "IR 2026/1740: Cement Penalty Escalates to +20%; First Surrender Sept 30"
            annotation_ref = "urn:carbonrisk:anno:2026:cbam-ir-2026-1740-cement-penalty"
        elif year == 2030:
            milestone = "CBAM Phase-In Steepens (f_free=51.5%)"
            annotation_ref = "urn:carbonrisk:anno:2026:cbam-ir-2025-2620"
        elif year == 2034:
            milestone = "100% CBAM Coverage (f_free=0.0%)"
            annotation_ref = "urn:carbonrisk:anno:2026:cbam-ir-2025-2620"
        rows.append(
            {
                "year": year,
                "f_free": f_free,
                "cbam_covered_pct": round((1.0 - f_free) * 100.0, 1),
                "cement_mu_penal_pct": round(mu_penal * 100.0, 1),
                "eua_price_proj_eur": eua_proj,
                "cbam_price_proj_eur": cbam_proj,
                "milestone": milestone,
                "annotation_ref": annotation_ref,
            }
        )
    return rows


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    # Use blueprint reference date 2026-12-21T07:00:00Z so Dec 14 EEX price naturally shows STALE_PRICE (>72h)
    now_dt = datetime(2026, 12, 21, 7, 0, 0, tzinfo=timezone.utc)
    ingested_at = now_dt.isoformat()

    gwp_engine = GWPBasisEngine()
    ets_engine = EUETSValuation()
    cbam_engine = EUCBAMValuation()
    scc_engine = SCCValuation()
    var_engine = CarbonVaREngine(seed=DEFAULT_SEED, iterations=DEFAULT_ITERATIONS)

    prices = load_reference_prices(reference_now=now_dt)
    annotations_raw = json.loads((CONTRACTS_DIR / "annotations_seed.jsonld").read_text(encoding="utf-8"))

    # Process facilities through dual-basis GWP + all 3 segregated valuation regimes
    enriched_facilities: list[dict[str, Any]] = []
    tot_stat = 0.0
    tot_err = 0.0
    tot_ets_eur = 0.0
    tot_cbam_eur = 0.0
    tot_scc_usd = 0.0

    for fac in SEED_FACILITIES:
        masses = RawGasMasses(**fac["raw_gas_masses_t"])
        gwp = gwp_engine.evaluate(masses)
        tot_stat += gwp.statutory_tco2e
        tot_err += gwp.errata_tco2e

        ets_res = None
        if fac["product_key_ets"]:
            ets_res = ets_engine.calculate(
                actual_emissions_tco2e=gwp.statutory_tco2e,
                activity_t=fac["activity_t"],
                product_key=fac["product_key_ets"],
                year=2026,
            ).model_dump()
            tot_ets_eur += ets_res["liability_eur"]

        cbam_res = None
        if fac["product_key_cbam"]:
            see = gwp.statutory_tco2e / fac["activity_t"]
            cbam_res = cbam_engine.calculate(
                see_tco2e_per_t=see,
                import_mass_t=fac["activity_t"],
                product_key=fac["product_key_cbam"],
                year=2026,
                is_default_value=fac["is_default_value"],
                third_country_credit_eur=fac["third_country_carbon_credit_eur"],
            ).model_dump()
            tot_cbam_eur += cbam_res["liability_eur"]

        scc_central = scc_engine.calculate(gwp.statutory_tco2e, preset="central_2pct").model_dump()
        scc_3pct = scc_engine.calculate(gwp.statutory_tco2e, preset="give_3pct").model_dump()
        scc_legacy = scc_engine.calculate(gwp.statutory_tco2e, preset="legacy_3pct").model_dump()
        tot_scc_usd += scc_central["liability_usd"]

        ann_refs = ["urn:carbonrisk:anno:2025:ipcc-ar6-errata-table-7-15", "urn:carbonrisk:anno:2022:rff-give-omitted-damages"]
        if fac["product_key_ets"]:
            ann_refs.append("urn:carbonrisk:anno:2026:eu-ets-ir-2026-1412")
        if fac["product_key_cbam"]:
            ann_refs.append("urn:carbonrisk:anno:2026:cbam-ir-2025-2620")
        if fac["is_default_value"] and fac["product_key_cbam"] == "grey_clinker":
            ann_refs.append("urn:carbonrisk:anno:2026:cbam-ir-2026-1740-cement-penalty")
        if fac["third_country_carbon_credit_eur"] > 0:
            ann_refs.append("urn:carbonrisk:anno:2026:cbam-ir-2026-2498-third-country-credit")

        enriched_facilities.append(
            {
                **fac,
                "record_type": "facility_emission",
                "source_name": "Climate TRACE V5.12.0 (CC BY 4.0 seed snapshot)",
                "source_release_date": "2026-10-15T00:00:00Z",
                "ingested_at": ingested_at,
                "latency_class": "monthly_inventory",
                "verification_status": "VERIFIED",
                "gwp": gwp.model_dump(),
                "valuation_eu_ets": ets_res,
                "valuation_eu_cbam": cbam_res,
                "valuation_scc": {
                    "central_2pct": scc_central,
                    "give_3pct": scc_3pct,
                    "legacy_3pct": scc_legacy,
                },
                "annotation_refs": ann_refs,
            }
        )

    # Process literature through the deterministic verification gate
    ledger_rows: list[dict[str, Any]] = []
    verified_count = 0
    for item in SEED_LITERATURE:
        cand = VerificationCandidate(**{k: item[k] for k in VerificationCandidate.model_fields if k in item})
        res = verify_candidate(cand)
        if res.verification_status == "VERIFIED":
            verified_count += 1
        ledger_rows.append(
            {
                "record_id": item["record_id"],
                "record_type": "literature_factor",
                "name": item["title"],
                "title": item["title"],
                "country_iso3": "GLB",
                "doi": item["doi"],
                "year": item["year"],
                "sector": item["sector"],
                "publication_type": item["publication_type"],
                "reported_ef": item["numeric_value"],
                "numeric_value_str": item["numeric_value_str"],
                "functional_unit": item["functional_unit"],
                "ci_lower": item["ci_lower"],
                "ci_upper": item["ci_upper"],
                "sample_size_n": item["sample_size_n"],
                "evidence_quote": item["evidence_quote"],
                "method_tier": item["method_tier"],
                "stat_tier": item["stat_tier"],
                "has_open_data_doi": item["has_open_data_doi"],
                "has_open_code_repo": item["has_open_code_repo"],
                "citation_percentile": item["citation_percentile"],
                "rcs_score": res.rcs_score,
                "rcs_breakdown": res.rcs_breakdown.model_dump(),
                "substring_numeric_ok": res.substring_numeric_ok,
                "substring_quote_ok": res.substring_quote_ok,
                "doi_valid": res.doi_valid,
                "has_dispersion": res.has_dispersion,
                "has_functional_unit": res.has_functional_unit,
                "verification_status": res.verification_status,
                "failure_reasons": res.failure_reasons,
                "source_name": item["source_name"],
                "source_release_date": item["source_release_date"],
                "ingested_at": ingested_at,
                "latency_class": "daily_literature",
                "annotation_refs": ["urn:carbonrisk:anno:2025:ipcc-ar6-errata-table-7-15"]
                if "Errata" in item["title"]
                else [],
            }
        )

    # Portfolio-level joint Monte Carlo Carbon VaR under all 3 regimes (seed=20261221, N=10,000)
    mu_e_portfolio = 1.0
    var_ets = var_engine.simulate(
        activity_t=tot_stat,
        mu_e=mu_e_portfolio,
        ci_lower=0.873,
        ci_upper=1.127,
        p0=ets_engine.anchor_price_eur,
        mu_p=0.04,
        sigma_p=0.28,
        horizon_t=1.0,
    ).model_dump()
    var_cbam = var_engine.simulate(
        activity_t=tot_stat,
        mu_e=mu_e_portfolio,
        ci_lower=0.873,
        ci_upper=1.127,
        p0=cbam_engine.anchor_price_eur,
        mu_p=0.045,
        sigma_p=0.29,
        horizon_t=1.0,
    ).model_dump()
    var_scc = var_engine.simulate(
        activity_t=tot_stat,
        mu_e=mu_e_portfolio,
        ci_lower=0.873,
        ci_upper=1.127,
        p0=185.0,
        mu_p=0.02,
        sigma_p=0.18,
        horizon_t=1.0,
    ).model_dump()

    divergences = {
        "grey_clinker": compute_benchmark_divergence(
            ets_engine.get_benchmark("grey_clinker"), cbam_engine.get_benchmark("grey_clinker")
        ),
        "hydrogen": compute_benchmark_divergence(
            ets_engine.get_benchmark("hydrogen"), cbam_engine.get_benchmark("hydrogen")
        ),
        "steel_bf_bof_vs_hot_metal": compute_benchmark_divergence(
            ets_engine.get_benchmark("hot_metal"), cbam_engine.get_benchmark("steel_cn7208_bf_bof")
        ),
    }

    portfolio_summary = {
        "generated_at": ingested_at,
        "seed": DEFAULT_SEED,
        "iterations": DEFAULT_ITERATIONS,
        "facility_count": len(enriched_facilities),
        "total_statutory_tco2e": round(tot_stat, 2),
        "total_errata_tco2e": round(tot_err, 2),
        "portfolio_gwp_basis_delta_pct": round(((tot_err - tot_stat) / tot_stat) * 100.0, 4),
        "total_eu_ets_liability_eur": round(tot_ets_eur, 2),
        "total_eu_cbam_liability_eur": round(tot_cbam_eur, 2),
        "total_scc_central_usd": round(tot_scc_usd, 2),
        "npv_5yr_ets_eur": compute_npv(tot_stat * 0.25, ets_engine.anchor_price_eur, 0.045, 0.06, horizon_years=5),
        "verified_literature_count": verified_count,
        "quarantined_literature_count": len(ledger_rows) - verified_count,
        "total_literature_count": len(ledger_rows),
        "var_distributions": {
            "EU_ETS_DOMESTIC": var_ets,
            "EU_CBAM_BORDER": var_cbam,
            "SCC_RFF_GIVE": var_scc,
        },
        "benchmark_divergences": divergences,
    }

    policy_timeline = build_policy_timeline(cbam_engine)

    # Write static JSON datasets
    (OUT_DIR / "facilities.json").write_text(json.dumps(enriched_facilities, indent=2), encoding="utf-8")
    (OUT_DIR / "research_ledger.json").write_text(json.dumps(ledger_rows, indent=2), encoding="utf-8")
    (OUT_DIR / "portfolio_summary.json").write_text(json.dumps(portfolio_summary, indent=2), encoding="utf-8")
    (OUT_DIR / "policy_timeline.json").write_text(json.dumps(policy_timeline, indent=2), encoding="utf-8")
    (OUT_DIR / "prices.json").write_text(json.dumps(prices, indent=2), encoding="utf-8")
    (OUT_DIR / "annotations.jsonld").write_text(json.dumps(annotations_raw, indent=2), encoding="utf-8")
    (OUT_DIR / "grid_intensities.json").write_text(json.dumps(SEED_GRID_INTENSITIES, indent=2), encoding="utf-8")

    # Write Climate TRACE V5.12.0 Parquet snapshot fallback
    parquet_rows = [
        {
            "record_id": f["record_id"],
            "name": f["name"],
            "sector": f["sector"],
            "country_iso3": f["country_iso3"],
            "lon": f["coordinates"]["lon"],
            "lat": f["coordinates"]["lat"],
            "activity_t": float(f["activity_t"]),
            "mass_co2_t": float(f["raw_gas_masses_t"]["mass_co2_t"]),
            "mass_ch4_fossil_t": float(f["raw_gas_masses_t"]["mass_ch4_fossil_t"]),
            "mass_n2o_t": float(f["raw_gas_masses_t"]["mass_n2o_t"]),
            "statutory_tco2e": float(f["gwp"]["statutory_tco2e"]),
            "errata_tco2e": float(f["gwp"]["errata_tco2e"]),
            "latency_class": "monthly_inventory",
            "source_release_date": f["source_release_date"],
        }
        for f in enriched_facilities
    ]
    pq.write_table(pa.Table.from_pylist(parquet_rows), OUT_DIR / "climate_trace_v5_12_seed.parquet")

    print(
        f"Seeded {len(enriched_facilities)} facilities, {len(ledger_rows)} papers "
        f"({verified_count} verified / {len(ledger_rows) - verified_count} quarantined), "
        f"and Parquet snapshot into {OUT_DIR}."
    )


if __name__ == "__main__":
    main()
