# ADR-004: Strictly Bifurcated EU ETS vs. EU CBAM Benchmark Matrices

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
Domestic EU ETS Phase 4 installations (IR (EU) 2026/1412) and EU CBAM imports (Reg 2023/956, Reg 2025/2083, IR 2025/2620, IR 2026/1740, IR 2026/2498) use legally distinct benchmarks and settlement rules (e.g., hydrogen is 7.980 tCO₂e/t under EU ETS vs. 5.089 tCO₂e/t under CBAM — a 56.81% divergence).

## Decision
Store benchmarks in separate contract files (`benchmarks_eu_ets_2026.json` and `benchmarks_cbam_2026.json`) and separate valuation classes (`EUETSValuation`, `EUCBAMValuation`). Enforce separation continuously in CI (`tests/test_regulatory_tables.py`).

## Rejected Alternatives
A unified "European Carbon Benchmark" lookup table.

## Rationale
Eliminates statutory cross-contamination and prevents invalid customs or compliance liability calculations.

## Reversal Conditions
Legislative unification of EU ETS and EU CBAM benchmark schedules.
