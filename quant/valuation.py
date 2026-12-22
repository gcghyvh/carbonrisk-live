"""Strictly Separated Multi-Regime Carbon Valuation Engine (ADR-004).

Three strictly segregated regimes:
1. EUETSValuation  — Domestic Phase 4 (IR (EU) 2026/1412, €80.86/tCO2e EEX anchor)
2. EUCBAMValuation — Border Import Adjustment (Reg 2023/956, 2025/2083, IR 2025/2620,
                     IR 2026/1740, IR 2026/2498, €82.32/tCO2e Q3 2026 reference)
3. SCCValuation    — Empirical Social Cost of Carbon (RFF GIVE: $185 / $80 / $51)

NEVER merge EU ETS and EU CBAM benchmark dictionaries.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Literal, Optional, Sequence

from pydantic import BaseModel

CONTRACTS_DIR = Path(__file__).resolve().parent.parent / "contracts"
DEFAULT_ETS_PATH = CONTRACTS_DIR / "benchmarks_eu_ets_2026.json"
DEFAULT_CBAM_PATH = CONTRACTS_DIR / "benchmarks_cbam_2026.json"

SCCPreset = Literal["central_2pct", "give_3pct", "legacy_3pct"]


class ETSValuationResult(BaseModel):
    regime: Literal["EU_ETS_DOMESTIC"] = "EU_ETS_DOMESTIC"
    product_key: str
    year: int
    actual_emissions_tco2e: float
    activity_t: float
    benchmark_tco2e_per_t: float
    free_allocation_tco2e: float
    taxable_emissions_tco2e: float
    price_eur_per_tco2e: float
    liability_eur: float
    annotation_refs: list[str]


class CBAMValuationResult(BaseModel):
    regime: Literal["EU_CBAM_BORDER"] = "EU_CBAM_BORDER"
    product_key: str
    year: int
    import_mass_t: float
    see_tco2e_per_t: float
    is_default_value: bool
    mu_penal: float
    benchmark_cbam_tco2e_per_t: float
    f_free: float
    effective_embedded_per_t: float
    free_deduction_per_t: float
    gross_liability_eur: float
    third_country_credit_eur: float
    liability_eur: float
    price_eur_per_tco2e: float
    annotation_refs: list[str]


class SCCValuationResult(BaseModel):
    regime: Literal["SCC_RFF_GIVE"] = "SCC_RFF_GIVE"
    preset: SCCPreset
    discount_rate: float
    emissions_tco2e: float
    price_usd_per_tco2: float
    liability_usd: float
    caveat_annotation_ref: str
    annotation_refs: list[str]


class EUETSValuation:
    """Domestic EU ETS Phase 4 benchmark valuation engine (IR (EU) 2026/1412)."""

    def __init__(self, contract_path: Path | str | None = None) -> None:
        path = Path(contract_path) if contract_path else DEFAULT_ETS_PATH
        with path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if data.get("regime") != "EU_ETS_DOMESTIC":
            raise ValueError("Refusing to load non-EU-ETS contract into EUETSValuation.")
        self.contract = data
        self.benchmarks: dict[str, float] = dict(data["benchmarks_tco2e_per_t"])
        self.anchor_price_eur: float = float(data["anchor_price"]["value"])
        self.cscf_by_year: dict[str, float] = dict(data["cross_sectoral_correction_factor"])
        self.annotation_ref: str = data["annotation_ref"]

    def get_benchmark(self, product_key: str) -> float:
        if product_key not in self.benchmarks:
            raise KeyError(
                f"Product '{product_key}' not in EU ETS domestic benchmark table "
                f"(available: {sorted(self.benchmarks.keys())})."
            )
        return self.benchmarks[product_key]

    def calculate(
        self,
        actual_emissions_tco2e: float,
        activity_t: float,
        product_key: str,
        year: int = 2026,
        price_eur: Optional[float] = None,
    ) -> ETSValuationResult:
        bm = self.get_benchmark(product_key)
        cscf = self.cscf_by_year.get(str(year), 1.0)
        p_eua = self.anchor_price_eur if price_eur is None else float(price_eur)

        free_alloc = activity_t * bm * cscf
        taxable = max(0.0, actual_emissions_tco2e - free_alloc)
        liability = taxable * p_eua

        return ETSValuationResult(
            product_key=product_key,
            year=year,
            actual_emissions_tco2e=round(actual_emissions_tco2e, 4),
            activity_t=round(activity_t, 4),
            benchmark_tco2e_per_t=bm,
            free_allocation_tco2e=round(free_alloc, 4),
            taxable_emissions_tco2e=round(taxable, 4),
            price_eur_per_tco2e=p_eua,
            liability_eur=round(liability, 2),
            annotation_refs=[self.annotation_ref],
        )


class EUCBAMValuation:
    """EU CBAM definitive regime border valuation engine (2026-2034)."""

    def __init__(self, contract_path: Path | str | None = None) -> None:
        path = Path(contract_path) if contract_path else DEFAULT_CBAM_PATH
        with path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if data.get("regime") != "EU_CBAM_BORDER":
            raise ValueError("Refusing to load non-EU-CBAM contract into EUCBAMValuation.")
        self.contract = data
        self.benchmarks: dict[str, float] = dict(data["benchmarks_tco2e_per_t"])
        self.anchor_price_eur: float = float(data["anchor_price"]["value"])
        self.f_free_schedule: dict[str, float] = dict(data["free_allocation_phase_in_factor"])
        self.cement_penalty_schedule: dict[str, float] = dict(data["cement_default_penalty_markup"])
        self.annotation_refs: list[str] = list(data["annotation_refs"])

    def get_benchmark(self, product_key: str) -> float:
        if product_key not in self.benchmarks:
            raise KeyError(
                f"Product '{product_key}' not in EU CBAM benchmark table "
                f"(available: {sorted(self.benchmarks.keys())})."
            )
        return self.benchmarks[product_key]

    def get_f_free(self, year: int) -> float:
        if year >= 2034:
            return 0.0
        return float(self.f_free_schedule.get(str(year), 0.975))

    def get_mu_penal(self, product_key: str, year: int, is_default_value: bool) -> float:
        if not is_default_value:
            return 0.0
        if product_key == "grey_clinker":
            return float(self.cement_penalty_schedule.get(str(year), 0.20))
        return 0.0

    def calculate(
        self,
        see_tco2e_per_t: float,
        import_mass_t: float,
        product_key: str,
        year: int = 2026,
        is_default_value: bool = False,
        third_country_credit_eur: float = 0.0,
        price_eur: Optional[float] = None,
    ) -> CBAMValuationResult:
        """Compute statutory CBAM border liability:

        Liability_CBAM = max(0, (SEE * (1 + mu_penal) - BM_CBAM * f_free) * M_import * P_CBAM - Credit_third_country)
        """
        bm_cbam = self.get_benchmark(product_key)
        f_free = self.get_f_free(year)
        mu_penal = self.get_mu_penal(product_key, year, is_default_value)
        p_cbam = self.anchor_price_eur if price_eur is None else float(price_eur)

        effective_embedded = see_tco2e_per_t * (1.0 + mu_penal)
        free_deduction = bm_cbam * f_free
        gross = (effective_embedded - free_deduction) * import_mass_t * p_cbam
        liability = max(0.0, gross - max(0.0, third_country_credit_eur))

        return CBAMValuationResult(
            product_key=product_key,
            year=year,
            import_mass_t=round(import_mass_t, 4),
            see_tco2e_per_t=round(see_tco2e_per_t, 6),
            is_default_value=is_default_value,
            mu_penal=mu_penal,
            benchmark_cbam_tco2e_per_t=bm_cbam,
            f_free=f_free,
            effective_embedded_per_t=round(effective_embedded, 6),
            free_deduction_per_t=round(free_deduction, 6),
            gross_liability_eur=round(gross, 2),
            third_country_credit_eur=round(third_country_credit_eur, 2),
            liability_eur=round(liability, 2),
            price_eur_per_tco2e=p_cbam,
            annotation_refs=self.annotation_refs,
        )


class SCCValuation:
    """Empirical Social Cost of Carbon valuation (RFF GIVE model, Rennert et al., 2022)."""

    def __init__(self, contract_path: Path | str | None = None) -> None:
        path = Path(contract_path) if contract_path else DEFAULT_CBAM_PATH
        with path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        scc_cfg = data["scc_rff_give_reference"]
        self.presets: dict[str, dict] = scc_cfg["presets"]
        self.caveat_annotation_ref: str = scc_cfg["caveat_annotation_ref"]

    def calculate(self, emissions_tco2e: float, preset: SCCPreset = "central_2pct") -> SCCValuationResult:
        if preset not in self.presets:
            raise KeyError(f"Unknown SCC preset '{preset}'. Choose from {sorted(self.presets.keys())}.")
        cfg = self.presets[preset]
        rate = float(cfg["value"])
        discount = float(cfg["discount_rate"])
        return SCCValuationResult(
            preset=preset,
            discount_rate=discount,
            emissions_tco2e=round(emissions_tco2e, 4),
            price_usd_per_tco2=rate,
            liability_usd=round(max(0.0, emissions_tco2e) * rate, 2),
            caveat_annotation_ref=self.caveat_annotation_ref,
            annotation_refs=[self.caveat_annotation_ref],
        )


def compute_npv(
    annual_emissions_tco2e: Sequence[float] | float,
    p0: float,
    escalation_rate_g: float,
    discount_rate_r: float,
    horizon_years: Optional[int] = None,
) -> float:
    """Discounted multi-year carbon liability NPV:

    NPV = sum((E_t * P_0 * (1 + g)^t) / (1 + r)^t for t in 1..T)
    """
    if isinstance(annual_emissions_tco2e, (int, float)):
        if horizon_years is None or horizon_years <= 0:
            raise ValueError("horizon_years must be positive when passing scalar annual_emissions_tco2e.")
        series = [float(annual_emissions_tco2e)] * horizon_years
    else:
        series = [float(e) for e in annual_emissions_tco2e]

    npv = 0.0
    for idx, e_t in enumerate(series, start=1):
        numerator = e_t * p0 * ((1.0 + escalation_rate_g) ** idx)
        denominator = (1.0 + discount_rate_r) ** idx
        npv += numerator / denominator
    return round(npv, 2)


def compute_benchmark_divergence(
    bm_ets: float,
    bm_cbam: float,
) -> dict[str, float | bool]:
    """Compute statutory benchmark conflation variance (Hypothesis H2)."""
    abs_diff = abs(bm_ets - bm_cbam)
    rel_div = abs_diff / bm_cbam if bm_cbam > 0 else 0.0
    return {
        "bm_ets": bm_ets,
        "bm_cbam": bm_cbam,
        "absolute_delta": round(abs_diff, 4),
        "relative_divergence_pct": round(rel_div * 100.0, 2),
        "exceeds_5pct_materiality": rel_div > 0.05,
    }
