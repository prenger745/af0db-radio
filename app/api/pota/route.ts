import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// The dashboard only displays the first 20 activator spots, so ship a capped,
// field-trimmed list (only the fields app/page.tsx actually reads) behind a
// short CDN cache instead of the full raw POTA payload on every poll. The
// client's 250-mile "NEARBY" filter still runs client-side over these spots.
const MAX_SPOTS = 100;
const SPOT_FIELDS = ['activator', 'reference', 'name', 'frequency', 'mode', 'spotTime', 'latitude', 'longitude'] as const;

// In-memory cache (mirrors /api/psk and /api/qrz): Vercel does not reliably
// pass route-handler Cache-Control headers through for dynamic routes, so
// upstream fetches are throttled here as well.
const CACHE_TTL_MS = 60 * 1000;
let potaCache: { timestamp: number; spots: Record<string, unknown>[] } | null = null;

export async function GET() {
  try {
    if (potaCache && Date.now() - potaCache.timestamp < CACHE_TTL_MS) {
      return NextResponse.json(potaCache.spots, {
        headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" }
      });
    }

    // FIXED: Now pointing to /spot/activator instead of the broken /spot/live
    const res = await fetch('https://api.pota.app/spot/activator', {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json"
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000)
    });

    if (!res.ok) throw new Error(`POTA API returned status: ${res.status}`);

    const data = await res.json();
    const rawSpots = Array.isArray(data) ? data : [];
    const spots = rawSpots.slice(0, MAX_SPOTS).map((spot: any) => {
      const trimmed: Record<string, unknown> = {};
      for (const field of SPOT_FIELDS) {
        trimmed[field] = spot?.[field] ?? null;
      }
      return trimmed;
    });

    potaCache = { timestamp: Date.now(), spots };

    return NextResponse.json(spots, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" }
    });
  } catch (error: any) {
    console.error("POTA Telemetry Sync Failure:", error.message);
    return NextResponse.json({ error: "Link Down", spots: [] }, { status: 500 });
  }
}
