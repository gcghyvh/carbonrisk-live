"""Dual-Basis GWP-100 Dynamic Accounting Engine (ADR-003).

Stores raw physical gas masses separately and computes tCO2e dynamically under:
- Basis 1 (Statutory): GHG Protocol v2.0 / 2021 IPCC AR6 default
- Basis 2 (Science): IPCC AR6 WGI Oct 7, 2025 Errata Table 7.15
Always computes gwp_basis_delta_pct = ((errata - statutory) / statutory) * 100.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

DEFAULT_GWP_CONTRACT_PATH = Path(__file__).resolve().parent.parent / "contracts" / "gwp100_bases.json"

BasisId = Literal["statutory_ghg_protocol_v2", "science_ipcc_ar6_errata_2025"]


class RawGasMasses(BaseModel):
    mass_co2_t: float = Field(default=0.0, ge=0.0)
    mass_ch4_fossil_t: float = Field(default=0.0, ge=0.0)
    mass_ch4_biogenic_t: float = Field(default=0.0, ge=0.0)
    mass_n2o_t: float = Field(default=0.0, ge=0.0)
    mass_nf3_t: float = Field(default=0.0, ge=0.0)
    mass_sf6_t: float = Field(default=0.0, ge=0.0)


class DualBasisGWPResult(BaseModel):
    statutory_tco2e: float
    errata_tco2e: float
    delta_tco2e: float
    gwp_basis_delta_pct: float
    statutory_breakdown_tco2e: dict[str, float]
    errata_breakdown_tco2e: dict[str, float]
    annotation_ref: str


class GWPBasisEngine:
    def __init__(self, contract_path: Path | str | None = None) -> None:
        path = Path(contract_path) if contract_path else DEFAULT_GWP_CONTRACT_PATH
        with path.open("r", encoding="utf-8") as fh:
            self.contract = json.load(fh)
        self.statutory_factors: dict[str, float] = self.contract["bases"][
            "statutory_ghg_protocol_v2"
        ]["factors"]
        self.errata_factors: dict[str, float] = self.contract["bases"][
            "science_ipcc_ar6_errata_2025"
        ]["factors"]
        self.annotation_ref: str = self.contract["annotation_ref"]

    def _compute_single(self, masses: RawGasMasses, factors: dict[str, float]) -> tuple[float, dict[str, float]]:
        breakdown = {
            "co2": masses.mass_co2_t * factors["co2"],
            "ch4_fossil": masses.mass_ch4_fossil_t * factors["ch4_fossil"],
            "ch4_biogenic": masses.mass_ch4_biogenic_t * factors["ch4_biogenic"],
            "n2o": masses.mass_n2o_t * factors["n2o"],
            "nf3": masses.mass_nf3_t * factors["nf3"],
            "sf6": masses.mass_sf6_t * factors["sf6"],
        }
        total = sum(breakdown.values())
        return total, breakdown

    def evaluate(self, masses: RawGasMasses) -> DualBasisGWPResult:
        stat_total, stat_bd = self._compute_single(masses, self.statutory_factors)
        err_total, err_bd = self._compute_single(masses, self.errata_factors)
        delta = err_total - stat_total
        delta_pct = (delta / stat_total * 100.0) if stat_total > 0 else 0.0

        return DualBasisGWPResult(
            statutory_tco2e=round(stat_total, 4),
            errata_tco2e=round(err_total, 4),
            delta_tco2e=round(delta, 4),
            gwp_basis_delta_pct=round(delta_pct, 4),
            statutory_breakdown_tco2e={k: round(v, 4) for k, v in stat_bd.items()},
            errata_breakdown_tco2e={k: round(v, 4) for k, v in err_bd.items()},
            annotation_ref=self.annotation_ref,
        )

    def convert(self, masses: RawGasMasses, basis: BasisId = "statutory_ghg_protocol_v2") -> float:
        factors = self.statutory_factors if basis == "statutory_ghg_protocol_v2" else self.errata_factors
        total, _ = self._compute_single(masses, factors)
        return round(total, 4)
