"""Reliability tests for Cavea.in atomic sanity gates & Parquet data lake."""

from __future__ import annotations

from pathlib import Path

import pyarrow.parquet as pq
import pytest

from pipeline.build_cavea_lake import run_sanity_gates

ROOT = Path(__file__).resolve().parent.parent


def test_sanity_gate_rejects_underpopulated_or_misaligned() -> None:
    with pytest.raises(RuntimeError, match="country_count"):
        run_sanity_gates([{"mass_co2_mt": 40000.0, "triangulation": {"year_aligned": True}}])

    bad_year = [
        {"mass_co2_mt": 250.0, "triangulation": {"year_aligned": (i != 0)}}
        for i in range(160)
    ]
    with pytest.raises(RuntimeError, match="year_mismatches"):
        run_sanity_gates(bad_year)

    bad_sum = [
        {"mass_co2_mt": 10.0, "triangulation": {"year_aligned": True}}
        for _ in range(160)
    ]
    with pytest.raises(RuntimeError, match="total_co2_gt"):
        run_sanity_gates(bad_sum)


def test_parquet_lake_exists_and_has_multi_year_panel() -> None:
    pq_path = ROOT / "web" / "public" / "data" / "lake" / "world_panel_2000_2025.parquet"
    if not pq_path.exists():
        pytest.skip("Parquet lake not built yet.")
    table = pq.read_table(pq_path)
    assert table.num_rows >= 3000
    assert {"iso3", "year", "co2_mt", "per_capita_tco2e" if "per_capita_tco2e" in table.column_names else "co2_per_capita", "land_use_change_co2_mt"}.issubset(set(table.column_names))
