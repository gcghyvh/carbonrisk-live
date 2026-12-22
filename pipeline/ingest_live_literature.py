"""Live OpenAlex + Crossref Literature Ingestion into research_ledger.json.

Strict separation of duties (ADR-002):
- Uses Crossref REST API Polite Pool (zero key required) & OpenAlex ($0.20/day breaker,
  per_page=100) to fetch real peer-reviewed climate / LCA / emission-factor papers.
- Reconstructs OpenAlex inverted-index abstracts when present.
- Runs offline deterministic extraction (pipeline/gemini_extractor.py) or Gemini Free Tier.
- Runs deterministic Python verification gate (quant/verify.py) so unverified or
  missing-dispersion/missing-FU papers are honestly quarantined (UNVERIFIED_QUALITATIVE)
  rather than silently entering verified totals.
"""

from __future__ import annotations

import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from pipeline.gemini_extractor import extract_candidate
from pipeline.openalex_client import OpenAlexClient
from quant.verify import VerificationCandidate, normalize_doi, verify_candidate

DATA_DIR = ROOT_DIR / "web" / "public" / "data"
LEDGER_PATH = DATA_DIR / "research_ledger.json"
MANIFEST_PATH = DATA_DIR / "manifest.json"

QUERIES = [
    ("Iron & Steel", "cradle to gate steel emission factor tCO2e LCA"),
    ("Cement & Clinker", "clinker cement carbon footprint emission factor LCA"),
    ("Hydrogen & Chemicals", "hydrogen production carbon intensity gCO2e LCA"),
    ("Upstream Gas & Coal", "coal mine fugitive methane emission factor"),
]


def _reconstruct_abstract(inv_idx: dict[str, list[int]] | None) -> str:
    if not inv_idx or not isinstance(inv_idx, dict):
        return ""
    pos_map: dict[int, str] = {}
    for word, positions in inv_idx.items():
        if not isinstance(positions, list):
            continue
        for p in positions:
            if isinstance(p, int):
                pos_map[p] = word
    return " ".join(pos_map[i] for i in sorted(pos_map.keys()))


def _infer_method_tier(text: str) -> str:
    low = text.lower()
    if "iso 14067" in low or "iso 14040" in low or "iso 14044" in low or "pas 2050" in low:
        return "iso_14067"
    if "hybrid" in low and "lca" in low:
        return "hybrid_io_lca"
    if "life cycle assessment" in low or "lca" in low or "cradle-to-gate" in low:
        return "process_lca_bounded"
    if "input-output" in low:
        return "pure_ioa"
    return "unspecified"


def _infer_stat_tier(text: str, ext: dict[str, Any]) -> str:
    low = text.lower()
    if "95% ci" in low or "confidence interval" in low:
        return "ci_95_dist"
    if ext.get("has_dispersion") or "±" in text or " sd " in low or "std" in low:
        return "sd_se"
    if "r2" in low or "r²" in low:
        return "r2_p_lt_001"
    return "point_only"


def _sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    existing: list[dict[str, Any]] = (
        json.loads(LEDGER_PATH.read_text(encoding="utf-8")) if LEDGER_PATH.exists() else []
    )
    # Keep existing curated seed rows (prefixed lit-) as baseline regression examples
    base_rows = [r for r in existing if str(r.get("record_id", "")).startswith("lit-")]
    seen_dois = {normalize_doi(r.get("doi")) for r in base_rows if r.get("doi")}

    oa = OpenAlexClient()
    new_rows: list[dict[str, Any]] = []

    for sector, query in QUERIES:
        resp = oa.search_works(query=query, page=1, filter_str="type:article,publication_year:2022-2026")
        source_label = "OpenAlex API" if resp.get("source") == "openalex" else "Crossref Polite Pool"
        results = resp.get("results") or []
        added_for_sector = 0
        for item in results:
            if added_for_sector >= 4:
                break
            if resp.get("source") == "openalex":
                raw_doi = item.get("doi")
                title = (item.get("title") or "").strip()
                pub_type = str(item.get("type") or "").lower()
                year = item.get("publication_year") or 2025
                abstract = _reconstruct_abstract(item.get("abstract_inverted_index"))
                cited_by = int(item.get("cited_by_count") or 0)
                open_data = bool((item.get("open_access") or {}).get("is_oa"))
                rel_date = str(item.get("publication_date") or f"{year}-01-01")
            else:
                raw_doi = item.get("DOI")
                titles = item.get("title") or []
                title = (titles[0] if titles else "").strip()
                pub_raw = str(item.get("type") or "").lower()
                pub_type = "article" if pub_raw in {"journal-article", "article"} else pub_raw
                year_parts = ((item.get("created") or {}).get("date-parts") or [[2025]])[0]
                year = int(year_parts[0]) if year_parts else 2025
                abstract = str(item.get("abstract") or "").replace("<jats:p>", "").replace("</jats:p>", "").strip()
                cited_by = int(item.get("is-referenced-by-count") or 0)
                open_data = False
                rel_date = f"{year}-01-01"

            doi = normalize_doi(raw_doi)
            if not doi or not title or doi in seen_dois:
                continue
            seen_dois.add(doi)

            raw_text = abstract if abstract else title
            ext = extract_candidate(raw_text)
            method_tier = _infer_method_tier(raw_text)
            stat_tier = _infer_stat_tier(raw_text, ext)
            citation_pct = min(98.0, float(cited_by) * 3.0) if cited_by > 0 else 25.0

            cand = VerificationCandidate(
                record_id=f"live-{len(new_rows) + 1:03d}",
                doi=doi,
                publication_type=pub_type,
                raw_source_text=raw_text,
                evidence_quote=str(ext.get("evidence_quote") or ""),
                numeric_value_str=str(ext.get("numeric_value_str") or ""),
                numeric_value=float(ext.get("numeric_value") or 0.0),
                method_tier=method_tier,
                stat_tier=stat_tier,
                sample_size_n=int(ext.get("sample_size_n") or 0),
                has_open_data_doi=open_data,
                has_open_code_repo=("github.com" in raw_text.lower() or "zenodo" in raw_text.lower()),
                citation_percentile=citation_pct,
                has_dispersion=bool(ext.get("has_dispersion")),
                has_functional_unit=bool(ext.get("has_functional_unit")),
                functional_unit=ext.get("functional_unit"),
                ci_lower=ext.get("ci_lower"),
                ci_upper=ext.get("ci_upper"),
            )
            vres = verify_candidate(cand)

            new_rows.append(
                {
                    "record_id": cand.record_id,
                    "record_type": "literature_factor",
                    "name": title,
                    "title": title,
                    "country_iso3": "GLB",
                    "doi": doi,
                    "year": year,
                    "sector": sector,
                    "publication_type": pub_type,
                    "reported_ef": cand.numeric_value,
                    "numeric_value_str": cand.numeric_value_str or "—",
                    "functional_unit": cand.functional_unit,
                    "ci_lower": cand.ci_lower,
                    "ci_upper": cand.ci_upper,
                    "sample_size_n": cand.sample_size_n,
                    "evidence_quote": cand.evidence_quote or title,
                    "method_tier": method_tier,
                    "stat_tier": stat_tier,
                    "has_open_data_doi": cand.has_open_data_doi,
                    "has_open_code_repo": cand.has_open_code_repo,
                    "citation_percentile": citation_pct,
                    "rcs_score": vres.rcs_score,
                    "rcs_breakdown": vres.rcs_breakdown.model_dump(),
                    "substring_numeric_ok": vres.substring_numeric_ok,
                    "substring_quote_ok": vres.substring_quote_ok,
                    "doi_valid": vres.doi_valid,
                    "has_dispersion": vres.has_dispersion,
                    "has_functional_unit": vres.has_functional_unit,
                    "verification_status": vres.verification_status,
                    "failure_reasons": vres.failure_reasons,
                    "source_name": f"{source_label} (live)",
                    "source_release_date": f"{rel_date}T00:00:00Z" if len(rel_date) == 10 else rel_date,
                    "ingested_at": ts,
                    "latency_class": "daily_literature",
                    "annotation_refs": [],
                }
            )
            added_for_sector += 1

    combined = base_rows + new_rows
    LEDGER_PATH.write_text(json.dumps(combined, indent=2), encoding="utf-8")

    # Update portfolio_summary.json counts so KPI strip matches ledger accurately
    summary_path = DATA_DIR / "portfolio_summary.json"
    verified_total = sum(1 for r in combined if r.get("verification_status") == "VERIFIED")
    quarantined_total = len(combined) - verified_total
    if summary_path.exists():
        summary = json.loads(summary_path.read_text(encoding="utf-8"))
        summary["verified_literature_count"] = verified_total
        summary["quarantined_literature_count"] = quarantined_total
        summary["total_literature_count"] = len(combined)
        summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    # Refresh manifest.json with research_ledger.json hash
    if MANIFEST_PATH.exists():
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        manifest["generated_at"] = ts
        manifest["files"]["research_ledger.json"] = {
            "bytes": LEDGER_PATH.stat().st_size,
            "sha256": _sha256_file(LEDGER_PATH),
        }
        MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    print(
        f"Ingested {len(new_rows)} live papers (budget spent: ${oa.budget.spent_usd:.4f}/${oa.budget.cap_usd:.2f}). "
        f"Ledger total: {len(combined)} ({verified_total} VERIFIED / {quarantined_total} QUARANTINED)."
    )


if __name__ == "__main__":
    main()
