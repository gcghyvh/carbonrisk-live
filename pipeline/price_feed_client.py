"""100% Free Compliance Carbon Price Feed Client & 72-Hour Staleness Guard.

Approved free public sources only (ADR-001):
- EEX Primary Market Auction Reports (reference EUA €80.86/tCO2e, Dec 14, 2026)
- ICAP Allowance Price Explorer (open access)
- World Bank Carbon Pricing Dashboard (CC BY 4.0)
- GreenCalculus CC BY 4.0 CSV (reference EU Commission Q3 2026 CBAM €82.32/tCO2e)
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

CONTRACTS_DIR = Path(__file__).resolve().parent.parent / "contracts"
STALE_THRESHOLD_HOURS = 72.0


def evaluate_staleness(
    source_release_date: str,
    reference_now: Optional[datetime] = None,
    threshold_hours: float = STALE_THRESHOLD_HOURS,
) -> dict[str, Any]:
    """Compute age in hours and flag STALE_PRICE if exceeding 72 hours (FM-8)."""
    now = reference_now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)

    parsed_str = source_release_date.replace("Z", "+00:00")
    ts = datetime.fromisoformat(parsed_str)
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)

    age_hours = max(0.0, (now - ts).total_seconds() / 3600.0)
    return {
        "age_hours": round(age_hours, 2),
        "stale_price": age_hours > threshold_hours,
        "badge": "STALE_PRICE" if age_hours > threshold_hours else "FRESH",
        "threshold_hours": threshold_hours,
    }


def load_reference_prices(reference_now: Optional[datetime] = None) -> list[dict[str, Any]]:
    """Load strictly separated EU ETS, EU CBAM, and RFF GIVE SCC reference prices."""
    ets = json.loads((CONTRACTS_DIR / "benchmarks_eu_ets_2026.json").read_text(encoding="utf-8"))
    cbam = json.loads((CONTRACTS_DIR / "benchmarks_cbam_2026.json").read_text(encoding="utf-8"))
    now = reference_now or datetime.now(timezone.utc)
    ingested_at = now.isoformat()

    eua_anchor = ets["anchor_price"]
    eua_fresh = evaluate_staleness(eua_anchor["source_release_date"], reference_now=now)

    cbam_anchor = cbam["anchor_price"]
    cbam_fresh = evaluate_staleness(cbam_anchor["source_release_date"], reference_now=now)

    return [
        {
            "id": "price-eex-eua-2026",
            "regime": "EU_ETS_DOMESTIC",
            "instrument": "EUA Primary Auction Clearing",
            "currency": eua_anchor["currency"],
            "price_per_tco2e": eua_anchor["value"],
            "source_name": eua_anchor["source"],
            "license": eua_anchor["license"],
            "source_release_date": eua_anchor["source_release_date"],
            "ingested_at": ingested_at,
            "latency_class": "daily_market_price",
            "stale_price": eua_fresh["stale_price"],
            "age_hours": eua_fresh["age_hours"],
            "annotation_ref": ets["annotation_ref"],
        },
        {
            "id": "price-eu-cbam-q3-2026",
            "regime": "EU_CBAM_BORDER",
            "instrument": "EU CBAM Certificate (Q3 2026 Ref)",
            "currency": cbam_anchor["currency"],
            "price_per_tco2e": cbam_anchor["value"],
            "source_name": cbam_anchor["source"],
            "license": cbam_anchor["license"],
            "source_release_date": cbam_anchor["source_release_date"],
            "ingested_at": ingested_at,
            "latency_class": "daily_market_price",
            "stale_price": cbam_fresh["stale_price"],
            "age_hours": cbam_fresh["age_hours"],
            "annotation_ref": "urn:carbonrisk:anno:2026:cbam-ir-2025-2620",
        },
        {
            "id": "price-rff-give-central",
            "regime": "SCC_RFF_GIVE",
            "instrument": "RFF GIVE Social Cost of Carbon (2.0% Ramsey)",
            "currency": "USD",
            "price_per_tco2e": 185.0,
            "source_name": "Resources for the Future GIVE Model (Rennert et al., 2022)",
            "license": "Open Source / Academic",
            "source_release_date": "2022-09-01T00:00:00Z",
            "ingested_at": ingested_at,
            "latency_class": "daily_market_price",
            "stale_price": False,
            "age_hours": 0.0,
            "note": "Static peer-reviewed IAM social cost parameter; not a traded market tick.",
            "annotation_ref": "urn:carbonrisk:anno:2022:rff-give-omitted-damages",
        },
    ]
