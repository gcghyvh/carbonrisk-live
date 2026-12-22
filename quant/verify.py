"""Deterministic Epistemic Verification Gate & RCS Scoring Engine.

Strict separation of duties (ADR-002):
The LLM may only extract candidate numeric values and verbatim evidence_quote spans.
This pure Python module performs ALL DOI checks, substring matching, RCS scoring,
and hard VERIFIED vs. UNVERIFIED_QUALITATIVE triage.
"""

from __future__ import annotations

import math
import re
from typing import Literal, Optional

from pydantic import BaseModel, Field

DOI_REGEX = re.compile(r"^10\.\d{4,9}/[-._;()/:A-Za-z0-9]+$")

METHOD_SCORES: dict[str, float] = {
    "iso_14067": 100.0,
    "pas_2050": 100.0,
    "hybrid_io_lca": 100.0,
    "process_lca_bounded": 75.0,
    "pure_ioa": 50.0,
    "unspecified": 0.0,
    "qualitative": 0.0,
}

STAT_SCORES: dict[str, float] = {
    "ci_95_dist": 100.0,
    "sd_se": 75.0,
    "r2_p_lt_001": 50.0,
    "point_only": 0.0,
}

RCS_THRESHOLD = 60.0


class VerificationCandidate(BaseModel):
    record_id: str
    doi: Optional[str] = None
    publication_type: str = ""
    raw_source_text: str
    evidence_quote: str
    numeric_value_str: str
    numeric_value: float
    method_tier: str = "unspecified"
    stat_tier: str = "point_only"
    sample_size_n: int = Field(default=0, ge=0)
    has_open_data_doi: bool = False
    has_open_code_repo: bool = False
    citation_percentile: float = Field(default=0.0, ge=0.0, le=100.0)
    has_dispersion: bool = False
    has_functional_unit: bool = False
    functional_unit: Optional[str] = None
    ci_lower: Optional[float] = None
    ci_upper: Optional[float] = None


class RCSBreakdown(BaseModel):
    s_method: float
    s_stat: float
    s_sample: float
    s_open: float
    rcs_score: float


class VerificationResult(BaseModel):
    record_id: str
    verification_status: Literal["VERIFIED", "UNVERIFIED_QUALITATIVE"]
    rcs_score: float
    rcs_breakdown: RCSBreakdown
    substring_numeric_ok: bool
    substring_quote_ok: bool
    doi_valid: bool
    is_peer_reviewed_article: bool
    has_dispersion: bool
    has_functional_unit: bool
    failure_reasons: list[str]


def is_valid_doi(doi: Optional[str]) -> bool:
    if not doi:
        return False
    cleaned = doi.strip()
    cleaned = re.sub(r"^https?://(dx\.)?doi\.org/", "", cleaned, flags=re.IGNORECASE)
    return bool(DOI_REGEX.match(cleaned))


def normalize_doi(doi: Optional[str]) -> Optional[str]:
    if not doi:
        return None
    cleaned = doi.strip()
    return re.sub(r"^https?://(dx\.)?doi\.org/", "", cleaned, flags=re.IGNORECASE)


def compute_rcs(
    method_tier: str,
    stat_tier: str,
    sample_size_n: int,
    has_open_data_doi: bool = False,
    has_open_code_repo: bool = False,
    citation_percentile: float = 0.0,
) -> RCSBreakdown:
    """Compute Reproducibility & Confidence Score (0-100).

    RCS = 0.30 * S_method + 0.25 * S_stat + 0.25 * S_sample + 0.20 * S_open
    where S_sample = min(100.0, 20.0 * ln(n + 1)).
    """
    s_method = METHOD_SCORES.get(method_tier.lower().strip(), 0.0)
    s_stat = STAT_SCORES.get(stat_tier.lower().strip(), 0.0)
    s_sample = min(100.0, 20.0 * math.log(max(0, int(sample_size_n)) + 1))
    s_open = (
        (40.0 if has_open_data_doi else 0.0)
        + (30.0 if has_open_code_repo else 0.0)
        + (30.0 if citation_percentile >= 75.0 else 0.0)
    )
    rcs = round(0.30 * s_method + 0.25 * s_stat + 0.25 * s_sample + 0.20 * s_open, 2)
    return RCSBreakdown(
        s_method=round(s_method, 2),
        s_stat=round(s_stat, 2),
        s_sample=round(s_sample, 2),
        s_open=round(s_open, 2),
        rcs_score=rcs,
    )


def verify_numeric_in_quote(numeric_value_str: str, evidence_quote: str) -> bool:
    """Verify exact numeric string appears inside evidence_quote."""
    token = numeric_value_str.strip()
    if not token or not evidence_quote:
        return False
    # Boundary guard so "1.2" does not falsely match "1.25" or "11.2".
    pattern = re.compile(rf"(?<![\d.]){re.escape(token)}(?![\d.])")
    return bool(pattern.search(evidence_quote))


def verify_quote_in_source(evidence_quote: str, raw_source_text: str) -> bool:
    """Verify verbatim evidence_quote is an exact substring of raw_source_text."""
    if not evidence_quote.strip() or not raw_source_text.strip():
        return False
    return evidence_quote in raw_source_text


def verify_candidate(candidate: VerificationCandidate) -> VerificationResult:
    """Run full deterministic verification gate and hard triage on a candidate record."""
    failure_reasons: list[str] = []

    num_ok = verify_numeric_in_quote(candidate.numeric_value_str, candidate.evidence_quote)
    if not num_ok:
        failure_reasons.append(
            f"NUMERIC_NOT_IN_QUOTE: '{candidate.numeric_value_str}' not found verbatim in evidence_quote."
        )

    quote_ok = verify_quote_in_source(candidate.evidence_quote, candidate.raw_source_text)
    if not quote_ok:
        failure_reasons.append(
            "QUOTE_NOT_IN_SOURCE: evidence_quote is not a verbatim substring of raw_source_text (hallucination risk)."
        )

    doi_ok = is_valid_doi(candidate.doi)
    if not doi_ok:
        failure_reasons.append(f"INVALID_OR_MISSING_DOI: '{candidate.doi}' failed DOI validation.")

    is_article = candidate.publication_type.lower().strip() == "article"
    if not is_article:
        failure_reasons.append(
            f"NON_ARTICLE_TYPE: publication_type='{candidate.publication_type}' (must be 'article')."
        )

    breakdown = compute_rcs(
        method_tier=candidate.method_tier,
        stat_tier=candidate.stat_tier,
        sample_size_n=candidate.sample_size_n,
        has_open_data_doi=candidate.has_open_data_doi,
        has_open_code_repo=candidate.has_open_code_repo,
        citation_percentile=candidate.citation_percentile,
    )

    if breakdown.rcs_score < RCS_THRESHOLD:
        failure_reasons.append(
            f"RCS_BELOW_THRESHOLD: RCS={breakdown.rcs_score:.2f} < {RCS_THRESHOLD:.1f}."
        )

    if not candidate.has_dispersion:
        failure_reasons.append(
            "MISSING_DISPERSION: No CI, SD/SE, or statistical dispersion bounds reported."
        )

    if not candidate.has_functional_unit:
        failure_reasons.append(
            "MISSING_FUNCTIONAL_UNIT: No explicit functional unit (e.g., tCO2e/t product) specified."
        )

    passed = (
        num_ok
        and quote_ok
        and doi_ok
        and is_article
        and breakdown.rcs_score >= RCS_THRESHOLD
        and candidate.has_dispersion
        and candidate.has_functional_unit
    )

    status: Literal["VERIFIED", "UNVERIFIED_QUALITATIVE"] = (
        "VERIFIED" if passed else "UNVERIFIED_QUALITATIVE"
    )

    return VerificationResult(
        record_id=candidate.record_id,
        verification_status=status,
        rcs_score=breakdown.rcs_score,
        rcs_breakdown=breakdown,
        substring_numeric_ok=num_ok,
        substring_quote_ok=quote_ok,
        doi_valid=doi_ok,
        is_peer_reviewed_article=is_article,
        has_dispersion=candidate.has_dispersion,
        has_functional_unit=candidate.has_functional_unit,
        failure_reasons=failure_reasons,
    )
