// Upcoming premier events. Riot announces them in organized-play news articles, as a table with
// Dates | Event | Venue | City columns ("February 12-14, 2027 | Riftbound Regional Philadelphia | ...").
// data/schedule.json holds hand-written entries: dates from other sources (confirmed: false) and
// event ids for live updates. An announced event replaces a hand-written entry for the same city
// and dates, keeping that entry's event ids and slug.
import { htmlToText } from './cards.mjs';
import { slugify, cmp } from './identity.mjs';

const ORIGIN = 'https://playriftbound.com';
const RESULTS_SLUG = /(top-decks|best-decks|best-ofs)/;
const DAY = 86_400_000;

/**
 * @typedef {'RC'|'RQ'|'SIDE'|'REGIONAL'|'CONTINENTAL'} Kind
 * @typedef {{ slug: string, name: string, kind: Kind, city: string, location: string, venue?: string,
 *   start: string, end: string, set?: string, confirmed: boolean, source?: string,
 *   rosterEventId?: string, locatorEventId?: string }} ScheduleEntry
 * @typedef {{ name: string, kind: Kind, city: string, location: string, venue: string,
 *   start: string, end: string, set?: string }} AnnouncedEvent
 */

/** @param {string} html @returns {string} */
function nextData(html) {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  return m ? m[1] : '';
}

/** Organized-play articles that aren't results articles: where events are announced. */
export function listAnnouncementArticles(newsHtml) {
  const bySlug = new Map();
  for (const m of nextData(newsHtml).matchAll(/"(\/en-us\/news\/organizedplay\/([a-z0-9-]+))\/?"/g)) {
    const [, path, slug] = m;
    if (!RESULTS_SLUG.test(slug) && !bySlug.has(slug)) bySlug.set(slug, { slug, url: `${ORIGIN}${path}/` });
  }
  return [...bySlug.values()].sort((a, b) => cmp(a.slug, b.slug));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n) => String(n).padStart(2, '0');

/** "February 12" / "14, 2027" / "March 1, 2027" → its parts; null when it isn't a date. */
function datePart(s) {
  const m = s.trim().match(/^(?:([A-Za-z]{3,})\.?\s+)?(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?$/);
  if (!m) return null;
  const month = m[1] ? MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1 : null;
  if (month === 0) return null;
  return { month, day: Number(m[2]), year: m[3] ? Number(m[3]) : null };
}

/**
 * "February 12-14, 2027", "February 26 - March 1, 2027", "December 30, 2027 - January 1, 2028" or
 * "March 5, 2027" → ISO dates. Null when the text has no month or no year.
 * @param {string} text @returns {{ start: string, end: string }|null}
 */
export function parseDateRange(text) {
  const parts = text.replace(/\s+/g, ' ').trim().split(/\s*[-–—]\s*|\s+to\s+/);
  if (parts.length > 2) return null;
  const a = datePart(parts[0]);
  const b = parts[1] ? datePart(parts[1]) : a;
  if (!a?.month || !b) return null;
  const endMonth = b.month ?? a.month;
  const endYear = b.year ?? a.year;
  if (!endYear) return null;
  const startYear = a.year ?? (a.month > endMonth ? endYear - 1 : endYear);
  const start = `${startYear}-${pad(a.month)}-${pad(a.day)}`;
  const end = `${endYear}-${pad(endMonth)}-${pad(b.day)}`;
  if (Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end)) || end < start) return null;
  return { start, end };
}

/** @param {string} name @returns {Kind|null} */
export function kindOfName(name) {
  if (/Continental/i.test(name)) return 'CONTINENTAL';
  if (/Regional Championship/i.test(name)) return 'RC';
  if (/Regional Qualifier|\bRQ\b/i.test(name)) return 'RQ';
  if (/Regional/i.test(name)) return 'REGIONAL';
  return null;
}

/** The city from "Riftbound Regional Philadelphia", else the first part of "Philadelphia, PA, USA". */
function cityOf(name, location) {
  const m = name && name.match(/(?:Regional(?: Championship| Qualifier)?|Continental)\s+(?:of\s+)?(.+)$/i);
  return (m ? m[1] : location.split(',')[0]).trim();
}

/**
 * Every premier event in an article's tables (a header row naming Dates and Event columns).
 * @param {string} html @param {string} url
 * @returns {{ url: string, title: string|null, published: string|null, events: AnnouncedEvent[] }|null}
 */
export function parseScheduleArticle(html, url) {
  const data = nextData(html);
  if (!data) return null;
  let title = null;
  let published = null;
  const bodies = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (o.type === 'articleMasthead') {
      title ??= typeof o.title === 'string' ? o.title : null;
      published ??= typeof o.publishDate === 'string' ? o.publishDate.slice(0, 10) : null;
    }
    if (typeof o.richText?.body === 'string') bodies.push(o.richText.body);
    for (const v of Object.values(o)) walk(v);
  };
  walk(JSON.parse(data));

  const events = [];
  const body = bodies.join('\n');
  for (const t of body.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    // tables without an Event column ("Set | Dates | City | Venue | Hashtag") follow a heading naming the kind
    const before = htmlToText(body.slice(Math.max(0, t.index - 1500), t.index));
    const lastKind = [...before.matchAll(/Continental|Regional/gi)].pop()?.[0] ?? '';
    const rows = [...t[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
      .map((r) => [...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => htmlToText(c[1]).replace(/\n/g, ' ').trim()));
    let cols = null;
    for (const cells of rows) {
      const find = (re) => cells.findIndex((c) => re.test(c));
      if (!cols) {
        const dates = find(/^dates?$/i);
        const event = find(/^(event|event name|tournament)$/i);
        const city = find(/^(city|location)$/i);
        if (dates >= 0 && (event >= 0 || city >= 0)) {
          cols = { dates, event, city, venue: find(/^venue$/i), set: find(/^set$/i), hashtag: find(/^hashtags?$/i) };
        }
        continue;
      }
      const cell = (i) => (i >= 0 ? cells[i] ?? '' : '');
      const range = parseDateRange(cell(cols.dates));
      const location = cell(cols.city);
      const tag = cell(cols.hashtag);
      const kind = cols.event >= 0 ? kindOfName(cell(cols.event))
        : /^#RBC|^#RC/i.test(tag) ? 'CONTINENTAL' : /^#RBR/i.test(tag) ? 'REGIONAL' : kindOfName(lastKind);
      if (!range || !kind || (cols.event < 0 && !location)) continue;
      const city = cityOf(cell(cols.event), location);
      const name = cell(cols.event) || `Riftbound ${kind === 'CONTINENTAL' ? 'Continental' : kind === 'RC' ? 'Regional Championship' : 'Regional'} ${city}`;
      events.push({
        name, kind, city, location, venue: cell(cols.venue), ...range,
        ...(cell(cols.set) ? { set: cell(cols.set) } : {}),
      });
    }
  }
  return { url, title, published, events };
}

/** "https://playriftbound.com/en-US/events/1176…" or the bare id → the id */
export const eventIdOf = (v) => String(v).match(/events\/(\d{6,})/)?.[1] ?? String(v).trim();

const sameCity = (a, b) => slugify(a) === slugify(b);
const near = (a, b, days) => Math.abs(Date.parse(a) - Date.parse(b)) <= days * DAY;

/** "philadelphia-regional-2027" */
export const scheduleSlug = (e) => `${slugify(e.city)}-${e.kind === 'CONTINENTAL' ? 'continental' : e.kind === 'REGIONAL' ? 'regional' : e.kind.toLowerCase()}-${e.start.slice(0, 4)}`;

/**
 * The hand-written entries with every announced event in: an announced event takes the place of a
 * hand-written one in the same city within a month, keeping its slug and event ids.
 * @param {ScheduleEntry[]} hand
 * @param {{ url: string, events: AnnouncedEvent[] }[]} articles
 * @returns {ScheduleEntry[]}
 */
export function mergeSchedule(hand, articles) {
  const out = hand.map((e) => (e.rosterEventId ? { ...e, rosterEventId: eventIdOf(e.rosterEventId) } : { ...e }));
  for (const a of articles) {
    for (const ev of a.events) {
      const i = out.findIndex((e) => sameCity(e.city, ev.city) && near(e.start, ev.start, 31));
      const prev = i >= 0 ? out[i] : null;
      // a second article on the same event (an update) doesn't undo a hand-confirmed entry's ids
      const merged = {
        ...prev,
        slug: prev?.slug ?? scheduleSlug(ev),
        name: ev.name, kind: ev.kind, city: ev.city, location: ev.location || prev?.location || ev.city,
        ...(ev.venue || prev?.venue ? { venue: ev.venue || prev?.venue } : {}),
        ...(ev.set || prev?.set ? { set: ev.set || prev?.set } : {}),
        start: ev.start, end: ev.end, confirmed: true, source: a.url,
      };
      if (i >= 0) out[i] = merged;
      else out.push(merged);
    }
  }
  return out.sort((x, y) => cmp(x.start, y.start) || cmp(x.slug, y.slug));
}

/**
 * When an event can be going on somewhere: from the start date's midnight at UTC+14 to the end
 * date's midnight at UTC-12. The dates are local to the venue, which may be anywhere.
 * @param {{ start: string, end: string }} e @returns {{ from: string, to: string }}
 */
export function liveWindow(e) {
  return {
    from: new Date(Date.parse(e.start) - 14 * 3_600_000).toISOString(),
    to: new Date(Date.parse(e.end) + DAY + 12 * 3_600_000).toISOString(),
  };
}

/**
 * Registry entries for scheduled events that have an event id (so their standings are fetched),
 * added once; an entry that already exists (by slug or event id) is left as its owner wrote it.
 * @param {{ entries: any[] }} registry @param {ScheduleEntry[]} schedule
 * @returns {{ registry: { entries: any[] }, added: any[] }}
 */
export function registryFromSchedule(registry, schedule) {
  const added = [];
  const entries = [...registry.entries];
  for (const s of schedule) {
    if (!s.rosterEventId && !s.locatorEventId) continue;
    const exists = entries.some((e) => e.slug === s.slug
      || (s.rosterEventId && e.rosterEventId === s.rosterEventId)
      || (s.locatorEventId && e.locatorEventId === s.locatorEventId));
    if (exists) continue;
    const entry = {
      slug: s.slug, name: s.name, kind: s.kind, city: s.city, location: s.venue ? `${s.venue}, ${s.location}` : s.location,
      date: s.start, endDate: s.end,
      ...(s.rosterEventId ? { rosterEventId: s.rosterEventId } : {}),
      ...(s.locatorEventId ? { locatorEventId: s.locatorEventId } : {}),
    };
    entries.push(entry);
    added.push(entry);
  }
  return { registry: { ...registry, entries }, added };
}

const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);

/**
 * When an update should run every few minutes: every scheduled event, and every registry event with
 * an event id whose standings aren't final, from its live window's start to its end. Finished
 * events (final standings) and windows already over are left out.
 * @param {ScheduleEntry[]} schedule @param {any[]} entries registry entries
 * @param {Record<string, { status?: string }>} standings @param {string} nowIso
 * @returns {{ windows: { slug: string, from: string, to: string }[] }}
 */
export function liveWindows(schedule, entries, standings, nowIso) {
  const done = (slug) => standings[slug]?.status === 'COMPLETED';
  const bySlug = new Map();
  for (const s of schedule) if (!done(s.slug)) bySlug.set(s.slug, { slug: s.slug, ...liveWindow(s) });
  for (const e of entries) {
    if (!e.date || (!e.rosterEventId && !e.locatorEventId) || done(e.slug) || bySlug.has(e.slug)) continue;
    bySlug.set(e.slug, { slug: e.slug, ...liveWindow({ start: e.date, end: e.endDate ?? addDays(e.date, 2) }) });
  }
  const windows = [...bySlug.values()].filter((w) => w.to >= nowIso).sort((a, b) => cmp(a.from, b.from) || cmp(a.slug, b.slug));
  return { windows };
}
