"""Generate comprehensive 58-country global dataset + global carbon pricing regimes.

Covers North America (incl. Canada), South America, Europe, Eurasia, Middle East,
Africa, South Asia (incl. India), East/SE Asia, and Oceania.
Uses GWPBasisEngine from /quant to compute exact dual-basis tCO2e and
gwp_basis_delta_pct from raw multi-gas vectors for every country.

Data provenance note: Baseline country indicators are curated representative
2025/2026 reference figures modeled on public open summaries (Climate TRACE,
Ember CC BY 4.0, World Bank Carbon Pricing Dashboard, ICAP). They are tagged
explicitly as reference_seed so live API sync can replace them cleanly.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from quant.gwp import GWPBasisEngine, RawGasMasses

OUT_DIR = ROOT_DIR / "web" / "public" / "data"

# Global carbon pricing regimes (open World Bank / ICAP / EEX / RFF GIVE reference values)
GLOBAL_PRICING_REGIMES: list[dict[str, Any]] = [
    {"id": "EU_ETS", "label": "EU ETS", "region": "Europe", "price_usd": 87.30, "native_price": "€80.86", "kind": "ETS", "coverage_pct": 40, "source": "EEX Primary Auction (Dec 14, 2026)"},
    {"id": "EU_CBAM", "label": "EU CBAM", "region": "EU Border", "price_usd": 88.90, "native_price": "€82.32", "kind": "CBAM", "coverage_pct": 12, "source": "EU Commission Q3 2026 Ref"},
    {"id": "CA_OBPS", "label": "Canada Backstop", "region": "Americas", "price_usd": 68.40, "native_price": "CA$95", "kind": "Carbon Tax / OBPS", "coverage_pct": 67, "source": "World Bank / Gov of Canada"},
    {"id": "UK_ETS", "label": "UK ETS", "region": "Europe", "price_usd": 53.80, "native_price": "£42.50", "kind": "ETS", "coverage_pct": 28, "source": "ICAP Allowance Explorer"},
    {"id": "CN_ETS", "label": "China National ETS", "region": "Asia", "price_usd": 12.80, "native_price": "¥92", "kind": "ETS", "coverage_pct": 41, "source": "ICAP / Shanghai EEX"},
    {"id": "ZA_TAX", "label": "South Africa Tax", "region": "Africa", "price_usd": 11.40, "native_price": "R209", "kind": "Carbon Tax", "coverage_pct": 80, "source": "World Bank Dashboard"},
    {"id": "KR_ETS", "label": "Korea K-ETS", "region": "Asia", "price_usd": 7.60, "native_price": "₩10,400", "kind": "ETS", "coverage_pct": 74, "source": "ICAP Allowance Explorer"},
    {"id": "IN_CCTS", "label": "India CCTS (Ref)", "region": "Asia", "price_usd": 4.20, "native_price": "₹350", "kind": "Intensity ETS", "coverage_pct": 22, "source": "BEE India / Ref Estimate"},
    {"id": "JP_TAX", "label": "Japan Carbon Tax", "region": "Asia", "price_usd": 2.10, "native_price": "¥289", "kind": "Carbon Tax", "coverage_pct": 75, "source": "World Bank Dashboard"},
    {"id": "SCC_GIVE", "label": "RFF GIVE SCC (2%)", "region": "Global", "price_usd": 185.0, "native_price": "$185", "kind": "Social Cost", "coverage_pct": 100, "source": "Rennert et al. (2022)"},
]

# Tuple format:
# (numeric_id, iso3, name, region, label_lon, label_lat, show_label,
#  co2_mt, ch4_fos_mt, ch4_bio_mt, n2o_kt, per_capita_t, gdp_intensity_t_musd,
#  grid_gco2_kwh, renewable_pct, dom_price_usd, price_coverage_pct, cbam_exp_pct,
#  ndc_2030_pct, net_zero_year, main_sector, pricing_system)
RAW_COUNTRIES: list[tuple[Any, ...]] = [
    # North America
    ("840", "USA", "United States", "Americas", -99, 39, True, 4910, 22.5, 11.2, 1150, 14.9, 198, 352, 24, 14.0, 12, 6, 50, 2050, "Power & Transport", "State RGGI / CA ETS"),
    ("124", "CAN", "Canada", "Americas", -106, 57, True, 545, 3.6, 1.8, 175, 14.2, 290, 128, 69, 68.4, 67, 14, 45, 2050, "Oil & Gas / Power", "Federal Backstop / OBPS"),
    ("484", "MEX", "Mexico", "Americas", -102, 24, True, 488, 3.9, 2.4, 130, 3.8, 345, 428, 25, 3.2, 44, 5, 35, 2050, "Power & Industry", "Subnational Taxes"),
    # South America
    ("076", "BRA", "Brazil", "Americas", -52, -12, True, 478, 5.2, 19.6, 680, 2.3, 410, 84, 89, 0.0, 0, 19, 53, 2050, "Agri / Land / Steel", "SBCE Pending"),
    ("032", "ARG", "Argentina", "Americas", -65, -35, True, 189, 1.9, 3.4, 155, 4.1, 370, 295, 38, 5.1, 20, 8, 27, 2050, "Gas & Agriculture", "Argentina Carbon Tax"),
    ("152", "CHL", "Chile", "Americas", -71, -33, False, 86, 0.4, 0.6, 38, 4.4, 265, 258, 63, 5.0, 42, 11, 45, 2050, "Mining & Power", "Chile Carbon Tax"),
    ("170", "COL", "Colombia", "Americas", -74, 4, False, 92, 1.2, 1.9, 70, 1.8, 315, 175, 71, 6.2, 24, 6, 51, 2050, "Oil, Coal & Agri", "Colombia Carbon Tax"),
    ("604", "PER", "Peru", "Americas", -75, -10, False, 58, 0.5, 0.9, 45, 1.7, 248, 212, 59, 0.0, 0, 7, 40, 2050, "Mining & Transport", "None"),
    ("862", "VEN", "Venezuela", "Americas", -66, 7, False, 88, 3.1, 1.1, 32, 3.1, 620, 210, 62, 0.0, 0, 3, 20, 2050, "Oil & Gas", "None"),
    # Europe
    ("276", "DEU", "Germany", "Europe", 10.4, 51.1, True, 596, 1.1, 1.4, 130, 7.1, 145, 321, 56, 87.3, 85, 0, 65, 2045, "Power & Steel", "EU ETS + nEHS"),
    ("250", "FRA", "France", "Europe", 2.4, 46.6, False, 282, 0.9, 1.8, 125, 4.2, 98, 49, 27, 87.3, 72, 0, 55, 2050, "Transport & Industry", "EU ETS + Carbon Tax"),
    ("826", "GBR", "United Kingdom", "Europe", -2.5, 54.0, True, 318, 1.5, 1.2, 85, 4.7, 108, 182, 49, 53.8, 28, 18, 68, 2050, "Transport & Power", "UK ETS"),
    ("380", "ITA", "Italy", "Europe", 12.6, 42.8, False, 304, 0.9, 0.9, 78, 5.2, 138, 268, 43, 87.3, 40, 0, 55, 2050, "Power & Industry", "EU ETS"),
    ("724", "ESP", "Spain", "Europe", -3.7, 40.3, False, 224, 0.8, 1.1, 74, 4.7, 152, 148, 56, 87.3, 42, 0, 55, 2050, "Transport & Power", "EU ETS"),
    ("616", "POL", "Poland", "Europe", 19.1, 52.0, False, 294, 1.6, 0.8, 65, 7.8, 390, 612, 28, 87.3, 48, 0, 55, 2050, "Coal Power & Heat", "EU ETS"),
    ("528", "NLD", "Netherlands", "Europe", 5.3, 52.2, False, 126, 0.4, 0.5, 32, 7.1, 122, 241, 48, 87.3, 47, 0, 60, 2050, "Chemicals & Power", "EU ETS + Levy"),
    ("578", "NOR", "Norway", "Europe", 8.5, 62.0, False, 41, 0.3, 0.2, 14, 7.5, 86, 26, 98, 108.0, 82, 0, 55, 2050, "Oil & Gas", "EU ETS + NOx/CO₂ Tax"),
    ("752", "SWE", "Sweden", "Europe", 15.5, 62.5, False, 36, 0.1, 0.2, 18, 3.4, 62, 34, 69, 132.0, 41, 0, 63, 2045, "Industry & Transport", "EU ETS + SE Tax"),
    ("804", "UKR", "Ukraine", "Europe", 31.2, 49.0, False, 124, 2.2, 0.5, 58, 3.4, 690, 240, 14, 0.8, 70, 31, 65, 2060, "Steel & Power", "Ukraine Carbon Tax"),
    ("642", "ROU", "Romania", "Europe", 25.0, 45.9, False, 72, 0.7, 0.4, 26, 3.8, 225, 275, 44, 87.3, 43, 0, 55, 2050, "Power & Industry", "EU ETS"),
    ("792", "TUR", "Türkiye", "Europe", 35.2, 39.0, True, 442, 1.9, 1.4, 110, 5.2, 415, 424, 42, 0.0, 0, 42, 41, 2053, "Cement, Steel & Power", "TR ETS Pending"),
    # Eurasia
    ("643", "RUS", "Russia", "Eurasia", 95, 63, True, 1910, 24.5, 4.1, 310, 13.3, 860, 360, 19, 0.0, 0, 24, 30, 2060, "Oil, Gas & Metals", "None (Sakhalin Pilot)"),
    ("398", "KAZ", "Kazakhstan", "Eurasia", 67, 48, False, 268, 2.8, 0.8, 42, 13.6, 1020, 690, 11, 1.2, 46, 17, 25, 2060, "Coal & Oil", "Kazakhstan ETS"),
    ("860", "UZB", "Uzbekistan", "Eurasia", 64.5, 41.3, False, 128, 2.2, 0.7, 36, 3.6, 1310, 560, 12, 0.0, 0, 6, 35, 2050, "Gas & Industry", "None"),
    # Middle East
    ("682", "SAU", "Saudi Arabia", "Middle East", 45.0, 24.0, True, 668, 4.8, 0.5, 48, 18.2, 620, 588, 3, 0.0, 0, 15, 28, 2060, "Oil, Gas & Petrochem", "VCM Only"),
    ("784", "ARE", "UAE", "Middle East", 54.0, 24.2, True, 246, 1.8, 0.2, 14, 24.1, 470, 422, 11, 0.0, 0, 21, 40, 2050, "Aluminium & Oil", "None"),
    ("634", "QAT", "Qatar", "Middle East", 51.2, 25.3, False, 108, 1.4, 0.1, 5, 36.4, 460, 465, 2, 0.0, 0, 16, 25, 2050, "LNG & Fertilizers", "None"),
    ("364", "IRN", "Iran", "Middle East", 53.7, 32.5, True, 765, 9.8, 1.6, 118, 8.6, 1420, 525, 6, 0.0, 0, 9, 12, 2060, "Gas, Oil & Steel", "None"),
    ("368", "IRQ", "Iraq", "Middle East", 43.7, 33.2, False, 212, 4.4, 0.5, 26, 4.7, 810, 650, 4, 0.0, 0, 4, 15, 2050, "Oil Flaring & Power", "None"),
    ("414", "KWT", "Kuwait", "Middle East", 47.6, 29.3, False, 102, 1.1, 0.1, 7, 23.8, 635, 610, 1, 0.0, 0, 5, 7, 2060, "Oil & Power", "None"),
    ("512", "OMN", "Oman", "Middle East", 56.0, 21.0, False, 82, 1.3, 0.1, 8, 17.6, 740, 495, 5, 0.0, 0, 14, 21, 2050, "Gas & Aluminium", "None"),
    ("376", "ISR", "Israel", "Middle East", 34.8, 31.5, False, 64, 0.2, 0.2, 9, 6.7, 125, 430, 13, 0.0, 0, 12, 27, 2050, "Power & Industry", "Carbon Tax Approved"),
    # Africa
    ("710", "ZAF", "South Africa", "Africa", 24.5, -29.0, True, 412, 2.3, 1.3, 62, 6.8, 1040, 720, 15, 11.4, 80, 28, 32, 2050, "Coal Power & Metals", "SA Carbon Tax"),
    ("818", "EGY", "Egypt", "Africa", 30.8, 26.8, True, 258, 2.4, 1.5, 78, 2.3, 640, 476, 12, 0.0, 0, 34, 33, 2050, "Gas, Fertilizer & H₂", "None"),
    ("566", "NGA", "Nigeria", "Africa", 8.6, 9.4, True, 128, 6.2, 3.8, 145, 0.6, 365, 415, 22, 0.0, 0, 11, 47, 2060, "Gas Flaring & Agri", "None"),
    ("012", "DZA", "Algeria", "Africa", 2.6, 28.0, True, 184, 5.1, 0.7, 34, 4.0, 815, 495, 2, 0.0, 0, 29, 22, 2050, "Gas, Cement & Steel", "None"),
    ("504", "MAR", "Morocco", "Africa", -7.0, 31.8, True, 74, 0.3, 0.8, 32, 2.0, 520, 555, 22, 0.0, 0, 37, 45, 2050, "Coal & Fertilizers", "CBAM Readiness"),
    ("231", "ETH", "Ethiopia", "Africa", 39.5, 9.0, True, 24, 0.2, 4.8, 118, 0.2, 210, 18, 99, 0.0, 0, 4, 68, 2050, "Agriculture & Hydro", "None"),
    ("404", "KEN", "Kenya", "Africa", 37.9, 0.4, False, 24, 0.2, 2.1, 56, 0.4, 220, 62, 87, 0.0, 0, 5, 32, 2050, "Agri & Geothermal", "None"),
    ("024", "AGO", "Angola", "Africa", 17.8, -12.3, False, 32, 2.2, 1.1, 24, 0.9, 310, 190, 68, 0.0, 0, 7, 24, 2050, "Oil & Gas", "None"),
    ("434", "LBY", "Libya", "Africa", 17.2, 26.8, False, 64, 1.8, 0.2, 12, 9.3, 1280, 620, 1, 0.0, 0, 22, 15, 2050, "Oil & Gas", "None"),
    ("180", "COD", "DR Congo", "Africa", 23.6, -2.8, True, 8, 0.4, 2.3, 45, 0.1, 140, 22, 97, 0.0, 0, 2, 21, 2050, "Land Use & Mining", "None"),
    ("834", "TZA", "Tanzania", "Africa", 34.8, -6.3, False, 18, 0.2, 2.4, 64, 0.3, 240, 285, 42, 0.0, 0, 3, 35, 2050, "Agri & Gas", "None"),
    ("288", "GHA", "Ghana", "Africa", -1.2, 7.9, False, 24, 0.5, 0.7, 22, 0.7, 325, 345, 34, 0.0, 0, 6, 45, 2050, "Oil & Transport", "None"),
    # South Asia
    ("356", "IND", "India", "Asia", 79.0, 22.0, True, 2960, 12.8, 22.4, 960, 2.1, 785, 688, 24, 4.2, 22, 27, 45, 2070, "Coal Power, Steel & Agri", "India CCTS (Ref)"),
    ("586", "PAK", "Pakistan", "Asia", 69.3, 30.3, True, 215, 2.1, 7.2, 210, 0.9, 610, 385, 42, 0.0, 0, 12, 50, 2050, "Agri & Power", "None"),
    ("050", "BGD", "Bangladesh", "Asia", 90.3, 23.7, False, 118, 0.9, 3.8, 92, 0.7, 275, 580, 4, 0.0, 0, 9, 22, 2050, "Gas Power & Agri", "None"),
    # East Asia
    ("156", "CHN", "China", "Asia", 104.5, 35.8, True, 11900, 44.0, 15.2, 1850, 8.4, 655, 549, 34, 12.8, 41, 21, 65, 2060, "Coal, Steel & Cement", "China National ETS"),
    ("392", "JPN", "Japan", "Asia", 138.2, 36.2, True, 1020, 0.6, 0.7, 88, 8.2, 242, 438, 26, 2.1, 75, 4, 46, 2050, "Power & Steel", "Japan Carbon Tax / GX"),
    ("410", "KOR", "South Korea", "Asia", 127.8, 36.3, True, 595, 0.8, 0.5, 52, 11.5, 338, 425, 11, 7.6, 74, 11, 40, 2050, "Steel, Semi & Power", "Korea K-ETS"),
    ("158", "TWN", "Taiwan", "Asia", 121.0, 23.7, False, 272, 0.2, 0.2, 18, 11.6, 345, 510, 12, 9.2, 54, 13, 24, 2050, "Semi & Power", "Carbon Fee (2025)"),
    # Southeast Asia
    ("360", "IDN", "Indonesia", "Asia", 114.0, -2.5, True, 728, 7.2, 5.8, 260, 2.6, 515, 622, 15, 0.0, 0, 12, 43, 2060, "Coal, Nickel & Land", "IDXCarbon Voluntary"),
    ("704", "VNM", "Vietnam", "Asia", 107.8, 15.5, False, 348, 2.4, 3.1, 115, 3.5, 780, 460, 41, 0.0, 0, 16, 44, 2050, "Coal, Cement & Steel", "ETS Pilot (2025)"),
    ("764", "THA", "Thailand", "Asia", 101.0, 15.2, False, 268, 1.9, 2.8, 95, 3.8, 520, 445, 18, 0.0, 0, 10, 40, 2050, "Power & Chemicals", "T-VER Voluntary"),
    ("458", "MYS", "Malaysia", "Asia", 102.2, 4.2, False, 286, 2.6, 1.1, 42, 8.3, 665, 515, 21, 0.0, 0, 13, 45, 2050, "Gas, Oil & Metals", "Carbon Tax Announced"),
    ("608", "PHL", "Philippines", "Asia", 122.0, 12.5, False, 158, 0.9, 2.1, 55, 1.4, 355, 560, 24, 0.0, 0, 5, 75, 2050, "Coal Power & Agri", "None"),
    # Oceania
    ("036", "AUS", "Australia", "Oceania", 134.0, -25.0, True, 386, 6.2, 2.6, 140, 14.5, 232, 492, 39, 22.8, 30, 8, 43, 2050, "Coal, Gas & Mining", "Safeguard Mechanism"),
    ("554", "NZL", "New Zealand", "Oceania", 172.5, -41.5, False, 32, 0.2, 1.2, 38, 6.1, 130, 74, 88, 34.5, 49, 3, 50, 2050, "Agriculture & Power", "NZ ETS"),
]


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    gwp_engine = GWPBasisEngine()
    generated_at = datetime(2026, 12, 21, 7, 0, 0, tzinfo=timezone.utc).isoformat()

    countries: list[dict[str, Any]] = []
    for row in RAW_COUNTRIES:
        (
            numeric_id,
            iso3,
            name,
            region,
            label_lon,
            label_lat,
            show_label,
            co2_mt,
            ch4_fos_mt,
            ch4_bio_mt,
            n2o_kt,
            per_capita_t,
            gdp_intensity,
            grid_gco2_kwh,
            renewable_pct,
            dom_price_usd,
            price_coverage_pct,
            cbam_exp_pct,
            ndc_2030_pct,
            net_zero_year,
            main_sector,
            pricing_system,
        ) = row

        # Convert into metric tonnes for exact GWPBasisEngine computation
        masses = RawGasMasses(
            mass_co2_t=co2_mt * 1e6,
            mass_ch4_fossil_t=ch4_fos_mt * 1e6,
            mass_ch4_biogenic_t=ch4_bio_mt * 1e6,
            mass_n2o_t=n2o_kt * 1e3,
            mass_nf3_t=0.0,
            mass_sf6_t=0.0,
        )
        gwp = gwp_engine.evaluate(masses)
        stat_mt = gwp.statutory_tco2e / 1e6
        err_mt = gwp.errata_tco2e / 1e6
        ch4_stat_mt = (ch4_fos_mt * 29.8) + (ch4_bio_mt * 27.0)
        methane_share_pct = (ch4_stat_mt / max(stat_mt, 1e-6)) * 100.0
        n2o_share_pct = ((n2o_kt * 1e-3 * 273.0) / max(stat_mt, 1e-6)) * 100.0

        countries.append(
            {
                "numeric_id": numeric_id,
                "iso3": iso3,
                "name": name,
                "region": region,
                "label_lon": label_lon,
                "label_lat": label_lat,
                "show_label": show_label,
                "statutory_mtco2e": round(stat_mt, 2),
                "errata_mtco2e": round(err_mt, 2),
                "gwp_basis_delta_pct": gwp.gwp_basis_delta_pct,
                "mass_co2_mt": round(co2_mt, 2),
                "mass_ch4_fossil_mt": round(ch4_fos_mt, 2),
                "mass_ch4_biogenic_mt": round(ch4_bio_mt, 2),
                "mass_n2o_kt": round(n2o_kt, 1),
                "methane_share_pct": round(methane_share_pct, 1),
                "n2o_share_pct": round(n2o_share_pct, 1),
                "per_capita_tco2e": per_capita_t,
                "gdp_intensity_t_musd": gdp_intensity,
                "grid_intensity_gco2_kwh": grid_gco2_kwh,
                "renewable_share_pct": renewable_pct,
                "domestic_carbon_price_usd": dom_price_usd,
                "price_coverage_pct": price_coverage_pct,
                "cbam_export_exposure_pct": cbam_exp_pct,
                "ndc_2030_reduction_pct": ndc_2030_pct,
                "net_zero_year": net_zero_year,
                "main_sector": main_sector,
                "pricing_system": pricing_system,
                "priced_liability_bn_usd": round((stat_mt * (price_coverage_pct / 100.0) * dom_price_usd) / 1000.0, 2),
                "scc_central_bn_usd": round((stat_mt * 185.0) / 1000.0, 2),
                "latency_class": "monthly_inventory",
                "source_release_date": "2026-10-15T00:00:00Z",
                "ingested_at": generated_at,
                "data_basis": "reference_seed",
            }
        )

    countries.sort(key=lambda c: c["statutory_mtco2e"], reverse=True)
    (OUT_DIR / "global_countries.json").write_text(json.dumps(countries, indent=2), encoding="utf-8")
    (OUT_DIR / "global_pricing_regimes.json").write_text(
        json.dumps(GLOBAL_PRICING_REGIMES, indent=2), encoding="utf-8"
    )
    print(f"Seeded {len(countries)} global countries across all continents and {len(GLOBAL_PRICING_REGIMES)} pricing regimes.")


if __name__ == "__main__":
    main()
