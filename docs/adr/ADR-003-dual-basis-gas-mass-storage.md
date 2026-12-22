# ADR-003: Dual-Basis Raw Gas Mass Storage

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
On October 7, 2025, the IPCC AR6 WGI Errata updated Table 7.15 (adjusting CO₂ radiative efficiency from 1.33e-5 to 1.39e-5 W m⁻² ppb⁻¹), shifting fossil CH₄ GWP-100 from 29.8 to 28.1 (-5.70%), N₂O from 273 to 267 (-2.20%), and NF₃ from 17,400 to 16,800 (-3.45%). Statutory standards (GHG Protocol v2.0, ESRS E1, CDP) still mandate 2021 AR6 values.

## Decision
Store raw physical greenhouse gas masses separately (`mass_co2_t`, `mass_ch4_fossil_t`, `mass_ch4_biogenic_t`, `mass_n2o_t`, `mass_nf3_t`, `mass_sf6_t`) and compute `tCO2e` dynamically under both bases alongside `gwp_basis_delta_pct`.

## Rejected Alternatives
Storing a single pre-aggregated `emissions_tco2e` column.

## Rationale
Prevents silent metric drift across methane-intensive energy and industrial assets and surfaces statutory vs. scientific divergence in every `[ƒx Explain]` drawer.

## Reversal Conditions
Complete global harmonization between IPCC scientific errata and statutory GHG reporting frameworks.
