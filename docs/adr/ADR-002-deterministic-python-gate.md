# ADR-002: Deterministic Python Verification Gate vs. LLM-as-a-Judge

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
Automated LLM synthesis of ESG literature routinely conflates qualitative commentary with peer-reviewed LCAs and risks hallucinating confidence intervals or sample sizes.

## Decision
Enforce strict separation of duties: the LLM (Gemini Free Tier at `temperature=0.0` with JSON schema enforcement, or offline regex fallback) may **only** extract candidate numeric values alongside verbatim `evidence_quote` spans. All DOI checks, substring matching, Reproducibility & Confidence Score (RCS) calculations, GWP conversions, financial valuation formulas, and Monte Carlo simulations run strictly inside deterministic Python (`/quant`).

## Rejected Alternatives
LLM-as-a-Judge natural-language scoring and verification.

## Rationale
Eliminates non-deterministic hallucinations and guarantees 100% reproducible, unit-testable verification results.

## Reversal Conditions
Formal mathematical proofs guaranteeing deterministic, auditable LLM execution.
