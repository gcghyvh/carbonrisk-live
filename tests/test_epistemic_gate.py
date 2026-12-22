"""Gate 1: Epistemic Verification Gate & RCS Scoring Test Suite."""

from __future__ import annotations

import math

import pytest

from pipeline.gemini_extractor import extract_offline_regex
from quant.verify import (
    RCS_THRESHOLD,
    VerificationCandidate,
    compute_rcs,
    is_valid_doi,
    verify_candidate,
)


def _make_gold_standard_corpus() -> list[tuple[VerificationCandidate, str]]:
    """50-paper annotated gold-standard corpus (25 expected VERIFIED, 25 expected UNVERIFIED)."""
    corpus: list[tuple[VerificationCandidate, str]] = []
    # 25 verified peer-reviewed LCAs
    for i in range(25):
        val = f"{0.80 + i * 0.05:.2f}"
        raw = f"Across n = {20 + i * 2} plants, cradle-to-gate emissions were {val} tCO2e/t product (95% CI: 0.70 to 2.10)."
        quote = f"emissions were {val} tCO2e/t product (95% CI: 0.70 to 2.10)."
        corpus.append(
            (
                VerificationCandidate(
                    record_id=f"gold-v-{i:02d}",
                    doi=f"10.1016/j.jclepro.2026.{140000 + i}",
                    publication_type="article",
                    raw_source_text=raw,
                    evidence_quote=quote,
                    numeric_value_str=val,
                    numeric_value=float(val),
                    method_tier="iso_14067" if i % 2 == 0 else "process_lca_bounded",
                    stat_tier="ci_95_dist" if i % 3 != 0 else "sd_se",
                    sample_size_n=20 + i * 2,
                    has_open_data_doi=True,
                    has_open_code_repo=(i % 2 == 0),
                    citation_percentile=80.0,
                    has_dispersion=True,
                    has_functional_unit=True,
                    functional_unit="tCO2e/t product",
                ),
                "VERIFIED",
            )
        )

    # 25 unverified / quarantined cases across all failure modes
    for i in range(25):
        if i < 6:
            # Hallucinated numeric string not in evidence_quote
            raw = "Steel production decarbonization depends on electricity grid intensity."
            quote = "Steel production intensity is 1.55 tCO2e/t."
            num_str = "1.55"
            pub_type = "article"
            doi = f"10.1016/j.energy.2026.{200000 + i}"
            has_disp, has_fu = True, True
            method, stat, n = "iso_14067", "ci_95_dist", 40
        elif i < 12:
            # Numeric mismatch inside quote
            raw = "Measured value was 1.88 tCO2e/t across audited smelters (SD ± 0.12)."
            quote = "Measured value was 1.88 tCO2e/t across audited smelters (SD ± 0.12)."
            num_str = "1.20"
            pub_type = "article"
            doi = f"10.1021/acs.est.2026.{300000 + i}"
            has_disp, has_fu = True, True
            method, stat, n = "iso_14067", "sd_se", 30
        elif i < 18:
            # Missing statistical dispersion
            raw = "One facility reported 0.72 tCO2e/t clinker in 2026."
            quote = "reported 0.72 tCO2e/t clinker"
            num_str = "0.72"
            pub_type = "article"
            doi = f"10.1080/14693062.2026.{400000 + i}"
            has_disp, has_fu = False, True
            method, stat, n = "process_lca_bounded", "point_only", 1
        elif i < 22:
            # Missing functional unit / preprint
            raw = "Regional output totaled 3.4 Mt CO2e with ±12% uncertainty."
            quote = "totaled 3.4 Mt CO2e with ±12% uncertainty."
            num_str = "3.4"
            pub_type = "preprint"
            doi = f"10.31223/preprint-{i}"
            has_disp, has_fu = True, False
            method, stat, n = "pure_ioa", "sd_se", 4
        else:
            # Invalid/missing DOI & qualitative report
            raw = "We expect emissions near 0.15 tCO2e/t in the long run."
            quote = "near 0.15 tCO2e/t"
            num_str = "0.15"
            pub_type = "report"
            doi = None
            has_disp, has_fu = False, True
            method, stat, n = "qualitative", "point_only", 1

        corpus.append(
            (
                VerificationCandidate(
                    record_id=f"gold-u-{i:02d}",
                    doi=doi,
                    publication_type=pub_type,
                    raw_source_text=raw,
                    evidence_quote=quote,
                    numeric_value_str=num_str,
                    numeric_value=float(num_str),
                    method_tier=method,
                    stat_tier=stat,
                    sample_size_n=n,
                    has_open_data_doi=False,
                    has_open_code_repo=False,
                    citation_percentile=40.0,
                    has_dispersion=has_disp,
                    has_functional_unit=has_fu,
                ),
                "UNVERIFIED_QUALITATIVE",
            )
        )
    return corpus


def test_rcs_formula_exactness() -> None:
    bd = compute_rcs(
        method_tier="iso_14067",
        stat_tier="ci_95_dist",
        sample_size_n=48,
        has_open_data_doi=True,
        has_open_code_repo=True,
        citation_percentile=80.0,
    )
    expected_sample = min(100.0, 20.0 * math.log(49))
    expected_rcs = round(0.30 * 100.0 + 0.25 * 100.0 + 0.25 * expected_sample + 0.20 * 100.0, 2)
    assert bd.s_method == 100.0
    assert bd.s_stat == 100.0
    assert bd.s_open == 100.0
    assert bd.rcs_score == pytest.approx(expected_rcs, abs=0.01)


def test_numeric_boundary_prevents_partial_substring_spoof() -> None:
    cand = VerificationCandidate(
        record_id="spoof-1",
        doi="10.1016/j.jclepro.2026.999999",
        publication_type="article",
        raw_source_text="Intensity was 1.25 tCO2e/t (95% CI: 1.10 to 1.40).",
        evidence_quote="Intensity was 1.25 tCO2e/t",
        numeric_value_str="1.2",
        numeric_value=1.2,
        method_tier="iso_14067",
        stat_tier="ci_95_dist",
        sample_size_n=100,
        has_open_data_doi=True,
        has_open_code_repo=True,
        citation_percentile=90.0,
        has_dispersion=True,
        has_functional_unit=True,
    )
    res = verify_candidate(cand)
    assert res.verification_status == "UNVERIFIED_QUALITATIVE"
    assert not res.substring_numeric_ok


def test_gold_standard_50_papers_precision_ge_95pct() -> None:
    corpus = _make_gold_standard_corpus()
    assert len(corpus) == 50
    tp = fp = fn = tn = 0
    for cand, expected in corpus:
        res = verify_candidate(cand)
        pred = res.verification_status
        if expected == "VERIFIED" and pred == "VERIFIED":
            tp += 1
        elif expected == "UNVERIFIED_QUALITATIVE" and pred == "VERIFIED":
            fp += 1
        elif expected == "VERIFIED" and pred == "UNVERIFIED_QUALITATIVE":
            fn += 1
        else:
            tn += 1

    precision = tp / (tp + fp)
    assert fp == 0, "Zero hallucinated or unverified papers may pass the gate."
    assert precision >= 0.95
    assert tp == 25 and tn == 25


def test_doi_validator_and_rcs_threshold_constant() -> None:
    assert RCS_THRESHOLD == 60.0
    assert is_valid_doi("10.1038/s41560-026-01944-x")
    assert is_valid_doi("https://doi.org/10.1016/j.jclepro.2026.142101")
    assert not is_valid_doi("not-a-doi")
    assert not is_valid_doi(None)


def test_offline_regex_extractor_returns_verbatim_substring() -> None:
    raw = "Across n = 35 plants, cement emissions were 0.82 tCO2e/t (95% CI: 0.74 to 0.90)."
    ext = extract_offline_regex(raw)
    assert ext["numeric_value_str"] == "0.82"
    assert ext["sample_size_n"] == 35
    assert ext["has_dispersion"] is True
    assert ext["evidence_quote"] in raw
