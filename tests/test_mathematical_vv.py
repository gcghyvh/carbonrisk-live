"""Gate 2: Mathematical V&V, Dual-Basis GWP, Valuation & Kupiec Backtest Suite."""

from __future__ import annotations

import numpy as np
import pytest

from quant.gwp import GWPBasisEngine, RawGasMasses
from quant.valuation import EUCBAMValuation, EUETSValuation, SCCValuation, compute_npv
from quant.var_engine import DEFAULT_SEED, CarbonVaREngine, kupiec_pof_test


def test_dual_basis_gwp_pure_gases_and_delta_pct() -> None:
    engine = GWPBasisEngine()

    # Pure fossil methane: 29.8 -> 28.1 (-5.7047%)
    ch4 = engine.evaluate(RawGasMasses(mass_ch4_fossil_t=100.0))
    assert ch4.statutory_tco2e == pytest.approx(2980.0)
    assert ch4.errata_tco2e == pytest.approx(2810.0)
    assert ch4.gwp_basis_delta_pct == pytest.approx(((28.1 - 29.8) / 29.8) * 100.0, abs=1e-3)

    # Pure biogenic methane: unchanged (27.0 -> 27.0)
    bio = engine.evaluate(RawGasMasses(mass_ch4_biogenic_t=100.0))
    assert bio.statutory_tco2e == pytest.approx(2700.0)
    assert bio.errata_tco2e == pytest.approx(2700.0)
    assert bio.gwp_basis_delta_pct == pytest.approx(0.0)

    # Pure N2O: 273.0 -> 267.0 (-2.1978%)
    n2o = engine.evaluate(RawGasMasses(mass_n2o_t=10.0))
    assert n2o.statutory_tco2e == pytest.approx(2730.0)
    assert n2o.errata_tco2e == pytest.approx(2670.0)
    assert n2o.gwp_basis_delta_pct == pytest.approx(((267.0 - 273.0) / 273.0) * 100.0, abs=1e-3)

    # Pure NF3: 17400 -> 16800 (-3.4483%)
    nf3 = engine.evaluate(RawGasMasses(mass_nf3_t=1.0))
    assert nf3.statutory_tco2e == pytest.approx(17400.0)
    assert nf3.errata_tco2e == pytest.approx(16800.0)
    assert nf3.gwp_basis_delta_pct == pytest.approx(((16800.0 - 17400.0) / 17400.0) * 100.0, abs=1e-3)

    # Pure SF6: unchanged (24300 -> 24300)
    sf6 = engine.evaluate(RawGasMasses(mass_sf6_t=1.0))
    assert sf6.statutory_tco2e == pytest.approx(24300.0)
    assert sf6.errata_tco2e == pytest.approx(24300.0)
    assert sf6.gwp_basis_delta_pct == pytest.approx(0.0)


def test_cbam_formula_and_cement_default_penalty_markup() -> None:
    cbam = EUCBAMValuation()
    # 2026 default grey clinker: mu_penal = 0.10, f_free = 0.975, BM = 0.666, P = 82.32
    r2026 = cbam.calculate(
        see_tco2e_per_t=0.80,
        import_mass_t=100_000,
        product_key="grey_clinker",
        year=2026,
        is_default_value=True,
        third_country_credit_eur=100_000.0,
    )
    expected_2026 = max(0.0, (0.80 * 1.10 - 0.666 * 0.975) * 100_000 * 82.32 - 100_000.0)
    assert r2026.mu_penal == pytest.approx(0.10)
    assert r2026.f_free == pytest.approx(0.975)
    assert r2026.liability_eur == pytest.approx(expected_2026, abs=0.05)

    # 2027 escalation: mu_penal = 0.20, f_free = 0.950
    r2027 = cbam.calculate(
        see_tco2e_per_t=0.80,
        import_mass_t=100_000,
        product_key="grey_clinker",
        year=2027,
        is_default_value=True,
    )
    assert r2027.mu_penal == pytest.approx(0.20)
    assert r2027.f_free == pytest.approx(0.950)
    assert r2027.liability_eur > r2026.liability_eur


def test_ets_scc_and_npv_exact_formulas() -> None:
    ets = EUETSValuation()
    res = ets.calculate(actual_emissions_tco2e=1_500_000, activity_t=1_000_000, product_key="hot_metal")
    expected_ets = (1_500_000 - 1_000_000 * 1.248) * 80.86
    assert res.liability_eur == pytest.approx(expected_ets, abs=0.05)

    scc = SCCValuation()
    s185 = scc.calculate(1000.0, "central_2pct")
    s80 = scc.calculate(1000.0, "give_3pct")
    s51 = scc.calculate(1000.0, "legacy_3pct")
    assert s185.liability_usd == pytest.approx(185_000.0)
    assert s80.liability_usd == pytest.approx(80_000.0)
    assert s51.liability_usd == pytest.approx(51_000.0)
    assert s185.caveat_annotation_ref == "urn:carbonrisk:anno:2022:rff-give-omitted-damages"

    npv = compute_npv(annual_emissions_tco2e=1000.0, p0=100.0, escalation_rate_g=0.05, discount_rate_r=0.05, horizon_years=3)
    # When g == r, each discounted year equals E * P0
    assert npv == pytest.approx(300_000.0, abs=0.01)


def test_monte_carlo_var_reproducibility_and_tail_ordering() -> None:
    engine = CarbonVaREngine(seed=DEFAULT_SEED, iterations=10_000)
    r1 = engine.simulate(activity_t=1_000_000, mu_e=1.2, ci_lower=1.0, ci_upper=1.4, p0=80.86)
    r2 = engine.simulate(activity_t=1_000_000, mu_e=1.2, ci_lower=1.0, ci_upper=1.4, p0=80.86)

    assert r1.seed == 20261221
    assert r1.iterations == 10_000
    assert r1.var_95 == r2.var_95
    assert r1.cvar_95 == r2.cvar_95
    assert r1.p50 < r1.var_95 <= r1.cvar_95
    assert r1.var_95 < r1.var_99
    assert sum(b.count for b in r1.histogram) == 10_000


def test_kupiec_pof_backtest_accepts_calibrated_and_rejects_miscalibrated() -> None:
    # 13 exceedances in 250 trading days (~5.2%, coverage 94.8%) -> calibrated
    ok = kupiec_pof_test(exceedances=13, n_obs=250, confidence_level=0.95)
    assert 93.0 <= ok.coverage_pct <= 97.0
    assert ok.p_value > 0.05
    assert ok.passed_alpha_005 is True

    # 35 exceedances in 250 trading days (14% tail) -> severely miscalibrated
    bad = kupiec_pof_test(exceedances=35, n_obs=250, confidence_level=0.95)
    assert bad.lr_pof > 3.841
    assert bad.p_value < 0.05
    assert bad.passed_alpha_005 is False
    assert np.isfinite(bad.lr_pof)


def test_correlated_portfolio_var_reproducibility_and_spread_scaling() -> None:
    engine = CarbonVaREngine(seed=DEFAULT_SEED, iterations=5_000)
    low = engine.simulate_correlated_portfolio(
        emissions_mt=[1000.0, 500.0, 300.0],
        rel_spread_pcts=[5.0, 6.0, 5.0],
        p0_usd=85.0,
        default_rho=0.35,
    )
    high = engine.simulate_correlated_portfolio(
        emissions_mt=[1000.0, 500.0, 300.0],
        rel_spread_pcts=[40.0, 35.0, 45.0],
        p0_usd=85.0,
        default_rho=0.35,
    )
    assert high.var_95 > low.var_95
    assert high.std_cost > low.std_cost
    assert low.p50 < low.var_95 <= low.cvar_95
