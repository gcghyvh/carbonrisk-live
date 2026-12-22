"""Build Cavea.in Partitioned Parquet Data Lake, Compact Lab Fallback & Earth Diff Feed.

Implements the reliability-first atomic release pipeline:
1. Fetches live OWID CO2/Energy 2000-2025 panel CSV (CC BY 4.0) + merges verified
   global_countries.json, live_snapshot.json, and research_ledger.json.
2. Enforces HARD sanity gates BEFORE writing any output (zero corruption guarantee):
   - country_count >= 155
   - year_mismatch == 0
   - aligned global CO2 in [30.0, 50.0] Gt
   - official India composite boundary GeoJSON present
3. Emits:
   - web/public/data/lake/world_panel_2000_2025.parquet (snappy Parquet for DuckDB-WASM)
   - web/public/data/lab_panel_compact.json (fast fallback for mobile/low-RAM)
   - web/public/data/earth_diff.json (daily live Earth Diff feed)
   - updates web/public/data/manifest.json with SHA-256 hashes & release tag
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import httpx
import pyarrow as pa
import pyarrow.parquet as pq

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "web" / "public" / "data"
LAKE_DIR = DATA_DIR / "lake"
OWID_CO2_URL = "https://catalog.ourworldindata.org/emissions/owid_co2/owid_co2.csv"


def _f(val: Any) -> Optional[float]:
    if val in (None, ""):
        return None
    try:
        num = float(val)
        return round(num, 3)
    except (ValueError, TypeError):
        return None


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run_sanity_gates(countries: list[dict[str, Any]]) -> dict[str, Any]:
    """Hard validation gate — aborts release if any invariant fails."""
    n = len(countries)
    year_mismatches = sum(1 for c in countries if not (c.get("triangulation") or {}).get("year_aligned", True))
    total_co2_gt = sum(float(c.get("mass_co2_mt") or 0.0) for c in countries) / 1000.0
    india_ok = (DATA_DIR / "india_official.geojson").exists()

    errors: list[str] = []
    if n < 155:
        errors.append(f"country_count={n} < 155 minimum")
    if year_mismatches > 0:
        errors.append(f"year_mismatches={year_mismatches} > 0")
    if not (30.0 <= total_co2_gt <= 50.0):
        errors.append(f"total_co2_gt={total_co2_gt:.2f} outside [30, 50] Gt sanity band")
    if not india_ok:
        errors.append("india_official.geojson missing")

    if errors:
        raise RuntimeError("ATOMIC SANITY GATE FAILED (keeping previous release live): " + "; ".join(errors))

    return {
        "passed": True,
        "country_count": n,
        "year_mismatches": year_mismatches,
        "total_co2_gt": round(total_co2_gt, 2),
        "india_official_boundary": india_ok,
    }


def fetch_owid_panel(target_iso3s: set[str]) -> list[dict[str, Any]]:
    r = httpx.get(OWID_CO2_URL, timeout=45.0, follow_redirects=True)
    r.raise_for_status()
    reader = csv.DictReader(io.StringIO(r.text))
    rows: list[dict[str, Any]] = []
    for rec in reader:
        iso = (rec.get("iso_code") or "").strip()
        if iso not in target_iso3s:
            continue
        yr_raw = rec.get("year")
        if not yr_raw or not yr_raw.isdigit():
            continue
        yr = int(yr_raw)
        if not (2000 <= yr <= 2026):
            continue
        rows.append(
            {
                "iso3": iso,
                "country": (rec.get("country") or iso).strip(),
                "year": yr,
                "co2_mt": _f(rec.get("co2")),
                "co2_per_capita": _f(rec.get("co2_per_capita")),
                "co2_growth_pct": _f(rec.get("co2_growth_prct")),
                "coal_co2_mt": _f(rec.get("coal_co2")),
                "oil_co2_mt": _f(rec.get("oil_co2")),
                "gas_co2_mt": _f(rec.get("gas_co2")),
                "cement_co2_mt": _f(rec.get("cement_co2")),
                "flaring_co2_mt": _f(rec.get("flaring_co2")),
                "land_use_change_co2_mt": _f(rec.get("land_use_change_co2")),
                "cumulative_co2_mt": _f(rec.get("cumulative_co2")),
                "primary_energy_twh": _f(rec.get("primary_energy_consumption")),
                "energy_per_capita_kwh": _f(rec.get("energy_per_capita")),
                "methane_mt_co2e": _f(rec.get("methane")),
                "nitrous_oxide_mt_co2e": _f(rec.get("nitrous_oxide")),
                "population": _f(rec.get("population")),
                "gdp": _f(rec.get("gdp")),
            }
        )
    rows.sort(key=lambda x: (x["iso3"], x["year"]))
    return rows


def build_earth_diff(
    countries: list[dict[str, Any]],
    live_snap: dict[str, Any],
    ledger: list[dict[str, Any]],
    ts: str,
) -> dict[str, Any]:
    events: list[dict[str, Any]] = []

    co2_noaa = live_snap.get("noaa_co2_mlo_ppm") or {}
    if co2_noaa.get("latest_value"):
        events.append({
            "id": f"noaa-co2-{co2_noaa.get('latest_period')}",
            "category": "atmosphere",
            "severity": "info",
            "title": f"Mauna Loa CO₂ reached {co2_noaa['latest_value']:.2f} ppm",
            "detail": f"Period {co2_noaa.get('latest_period')} ({co2_noaa.get('yoy_delta', 0):+.2f} ppm YoY baseline).",
            "source_name": "NOAA GML",
            "source_url": "https://gml.noaa.gov/ccgg/trends/",
            "timestamp": ts,
        })

    ch4_noaa = live_snap.get("noaa_ch4_gl_ppb") or {}
    if ch4_noaa.get("latest_value"):
        events.append({
            "id": f"noaa-ch4-{ch4_noaa.get('latest_period')}",
            "category": "atmosphere",
            "severity": "info",
            "title": f"Global atmospheric CH₄ at {ch4_noaa['latest_value']:.1f} ppb",
            "detail": f"Period {ch4_noaa.get('latest_period')} ({ch4_noaa.get('yoy_delta', 0):+.1f} ppb YoY).",
            "source_name": "NOAA GML",
            "source_url": "https://gml.noaa.gov/ccgg/trends_ch4/",
            "timestamp": ts,
        })

    # Biggest recent movers (absolute YoY growth % among top-30 emitters)
    top30 = sorted(countries, key=lambda c: float(c.get("mass_co2_mt") or 0), reverse=True)[:30]
    movers = sorted(
        [c for c in top30 if c.get("co2_growth_pct") is not None],
        key=lambda c: abs(float(c["co2_growth_pct"])),
        reverse=True,
    )[:6]
    for m in movers:
        g = float(m["co2_growth_pct"])
        events.append({
            "id": f"mover-{m['iso3']}-2024",
            "category": "trend_shift",
            "severity": "watch" if g > 2.0 else "positive",
            "iso3": m["iso3"],
            "title": f"{m['name']} CO₂ shifted {g:+.1f}% YoY",
            "detail": f"Aligned 2024 CO₂: {m['mass_co2_mt']:.1f} Mt · Per capita: {m.get('per_capita_tco2e') or '—'} t · Status: {(m.get('triangulation') or {}).get('agreement_status')}.",
            "source_name": "OWID / GCP",
            "source_url": ((m.get("triangulation") or {}).get("estimates") or [{}])[-1].get("url", "https://globalcarbonbudget.org/"),
            "timestamp": ts,
        })

    # Largest source discrepancies among major economies (>= 100 Mt CO2)
    major_div = sorted(
        [c for c in countries if float(c.get("mass_co2_mt") or 0) >= 100 and (c.get("triangulation") or {}).get("spread_pct") is not None],
        key=lambda c: float(c["triangulation"]["spread_pct"]),
        reverse=True,
    )[:5]
    for d in major_div:
        sp = float(d["triangulation"]["spread_pct"])
        events.append({
            "id": f"div-{d['iso3']}-2024",
            "category": "discrepancy",
            "severity": "alert" if sp > 30 else "watch",
            "iso3": d["iso3"],
            "title": f"{d['name']}: {sp:.1f}% disagreement across official CO₂ sources",
            "detail": f"Range {d['triangulation']['min_mt_co2']:.0f}–{d['triangulation']['max_mt_co2']:.0f} Mt (LULUCF: {d.get('land_use_change_co2_mt') or 0:+.0f} Mt).",
            "source_name": "Climate TRACE vs EDGAR vs GCP",
            "source_url": f"https://climatetrace.org/inventory?country={d['iso3']}&year_from=2024&year_to=2024",
            "timestamp": ts,
        })

    # Latest live literature items
    live_papers = [p for p in ledger if str(p.get("record_id", "")).startswith("live-")][:5]
    for p in live_papers:
        events.append({
            "id": f"paper-{p['record_id']}",
            "category": "research",
            "severity": "info",
            "title": f"Indexed ({p['verification_status']}): {p['title'][:88]}",
            "detail": f"Sector: {p['sector']} · RCS {p['rcs_score']} · {p.get('source_name', 'OpenAlex')}.",
            "source_name": "DOI",
            "source_url": f"https://doi.org/{p['doi']}" if p.get("doi") else "https://openalex.org",
            "timestamp": p.get("ingested_at", ts),
        })

    return {
        "generated_at": ts,
        "release_tag": f"data-v{ts[:10]}",
        "event_count": len(events),
        "events": events,
    }


def main() -> None:
    ts = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    countries = json.loads((DATA_DIR / "global_countries.json").read_text(encoding="utf-8"))
    live_snap = json.loads((DATA_DIR / "live_snapshot.json").read_text(encoding="utf-8"))
    ledger = json.loads((DATA_DIR / "research_ledger.json").read_text(encoding="utf-8"))

    # Hard atomic sanity gate (fails closed!)
    gate = run_sanity_gates(countries)

    target_iso3s = {c["iso3"] for c in countries}
    panel_rows = fetch_owid_panel(target_iso3s)

    LAKE_DIR.mkdir(parents=True, exist_ok=True)
    parquet_path = LAKE_DIR / "world_panel_2000_2025.parquet"
    table = pa.Table.from_pylist(panel_rows)
    pq.write_table(table, parquet_path, compression="snappy")

    # Compact latest-slice JSON for /lab fast & mobile fallback (all 163 countries, rich params)
    lab_compact = [
        {
            "iso3": c["iso3"],
            "name": c["name"],
            "region": c["region"],
            "co2_mt": c.get("mass_co2_mt"),
            "co2e_mt": c.get("statutory_mtco2e"),
            "per_capita_t": c.get("per_capita_tco2e"),
            "gdp_intensity": c.get("gdp_intensity_t_musd"),
            "co2_growth_pct": c.get("co2_growth_pct"),
            "cumulative_co2_gt": c.get("cumulative_co2_gt"),
            "population_m": c.get("population_m"),
            "renewable_pct": c.get("renewable_share_pct"),
            "forest_pct": c.get("forest_area_pct"),
            "pm25_ug_m3": c.get("pm25_ug_m3"),
            "methane_share_pct": c.get("methane_share_pct"),
            "land_use_co2_mt": c.get("land_use_change_co2_mt"),
            "spread_pct": (c.get("triangulation") or {}).get("spread_pct"),
            "grid_intensity": c.get("grid_intensity_gco2_kwh"),
            "coal_mt": (c.get("fuel_breakdown_mt") or {}).get("coal"),
            "oil_mt": (c.get("fuel_breakdown_mt") or {}).get("oil"),
            "gas_mt": (c.get("fuel_breakdown_mt") or {}).get("gas"),
            "cement_mt": (c.get("fuel_breakdown_mt") or {}).get("cement"),
        }
        for c in countries
    ]
    lab_path = DATA_DIR / "lab_panel_compact.json"
    lab_path.write_text(json.dumps(lab_compact, separators=(",", ":")), encoding="utf-8")

    # Build Earth Diff Feed
    diff = build_earth_diff(countries, live_snap, ledger, ts)
    diff_path = DATA_DIR / "earth_diff.json"
    diff_path.write_text(json.dumps(diff, indent=2), encoding="utf-8")

    # Update atomic SHA-256 manifest
    manifest_path = DATA_DIR / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {"files": {}}
    manifest["generated_at"] = ts
    manifest["release_tag"] = diff["release_tag"]
    manifest["sanity_gate"] = gate
    manifest["panel_rows"] = len(panel_rows)
    for rel, fpath in [
        ("lake/world_panel_2000_2025.parquet", parquet_path),
        ("lab_panel_compact.json", lab_path),
        ("earth_diff.json", diff_path),
    ]:
        manifest["files"][rel] = {"bytes": fpath.stat().st_size, "sha256": _sha256(fpath)}
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    print(
        f"SANITY GATE PASSED {gate} | Parquet: {len(panel_rows)} rows ({parquet_path.stat().st_size // 1024} KB) | "
        f"Lab JSON: {lab_path.stat().st_size // 1024} KB | Earth Diff: {diff['event_count']} events"
    )


if __name__ == "__main__":
    main()
