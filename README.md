# CarbonRisk Live

A production-grade, **100% $0-budget, zero-card**, glass-box quantitative platform for verified carbon research ingestion, dual-basis GHG accounting, multi-regime financial carbon valuation, and interactive 3D geospatial risk visualization.

## Key Architectural Guarantees
- **Zero-Cost Open Data Only:** OpenAlex free allowance ($0.20/day Python circuit breaker), Crossref Polite Pool (`mailto=`), Climate TRACE (`v7` + Zenodo V5.12.0 Parquet fallback), Ember Energy (CC BY 4.0), EEX / ICAP / World Bank / GreenCalculus price references, Gemini Free Tier (offline regex fallback), OpenFreeMap/OSM, Supabase Free Tier, GitHub Actions, Vercel Hobby.
- **Strict Separation of Duties:** LLM extracts candidate numbers + verbatim `evidence_quote` only; `/quant` performs all DOI validation, substring checks, RCS scoring, GWP conversions, valuation math, and Monte Carlo simulation.
- **Dual-Basis GWP-100:** Raw gas masses stored separately (`CO2`, `CH4_fossil`, `CH4_bio`, `N2O`, `NF3`, `SF6`); dynamic evaluation under GHG Protocol v2.0 (2024/AR6 2021) vs. IPCC AR6 WGI Oct 7, 2025 Errata Table 7.15.
- **Segregated Regulatory Matrices:** `benchmarks_eu_ets_2026.json` (IR 2026/1412) and `benchmarks_cbam_2026.json` (Reg 2023/956, IR 2025/2620, IR 2026/1740, IR 2026/2498) are strictly separated and asserted in CI.
- **W3C Web Annotation Provenance:** Legal, scientific-errata, and audit pins conform to `@context: "http://www.w3.org/ns/anno.jsonld"`.

## Local Quickstart (Zero Credentials Required)

### 1. Python Pipeline & Verification Suite (Gates 1–4)
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python pipeline/seed_local_data.py
pytest --cov=quant
```

### 2. Next.js 15 Dashboard (`/dashboard`, `/story`, `/methodology`, `/credits`)
```powershell
cd web
npm install
npm run dev
```
Open `http://localhost:3000` (redirects to `/dashboard`).
