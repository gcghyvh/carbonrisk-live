"""Gate 3: Regulatory Benchmark Separation & W3C Web Annotation Audit Suite."""

from __future__ import annotations

import json
from pathlib import Path

import jsonschema
import pytest

from quant.valuation import EUCBAMValuation, EUETSValuation, compute_benchmark_divergence

ROOT = Path(__file__).resolve().parent.parent
CONTRACTS = ROOT / "contracts"


def test_eu_ets_and_cbam_benchmarks_strictly_separated() -> None:
    ets = EUETSValuation()
    cbam = EUCBAMValuation()

    assert ets.contract["regime"] == "EU_ETS_DOMESTIC"
    assert cbam.contract["regime"] == "EU_CBAM_BORDER"
    assert ets.benchmarks["grey_clinker"] == pytest.approx(0.656)
    assert cbam.benchmarks["grey_clinker"] == pytest.approx(0.666)
    assert ets.benchmarks["grey_clinker"] != cbam.benchmarks["grey_clinker"]

    assert ets.benchmarks["hydrogen"] == pytest.approx(7.980)
    assert cbam.benchmarks["hydrogen"] == pytest.approx(5.089)
    assert ets.benchmarks["hydrogen"] != cbam.benchmarks["hydrogen"]

    assert ets.benchmarks["hot_metal"] == pytest.approx(1.248)
    assert ets.benchmarks["aluminium"] == pytest.approx(1.423)
    assert cbam.benchmarks["steel_cn7208_bf_bof"] == pytest.approx(1.370)
    assert cbam.benchmarks["steel_cn7208_dri_eaf"] == pytest.approx(0.481)
    assert cbam.benchmarks["steel_cn7208_scrap_eaf"] == pytest.approx(0.072)

    # Hypothesis H2 check: Hydrogen divergence exceeds 50%
    h2_div = compute_benchmark_divergence(ets.benchmarks["hydrogen"], cbam.benchmarks["hydrogen"])
    assert h2_div["relative_divergence_pct"] == pytest.approx(56.81, abs=0.05)
    assert h2_div["exceeds_5pct_materiality"] is True

    # Verify cross-loading refusal
    with pytest.raises(ValueError):
        EUETSValuation(CONTRACTS / "benchmarks_cbam_2026.json")
    with pytest.raises(ValueError):
        EUCBAMValuation(CONTRACTS / "benchmarks_eu_ets_2026.json")


def test_cbam_phase_in_and_anchor_prices() -> None:
    ets = EUETSValuation()
    cbam = EUCBAMValuation()

    assert ets.anchor_price_eur == pytest.approx(80.86)
    assert cbam.anchor_price_eur == pytest.approx(82.32)
    assert cbam.get_f_free(2026) == pytest.approx(0.975)
    assert cbam.get_f_free(2027) == pytest.approx(0.950)
    assert cbam.get_f_free(2034) == pytest.approx(0.0)


def test_w3c_web_annotations_jsonld_valid() -> None:
    data = json.loads((CONTRACTS / "annotations_seed.jsonld").read_text(encoding="utf-8"))
    assert data["@context"] == "http://www.w3.org/ns/anno.jsonld"
    assert data["type"] == "AnnotationCollection"
    items = data["items"]
    assert len(items) >= 6

    allowed_motivations = {"legal-compliance", "scientific-errata", "provenance-audit"}
    ids = set()
    for anno in items:
        assert anno["@context"] == "http://www.w3.org/ns/anno.jsonld"
        assert anno["type"] == "Annotation"
        assert anno["motivation"] in allowed_motivations
        assert "body" in anno and "value" in anno["body"] and "source" in anno["body"]
        assert "target" in anno and "source" in anno["target"]
        ids.add(anno["id"])

    required_ids = {
        "urn:carbonrisk:anno:2026:eu-ets-ir-2026-1412",
        "urn:carbonrisk:anno:2026:cbam-ir-2025-2620",
        "urn:carbonrisk:anno:2026:cbam-ir-2026-1740-cement-penalty",
        "urn:carbonrisk:anno:2026:cbam-ir-2026-2498-third-country-credit",
        "urn:carbonrisk:anno:2025:ipcc-ar6-errata-table-7-15",
        "urn:carbonrisk:anno:2022:rff-give-omitted-damages",
    }
    assert required_ids.issubset(ids)


def test_canonical_schema_validates_seeded_facilities_and_ledger() -> None:
    schema = json.loads((CONTRACTS / "schema.json").read_text(encoding="utf-8"))
    data_dir = ROOT / "web" / "public" / "data"
    if not (data_dir / "facilities.json").exists():
        pytest.skip("Seed files not generated yet; run pipeline/seed_local_data.py first.")

    facilities = json.loads((data_dir / "facilities.json").read_text(encoding="utf-8"))
    ledger = json.loads((data_dir / "research_ledger.json").read_text(encoding="utf-8"))

    for rec in facilities + ledger:
        jsonschema.validate(instance=rec, schema=schema)
