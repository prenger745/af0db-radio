"use client";
import React, { useEffect, useState } from "react";
import { RadioTower, Rss } from "lucide-react";
import eventsData from "../lib/ses-events.json";

// Visible special event stations ticker for the homepage. Renders from the
// same lib/ses-events.json data file as the /ses-feed.xml RSS route, with
// the same serve-time rule: an event whose end has passed never shows, and
// the window is active events plus anything starting within 30 days. The
// visible set is computed in the browser (and refreshed every minute) so
// ACTIVE NOW states flip at the real start/end times, not at deploy time.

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
const WINDOW_DAYS = 30;

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];

function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

// "MON, DEC 14 · 00:00 UTC" (UTC, matching the RSS feed's convention).
function fmtUtc(iso: string): string {
  const d = new Date(iso);
  return (
    `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()} · ` +
    `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`
  );
}

interface VisibleEvent {
  event: SesEvent;
  active: boolean;
}

function computeVisible(now: Date): VisibleEvent[] {
  const horizon = new Date(now.getTime() + WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const visible = ALL_EVENTS.filter((event) => {
    const start = new Date(event.start);
    const end = new Date(event.end);
    return end >= now && start <= horizon;
  });
  const active = visible
    .filter((event) => new Date(event.start) <= now)
    .sort((a, b) => a.end.localeCompare(b.end));
  const upcoming = visible
    .filter((event) => new Date(event.start) > now)
    .sort((a, b) => a.start.localeCompare(b.start));
  return [
    ...active.map((event) => ({ event, active: true })),
    ...upcoming.map((event) => ({ event, active: false })),
  ];
}

function detailLine(event: SesEvent): string {
  const parts: string[] = [];
  if (event.bands.length) parts.push(event.bands.join("/"));
  if (event.modes.length) parts.push(event.modes.join("/"));
  if (event.frequencies.length) parts.push(`${event.frequencies.join(", ")} MHz`);
  return parts.join(" · ");
}

function TickerItem({ item }: { item: VisibleEvent }) {
  const { event, active } = item;
  const details = detailLine(event);
  return (
    <span className={`ses-item ${active ? "ses-item-active" : "ses-item-upcoming"}`}>
      {active ? (
        <>
          <span className="ses-dot" aria-hidden="true"></span>
          <span className="ses-badge ses-badge-onair">ON AIR</span>
        </>
      ) : (
        <span className="ses-badge ses-badge-upcoming">UPCOMING</span>
      )}
      <span className="ses-callsign">{event.callsign}</span>
      <span className="ses-name">{event.name}</span>
      {details && <span className="ses-details">{details}</span>}
      <span className="ses-when">
        {active ? `ENDS ${fmtUtc(event.end)}` : `STARTS ${fmtUtc(event.start)}`}
      </span>
    </span>
  );
}

export default function SesTicker() {
  // null until mounted: the server render and first client render both show
  // the standby line, then the effect fills in the live set (and re-checks
  // every minute so stations flip to ON AIR / drop off while the page is open).
  const [visible, setVisible] = useState<VisibleEvent[] | null>(null);

  useEffect(() => {
    const update = () => setVisible(computeVisible(new Date()));
    update();
    const t = setInterval(update, 60000);
    return () => clearInterval(t);
  }, []);

  const activeCount = visible ? visible.filter((v) => v.active).length : 0;
  const upcomingCount = visible ? visible.length - activeCount : 0;
  // ~7s per item keeps the scroll at a readable pace regardless of count.
  const durationSec = visible && visible.length > 0 ? Math.max(45, visible.length * 7) : 0;

  return (
    <section className="ses-ticker" aria-label="Special event stations">
      <div className="ses-ticker-head">
        <span className="ses-ticker-title">
          <RadioTower style={{ width: "13px", height: "13px", color: "#00ff66" }} />
          SPECIAL EVENT STATIONS
          {visible !== null && visible.length > 0 && (
            <span className="ses-ticker-counts">
              [ <span style={{ color: "#00ff66" }}>{activeCount} ON AIR</span>
              {" · "}
              <span style={{ color: "#ffaa00" }}>{upcomingCount} UPCOMING</span> ]
            </span>
          )}
        </span>
        <a
          className="ses-feed-link"
          href="/ses-feed.xml"
          target="_blank"
          rel="noopener noreferrer"
          title="Machine-readable RSS feed of these stations (ses:start / ses:end per item)"
        >
          <Rss style={{ width: "12px", height: "12px" }} /> SES RSS FEED
        </a>
      </div>
      <div className="ses-ticker-viewport">
        {visible === null ? (
          <div className="ses-ticker-standby">&gt;&gt; SCANNING SPECIAL EVENT LISTINGS…</div>
        ) : visible.length === 0 ? (
          <div className="ses-ticker-standby">
            NO SPECIAL EVENT STATIONS ON AIR OR STARTING IN THE NEXT 30 DAYS
          </div>
        ) : (
          <div
            className="ses-ticker-track"
            style={{ animationDuration: `${durationSec}s` }}
          >
            {[0, 1].map((copy) => (
              <div className="ses-ticker-copy" key={copy} aria-hidden={copy === 1}>
                {visible.map((item, i) => (
                  <React.Fragment key={`${copy}-${item.event.callsign}-${item.event.start}`}>
                    <TickerItem item={item} />
                    <span className="ses-sep" aria-hidden="true">///</span>
                  </React.Fragment>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
