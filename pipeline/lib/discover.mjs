// Finding the event page (playriftbound.com/en-US/events/<id>) of a scheduled event automatically, so
// its standings can update live. Riot marks premier events "unlisted" in its event search, and links
// to them only once they're underway, so each run during an event's discovery window:
//   1. searches Riot's event search around the venue (needs the venue's coordinates, looked up once
//      on OpenStreetMap), in case the event is listed;
//   2. reads Riot's news index and the news articles naming the event's city for event page links;
// and accepts an event only when its page (or search result) says it's a Regional, Continental or
// World Championship, starting within the event's dates, in its city or near its venue.
import { slugify } from './identity.mjs';

const DAY = 86_400_000;
/** Searching starts this long before an event (Riot may list it early) and stops the day after it. */
const LOOK_AHEAD_DAYS = 14;
/** A venue this close to the found event's location is the same place (for differently spelled cities). */
const NEAR_KM = 60;
const PREMIER_TYPES = ['REGIONAL', 'CONTINENTAL', 'WORLD_CHAMPIONSHIP'];

export const eventPageUrl = (id) => `https://playriftbound.com/en-US/events/${id}`;

// Riot's event search: a persisted query, sent by its ID with the page's client headers. Riot's
// redeploys can change the ID or version; the search then fails and is logged, the rest still runs.
export const SEARCH_API = 'https://playriftbound.com/api/gql';
export const SEARCH_QUERY_ID = '868030f676276bec926c740aada7129713d4097f6e2dd7c3a0451c4fb43852eb';
export const SEARCH_HEADERS = {
  accept: 'application/graphql-response+json,application/json;q=0.9',
  'content-type': 'application/json',
  'apollographql-client-name': 'Esports Web',
  'apollographql-client-version': '89b9141',
};
const SEARCH_RADIUS_M = 80_000;

/** OpenStreetMap's geocoder; one lookup per venue, ever (the result is kept in data/venues.json). */
export const geocodeUrl = (q) => `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ format: 'jsonv2', limit: '1', q })}`;
export const GEOCODE_HEADERS = { 'user-agent': 'riftbound-event-schedule/1.0', accept: 'application/json' };

/** @param {any} body @returns {{ lat: number, lng: number }|null} */
export function coordsFrom(body) {
  const r = Array.isArray(body) ? body[0] : null;
  const lat = Number(r?.lat);
  const lng = Number(r?.lon);
  return r && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

/** "IFEMA Madrid, Madrid, Spain", or the city alone when there's no venue */
export const venueQuery = (e) => [e.venue, e.location || e.city].filter(Boolean).join(', ');

/** Scheduled events that may have an event page by now: no event id yet, within the discovery window. */
export function needingDiscovery(schedule, nowIso) {
  const now = Date.parse(nowIso);
  return schedule.filter((e) => !e.rosterEventId && !e.locatorEventId
    && now >= Date.parse(e.start) - LOOK_AHEAD_DAYS * DAY && now <= Date.parse(e.end) + 2 * DAY);
}

/** The search request for premier events starting from a day before the event, around the venue. */
export function searchUrl(coords, e) {
  const variables = {
    sport: 'rb', first: 20,
    filter: { rb: {
      coords: { latitude: coords.lat, longitude: coords.lng },
      startDate: new Date(Date.parse(e.start) - DAY).toISOString(),
      distanceMeters: SEARCH_RADIUS_M,
      types: PREMIER_TYPES,
    } },
    sortBy: { rb: 'DATE' },
  };
  const q = new URLSearchParams({
    operationName: 'CompeteTournamentSearch',
    variables: JSON.stringify(variables),
    extensions: JSON.stringify({ persistedQuery: { version: 1, sha256Hash: SEARCH_QUERY_ID } }),
  });
  return `${SEARCH_API}?${q}`;
}

/**
 * @typedef {{ id: string, name: string, type: string|null, startsAt: string|null, city: string|null,
 *   lat: number|null, lng: number|null, registered: number }} FoundEvent
 */

/** The events in a search response; throws on API errors so a changed API is logged. */
export function searchResults(body) {
  if (body?.errors?.length) throw new Error(body.errors.map((e) => e.message).join('; '));
  const edges = body?.data?.competeTournamentSearch?.edges;
  if (!Array.isArray(edges)) throw new Error('unexpected search response');
  return edges.map(({ node }) => {
    const t = node?.tournament ?? {};
    return {
      id: String(t.id ?? ''), name: String(t.name ?? ''), type: t.config?.tournamentType ?? null,
      startsAt: t.startsAt ?? null, city: t.tournamentLocation?.city ?? null,
      lat: t.tournamentLocation?.latitude ?? null, lng: t.tournamentLocation?.longitude ?? null,
      registered: (t.registrantCounts ?? []).reduce((a, c) => a + (c.status === 'REGISTERED' ? c.count : 0), 0),
    };
  }).filter((f) => f.id);
}

/** Every event page id linked from a page (also inside its escaped page data). */
export function eventIdsIn(html) {
  return [...new Set([...html.matchAll(/\/events\/(\d{15,20})(?!\d)/g)].map((m) => m[1]))];
}

/**
 * The event's own details from its page: the tournament object holds `"id":"<id>","name":...`,
 * then (fields in alphabetical order) `startsAt` and `tournamentLocation`.
 * @param {string} html @param {string} id @returns {FoundEvent|null}
 */
export function eventFromPage(html, id) {
  const s = html.replace(/\\"/g, '"');
  const at = s.indexOf(`"id":"${id}","name":"`);
  if (at < 0) return null;
  const rest = s.slice(at);
  const name = rest.match(/"name":"([^"]*)"/)?.[1] ?? '';
  const startsAt = rest.match(/"startsAt":"([^"]+)"/)?.[1] ?? null;
  const loc = rest.match(/"tournamentLocation":\{([^}]*)\}/)?.[1] ?? '';
  const num = (k) => { const v = Number(loc.match(new RegExp(`"${k}":(-?[\\d.]+)`))?.[1]); return Number.isFinite(v) ? v : null; };
  const registered = Number(rest.match(/"registrantCounts":\[\{[^\]]*?"count":(\d+)/)?.[1] ?? 0);
  // the type sits in the config object, before the id: the nearest one before it
  const type = [...s.slice(0, at).matchAll(/"tournamentType":"([A-Z_]+)"/g)].pop()?.[1]
    ?? rest.match(/"tournamentType":"([A-Z_]+)"/)?.[1] ?? null;
  return { id, name, type, startsAt, city: loc.match(/"city":"([^"]*)"/)?.[1] ?? null, lat: num('latitude'), lng: num('longitude'), registered };
}

const km = (a, b) => {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
};

/**
 * Is this found event the scheduled one? A premier type, starting within its dates (a day of slack
 * for time zones), in its city or within NEAR_KM of its venue.
 * @param {FoundEvent} f @param {{ city: string, start: string, end: string }} e
 * @param {{ lat: number, lng: number }|null} venue
 */
export function isScheduledEvent(f, e, venue) {
  if (!PREMIER_TYPES.includes(f.type ?? '') || !f.startsAt) return false;
  const day = f.startsAt.slice(0, 10);
  const from = new Date(Date.parse(e.start) - DAY).toISOString().slice(0, 10);
  if (day < from || day > e.end) return false;
  if (f.city && slugify(f.city) === slugify(e.city)) return true;
  return Boolean(venue && f.lat != null && f.lng != null && km(venue, { lat: f.lat, lng: f.lng }) <= NEAR_KM);
}

/** Of several matches (a Continental's open qualifier is its own event), the one with most players. */
export const bestMatch = (found) => [...found].sort((a, b) => b.registered - a.registered || (a.startsAt ?? '').localeCompare(b.startsAt ?? '') || a.id.localeCompare(b.id))[0] ?? null;

/** News article urls from the index whose slug names the city ("eyes-on-madrid-what-to-know"). */
export function cityArticles(indexHtml, city) {
  const c = slugify(city);
  if (!c) return [];
  const urls = new Set();
  for (const m of indexHtml.matchAll(/"(\/en-us\/news\/[a-z0-9-]+\/([a-z0-9-]+))\/?"/g)) {
    if (`-${m[2]}-`.includes(`-${c}-`)) urls.add(`https://playriftbound.com${m[1]}/`);
  }
  return [...urls].sort();
}

/** The schedule with every discovered event id filled in. */
export function withDiscovered(schedule, discovered) {
  return schedule.map((e) => {
    const d = discovered.found?.[e.slug];
    return d && !e.rosterEventId && !e.locatorEventId ? { ...e, rosterEventId: d.rosterEventId } : e;
  });
}
