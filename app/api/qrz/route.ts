import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// The dashboard only ever displays the 23 most recent QSOs (table + globe
// arcs). The full logbook ADIF is parsed here on the server and never sent
// to the client: callers get just the recent slice plus the STATUS totals.
const RECENT_QSO_LIMIT = 23;
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=60';

interface RecentQso {
  callsign: string;
  date: string;
  time: string;
  band: string;
  mode: string;
  rstS: string;
  rstR: string;
  grid: string;
  country: string;
  qslRcvd: string;
  lotwRcvd: string;
  eqslRcvd: string;
  qrzRcvd: string;
  lat: number;
  lng: number;
}

interface QrzPayload {
  qsos: RecentQso[];
  count: string | null;
  confirmed: string | null;
  dxcc: string | null;
}

let qrzCache: { timestamp: number; payload: QrzPayload } | null = null;

function gridToLatLng(grid: string): { lat: number; lng: number } | null {
  if (!grid || grid.length < 4) return null;
  const g = grid.toUpperCase();
  const lonField = (g.charCodeAt(0) - 65) * 20 - 180;
  const latField = (g.charCodeAt(1) - 65) * 10 - 90;
  const lonSquare = parseInt(g.charAt(2), 10) * 2;
  const latSquare = parseInt(g.charAt(3), 10) * 1;
  if (isNaN(lonField) || isNaN(latField) || isNaN(lonSquare) || isNaN(latSquare)) {
    return null;
  }
  return { lat: latField + latSquare + 0.5, lng: lonField + lonSquare + 1 };
}

function parseRecentQsos(fetchText: string): RecentQso[] {
  // QRZ returns the ADIF HTML-escaped inside its key=value response.
  const cleanText = fetchText.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const adifContent = cleanText.includes('ADIF=') ? cleanText.split(/ADIF=/i)[1] : cleanText;

  const parsed: RecentQso[] = [];
  for (const record of adifContent.split(/<eor>/i)) {
    if (!record.trim()) continue;
    const extractTag = (tag: string) => {
      const m = record.match(new RegExp(`<${tag}:\\d+>([^<]*)`, 'i'));
      return m ? m[1].trim() : '';
    };

    const call = extractTag('call');
    if (!call) continue;

    const rD = extractTag('qso_date');
    const date = rD.length === 8 ? `${rD.substring(0, 4)}-${rD.substring(4, 6)}-${rD.substring(6, 8)}` : rD;
    const rT = extractTag('time_on');
    const time = rT.length >= 4 ? `${rT.substring(0, 2)}:${rT.substring(2, 4)}` : rT;

    const grid = extractTag('gridsquare') || '—';
    const rawLatStr = extractTag('lat');
    const rawLngStr = extractTag('lon');

    let lat = 0;
    let lng = 0;
    if (rawLatStr && rawLngStr) {
      const latParts = rawLatStr.match(/([NS])\s*(\d+)\s+([\d.]+)/i);
      const lngParts = rawLngStr.match(/([EW])\s*(\d+)\s+([\d.]+)/i);
      if (latParts && lngParts) {
        lat = parseInt(latParts[2], 10) + parseFloat(latParts[3]) / 60;
        if (latParts[1].toUpperCase() === 'S') lat *= -1;
        lng = parseInt(lngParts[2], 10) + parseFloat(lngParts[3]) / 60;
        if (lngParts[1].toUpperCase() === 'W') lng *= -1;
      }
    }
    if (lat === 0 && lng === 0) {
      const fromGrid = gridToLatLng(grid);
      if (fromGrid) {
        lat = fromGrid.lat;
        lng = fromGrid.lng;
      }
    }

    parsed.push({
      callsign: call.toUpperCase().replace(/0/g, 'Ø'),
      date,
      time,
      band: extractTag('band') || '—',
      mode: extractTag('mode') || '—',
      rstS: extractTag('rst_sent') || '59',
      rstR: extractTag('rst_rcvd') || '59',
      grid,
      country: extractTag('country'),
      qslRcvd: extractTag('qsl_rcvd').toUpperCase(),
      lotwRcvd: extractTag('lotw_qsl_rcvd').toUpperCase(),
      eqslRcvd: extractTag('eqsl_qsl_rcvd').toUpperCase(),
      qrzRcvd: extractTag('qrzcom_qsl_rcvd').toUpperCase(),
      lat,
      lng,
    });
  }

  parsed.sort((a, b) => {
    const dA = `${a.date.replace(/-/g, '')}T${a.time.replace(/:/g, '')}`;
    const dB = `${b.date.replace(/-/g, '')}T${b.time.replace(/:/g, '')}`;
    return dB.localeCompare(dA);
  });

  return parsed.slice(0, RECENT_QSO_LIMIT);
}

async function fetchQrzPayload(apiKey: string): Promise<QrzPayload> {
  // 1. FETCH STATUS AGGREGATES
  const statusUrl = `https://logbook.qrz.com/api?KEY=${apiKey}&ACTION=STATUS`;
  const statusRes = await fetch(statusUrl, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!statusRes.ok) {
    throw new Error(`QRZ STATUS request failed with HTTP ${statusRes.status}`);
  }
  const statusText = await statusRes.text();

  const statusData: Record<string, string> = {};
  statusText.split('&').forEach((pair) => {
    const [key, value] = pair.split('=');
    if (key && value) {
      statusData[key.toLowerCase()] = value;
    }
  });

  // QRZ reports application-level failures in the RESULT field even on an
  // HTTP 200 response; anything other than RESULT=OK is an upstream failure.
  if (statusData.result && statusData.result.toUpperCase() !== 'OK') {
    throw new Error(`QRZ STATUS failed: ${statusData.reason || statusData.result}`);
  }

  // 2. FETCH ADIF RECORDS (parsed server-side; raw ADIF never leaves the server)
  const fetchUrl = `https://logbook.qrz.com/api?KEY=${apiKey}&ACTION=FETCH`;
  const fetchRes = await fetch(fetchUrl, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!fetchRes.ok) {
    throw new Error(`QRZ FETCH request failed with HTTP ${fetchRes.status}`);
  }
  const fetchText = await fetchRes.text();

  // The RESULT field lives in the key=value prefix ahead of the ADIF payload.
  const fetchMeta = fetchText.split(/ADIF=/i)[0];
  const fetchResult = fetchMeta.match(/RESULT=([^&]*)/i);
  if (fetchResult && fetchResult[1].trim().toUpperCase() !== 'OK') {
    const fetchReason = fetchMeta.match(/REASON=([^&]*)/i);
    throw new Error(`QRZ FETCH failed: ${fetchReason ? fetchReason[1].trim() : fetchResult[1].trim()}`);
  }

  return {
    qsos: parseRecentQsos(fetchText),
    count: statusData.count || null,
    confirmed: statusData.cqsl || statusData.confirmed || null,
    dxcc: statusData.dxcc_count || statusData.dxcc || null,
  };
}

export async function GET() {
  try {
    const apiKey = process.env.QRZ_LOGBOOK_API_KEY;

    if (!apiKey) {
      throw new Error('QRZ_LOGBOOK_API_KEY environment variable is missing.');
    }

    const now = Date.now();
    if (qrzCache && now - qrzCache.timestamp < CACHE_TTL_MS) {
      return NextResponse.json(qrzCache.payload, {
        headers: { 'Cache-Control': CACHE_CONTROL },
      });
    }

    let payload: QrzPayload;
    try {
      payload = await fetchQrzPayload(apiKey);
    } catch (upstreamError: any) {
      // Upstream QRZ failure: answer 502 with the generic client message and
      // do NOT cache the failure as an empty logbook.
      console.error('QRZ Proxy Error:', upstreamError.message);
      return NextResponse.json({ error: 'QRZ Proxy Offline' }, { status: 502 });
    }
    qrzCache = { timestamp: now, payload };

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': CACHE_CONTROL },
    });
  } catch (error: any) {
    console.error('QRZ Proxy Error:', error.message);
    return NextResponse.json({ error: 'QRZ Proxy Offline' }, { status: 500 });
  }
}
