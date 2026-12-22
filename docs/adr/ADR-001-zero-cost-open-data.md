# ADR-001: Zero-Cost, Zero-Card Open Data Sources Only

- **Status:** Accepted
- **Date:** 2026-12-21
- **Deciders:** CarbonRisk Live Architecture Review

## Context
CarbonRisk Live must operate at $0 marginal cost with zero credit cards, billing accounts, or commercial redistribution restrictions.

## Decision
Use exclusively approved open-access sources:
- **Bibliographic Literature:** OpenAlex API (free account `api_key`, $1.00/day non-billed virtual credit with hard Python circuit breaker at $0.20/day) + Crossref REST API Polite Pool (`mailto=` header, zero account/key).
- **Physical Emissions:** Climate TRACE direct CC BY 4.0 downloads / `api.climatetrace.org/v7` with Zenodo V5.12.0 Parquet fallback + Ember Energy API (CC BY 4.0).
- **Carbon Prices:** EEX Primary Market Auction Reports, ICAP Allowance Price Explorer, World Bank Carbon Pricing Dashboard, and GreenCalculus CC BY 4.0 CSV.
- **Mapping & Charts:** OpenFreeMap / OpenStreetMap (ODbL), MapLibre GL JS (BSD-3-Clause), deck.gl (MIT), Apache ECharts (Apache-2.0), Plotly.js (MIT), Recharts (MIT), KaTeX (MIT).

## Rejected Alternatives
Trading Economics, Climatiq, Electricity Maps, Mapbox, and Google BigQuery (paid tiers or billing-card requirements).

## Rationale
Eliminates billing risk, guarantees open CC0 / CC BY 4.0 / ODbL / MIT licensing, and makes the platform reproducible by any researcher or public auditor.

## Reversal Conditions
Official upstream API termination with no open static mirror available.
