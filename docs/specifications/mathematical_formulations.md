# Mathematical Formulations & Verification Reference

## 1. Reproducibility & Confidence Score (RCS, 0–100)
$$\text{RCS} = 0.30 \cdot S_{\text{method}} + 0.25 \cdot S_{\text{stat}} + 0.25 \cdot S_{\text{sample}} + 0.20 \cdot S_{\text{open}}$$
- `S_method`: `100` (ISO 14067 / PAS 2050 / Hybrid IO-LCA), `75` (process LCA with boundary), `50` (pure IOA), `0` (unspecified/qualitative)
- `S_stat`: `100` (95% CI with distribution), `75` (SD/SE), `50` (R² with p < 0.01), `0` (point estimate only)
- `S_sample`: `min(100.0, 20.0 * ln(n + 1))`
- `S_open`: `40` (open data DOI) + `30` (open code repo) + `30` (age-normalized citation percentile ≥ 75th)
- **Triage:** `VERIFIED` iff `RCS >= 60` AND `has_dispersion == True` AND `has_functional_unit == True`; else `UNVERIFIED_QUALITATIVE`.

## 2. Dual-Basis GWP-100 Engine
- **Statutory (GHG Protocol v2.0 / 2021 AR6):**
  `CO2e_stat = 1.0*CO2 + 29.8*CH4_fossil + 27.0*CH4_bio + 273.0*N2O + 17400*NF3 + 24300*SF6`
- **Science (IPCC AR6 WGI Oct 7, 2025 Errata Table 7.15):**
  `CO2e_errata = 1.0*CO2 + 28.1*CH4_fossil + 27.0*CH4_bio + 267.0*N2O + 16800*NF3 + 24300*SF6`
- **Delta:** `gwp_basis_delta_pct = ((CO2e_errata - CO2e_stat) / CO2e_stat) * 100`

## 3. Multi-Regime Financial Valuation
- **EU ETS Domestic (IR 2026/1412):** `Liability_ETS = max(0, E_actual - BM_ETS * activity) * P_EUA` (anchor `€80.86/tCO₂e`)
- **EU CBAM Border (Reg 2023/956, IR 2025/2620, IR 2026/1740, IR 2026/2498):**
  `Liability_CBAM = max(0, (SEE * (1 + mu_penal) - BM_CBAM * f_free(t)) * M_import * P_CBAM - Credit_third_country)` (anchor `€82.32/tCO₂e`)
- **RFF GIVE SCC:** `Liability_SCC = E_tco2e * SCC_rate` (`$185`, `$80`, `$51/tCO₂`)
- **Multi-Year NPV:** `NPV = sum((E_t * P_0 * (1 + g)^t) / (1 + r)^t for t in 1..T)`

## 4. Vectorized Joint Monte Carlo Carbon VaR (`N=10,000`, `seed=20261221`)
- Physical emission factor: `EF_k ~ TruncatedNormal(mu_E, sigma_E, a=0, b=inf)`, `sigma_E = (ci_upper - ci_lower) / 3.92`
- Forward carbon price (GBM): `P_k(T) = P_0 * exp((mu_P - 0.5 * sigma_P^2) * T + sigma_P * sqrt(T) * Z_k)`
- VaR/CVaR: `VaR_95`, `VaR_99`, `CVaR_95 = E[L | L >= VaR_95]`
- Backtesting: Kupiec POF likelihood ratio test (`df=1`, `alpha=0.05`, critical value `3.841`).
