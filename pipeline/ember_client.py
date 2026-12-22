"""Ember Energy API client (free key / CC BY 4.0 CSV fallback).

Retrieves monthly regional electricity carbon intensities (gCO2e/kWh).
Strictly labeled latency_class='monthly_inventory'.
"""

from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

EMBER_API_URL = "https://api.ember-energy.org/v1/electricity-generation/monthly"

# Cited CC BY 4.0 fallback snapshot (gCO2e/kWh approximate regional intensity baseline)
SEED_GRID_INTENSITIES = [
    {"country_iso3": "DEU", "region": "Germany", "intensity_gco2_kwh": 321.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "FRA", "region": "France", "intensity_gco2_kwh": 49.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "POL", "region": "Poland", "intensity_gco2_kwh": 612.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "ITA", "region": "Italy", "intensity_gco2_kwh": 268.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "ESP", "region": "Spain", "intensity_gco2_kwh": 148.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "NLD", "region": "Netherlands", "intensity_gco2_kwh": 241.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "TUR", "region": "Turkiye", "intensity_gco2_kwh": 424.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "IND", "region": "India", "intensity_gco2_kwh": 688.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "CHN", "region": "China", "intensity_gco2_kwh": 549.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "USA", "region": "United States", "intensity_gco2_kwh": 352.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "BRA", "region": "Brazil", "intensity_gco2_kwh": 84.0, "source_release_date": "2026-10-01"},
    {"country_iso3": "EGY", "region": "Egypt", "intensity_gco2_kwh": 476.0, "source_release_date": "2026-10-01"},
]


class EmberClient:
    def __init__(self, api_key: Optional[str] = None, timeout_s: float = 8.0) -> None:
        self.api_key = api_key or os.getenv("EMBER_API_KEY", "")
        self.timeout_s = timeout_s

    def fetch_monthly_intensity(self, entity_code: Optional[str] = None) -> dict[str, Any]:
        now_iso = datetime.now(timezone.utc).isoformat()
        if not self.api_key:
            rows = (
                [r for r in SEED_GRID_INTENSITIES if r["country_iso3"] == entity_code]
                if entity_code
                else list(SEED_GRID_INTENSITIES)
            )
            return {
                "source": "ember_cc_by_4_0_local_seed",
                "records": rows,
                "latency_class": "monthly_inventory",
                "ingested_at": now_iso,
                "used_fallback": True,
                "fallback_reason": "EMBER_API_KEY not configured; using CC BY 4.0 seed snapshot.",
            }

        params: dict[str, Any] = {"api_key": self.api_key, "is_aggregate_series": "true"}
        if entity_code:
            params["entity_code"] = entity_code
        try:
            with httpx.Client(timeout=self.timeout_s) as client:
                resp = client.get(EMBER_API_URL, params=params)
                resp.raise_for_status()
                return {
                    "source": "ember_api_v1",
                    "records": resp.json().get("data", []),
                    "latency_class": "monthly_inventory",
                    "ingested_at": now_iso,
                    "used_fallback": False,
                }
        except httpx.HTTPError as exc:
            return {
                "source": "ember_cc_by_4_0_local_seed",
                "records": list(SEED_GRID_INTENSITIES),
                "latency_class": "monthly_inventory",
                "ingested_at": now_iso,
                "used_fallback": True,
                "fallback_reason": str(exc),
            }
