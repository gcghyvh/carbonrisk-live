"""Climate TRACE physical inventory client (public beta v7 + Zenodo V5.12.0 fallback).

Explicitly forbids Google BigQuery paths (ADR-001). Always tags records with
latency_class='monthly_inventory' (~60-day observational lag; never real-time).
"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import httpx
import pyarrow.parquet as pq

CLIMATE_TRACE_V7_URL = "https://api.climatetrace.org/v7/assets"
DEFAULT_PARQUET_FALLBACK = (
    Path(__file__).resolve().parent.parent
    / "web"
    / "public"
    / "data"
    / "climate_trace_v5_12_seed.parquet"
)


class ClimateTraceClient:
    def __init__(
        self,
        timeout_s: float = 5.0,
        parquet_fallback_path: Path = DEFAULT_PARQUET_FALLBACK,
    ) -> None:
        self.timeout_s = timeout_s
        self.parquet_fallback_path = parquet_fallback_path

    def fetch_assets(
        self,
        sector: Optional[str] = None,
        country: Optional[str] = None,
        limit: int = 50,
    ) -> dict[str, Any]:
        """Query Climate TRACE v7 public beta API with 5s timeout -> Zenodo V5.12.0 Parquet fallback."""
        now_iso = datetime.now(timezone.utc).isoformat()
        params: dict[str, Any] = {"limit": limit}
        if sector:
            params["sectors"] = sector
        if country:
            params["countries"] = country

        try:
            with httpx.Client(timeout=self.timeout_s) as client:
                resp = client.get(CLIMATE_TRACE_V7_URL, params=params)
                resp.raise_for_status()
                payload = resp.json()
                assets = payload if isinstance(payload, list) else payload.get("assets", [])
                return {
                    "source": "climate_trace_v7_api",
                    "assets": assets,
                    "latency_class": "monthly_inventory",
                    "source_release_date": now_iso[:10],
                    "ingested_at": now_iso,
                    "used_fallback": False,
                }
        except (httpx.HTTPError, ValueError) as exc:
            return self._load_parquet_fallback(reason=str(exc), ingested_at=now_iso)

    def _load_parquet_fallback(self, reason: str, ingested_at: str) -> dict[str, Any]:
        if self.parquet_fallback_path.exists():
            table = pq.read_table(self.parquet_fallback_path)
            records = table.to_pylist()
            return {
                "source": "zenodo_climate_trace_v5_12_parquet",
                "assets": records,
                "latency_class": "monthly_inventory",
                "source_release_date": "2026-10-15",
                "ingested_at": ingested_at,
                "used_fallback": True,
                "fallback_reason": reason,
            }
        return {
            "source": "zenodo_climate_trace_v5_12_parquet",
            "assets": [],
            "latency_class": "monthly_inventory",
            "source_release_date": "2026-10-15",
            "ingested_at": ingested_at,
            "used_fallback": True,
            "fallback_reason": f"{reason}; local Parquet snapshot not found yet (run seed_local_data.py).",
        }
