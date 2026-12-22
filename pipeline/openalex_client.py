"""Budget-governed OpenAlex API client ($0.20/day hard circuit breaker).

OpenAlex post-Feb 2026 policy grants $1.00/day of free, no-card virtual allowance.
This client enforces:
- Mandatory per_page=100 on list/search requests
- Tracks meta.cost_usd and X-RateLimit-Reset header
- Hard Python circuit breaker halting calls at $0.20/day (80% safety margin)
- Automatic fallback to Crossref Polite Pool on breaker trip or HTTP 429
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import httpx

from .crossref_client import CrossrefClient

OPENALEX_BASE_URL = "https://api.openalex.org/works"
DAILY_BUDGET_CAP_USD = 0.20
DEFAULT_STATE_PATH = Path(__file__).resolve().parent.parent / ".cache" / "openalex_budget.json"


class BudgetCircuitBreakerOpen(RuntimeError):
    """Raised when daily OpenAlex virtual usage reaches the $0.20/day hard cap."""


class OpenAlexBudgetState:
    def __init__(self, state_path: Path = DEFAULT_STATE_PATH, cap_usd: float = DAILY_BUDGET_CAP_USD) -> None:
        self.state_path = state_path
        self.cap_usd = cap_usd
        self.date_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        self.spent_usd = 0.0
        self.calls = 0
        self.rate_limit_reset: Optional[str] = None
        self._load()

    def _load(self) -> None:
        if not self.state_path.exists():
            return
        try:
            data = json.loads(self.state_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return
        if data.get("date_utc") == self.date_utc:
            self.spent_usd = float(data.get("spent_usd", 0.0))
            self.calls = int(data.get("calls", 0))
            self.rate_limit_reset = data.get("rate_limit_reset")

    def save(self) -> None:
        self.state_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "date_utc": self.date_utc,
            "spent_usd": round(self.spent_usd, 6),
            "cap_usd": self.cap_usd,
            "calls": self.calls,
            "rate_limit_reset": self.rate_limit_reset,
        }
        self.state_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def check_budget(self, estimated_cost_usd: float = 0.0) -> None:
        if self.spent_usd + estimated_cost_usd > self.cap_usd or self.spent_usd >= self.cap_usd:
            raise BudgetCircuitBreakerOpen(
                f"OpenAlex daily circuit breaker OPEN: spent=${self.spent_usd:.4f} "
                f">= cap=${self.cap_usd:.2f}/day (reset={self.rate_limit_reset or 'UTC midnight'}). "
                "Switch to Crossref Polite Pool or local cache."
            )

    def record_response(self, cost_usd: float, reset_header: Optional[str] = None) -> None:
        self.spent_usd += max(0.0, float(cost_usd))
        self.calls += 1
        if reset_header:
            self.rate_limit_reset = reset_header
        self.save()


class OpenAlexClient:
    def __init__(
        self,
        api_key: Optional[str] = None,
        mailto: Optional[str] = None,
        cap_usd: float = DAILY_BUDGET_CAP_USD,
        state_path: Path = DEFAULT_STATE_PATH,
        timeout_s: float = 10.0,
    ) -> None:
        self.api_key = api_key or os.getenv("OPENALEX_API_KEY", "")
        self.mailto = mailto or os.getenv("OPENALEX_MAILTO", "research@carbonrisk.live")
        self.budget = OpenAlexBudgetState(state_path=state_path, cap_usd=cap_usd)
        self.timeout_s = timeout_s
        self.crossref_fallback = CrossrefClient(mailto=self.mailto)

    def _build_search_params(self, query: str, page: int = 1, filter_str: Optional[str] = None) -> dict[str, Any]:
        params: dict[str, Any] = {
            "search": query,
            "per_page": 100,  # Mandatory per blueprint to minimize virtual credit consumption
            "page": page,
            "mailto": self.mailto,
        }
        if filter_str:
            params["filter"] = filter_str
        if self.api_key:
            params["api_key"] = self.api_key
        return params

    def search_works(self, query: str, page: int = 1, filter_str: Optional[str] = None) -> dict[str, Any]:
        """Search OpenAlex works with mandatory per_page=100 and $0.20/day breaker."""
        now_iso = datetime.now(timezone.utc).isoformat()
        try:
            self.budget.check_budget()
            params = self._build_search_params(query=query, page=page, filter_str=filter_str)
            with httpx.Client(timeout=self.timeout_s) as client:
                resp = client.get(OPENALEX_BASE_URL, params=params)
                reset_hdr = resp.headers.get("X-RateLimit-Reset")
                if resp.status_code == 429:
                    self.budget.record_response(self.budget.cap_usd - self.budget.spent_usd, reset_hdr)
                    raise BudgetCircuitBreakerOpen("OpenAlex returned HTTP 429; tripping circuit breaker.")
                resp.raise_for_status()
                payload = resp.json()
                cost_usd = float(payload.get("meta", {}).get("cost_usd", 0.001))
                self.budget.record_response(cost_usd, reset_hdr)
                return {
                    "source": "openalex",
                    "results": payload.get("results", []),
                    "meta": payload.get("meta", {}),
                    "budget_spent_usd": round(self.budget.spent_usd, 6),
                    "budget_cap_usd": self.budget.cap_usd,
                    "latency_class": "daily_literature",
                    "ingested_at": now_iso,
                }
        except (BudgetCircuitBreakerOpen, httpx.HTTPError) as exc:
            fallback = self.crossref_fallback.search_works(query=query, rows=20)
            fallback["fallback_reason"] = str(exc)
            fallback["budget_spent_usd"] = round(self.budget.spent_usd, 6)
            fallback["budget_cap_usd"] = self.budget.cap_usd
            return fallback

    def lookup_doi(self, doi: str) -> dict[str, Any]:
        """Singleton DOI lookup (unbilled on OpenAlex) with Crossref fallback."""
        cleaned = doi.strip().removeprefix("https://doi.org/").removeprefix("http://dx.doi.org/")
        url = f"{OPENALEX_BASE_URL}/https://doi.org/{cleaned}"
        params: dict[str, Any] = {"mailto": self.mailto}
        if self.api_key:
            params["api_key"] = self.api_key
        try:
            with httpx.Client(timeout=self.timeout_s) as client:
                resp = client.get(url, params=params)
                if resp.status_code == 200:
                    data = resp.json()
                    cost_usd = float(data.get("meta", {}).get("cost_usd", 0.0)) if isinstance(data.get("meta"), dict) else 0.0
                    self.budget.record_response(cost_usd, resp.headers.get("X-RateLimit-Reset"))
                    return {
                        "source": "openalex",
                        "doi": cleaned,
                        "publication_type": data.get("type"),
                        "title": data.get("title"),
                        "publication_year": data.get("publication_year"),
                        "latency_class": "daily_literature",
                        "ingested_at": datetime.now(timezone.utc).isoformat(),
                    }
        except httpx.HTTPError:
            pass
        return self.crossref_fallback.verify_doi(cleaned)
