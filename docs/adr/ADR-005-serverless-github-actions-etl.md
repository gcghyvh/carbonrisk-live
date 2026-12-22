# ADR-005: Scheduled GitHub Actions ETL + Supabase PostGIS + Static Seed Mode

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
Always-on cloud servers and Kubernetes clusters violate the $0 budget constraint. Supabase Free Tier pauses inactive projects after 7 days and enforces a 500 MB database limit.

## Decision
Decouple ingestion into scheduled GitHub Actions workflows (`daily_sync.yml`) writing into Supabase Free Tier PostgreSQL + PostGIS (read-only public RLS), maintaining a daily heartbeat row to avoid inactivity pauses and archiving raw abstracts > 90 days old to GitHub Releases. Provide a local static JSON/Parquet seed mode (`pipeline/seed_local_data.py`) so the frontend runs with zero external credentials.

## Rejected Alternatives
Dedicated VPS, Kubernetes, or always-on backend servers.

## Rationale
$0 operating cost, predictable quota usage (<20% of free ceilings), and effortless local reproducibility.

## Reversal Conditions
Sustained transactional write throughput exceeding 100 requests/minute.
