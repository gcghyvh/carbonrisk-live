"""Gate 4: Zero-Budget Circuit Breaker, Staleness & Seed Storage Budget Tests."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

import pytest

from pipeline.openalex_client import (
    DAILY_BUDGET_CAP_USD,
    BudgetCircuitBreakerOpen,
    OpenAlexBudgetState,
    OpenAlexClient,
)
from pipeline.price_feed_client import evaluate_staleness, load_reference_prices

ROOT = Path(__file__).resolve().parent.parent


def test_openalex_circuit_breaker_trips_at_20_cents(tmp_path: Path) -> None:
    state_file = tmp_path / "openalex_budget.json"
    state = OpenAlexBudgetState(state_path=state_file, cap_usd=DAILY_BUDGET_CAP_USD)
    assert DAILY_BUDGET_CAP_USD == pytest.approx(0.20)

    state.record_response(0.12, reset_header="2026-12-22T00:00:00Z")
    state.check_budget(0.05)  # still within $0.20

    state.record_response(0.08, reset_header="2026-12-22T00:00:00Z")
    with pytest.raises(BudgetCircuitBreakerOpen):
        state.check_budget(0.0)


def test_openalex_enforces_mandatory_per_page_100(tmp_path: Path) -> None:
    client = OpenAlexClient(api_key="test-free-key", state_path=tmp_path / "budget.json")
    params = client._build_search_params(query="steel emission factor", page=1)
    assert params["per_page"] == 100
    assert params["api_key"] == "test-free-key"


def test_stale_price_badge_triggers_after_72_hours() -> None:
    ref_now = datetime(2026, 12, 21, 7, 0, 0, tzinfo=timezone.utc)

    fresh = evaluate_staleness("2026-12-20T12:00:00Z", reference_now=ref_now)
    assert fresh["stale_price"] is False
    assert fresh["badge"] == "FRESH"

    stale = evaluate_staleness("2026-12-14T11:00:00Z", reference_now=ref_now)
    assert stale["stale_price"] is True
    assert stale["badge"] == "STALE_PRICE"
    assert stale["age_hours"] > 72.0

    prices = load_reference_prices(reference_now=ref_now)
    eua = next(p for p in prices if p["regime"] == "EU_ETS_DOMESTIC")
    assert eua["stale_price"] is True
    assert eua["latency_class"] == "daily_market_price"


def test_local_seed_payload_respects_lightweight_budget() -> None:
    data_dir = ROOT / "web" / "public" / "data"
    if not data_dir.exists():
        pytest.skip("Seed files not generated yet.")
    total_bytes = sum(p.stat().st_size for p in data_dir.iterdir() if p.is_file())
    # Must stay well under 5 MB static payload for fast <2.5s FCP and zero-cost hosting
    assert total_bytes < 5 * 1024 * 1024
