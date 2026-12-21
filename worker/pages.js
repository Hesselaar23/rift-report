// Every page of the app is the same index.html; the Worker fills in, per page, the title, the
// description, the link-preview tags and a short readable summary inside #root (which the app
// replaces once it starts). Search engines and link previews then see what the page is about.
// The data comes from small summaries the build writes to data/seo/ (web/scripts/seo.mjs).
import { parseRoute } from '../web/src/lib/route.ts';
import {
  ORIGIN, eventMeta, eventPlayerMeta, eventsMeta, homeMeta, longDate, notFoundTitle, playerMeta, playerShard, playersMeta,
} from '../web/src/lib/pageMeta.ts';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Is this a request for one of the app's pages (not a file)? */
export const isPagePath = (path) => !path.startsWith('/data/') && !path.startsWith('/assets/') && !/\.\w+$/.test(path);

/** index.html with this page's title, description, canonical address and summary. */
export function fillShell(shell, meta, body) {
  const url = ORIGIN + meta.path;
  const set = (html, re, value) => html.replace(re, (_, a, b) => `${a}${esc(value)}${b}`);
  let html = shell;
  html = set(html, /(<title>)[^<]*(<\/title>)/, meta.title);
  html = set(html, /(<meta name="description" content=")[^"]*(")/, meta.description);
  html = set(html, /(<meta property="og:title" content=")[^"]*(")/, meta.title);
  html = set(html, /(<meta property="og:description" content=")[^"]*(")/, meta.description);
  html = set(html, /(<meta property="og:url" content=")[^"]*(")/, url);
  html = set(html, /(<link rel="canonical" href=")[^"]*(")/, url);
  return html.replace('<div id="root"></div>', `<div id="root">${body}</div>`);
}

const a = (path, text) => `<a href="${esc(path)}">${esc(text)}</a>`;
const wrap = (inner) => `<main class="mx-auto max-w-6xl px-5 py-8 space-y-4">${inner}</main>`;
const list = (items) => (items.length ? `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '');

function eventLine(e) {
  const when = [longDate(e.date), e.location].filter(Boolean).join(', ');
  return `${a(`/event/${e.slug}`, e.name)}${when ? ` — ${esc(when)}` : ''}`;
}

const homeBody = (ix) => wrap(
  `<h1>Rift Report</h1><p>${esc(homeMeta(ix).description)}</p>` +
  `<h2>Events</h2>${list(ix.events.map(eventLine))}<p>${a('/players', 'Find a player')}</p>`);

const eventsBody = (ix) => wrap(`<h1>All events</h1><p>${esc(eventsMeta(ix).description)}</p>${list(ix.events.map(eventLine))}`);

const playersBody = (ix) => wrap(`<h1>Players</h1><p>${esc(playersMeta(ix).description)}</p>`);

const eventBody = (e) => wrap(
  `<p>${a('/events', 'All events')}</p><h1>${esc(e.name)}</h1><p>${esc(eventMeta(e).description)}</p>` +
  (e.top.length ? `<h2>Top finishers</h2>${list(e.top.map((t) =>
    `${esc(t.placement)}: ${a(`/event/${e.slug}/player/${t.playerSlug}`, t.player)}${t.legend ? ` — ${esc(t.legend)}` : ''}`))}` : ''));

const playerBody = (p) => wrap(
  `<p>${a('/players', 'All players')}</p><h1>${esc(p.name)}</h1><p>${esc(playerMeta(p).description)}</p>` +
  `<h2>Results</h2>${list(p.results.map((r) =>
    `${a(`/event/${r.eventSlug}/player/${p.slug}`, r.eventName)}: ${esc(r.placement)}${r.record ? ` (${esc(r.record)})` : ''}${r.legend ? ` — ${esc(r.legend)}` : ''}`))}`);

const eventPlayerBody = (p, r) => wrap(
  `<p>${a(`/event/${r.eventSlug}`, r.eventName)}</p><h1>${esc(p.name)}</h1><p>${esc(eventPlayerMeta(p, r).description)}</p>` +
  `<p>${a(`/player/${p.slug}`, `All of ${p.name}'s events`)}</p>`);

const notFound = (path) => ({
  status: 404,
  meta: { title: notFoundTitle, description: 'This page does not exist on Rift Report.', path },
  body: wrap(`<h1>Page not found</h1><p>${a('/', 'Back to Rift Report')}</p>`),
});

/**
 * The page at this path: { status, meta, body }. getJSON(path) reads one of the site's data files
 * (null when it is missing).
 */
export async function pageFor(path, getJSON) {
  const route = parseRoute(path);
  if (route.name === 'notFound') return notFound(path);
  const ix = await getJSON('/data/seo/events.json');
  if (!ix) return { status: 200, meta: null, body: '' }; // no summaries (a dev build): the plain page
  const ok = (meta, body) => ({ status: 200, meta, body });
  const player = async (slug) => (await getJSON(`/data/seo/players/${playerShard(slug)}.json`))?.[slug] ?? null;
  switch (route.name) {
    case 'home': return ok(homeMeta(ix), homeBody(ix));
    case 'events': return ok(eventsMeta(ix), eventsBody(ix));
    case 'players': return ok(playersMeta(ix), playersBody(ix));
    case 'event': {
      const e = ix.events.find((x) => x.slug === route.slug);
      return e ? ok(eventMeta(e), eventBody(e)) : notFound(path);
    }
    case 'player': {
      const p = await player(route.slug);
      return p ? ok(playerMeta(p), playerBody(p)) : notFound(path);
    }
    case 'eventPlayer': {
      const p = await player(route.player);
      const r = p?.results.find((x) => x.eventSlug === route.slug);
      return r ? ok(eventPlayerMeta(p, r), eventPlayerBody(p, r)) : notFound(path);
    }
  }
}
