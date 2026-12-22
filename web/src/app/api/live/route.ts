import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

async function safeFetchJson(url: string, timeoutMs = 6000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "CarbonRiskLive/1.0 (+https://carbonrisk.live)" },
      cache: "no-store",
    });
    if (!res.ok) return { ok: false as const, status: res.status, data: null };
    return { ok: true as const, status: res.status, data: await res.json() };
  } catch (err) {
    return {
      ok: false as const,
      status: 0,
      error: err instanceof Error ? err.message : "Network error",
      data: null,
    };
  } finally {
    clearTimeout(id);
  }
}

async function safeFetchText(url: string, timeoutMs = 7000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) return { ok: false as const, status: res.status, text: "" };
    return { ok: true as const, status: res.status, text: await res.text() };
  } catch {
    return { ok: false as const, status: 0, text: "" };
  } finally {
    clearTimeout(id);
  }
}

function parseNoaaLatest(text: string): { period: string; value: number } | null {
  let latest: { period: string; value: number } | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 4) continue;
    const val = Number(parts[3]);
    if (Number.isFinite(val) && val > 0) {
      latest = { period: `${parts[0]}-${String(parts[1]).padStart(2, "0")}`, value: val };
    }
  }
  return latest;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const lat = searchParams.get("lat");
  const lon = searchParams.get("lon");
  const iso3 = searchParams.get("iso3");
  const fetchedAt = new Date().toISOString();

  // Per-country real-time atmospheric + Climate TRACE v6 live query
  if (lat && lon) {
    const latNum = Number(lat);
    const lonNum = Number(lon);
    if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
      return NextResponse.json({ error: "Invalid lat/lon" }, { status: 400 });
    }

    const omUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latNum.toFixed(
      2
    )}&longitude=${lonNum.toFixed(2)}&current=carbon_dioxide,methane,nitrogen_dioxide,pm2_5`;

    const ctUrl = iso3
      ? `https://api.climatetrace.org/v6/country/emissions?since=2024&to=2024&countries=${encodeURIComponent(
          iso3.toUpperCase()
        )}`
      : null;

    const wbUrl = iso3
      ? `https://api.worldbank.org/v2/country/${encodeURIComponent(
          iso3.toUpperCase()
        )}/indicator/EN.GHG.CO2.MT.CE.AR5?format=json&mrnev=1`
      : null;

    const [om, ct, wb] = await Promise.all([
      safeFetchJson(omUrl, 6000),
      ctUrl ? safeFetchJson(ctUrl, 7000) : Promise.resolve(null),
      wbUrl ? safeFetchJson(wbUrl, 7000) : Promise.resolve(null),
    ]);

    const cur = om.ok ? (om.data as { current?: Record<string, unknown> })?.current ?? null : null;
    const ctRow =
      ct && ct.ok && Array.isArray(ct.data) && ct.data.length > 0 ? ct.data[0] : null;
    const wbArr = wb && wb.ok && Array.isArray(wb.data) ? wb.data[1] : null;
    const wbRow = Array.isArray(wbArr) && wbArr.length > 0 ? wbArr[0] : null;

    return NextResponse.json({
      fetched_at: fetchedAt,
      iso3: iso3?.toUpperCase() ?? null,
      open_meteo: cur
        ? {
            source: "Open-Meteo Air Quality (Copernicus CAMS)",
            url: omUrl,
            carbon_dioxide_ppm: cur.carbon_dioxide ?? null,
            methane_ug_m3: cur.methane ?? null,
            nitrogen_dioxide_ug_m3: cur.nitrogen_dioxide ?? null,
            pm2_5_ug_m3: cur.pm2_5 ?? null,
            observed_at: cur.time ?? null,
          }
        : null,
      climate_trace_v6: ctRow
        ? {
            source: "Climate TRACE v6 API",
            url: ctUrl,
            co2_mt: Number((ctRow.emissions?.co2 ?? 0) / 1e6).toFixed(2),
            co2e_100yr_mt: Number((ctRow.emissions?.co2e_100yr ?? 0) / 1e6).toFixed(2),
            rank: ctRow.rank ?? null,
          }
        : null,
      world_bank_edgar:
        wbRow && wbRow.value != null
          ? {
              source: "World Bank / EDGAR",
              url: wbUrl,
              co2_mt: Number(wbRow.value).toFixed(2),
              year: wbRow.date ?? null,
            }
          : null,
    });
  }

  // Global real-time atmospheric pulse (NOAA Mauna Loa CO2 + Global CH4)
  const [co2Txt, ch4Txt] = await Promise.all([
    safeFetchText("https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.txt"),
    safeFetchText("https://gml.noaa.gov/webdata/ccgg/trends/ch4/ch4_mm_gl.txt"),
  ]);

  return NextResponse.json({
    fetched_at: fetchedAt,
    noaa_co2_mlo_ppm: co2Txt.ok ? parseNoaaLatest(co2Txt.text) : null,
    noaa_ch4_gl_ppb: ch4Txt.ok ? parseNoaaLatest(ch4Txt.text) : null,
  });
}
