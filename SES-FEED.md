# AF0DB Special Event Stations Feed

**Feed URL:** https://af0db.radio/ses-feed.xml
**Format:** RSS 2.0 with a small custom namespace (`ses:`), format version 1.
**Maintained by:** AF0DB (Dan McGurk). Questions about the format: open an issue
on this repo.

## What it is

A machine-readable list of amateur radio **special event stations** (SES) —
HF operations on SSB/FT8 (CW-only only for major US events, always labeled) —
compiled from the ARRL special event listings and DX bulletins. Contests are
not included.

The feed contains every event that is **currently active or starts within the
next 30 days**. Events whose end time has passed are removed. The underlying
data file (`lib/ses-events.json` in this repo) is regenerated **daily**, and
the feed endpoint additionally drops already-ended events at serve time, so
the feed is never stale-wrong between regenerations.

## Intended reader semantics

The feed is designed for station software (e.g. a logging/operating app) that
wants to track special event stations automatically:

- When an item's `ses:start` time is reached, treat the station as **active**.
- When its `ses:end` time passes, **remove** the station.
- Items may appear in the feed up to 30 days before they start, so readers
  can show them as "upcoming."
- An item's `<guid>` is `CALLSIGN-YYYY-MM-DD` (callsign + start date) and is
  stable for the life of the event; use it for de-duplication.

## Item format

Standard RSS 2.0 fields:

| Element | Content |
| --- | --- |
| `<title>` | `CALLSIGN — Event Name` |
| `<link>` | Source listing URL (usually the ARRL listing) |
| `<guid>` | `CALLSIGN-YYYY-MM-DD`, `isPermaLink="false"` |
| `<pubDate>` | Date the item was added to the feed (RFC 822) |
| `<description>` | Plain-text summary: start/end in words, bands, modes, frequencies, what the station commemorates, QSL/certificate notes |

Custom namespace elements, declared on the channel as
`xmlns:ses="https://af0db.radio/ns/ses/1.0"`:

| Element | Format | Notes |
| --- | --- | --- |
| `<ses:callsign>` | text | The special event callsign, e.g. `W9VT`, `W1AW/0KS` |
| `<ses:start>` | ISO 8601 UTC, e.g. `2026-12-27T17:00:00Z` | Event start |
| `<ses:end>` | ISO 8601 UTC | Event end; drop the station after this time |
| `<ses:bands>` | comma-separated, e.g. `40m,20m` | Present only when published |
| `<ses:modes>` | comma-separated, e.g. `SSB,FT8` | Present only when published |
| `<ses:frequencies>` | comma-separated MHz values/ranges | Present only when published |

**Date accuracy:** when a listing publishes exact UTC times, `ses:start` /
`ses:end` carry them. When a listing gives dates only, the times are
`00:00:00Z` on the start date and `23:59:59Z` on the end date, and the item's
`<description>` says so.

## Example item

```xml
<item>
  <title>WE7GV — Green Valley Amateur Radio Club Christmas Event</title>
  <link>https://www.arrl.org/special_events/search/page:2/model:Event</link>
  <guid isPermaLink="false">WE7GV-2026-12-27</guid>
  <pubDate>Mon, 14 Dec 2026 00:00:00 GMT</pubDate>
  <description>Green Valley Amateur Radio Club Christmas Event — WE7GV. On air Sun, Dec 27, 2026 17:00 UTC to Sun, Dec 27, 2026 21:00 UTC. Bands: 20m. Modes: SSB. Frequencies (MHz): 14.242, 14.245, 14.247. ...</description>
  <ses:callsign>WE7GV</ses:callsign>
  <ses:start>2026-12-27T17:00:00Z</ses:start>
  <ses:end>2026-12-27T21:00:00Z</ses:end>
  <ses:bands>20m</ses:bands>
  <ses:modes>SSB</ses:modes>
  <ses:frequencies>14.242,14.245,14.247</ses:frequencies>
</item>
```

## Data source for regenerators

`lib/ses-events.json` holds the event list. Each event object has:
`callsign`, `name`, `start`, `end` (ISO 8601 UTC), `bands`, `modes`,
`frequencies` (arrays, empty when not published), `description`, `qsl`,
`source` (listing URL), and `listed` (YYYY-MM-DD the event entered the feed).
The route handler at `app/ses-feed.xml/route.ts` renders the RSS from it.
