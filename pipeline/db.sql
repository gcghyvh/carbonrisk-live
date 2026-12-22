-- CarbonRisk Live — Supabase Free Tier Schema (PostgreSQL 15+ / PostGIS)
-- Enforces read-only public RLS, raw gas-mass storage, strict temporal freshness,
-- W3C Web Annotation provenance, and free-tier inactivity/storage guards.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Physical Facility Emissions (Climate TRACE / Ember normalized raw gases)
CREATE TABLE IF NOT EXISTS public.facilities (
    record_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    sector TEXT NOT NULL,
    subsector TEXT,
    country_iso3 CHAR(3) NOT NULL,
    geom GEOGRAPHY(POINT, 4326) NOT NULL,
    activity_t NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (activity_t >= 0),
    activity_unit TEXT NOT NULL DEFAULT 't',
    mass_co2_t NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (mass_co2_t >= 0),
    mass_ch4_fossil_t NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (mass_ch4_fossil_t >= 0),
    mass_ch4_biogenic_t NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (mass_ch4_biogenic_t >= 0),
    mass_n2o_t NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (mass_n2o_t >= 0),
    mass_nf3_t NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (mass_nf3_t >= 0),
    mass_sf6_t NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (mass_sf6_t >= 0),
    ci_lower_pct NUMERIC(6, 4),
    ci_upper_pct NUMERIC(6, 4),
    product_key_ets TEXT,
    product_key_cbam TEXT,
    cn_code TEXT,
    is_eu_domestic BOOLEAN NOT NULL DEFAULT FALSE,
    is_default_value BOOLEAN NOT NULL DEFAULT FALSE,
    third_country_carbon_credit_eur NUMERIC(18, 2) NOT NULL DEFAULT 0,
    source_name TEXT NOT NULL,
    source_release_date TIMESTAMPTZ NOT NULL,
    ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    latency_class TEXT NOT NULL CHECK (latency_class IN ('monthly_inventory', 'daily_literature', 'daily_market_price')),
    verification_status TEXT NOT NULL CHECK (verification_status IN ('VERIFIED', 'UNVERIFIED_QUALITATIVE')),
    annotation_refs JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_facilities_geom ON public.facilities USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_facilities_sector ON public.facilities (sector);

-- 2. Verified & Quarantined Literature Ledger (OpenAlex + Crossref + Deterministic Gate)
CREATE TABLE IF NOT EXISTS public.research_ledger (
    record_id TEXT PRIMARY KEY,
    doi TEXT,
    title TEXT NOT NULL,
    publication_type TEXT,
    year INT,
    sector TEXT NOT NULL,
    functional_unit TEXT,
    reported_ef NUMERIC(18, 6),
    ci_lower NUMERIC(18, 6),
    ci_upper NUMERIC(18, 6),
    sample_size_n INT,
    evidence_quote TEXT,
    rcs_score NUMERIC(5, 2) CHECK (rcs_score >= 0 AND rcs_score <= 100),
    s_method NUMERIC(5, 2),
    s_stat NUMERIC(5, 2),
    s_sample NUMERIC(5, 2),
    s_open NUMERIC(5, 2),
    has_dispersion BOOLEAN NOT NULL DEFAULT FALSE,
    has_functional_unit BOOLEAN NOT NULL DEFAULT FALSE,
    verification_status TEXT NOT NULL CHECK (verification_status IN ('VERIFIED', 'UNVERIFIED_QUALITATIVE')),
    failure_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
    source_name TEXT NOT NULL,
    source_release_date TIMESTAMPTZ NOT NULL,
    ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    latency_class TEXT NOT NULL DEFAULT 'daily_literature' CHECK (latency_class = 'daily_literature'),
    archived_at TIMESTAMPTZ,
    annotation_refs JSONB NOT NULL DEFAULT '[]'::jsonb
);

-- 3. Market Carbon Compliance Prices (EEX / ICAP / World Bank / GreenCalculus)
CREATE TABLE IF NOT EXISTS public.carbon_prices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    regime TEXT NOT NULL CHECK (regime IN ('EU_ETS_DOMESTIC', 'EU_CBAM_BORDER', 'SCC_RFF_GIVE')),
    instrument TEXT NOT NULL,
    currency CHAR(3) NOT NULL CHECK (currency IN ('EUR', 'USD')),
    price_per_tco2e NUMERIC(12, 4) NOT NULL CHECK (price_per_tco2e >= 0),
    source_name TEXT NOT NULL,
    source_release_date TIMESTAMPTZ NOT NULL,
    ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    latency_class TEXT NOT NULL DEFAULT 'daily_market_price' CHECK (latency_class = 'daily_market_price'),
    UNIQUE (regime, instrument, source_release_date)
);

-- 4. W3C Web Annotation JSON-LD Registry
CREATE TABLE IF NOT EXISTS public.web_annotations (
    id TEXT PRIMARY KEY,
    motivation TEXT NOT NULL CHECK (motivation IN ('legal-compliance', 'scientific-errata', 'provenance-audit')),
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Daily Pipeline Heartbeat & Budget Ledger (prevents Supabase 7-day pause; tracks OpenAlex $0.20 cap)
CREATE TABLE IF NOT EXISTS public.pipeline_heartbeat (
    run_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    openalex_cost_usd NUMERIC(8, 5) NOT NULL DEFAULT 0,
    openalex_calls INT NOT NULL DEFAULT 0,
    records_verified INT NOT NULL DEFAULT 0,
    records_quarantined INT NOT NULL DEFAULT 0,
    db_size_mb NUMERIC(10, 2),
    notes TEXT
);

-- 6. Storage Volume Monitoring View (FM-5: alert before 400 MB / 500 MB free limit)
CREATE OR REPLACE VIEW public.storage_health AS
SELECT
    pg_database_size(current_database()) / (1024.0 * 1024.0) AS db_size_mb,
    CASE
        WHEN pg_database_size(current_database()) / (1024.0 * 1024.0) > 400 THEN 'CRITICAL_ARCHIVE_REQUIRED'
        WHEN pg_database_size(current_database()) / (1024.0 * 1024.0) > 300 THEN 'WARNING'
        ELSE 'OK'
    END AS status;

-- 7. Strict Read-Only Public Row Level Security (RLS)
ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.research_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carbon_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.web_annotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_heartbeat ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_facilities" ON public.facilities;
CREATE POLICY "public_read_facilities" ON public.facilities FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_research_ledger" ON public.research_ledger;
CREATE POLICY "public_read_research_ledger" ON public.research_ledger FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_carbon_prices" ON public.carbon_prices;
CREATE POLICY "public_read_carbon_prices" ON public.carbon_prices FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_web_annotations" ON public.web_annotations;
CREATE POLICY "public_read_web_annotations" ON public.web_annotations FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_heartbeat" ON public.pipeline_heartbeat;
CREATE POLICY "public_read_heartbeat" ON public.pipeline_heartbeat FOR SELECT USING (true);
