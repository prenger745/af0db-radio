import { NextResponse } from 'next/server';
import eventsData from '../../lib/ses-events.json';

export const dynamic = 'force-dynamic';

// RSS 2.0 feed of amateur radio special event stations (SES), rendered
// from lib/ses-events.json. That data file is regenerated daily by the
// ses-reminders job; this handler additionally filters at serve time so
// an event that has already ended is never listed, even between
// regenerations. Format (including the ses: namespace) is documented in
// SES-FEED.md at the repo root.
const FEED_URL = 'https://af0db.radio/ses-feed.xml';
const SITE_URL = 'https://af0db.radio';
const SES_NAMESPACE = 'https://af0db.radio/ns/ses/1.0';
const WINDOW_DAYS = 30;
const CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=60';

interface SesEvent {
  callsign: string;
  name: string;
  start: string;
  end: string;
  bands: string[];
  modes: string[];
  frequencies: string[];
  description: string;
  qsl: string;
  source: string;
  listed: string;
}

const ALL_EVENTS = eventsData.events as SesEvent[];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

// "Mon, Dec 14, 2026 00:00 UTC" — plain-text range shown in descriptions.
function humanDateTime(iso: string): string {
  const d = new Date(iso);
  return (
    `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ` +
    `${d.getUTCDate()}, ${d.getUTCFullYear()} ` +
    `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`
  );
}

function itemDescription(event: SesEvent): string {
  const parts: string[] = [
    `${event.name} — ${event.callsign}. ` +
      `On air ${humanDateTime(event.start)} to ${humanDateTime(event.end)}.`,
  ];
  if (event.bands.length) parts.push(`Bands: ${event.bands.join(', ')}.`);
  if (event.modes.length) parts.push(`Modes: ${event.modes.join(', ')}.`);
  if (event.frequencies.length) {
    parts.push(`Frequencies (MHz): ${event.frequencies.join(', ')}.`);
  }
  if (event.description) parts.push(event.description);
  if (event.qsl) parts.push(`QSL/certificate: ${event.qsl}`);
  return parts.join(' ');
}

function renderItem(event: SesEvent): string {
  const lines: string[] = [
    '    <item>',
    `      <title>${escapeXml(`${event.callsign} — ${event.name}`)}</title>`,
    `      <link>${escapeXml(event.source)}</link>`,
    `      <guid isPermaLink="false">${escapeXml(
      `${event.callsign}-${event.start.slice(0, 10)}`,
    )}</guid>`,
    `      <pubDate>${new Date(`${event.listed}T00:00:00Z`).toUTCString()}</pubDate>`,
    `      <description>${escapeXml(itemDescription(event))}</description>`,
    `      <ses:callsign>${escapeXml(event.callsign)}</ses:callsign>`,
    `      <ses:start>${escapeXml(event.start)}</ses:start>`,
    `      <ses:end>${escapeXml(event.end)}</ses:end>`,
  ];
  if (event.bands.length) {
    lines.push(`      <ses:bands>${escapeXml(event.bands.join(','))}</ses:bands>`);
  }
  if (event.modes.length) {
    lines.push(`      <ses:modes>${escapeXml(event.modes.join(','))}</ses:modes>`);
  }
  if (event.frequencies.length) {
    lines.push(
      `      <ses:frequencies>${escapeXml(event.frequencies.join(','))}</ses:frequencies>`,
    );
  }
  lines.push('    </item>');
  return lines.join('\n');
}

export async function GET() {
  const now = new Date();
  const horizon = new Date(now.getTime() + WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const events = ALL_EVENTS.filter((event) => {
    const start = new Date(event.start);
    const end = new Date(event.end);
    return end >= now && start <= horizon;
  }).sort((a, b) => a.start.localeCompare(b.start));

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!-- AF0DB special event stations feed, format version 1. ' +
      'See SES-FEED.md in https://github.com/prenger745/af0db-radio for the format documentation. -->',
    `<rss version="2.0" xmlns:ses="${SES_NAMESPACE}" xmlns:atom="http://www.w3.org/2005/Atom">`,
    '  <channel>',
    '    <title>AF0DB — Special Event Stations</title>',
    `    <link>${SITE_URL}</link>`,
    '    <description>Amateur radio special event stations (HF, SSB/FT8) that are ' +
      'on the air now or starting within the next 30 days, compiled daily by AF0DB ' +
      'from the ARRL special event listings and DX bulletins. Each item carries ' +
      'machine-readable ses:start and ses:end timestamps (ISO 8601, UTC) so reader ' +
      'software can add a station when its event starts and drop it when it ends.</description>',
    '    <language>en-us</language>',
    `    <lastBuildDate>${now.toUTCString()}</lastBuildDate>`,
    `    <atom:link href="${FEED_URL}" rel="self" type="application/rss+xml"/>`,
    ...events.map(renderItem),
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': CACHE_CONTROL,
    },
  });
}
