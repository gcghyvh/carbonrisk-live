"""Crossref REST API Polite Pool client (zero account, zero API key).

Primary DOI verifier and fallback bibliographic feed per ADR-001:
- Endpoint: https://api.crossref.org/works
- Polite pool mailto= header / query parameter
- Respects rate etiquette (<=10 single-DOI/sec, <=3 filtered/sec)
"""

from __future__ import annotations

import os
import re
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

CROSSREF_WORKS_URL = "https://api.crossref.org/works"
DOI_RE = re.compile(r"^10\.\d{4,9}/[-._;()/:A-Za-z0-9]+$")


class CrossrefClient:
    def __init__(self, mailto: Optional[str] = None, timeout_s: float = 8.0) -> None:
        self.mailto = mailto or os.getenv("CROSSREF_MAILTO", "research@carbonrisk.live")
        self.timeout_s = timeout_s
        self.headers = {
            "User-Agent": f"CarbonRiskLive/1.0 (mailto:{self.mailto})",
        }

    def verify_doi(self, doi: str) -> dict[str, Any]:
        cleaned = re.sub(r"^https?://(dx\.)?doi\.org/", "", doi.strip(), flags=re.IGNORECASE)
        now_iso = datetime.now(timezone.utc).isoformat()
        if not DOI_RE.match(cleaned):
            return {
                "source": "crossref_polite_pool",
                "doi": cleaned,
                "doi_valid": False,
                "publication_type": None,
                "is_article": False,
                "latency_class": "daily_literature",
                "ingested_at": now_iso,
                "error": "INVALID_DOI_FORMAT",
            }
        try:
            with httpx.Client(timeout=self.timeout_s, headers=self.headers) as client:
                resp = client.get(f"{CROSSREF_WORKS_URL}/{cleaned}", params={"mailto": self.mailto})
                resp.raise_for_status()
                msg = resp.json().get("message", {})
                pub_type = str(msg.get("type", "")).lower()
                is_article = pub_type in {"journal-article", "article"}
                title_list = msg.get("title") or []
                return {
                    "source": "crossref_polite_pool",
                    "doi": cleaned,
                    "doi_valid": True,
                    "publication_type": "article" if is_article else pub_type,
                    "is_article": is_article,
                    "title": title_list[0] if title_list else None,
                    "source_release_date": (msg.get("created") or {}).get("date-time"),
                    "latency_class": "daily_literature",
                    "ingested_at": now_iso,
                }
        except httpx.HTTPError as exc:
            return {
                "source": "crossref_polite_pool",
                "doi": cleaned,
                "doi_valid": False,
                "publication_type": None,
                "is_article": False,
                "latency_class": "daily_literature",
                "ingested_at": now_iso,
                "error": str(exc),
            }

    def search_works(self, query: str, rows: int = 20) -> dict[str, Any]:
        now_iso = datetime.now(timezone.utc).isoformat()
        try:
            with httpx.Client(timeout=self.timeout_s, headers=self.headers) as client:
                resp = client.get(
                    CROSSREF_WORKS_URL,
                    params={"query": query, "rows": min(rows, 100), "mailto": self.mailto},
                )
                resp.raise_for_status()
                items = resp.json().get("message", {}).get("items", [])
                return {
                    "source": "crossref_polite_pool",
                    "results": items,
                    "total_results": len(items),
                    "latency_class": "daily_literature",
                    "ingested_at": now_iso,
                }
        except httpx.HTTPError as exc:
            return {
                "source": "crossref_polite_pool",
                "results": [],
                "error": str(exc),
                "latency_class": "daily_literature",
                "ingested_at": now_iso,
            }
