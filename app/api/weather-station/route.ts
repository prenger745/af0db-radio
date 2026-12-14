import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// In-memory cache (mirrors /api/psk and /api/qrz): Vercel does not reliably
// pass route-handler Cache-Control headers through for dynamic routes, so
// upstream Ecowitt calls are throttled here as well.
const CACHE_TTL_MS = 2 * 60 * 1000;
let wxCache: { timestamp: number; payload: Record<string, string> } | null = null;

export async function GET() {
  try {
    if (wxCache && Date.now() - wxCache.timestamp < CACHE_TTL_MS) {
      return NextResponse.json(wxCache.payload, {
        headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=60' }
      });
    }

    const APP_KEY = process.env.ECOWITT_APP_KEY;
    const API_KEY = process.env.ECOWITT_API_KEY;
    const MAC = process.env.ECOWITT_MAC;

    if (!APP_KEY || !API_KEY || !MAC) {
      return NextResponse.json({ error: 'Ecowitt credentials are not configured on the server' }, { status: 500 });
    }

    // Upgraded call_back=all to unlock solar_and_uvi, pressure, and gust data structures
    const url = `https://api.ecowitt.net/api/v3/device/real_time?application_key=${APP_KEY}&api_key=${API_KEY}&mac=${MAC}&call_back=all`;

    const res = await fetch(url, {
      cache: 'no-store',
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      // Generic 502 like the other routes: do not pass the upstream status
      // or message through to clients.
      console.error(`Ecowitt upstream returned HTTP ${res.status}`);
      return NextResponse.json({ error: 'Ecowitt Connection Error' }, { status: 502 });
    }

    const json = await res.json();

    if (json.code !== 0) {
      console.error(`Ecowitt rejected the request (code ${json.code})`);
      return NextResponse.json({ error: 'Ecowitt Connection Error' }, { status: 502 });
    }

    const outdoor = json.data?.outdoor || {};
    const wind = json.data?.wind || {};
    const pressure = json.data?.pressure || {};
    const solarAndUvi = json.data?.solar_and_uvi || {};

    // Aggressive Data Hunter: Catches the value regardless of Ecowitt's naming convention
    const rawSolar = solarAndUvi.solar?.value ?? solarAndUvi.solar_radiation?.value ?? json.data?.solar?.value ?? "——";
    const rawUvi = solarAndUvi.uvi?.value ?? solarAndUvi.uv?.value ?? json.data?.uvi?.value ?? "0";

    const payload = {
      temp: outdoor.temperature?.value?.toString() ?? "——",
      humidity: outdoor.humidity?.value?.toString() ?? "——",
      windSpeed: wind.wind_speed?.value?.toString() ?? "0",
      windDir: wind.wind_direction?.value?.toString() ?? "0",
      baro: pressure.relative?.value?.toString() ?? "——",
      solRad: rawSolar.toString(),
      uvi: rawUvi.toString()
    };
    wxCache = { timestamp: Date.now(), payload };

    return NextResponse.json(payload, {
      // The dashboard polls every 5 minutes; caching absorbs most polls.
      headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=60' }
    });

  } catch (error: any) {
    console.error("Ecowitt Advanced Proxy Error:", error.message);
    return NextResponse.json({ error: "Failed to compile complete instrument string payload" }, { status: 500 });
  }
}
