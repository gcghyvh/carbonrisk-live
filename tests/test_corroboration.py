"""Unit tests for the multi-source authentication & corroboration engine."""

from __future__ import annotations

import pytest

from quant.corroborate import SourceEstimate, corroborate_co2_estimates


def _est(src: str, val: float) -> SourceEstimate:
    return SourceEstimate(
        source_id=src,
        source_name=src,
        methodology="test",
        value_mt_co2=val,
        year=2024,
        url="https://example.org",
        license="CC BY 4.0",
        fetched_at="2026-12-21T07:00:00Z",
    )


def test_corroboration_confirmed_within_15pct() -> None:
    res = corroborate_co2_estimates([_est("ct", 100.0), _est("wb", 104.0), _est("owid", 108.0)])
    assert res.source_count == 3
    assert res.agreement_status == "CONFIRMED"
    assert res.median_mt_co2 == pytest.approx(104.0)
    assert res.spread_pct is not None and res.spread_pct <= 15.0
    assert res.confidence_score >= 75


def test_corroboration_moderate_variance_between_15_and_30pct() -> None:
    res = corroborate_co2_estimates([_est("ct", 100.0), _est("wb", 122.0)])
    assert res.agreement_status == "MODERATE_VARIANCE"
    assert res.spread_pct is not None and 15.0 < res.spread_pct <= 30.0


def test_corroboration_divergent_over_30pct() -> None:
    res = corroborate_co2_estimates([_est("ct", 100.0), _est("wb", 155.0)])
    assert res.agreement_status == "DIVERGENT"
    assert res.spread_pct is not None and res.spread_pct > 30.0
    assert res.confidence_score < 55


def test_corroboration_single_and_unavailable() -> None:
    one = corroborate_co2_estimates([_est("owid", 42.0)])
    assert one.agreement_status == "SINGLE_SOURCE"
    assert one.source_count == 1
    assert one.confidence_score == 45

    none = corroborate_co2_estimates([])
    assert none.agreement_status == "UNAVAILABLE"
    assert none.median_mt_co2 is None
    assert none.confidence_score == 0


def test_corroboration_enforces_same_year_alignment() -> None:
    ct_2024 = SourceEstimate(
        source_id="ct", source_name="CT", methodology="sat", value_mt_co2=100.0,
        year=2024, url="https://example.org", license="CC BY 4.0", fetched_at="2026-12-21T00:00:00Z",
    )
    wb_2024 = SourceEstimate(
        source_id="wb", source_name="WB", methodology="edgar", value_mt_co2=104.0,
        year=2024, url="https://example.org", license="CC BY 4.0", fetched_at="2026-12-21T00:00:00Z",
    )
    owid_2025 = SourceEstimate(
        source_id="owid", source_name="OWID", methodology="gcp", value_mt_co2=190.0,
        year=2025, url="https://example.org", license="CC BY 4.0", fetched_at="2026-12-21T00:00:00Z",
    )
    res = corroborate_co2_estimates([ct_2024, wb_2024, owid_2025], target_year=2024)
    assert res.year_aligned is True
    assert res.aligned_year == 2024
    assert res.source_count == 2
    assert res.agreement_status == "CONFIRMED"
    assert res.spread_pct is not None and res.spread_pct < 5.0
