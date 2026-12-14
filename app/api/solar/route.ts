import { NextResponse } from 'next/server';

// Forces Vercel to run this on the server instead of prerendering a static response.
// Freshness is handled by the CDN cache header on the response below.
export const dynamic = 'force-dynamic';

// In-memory cache (mirrors /api/psk and /api/qrz): Vercel does not reliably
// pass route-handler Cache-Control headers through for dynamic routes, so
// upstream fetches are throttled here as well. HamQSL updates infrequently.
const CACHE_TTL_MS = 10 * 60 * 1000;
let solarCache: { timestamp: number; xml: string } | null = null;

export async function GET() {
  try {
    if (solarCache && Date.now() - solarCache.timestamp < CACHE_TTL_MS) {
      return new NextResponse(solarCache.xml, {
        headers: {
          "Content-Type": "application/xml",
          "Cache-Control": "public, s-maxage=600, stale-while-revalidate=60"
        }
      });
    }

    const res = await fetch('https://www.hamqsl.com/solarxml.php', {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/xml, text/xml, */*"
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000)
    });

    if (!res.ok) throw new Error(`N0NBH Server Rejected Connection: ${res.status}`);

    const xml = await res.text();
    solarCache = { timestamp: Date.now(), xml };
    return new NextResponse(xml, {
      headers: {
        "Content-Type": "application/xml",
        "Cache-Control": "public, s-maxage=600, stale-while-revalidate=60"
      }
    });
  } catch (error: any) {
    // Details stay in the server log; clients get a generic error.
    console.error("Solar Fetch Error:", error.message);
    return NextResponse.json({ error: "Failed to fetch solar data" }, { status: 500 });
  }
}
