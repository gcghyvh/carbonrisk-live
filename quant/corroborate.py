"""Multi-Source Authentication & Triangulation Engine (v2 — Year-Aligned).

Cross-validates independent greenhouse gas emission estimates across distinct
methodologies strictly on the SAME reference year when target_year is provided:
- CONFIRMED:         >= 2 aligned sources and relative spread <= 15%
- MODERATE_VARIANCE: >= 2 aligned sources and 15% < relative spread <= 30%
- DIVERGENT:         >= 2 aligned sources and relative spread > 30%
- SINGLE_SOURCE:     exactly 1 aligned source available
- UNAVAILABLE:       0 sources available
"""

from __future__ import annotations

import statistics
from typing import Literal, Optional

from pydantic import BaseModel

AgreementStatus = Literal[
    "CONFIRMED",
    "MODERATE_VARIANCE",
    "DIVERGENT",
    "SINGLE_SOURCE",
    "UNAVAILABLE",
]


class SourceEstimate(BaseModel):
    source_id: str
    source_name: str
    methodology: str
    value_mt_co2: float
    year: Optional[int] = None
    url: str
    license: str
    fetched_at: str


class TriangulationResult(BaseModel):
    source_count: int
    aligned_year: Optional[int] = None
    year_aligned: bool = True
    agreement_status: AgreementStatus
    median_mt_co2: Optional[float]
    min_mt_co2: Optional[float]
    max_mt_co2: Optional[float]
    spread_pct: Optional[float]
    confidence_score: int
    estimates: list[SourceEstimate]


def corroborate_co2_estimates(
    estimates: list[SourceEstimate],
    target_year: Optional[int] = None,
) -> TriangulationResult:
    """Triangulate CO2 emission estimates from independent open sources.

    When target_year is supplied, filters to estimates matching target_year so
    cross-source spreads never compare different calendar years (apples-to-oranges).
    If fewer than 1 estimate matches target_year, falls back to all valid estimates
    and marks year_aligned=False honestly.
    """
    valid = [e for e in estimates if e.value_mt_co2 is not None and e.value_mt_co2 > 0]
    if not valid:
        return TriangulationResult(
            source_count=0,
            aligned_year=target_year,
            year_aligned=True,
            agreement_status="UNAVAILABLE",
            median_mt_co2=None,
            min_mt_co2=None,
            max_mt_co2=None,
            spread_pct=None,
            confidence_score=0,
            estimates=[],
        )

    year_aligned = True
    aligned_year = target_year
    if target_year is not None:
        matched = [e for e in valid if e.year == target_year]
        if matched:
            working = matched
        else:
            working = valid
            year_aligned = len({e.year for e in valid if e.year is not None}) <= 1
            aligned_year = valid[0].year if year_aligned else None
    else:
        working = valid
        distinct_years = {e.year for e in valid if e.year is not None}
        year_aligned = len(distinct_years) <= 1
        aligned_year = next(iter(distinct_years)) if len(distinct_years) == 1 else None

    n = len(working)
    vals = [e.value_mt_co2 for e in working]
    med = float(statistics.median(vals))
    lo = float(min(vals))
    hi = float(max(vals))

    if n == 1:
        return TriangulationResult(
            source_count=1,
            aligned_year=aligned_year,
            year_aligned=year_aligned,
            agreement_status="SINGLE_SOURCE",
            median_mt_co2=round(med, 3),
            min_mt_co2=round(lo, 3),
            max_mt_co2=round(hi, 3),
            spread_pct=0.0,
            confidence_score=45,
            estimates=working,
        )

    spread_pct = ((hi - lo) / med) * 100.0 if med > 0 else 0.0
    penalty = 0 if year_aligned else 10

    if spread_pct <= 15.0:
        status: AgreementStatus = "CONFIRMED"
        base_conf = 92 if n >= 3 else 84
        conf = max(65, min(98, int(round(base_conf - spread_pct * 0.4 - penalty))))
    elif spread_pct <= 30.0:
        status = "MODERATE_VARIANCE"
        base_conf = 74 if n >= 3 else 66
        conf = max(45, min(78, int(round(base_conf - (spread_pct - 15.0) * 0.5 - penalty))))
    else:
        status = "DIVERGENT"
        conf = max(20, min(52, int(round(55 - (spread_pct - 30.0) * 0.3 - penalty))))

    return TriangulationResult(
        source_count=n,
        aligned_year=aligned_year,
        year_aligned=year_aligned,
        agreement_status=status,
        median_mt_co2=round(med, 3),
        min_mt_co2=round(lo, 3),
        max_mt_co2=round(hi, 3),
        spread_pct=round(spread_pct, 2),
        confidence_score=conf,
        estimates=working,
    )
