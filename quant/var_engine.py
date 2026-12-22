"""Vectorized Joint Monte Carlo Carbon VaR / CVaR Engine & Kupiec POF Backtest.

Executes N = 10,000 NumPy-vectorized iterations with explicit auditable seed (20261221):
- Physical emission factor: EF_k ~ TruncatedNormal(mu_E, sigma_E, a=0, b=inf),
  where sigma_E = (ci_upper - ci_lower) / 3.92
- Forward carbon price (GBM): P_k(T) = P_0 * exp((mu_P - 0.5 * sigma_P^2) * T + sigma_P * sqrt(T) * Z_k)
"""

from __future__ import annotations

import math
from typing import Optional

import numpy as np
from pydantic import BaseModel
from scipy import stats

DEFAULT_SEED = 20261221
DEFAULT_ITERATIONS = 10_000


class HistogramBin(BaseModel):
    bin_start: float
    bin_end: float
    bin_center: float
    count: int
    density: float


class VaRResult(BaseModel):
    seed: int
    iterations: int
    horizon_years: float
    expected_cost: float
    p50: float
    var_95: float
    var_99: float
    cvar_95: float
    std_cost: float
    min_cost: float
    max_cost: float
    histogram: list[HistogramBin]


class KupiecPOFResult(BaseModel):
    observations: int
    exceedances: int
    expected_exceedance_rate: float
    empirical_exceedance_rate: float
    coverage_pct: float
    lr_pof: float
    p_value: float
    passed_alpha_005: bool


class CarbonVaREngine:
    def __init__(self, seed: int = DEFAULT_SEED, iterations: int = DEFAULT_ITERATIONS) -> None:
        self.seed = seed
        self.iterations = iterations

    def simulate(
        self,
        activity_t: float,
        mu_e: float,
        ci_lower: float,
        ci_upper: float,
        p0: float,
        mu_p: float = 0.04,
        sigma_p: float = 0.28,
        horizon_t: float = 1.0,
        bins: int = 40,
        seed_override: Optional[int] = None,
        iterations_override: Optional[int] = None,
    ) -> VaRResult:
        """Run vectorized joint Monte Carlo simulation for a single asset or portfolio."""
        if ci_upper < ci_lower:
            raise ValueError("ci_upper must be >= ci_lower.")
        if mu_e < 0 or activity_t < 0 or p0 < 0:
            raise ValueError("activity_t, mu_e, and p0 must be non-negative.")

        seed = self.seed if seed_override is None else seed_override
        n = self.iterations if iterations_override is None else iterations_override
        rng = np.random.default_rng(seed)

        sigma_e = max((ci_upper - ci_lower) / 3.92, 1e-9)
        a_lower = (0.0 - mu_e) / sigma_e
        ef_draws = stats.truncnorm.rvs(
            a_lower,
            np.inf,
            loc=mu_e,
            scale=sigma_e,
            size=n,
            random_state=rng,
        )

        z = rng.standard_normal(n)
        drift = (mu_p - 0.5 * (sigma_p ** 2)) * horizon_t
        diffusion = sigma_p * math.sqrt(horizon_t) * z
        price_draws = p0 * np.exp(drift + diffusion)

        liabilities = activity_t * ef_draws * price_draws

        expected_cost = float(np.mean(liabilities))
        p50 = float(np.percentile(liabilities, 50))
        var_95 = float(np.percentile(liabilities, 95))
        var_99 = float(np.percentile(liabilities, 99))
        tail_mask = liabilities >= var_95
        cvar_95 = float(np.mean(liabilities[tail_mask])) if np.any(tail_mask) else var_95

        counts, edges = np.histogram(liabilities, bins=bins, density=False)
        densities, _ = np.histogram(liabilities, bins=edges, density=True)
        histogram = [
            HistogramBin(
                bin_start=round(float(edges[i]), 2),
                bin_end=round(float(edges[i + 1]), 2),
                bin_center=round(float(0.5 * (edges[i] + edges[i + 1])), 2),
                count=int(counts[i]),
                density=float(densities[i]),
            )
            for i in range(len(counts))
        ]

        return VaRResult(
            seed=seed,
            iterations=n,
            horizon_years=horizon_t,
            expected_cost=round(expected_cost, 2),
            p50=round(p50, 2),
            var_95=round(var_95, 2),
            var_99=round(var_99, 2),
            cvar_95=round(cvar_95, 2),
            std_cost=round(float(np.std(liabilities, ddof=1)), 2),
            min_cost=round(float(np.min(liabilities)), 2),
            max_cost=round(float(np.max(liabilities)), 2),
            histogram=histogram,
        )

    def simulate_correlated_portfolio(
        self,
        emissions_mt: list[float],
        rel_spread_pcts: list[float],
        p0_usd: float,
        corr_matrix: Optional[np.ndarray] = None,
        default_rho: float = 0.35,
        mu_p: float = 0.03,
        sigma_p: float = 0.24,
        horizon_t: float = 1.0,
        bins: int = 40,
        seed_override: Optional[int] = None,
        iterations_override: Optional[int] = None,
    ) -> VaRResult:
        """Multi-asset correlated Monte Carlo Carbon VaR using Cholesky decomposition.

        Uses each entity's empirical triangulation spread_pct to calibrate its own
        physical inventory sigma_E = max(0.03, (spread_pct / 100.0) / 2.0), instead of
        assuming a single hardcoded global uncertainty bound.
        """
        m = len(emissions_mt)
        if m == 0 or len(rel_spread_pcts) != m:
            raise ValueError("emissions_mt and rel_spread_pcts must be non-empty and same length.")

        seed = self.seed if seed_override is None else seed_override
        n = self.iterations if iterations_override is None else iterations_override
        rng = np.random.default_rng(seed)

        mu_vec = np.asarray(emissions_mt, dtype=np.float64) * 1e6  # Mt -> t
        sig_rel = np.clip(np.asarray(rel_spread_pcts, dtype=np.float64) / 200.0, 0.03, 0.60)
        sig_vec = mu_vec * sig_rel

        if corr_matrix is None:
            corr = np.full((m, m), default_rho, dtype=np.float64)
            np.fill_diagonal(corr, 1.0)
        else:
            corr = np.asarray(corr_matrix, dtype=np.float64)

        chol = np.linalg.cholesky(corr + 1e-8 * np.eye(m))
        z_ind = rng.standard_normal((n, m))
        z_corr = z_ind @ chol.T
        em_draws = np.maximum(0.0, mu_vec + z_corr * sig_vec)
        total_em = np.sum(em_draws, axis=1)

        z_price = rng.standard_normal(n)
        price_draws = p0_usd * np.exp((mu_p - 0.5 * sigma_p ** 2) * horizon_t + sigma_p * math.sqrt(horizon_t) * z_price)
        liabilities = total_em * price_draws

        expected_cost = float(np.mean(liabilities))
        p50 = float(np.percentile(liabilities, 50))
        var_95 = float(np.percentile(liabilities, 95))
        var_99 = float(np.percentile(liabilities, 99))
        tail_mask = liabilities >= var_95
        cvar_95 = float(np.mean(liabilities[tail_mask])) if np.any(tail_mask) else var_95

        counts, edges = np.histogram(liabilities, bins=bins, density=False)
        densities, _ = np.histogram(liabilities, bins=edges, density=True)
        histogram = [
            HistogramBin(
                bin_start=round(float(edges[i]), 2),
                bin_end=round(float(edges[i + 1]), 2),
                bin_center=round(float(0.5 * (edges[i] + edges[i + 1])), 2),
                count=int(counts[i]),
                density=float(densities[i]),
            )
            for i in range(len(counts))
        ]

        return VaRResult(
            seed=seed,
            iterations=n,
            horizon_years=horizon_t,
            expected_cost=round(expected_cost, 2),
            p50=round(p50, 2),
            var_95=round(var_95, 2),
            var_99=round(var_99, 2),
            cvar_95=round(cvar_95, 2),
            std_cost=round(float(np.std(liabilities, ddof=1)), 2),
            min_cost=round(float(np.min(liabilities)), 2),
            max_cost=round(float(np.max(liabilities)), 2),
            histogram=histogram,
        )


def kupiec_pof_test(
    exceedances: int,
    n_obs: int,
    confidence_level: float = 0.95,
) -> KupiecPOFResult:
    """Kupiec Proportion of Failures (POF) likelihood ratio backtest.

    LR_POF = -2 ln[(1-p)^(N-x) p^x] + 2 ln[(1-x/N)^(N-x) (x/N)^x] ~ chi2(df=1)
    Null hypothesis (correctly calibrated VaR) is NOT rejected when p_value > 0.05.
    """
    if n_obs <= 0:
        raise ValueError("n_obs must be positive.")
    if not (0 <= exceedances <= n_obs):
        raise ValueError("exceedances must satisfy 0 <= exceedances <= n_obs.")

    p = 1.0 - confidence_level
    x = exceedances
    p_hat = x / n_obs

    def _safe_log_binom(prob: float, succ: int, total: int) -> float:
        term = 0.0
        if succ > 0:
            term += succ * math.log(max(prob, 1e-15))
        if total - succ > 0:
            term += (total - succ) * math.log(max(1.0 - prob, 1e-15))
        return term

    lr_pof = -2.0 * (_safe_log_binom(p, x, n_obs) - _safe_log_binom(p_hat, x, n_obs))
    lr_pof = max(0.0, lr_pof)
    p_value = float(1.0 - stats.chi2.cdf(lr_pof, df=1))

    return KupiecPOFResult(
        observations=n_obs,
        exceedances=x,
        expected_exceedance_rate=round(p, 6),
        empirical_exceedance_rate=round(p_hat, 6),
        coverage_pct=round((1.0 - p_hat) * 100.0, 2),
        lr_pof=round(lr_pof, 4),
        p_value=round(p_value, 4),
        passed_alpha_005=bool(p_value > 0.05),
    )
