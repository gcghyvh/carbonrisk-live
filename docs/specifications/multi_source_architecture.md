# Multi-Source Real-Time Authentication & Triangulation Architecture

## Overview
CarbonRisk Live cross-validates national emissions and atmospheric state across **7 independent, 100% free, zero-API-key open sources** instead of trusting any single dataset:

| Source | Methodology | Coverage | License | Update Cadence | Live Endpoint |
| --- | --- | --- | --- | --- | --- |
| **Climate TRACE v6** | Satellite & AI bottom-up asset tracking | 163+ countries | CC BY 4.0 | Monthly / annual | `https://api.climatetrace.org/v6/country/emissions` |
| **World Bank / EDGAR** | EC JRC harmonized national inventory | 200+ economies | CC BY 4.0 | Annual (Dec 2026) | `https://api.worldbank.org/v2/country/all/indicator/EN.GHG.CO2.MT.CE.AR5` |
| **OWID / Global Carbon Project** | Sovereign territorial fossil & cement | 215+ territories | CC BY 4.0 | Annual | `https://catalog.ourworldindata.org/emissions/owid_co2/owid_co2.csv` |
| **NOAA GML Mauna Loa CO₂** | Direct in-situ atmospheric baseline | Global | CC0 | Monthly | `https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.txt` |
| **NOAA GML Global CH₄** | Direct global flask-network methane | Global | CC0 | Monthly | `https://gml.noaa.gov/webdata/ccgg/trends/ch4/ch4_mm_gl.txt` |
| **Open-Meteo (Copernicus CAMS)** | Atmospheric composition model | Any lat/lon | CC BY 4.0 | Hourly live | `https://air-quality-api.open-meteo.com/v1/air-quality` |
| **Crossref REST Polite Pool** | Peer-reviewed DOI authentication | Global literature | CC0 metadata | Live | `https://api.crossref.org/works/{doi}` |

## Corroboration Rules (`quant/corroborate.py`)
For each country `i`, compute the relative spread across independent CO₂ estimates:
$$\text{spread\_pct} = \frac{\max(E_i) - \min(E_i)}{\text{median}(E_i)} \times 100$$

- **`CONFIRMED`** (`≥ 2` sources, `spread_pct ≤ 15%`) — high agreement across independent methodologies.
- **`MODERATE_VARIANCE`** (`≥ 2` sources, `15% < spread_pct ≤ 30%`) — typical reporting-year or boundary differences.
- **`DIVERGENT`** (`≥ 2` sources, `spread_pct > 30%`) — flags major methodological gaps (e.g., land-use/LULUCF, oil/gas flaring, international bunkers, or non-Annex I reporting lags). Matches the ~30% divergence threshold used in JRC/EDGAR vs. UNFCCC vs. Climate TRACE validation studies.
- **`SINGLE_SOURCE` / `UNAVAILABLE`** — surfaced honestly; missing policy/grid attributes show `"Not reported"` while displaying whatever verified live data exists.

## Real-Time Flow Integration
1. **Batch Triangulation (Daily GitHub Actions / Local):** `python pipeline/live_triangulator.py` refreshes `web/public/data/global_countries.json` (163 countries) and `live_snapshot.json` (NOAA CO₂/CH₄, Open-Meteo sample hubs, Crossref DOI checks, HTTP source health).
2. **On-Demand Real-Time Proxy (`GET /api/live`):**
   - No query params → fetches live NOAA GML Mauna Loa CO₂ and Global CH₄.
   - `?lat=&lon=&iso3=` → fetches live Open-Meteo CAMS hourly `carbon_dioxide` (ppm) & `methane` (µg/m³) + live Climate TRACE v6 + World Bank/EDGAR lookup when any country is clicked in the dashboard.
3. **Zero-Credential Fallback:** If offline or upstream times out, the dashboard gracefully retains the last triangulated snapshot without blocking UI rendering.
