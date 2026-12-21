#!/usr/bin/env node
// Daily updater: discover official results articles, scrape the new/changed ones, keep the
// committed caches in data/, and regenerate the site's data files in web/.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArticleTables } from './lib/parse.mjs';
import { INDEX_URL, listResultsArticles, indexTruncated, parseRoster, contentHash } from './lib/official.mjs';
import { playerKey, suspectDuplicates } from './lib/identity.mjs';
import { upsertFromArticle } from './lib/registry.mjs';
import { buildSite } from './lib/site.mjs';
import { GALLERY_URL, parseGallery, buildCardIndex, buildLegendCodes, buildCardDetails } from './lib/cards.mjs';
import { RULES_NEWS_URL, findErrataArticles, parseErrataArticle } from './lib/errata.mjs';
import { cardsForSite } from './lib/cardinfo.mjs';
import { riftHuntPictures, RIFTHUNT_BULK, RIFTHUNT_HEADERS } from './lib/rifthunt.mjs';
import { fetchPriceGroups, buildPriceIndex, buildCodePriceIndex, buildExtraVersions, normCode, PRICES_UPDATED_URL, ECB_RATES_URL, parseEcbUsdRate } from './lib/prices.mjs';
import { parseStandings, STANDINGS_VERSION } from './lib/standings.mjs';
import { deckUrl, deckTextFrom, DECK_HEADERS } from './lib/eventdecks.mjs';
import { fetchLocatorEvent, standingsFromLocator, LOCATOR_VERSION } from './lib/locator.mjs';
import { listAnnouncementArticles, parseScheduleArticle, mergeSchedule, registryFromSchedule, liveWindows } from './lib/schedule.mjs';
import {
  needingDiscovery, withDiscovered, venueQuery, geocodeUrl, GEOCODE_HEADERS, coordsFrom, searchUrl, SEARCH_HEADERS, searchResults,
  eventIdsIn, cityArticles, eventPageUrl, eventFromPage, isScheduledEvent, bestMatch,
} from './lib/discover.mjs';

/** Pause between deck requests, so a 400-player event doesn't hammer Riot's API. */
const DECK_PAUSE_MS = 150;
/** This many failed deck requests in a row means the API changed: stop for this run. */
const DECK_MAX_FAILURES = 5;

/** Fewer cards than this means the gallery page changed shape; keep the cached art instead. */
const MIN_GALLERY_CARDS = 500;
/** The real gallery has ~145 legends and ~76 battlefields; far fewer means a field was renamed. */
const MIN_GALLERY_LEGENDS = 30;
const MIN_GALLERY_LANDSCAPE = 30;

/** The art index with each card's version count, energy (e) and power (p) taken from the site's card
 *  file: decklists show the count and are sorted by cost. */
export function withCardFacts(index, siteCards) {
  return Object.fromEntries(Object.entries(index).map(([k, a]) => {
    const { versions: _old, e: _e, p: _p, ...art } = a;
    const c = siteCards[a.img];
    const n = c?.versions?.length ?? 0;
    const energy = Number(c?.energy);
    const power = Number(c?.power);
    return [k, {
      ...art,
      ...(n > 1 ? { versions: n } : {}),
      ...(c?.energy != null && Number.isFinite(energy) ? { e: energy } : {}),
      ...(c?.power != null && Number.isFinite(power) ? { p: power } : {}),
    }];
  }));
}

/** The shape of data/prices.json; see the prices step. */
const PRICES_FORMAT = 2;

const readJSON = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback);
const toText = (x) => JSON.stringify(x, null, 1) + '\n';
/** Write only when the content differs, so an unchanged run leaves every file untouched. */
function writeJSON(path, value) {
  const text = toText(value);
  if (existsSync(path) && readFileSync(path, 'utf8') === text) return false;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return true;
}

/**
 * @param {{ loadIndexHtml: () => Promise<string>,
 *   scrapeArticle: (url: string) => Promise<{ title: string, lead: string, published: string|null, tables: string[][][] }>,
 *   fetchText: (url: string) => Promise<string>, dataDir: string, outDir: string, log: (m: string) => void,
 *   fetchJSON?: (url: string, headers: Record<string, string>) => Promise<any>,
 *   sleep?: (ms: number) => Promise<void>, now?: () => string }} deps
 */
export async function runUpdate(deps) {
  const { loadIndexHtml, scrapeArticle, fetchText, dataDir, outDir, log } = deps;
  const now = deps.now ?? (() => new Date().toISOString());

  // Nothing is written until the index has loaded and listed articles.
  const indexHtml = await loadIndexHtml();
  const listed = listResultsArticles(indexHtml);
  if (!listed.length) throw new Error('Index lists no results articles — the news page layout probably changed.');
  if (indexTruncated(indexHtml)) log('warning: the news index has more items than one page shows; older articles may be missed');

  const regPath = join(dataDir, 'events.registry.json');
  let registry = readJSON(regPath, { entries: [] });
  const aliases = readJSON(join(dataDir, 'aliases.json'), {});
  const prefixes = readJSON(join(dataDir, 'team-prefixes.json'), []);
  const articlesDir = join(dataDir, 'articles');

  const result = { changed: [], added: [], unparseable: [], failed: [], suspects: [], standings: [], decklists: [] };
  const pending = [];
  for (const { slug, url } of listed) {
    let page;
    try {
      page = await scrapeArticle(url);
    } catch (err) {
      log(`failed: ${slug} (${err.message}) — keeping the cached version`);
      result.failed.push(slug);
      continue;
    }
    pending.push({ slug, url, page });
  }
  if (result.failed.length === listed.length) throw new Error(`all ${listed.length} articles failed to load`);

  for (const { slug, url, page } of pending) {
    const cachePath = join(articlesDir, `${slug}.json`);
    const existing = readJSON(cachePath, null);
    const parsed = parseArticleTables(page.tables);
    const hash = contentHash(parsed);
    const meta = { articleSlug: slug, url, hash, title: page.title, lead: page.lead, published: page.published };
    // Every results article so far has a legend table and decks; missing either means the layout changed.
    if (!parsed.decks.length || !parsed.legendMeta.length) {
      result.unparseable.push(slug);
      const why = !parsed.decks.length ? 'no decks found' : 'no legend table found';
      log(`unparseable: ${slug} (${why})${existing?.status === 'ok' ? ' — keeping the cached version' : ''}`);
      if (!existing || (existing.status !== 'ok' && existing.hash !== hash)) {
        writeJSON(cachePath, { ...meta, status: 'unparseable', ...parsed, capturedAt: now() });
      }
    } else if (!existing || existing.hash !== hash || existing.status !== 'ok') {
      writeJSON(cachePath, { ...meta, status: 'ok', ...parsed, capturedAt: now() });
      result.changed.push(slug);
    }
    const up = upsertFromArticle(registry, { articleSlug: slug, title: page.title, lead: page.lead, published: page.published });
    if (up.added) {
      registry = up.registry;
      result.added.push(slug);
      log(`new event: ${up.added.name} (${up.added.slug}, ${up.added.kind}) — check data/events.registry.json`);
    } else if (up.linked) {
      registry = up.registry;
      result.added.push(slug);
      log(`results article ${slug} linked to ${up.linked}`);
    } else if (up.waiting) {
      log(`Best Ofs article ${slug}: no ${up.waiting} championship listed yet — it joins that event once it is`);
    }
  }
  if (result.added.length) writeJSON(regPath, registry);

  // Upcoming events, from Riot's organized-play announcements: an article is read once, and one that
  // announced events is read again every run (Riot adds events to them). Any problem keeps the cache.
  const announcementsDir = join(dataDir, 'announcements');
  for (const { slug, url } of listAnnouncementArticles(indexHtml)) {
    const path = join(announcementsDir, `${slug}.json`);
    const saved = readJSON(path, null);
    if (saved && !saved.events.length) continue;
    try {
      const parsed = parseScheduleArticle(await fetchText(url), url);
      if (!parsed) throw new Error('no article data in the page');
      if (saved?.events.length && !parsed.events.length) throw new Error('its events table is gone (page layout changed?)');
      if (writeJSON(path, parsed) && parsed.events.length) log(`schedule: ${parsed.title} (${parsed.events.length} events)`);
    } catch (err) {
      log(`schedule: ${url} failed (${err.message})${saved ? ' — keeping the cached version' : ' — will try again next run'}`);
    }
  }
  const announcements = existsSync(announcementsDir)
    ? readdirSync(announcementsDir).filter((f) => f.endsWith('.json')).map((f) => readJSON(join(announcementsDir, f)))
      .filter((a) => a.events.length).sort((a, b) => (a.published ?? '').localeCompare(b.published ?? '') || a.url.localeCompare(b.url))
    : [];
  const discoveredPath = join(dataDir, 'discovered-events.json');
  const discovered = readJSON(discoveredPath, { found: {}, rejected: [] });
  let schedule = withDiscovered(mergeSchedule(readJSON(join(dataDir, 'schedule.json'), { entries: [] }).entries, announcements), discovered);

  // Event pages of scheduled events, found automatically from two weeks before each event until it
  // ends (pipeline/lib/discover.mjs): Riot's event search around the venue, and event page links in
  // the news. A found id goes to data/discovered-events.json, and from there into the registry.
  const todo = needingDiscovery(schedule, now());
  if (todo.length) {
    const venuesPath = join(dataDir, 'venues.json');
    const venues = readJSON(venuesPath, {});
    const rejected = new Set(discovered.rejected);
    const pages = new Map();
    const pageEvent = async (id) => {
      if (!pages.has(id)) {
        let f = null;
        try { f = eventFromPage(await fetchText(eventPageUrl(id)), id); } catch (err) { log(`event page ${id} failed (${err.message})`); }
        pages.set(id, f);
      }
      return pages.get(id);
    };
    const newsIds = eventIdsIn(indexHtml);
    for (const e of todo) {
      const matches = [];
      const q = venueQuery(e);
      if (deps.fetchJSON) {
        try {
          if (venues[e.slug]?.query !== q) {
            const c = coordsFrom(await deps.fetchJSON(geocodeUrl(q), GEOCODE_HEADERS));
            venues[e.slug] = c ? { query: q, ...c } : { query: q, missing: true };
            if (!c) log(`event search: no map location for "${q}"`);
          }
          const v = venues[e.slug];
          if (!v.missing) {
            for (const f of searchResults(await deps.fetchJSON(searchUrl(v, e), SEARCH_HEADERS))) {
              if (isScheduledEvent(f, e, v)) matches.push({ ...f, via: 'event search' });
            }
          }
        } catch (err) {
          log(`event search: ${e.slug} failed (${err.message})`);
        }
      }
      const ids = new Set(newsIds);
      for (const url of cityArticles(indexHtml, e.city)) {
        try {
          for (const id of eventIdsIn(await fetchText(url))) ids.add(id);
        } catch (err) {
          log(`event search: ${url} failed (${err.message})`);
        }
      }
      for (const id of ids) {
        if (rejected.has(id) || matches.some((m) => m.id === id)) continue;
        const f = await pageEvent(id);
        if (f && isScheduledEvent(f, e, venues[e.slug]?.missing ? null : venues[e.slug] ?? null)) matches.push({ ...f, via: 'news link' });
      }
      const best = bestMatch(matches);
      if (best) {
        discovered.found[e.slug] = { rosterEventId: best.id, name: best.name, via: best.via, foundAt: now() };
        log(`event page found: ${e.name} → ${eventPageUrl(best.id)} (${best.via})`);
      }
    }
    // linked pages that aren't a premier event, or one long over, are never fetched again
    const cutoff = new Date(Date.parse(now()) - 3 * 86_400_000).toISOString();
    const used = new Set(Object.values(discovered.found).map((d) => d.rosterEventId));
    for (const [id, f] of pages) {
      if (f && !used.has(id) && (!['REGIONAL', 'CONTINENTAL', 'WORLD_CHAMPIONSHIP'].includes(f.type ?? '') || (f.startsAt ?? '') < cutoff)) rejected.add(id);
    }
    writeJSON(discoveredPath, { found: discovered.found, rejected: [...rejected].sort() });
    writeJSON(venuesPath, venues);
    schedule = withDiscovered(schedule, discovered);
  }
  const fromSchedule = registryFromSchedule(registry, schedule);
  if (fromSchedule.added.length) {
    registry = fromSchedule.registry;
    writeJSON(regPath, registry);
    for (const e of fromSchedule.added) log(`new event from the schedule: ${e.name} (${e.slug})`);
  }

  // Event pages (hand-supplied event id): the roster once, and the standings until the event is completed.
  const rosters = {};
  const standings = {};
  for (const e of registry.entries) {
    const rosterPath = join(dataDir, 'rosters', `${e.slug}.json`);
    const standingsPath = join(dataDir, 'standings', `${e.slug}.json`);
    if (existsSync(rosterPath)) rosters[e.slug] = readJSON(rosterPath);
    if (existsSync(standingsPath)) standings[e.slug] = readJSON(standingsPath);
    const needRoster = !rosters[e.slug];
    const saved = standings[e.slug];
    const needStandings = saved?.status !== 'COMPLETED' || saved?.version !== STANDINGS_VERSION;
    if (!e.rosterEventId || (!needRoster && !needStandings)) continue;
    let html;
    try {
      html = await fetchText(`https://playriftbound.com/en-US/events/${e.rosterEventId}`);
    } catch (err) {
      log(`event page failed: ${e.slug} (${err.message})`);
      continue;
    }
    if (needRoster) {
      const players = parseRoster(html);
      if (players.length) {
        rosters[e.slug] = { eventId: e.rosterEventId, players };
        writeJSON(rosterPath, rosters[e.slug]);
        log(`roster: ${e.slug} (${players.length} players)`);
      } else log(`roster: ${e.slug} has no players listed yet`);
    }
    if (needStandings) {
      const parsed = parseStandings(html);
      if (parsed?.players.length) {
        standings[e.slug] = { eventId: e.rosterEventId, version: STANDINGS_VERSION, ...parsed };
        if (writeJSON(standingsPath, standings[e.slug])) {
          result.standings.push(e.slug);
          log(`standings: ${e.slug} (${parsed.status}, ${parsed.players.length} players)`);
        }
      }
    }
  }

  const sleep = deps.sleep ?? ((ms) => new Promise((done) => setTimeout(done, ms)));

  // Events on the old organized-play site (hand-supplied locatorEventId): standings until completed.
  for (const e of registry.entries) {
    if (!e.locatorEventId || !deps.fetchJSON) continue;
    const saved = standings[e.slug];
    if (saved?.status === 'COMPLETED' && saved?.version === LOCATOR_VERSION) continue;
    const standingsPath = join(dataDir, 'standings', `${e.slug}.json`);
    try {
      // a pause after every request: a 2000-player event takes ~40 of them
      const politely = async (url, headers) => {
        try { return await deps.fetchJSON(url, headers); } finally { await sleep(DECK_PAUSE_MS); }
      };
      const parsed = standingsFromLocator(await fetchLocatorEvent(politely, e.locatorEventId));
      if (!parsed?.players.length) {
        log(`standings: ${e.slug} has no finished round on the old event site yet`);
        continue;
      }
      standings[e.slug] = { eventId: e.locatorEventId, source: 'locator', version: LOCATOR_VERSION, ...parsed };
      if (writeJSON(standingsPath, standings[e.slug])) {
        result.standings.push(e.slug);
        log(`standings: ${e.slug} (${parsed.status}, ${parsed.players.length} players, old event site)`);
      }
    } catch (err) {
      log(`standings: ${e.slug} failed on the old event site (${err.message}) — keeping the cached version`);
    }
  }

  // Decklists of completed events whose decks Riot made public: each missing deck is fetched once.
  const eventDecks = {};
  for (const e of registry.entries) {
    const path = join(dataDir, 'decklists', `${e.slug}.json`);
    const saved = readJSON(path, null);
    if (saved) eventDecks[e.slug] = saved;
    const st = standings[e.slug];
    if (!deps.fetchJSON || st?.status !== 'COMPLETED' || st.deckVisibility !== 'FULL_LIST') continue;
    // saved as the raw text the player submitted; parsed when the site is built
    const decks = Object.fromEntries(Object.entries(saved?.decks ?? {}).filter(([, d]) => d === null || typeof d?.text === 'string'));
    const todo = st.players.filter((p) => p.playerId && !(p.playerId in decks));
    if (!todo.length) continue;
    let failures = 0;
    let found = 0;
    for (const p of todo) {
      try {
        const text = deckTextFrom(await deps.fetchJSON(deckUrl(st.eventId, p.playerId), DECK_HEADERS));
        // null = no visible deck; kept, so it isn't asked for again
        decks[p.playerId] = text ? { player: p.name, text } : null;
        if (text) found++;
        failures = 0;
      } catch (err) {
        if (++failures >= DECK_MAX_FAILURES) {
          log(`decklists: ${e.slug} stopped after ${failures} failed requests in a row (${err.message}) — the events API may have changed`);
          break;
        }
      }
      await sleep(DECK_PAUSE_MS);
    }
    const sorted = Object.fromEntries(Object.keys(decks).sort().map((k) => [k, decks[k]]));
    eventDecks[e.slug] = { eventId: st.eventId, decks: sorted };
    if (writeJSON(path, eventDecks[e.slug])) {
      result.decklists.push(e.slug);
      log(`decklists: ${e.slug} (${found} new, ${Object.values(sorted).filter(Boolean).length} of ${st.players.length} players)`);
    }
  }

  // Card art from the official gallery; any problem keeps the cached index (art is never wiped).
  const cardsPath = join(dataDir, 'cards.json');
  const legendsPath = join(dataDir, 'legends.json');
  const detailsPath = join(dataDir, 'card-details.json');
  try {
    const gallery = parseGallery(await fetchText(GALLERY_URL));
    const legends = gallery.filter((c) => c.type === 'legend').length;
    const landscape = gallery.filter((c) => c.orientation === 'landscape').length;
    if (gallery.length >= MIN_GALLERY_CARDS && legends >= MIN_GALLERY_LEGENDS && landscape >= MIN_GALLERY_LANDSCAPE) {
      if (writeJSON(cardsPath, buildCardIndex(gallery))) log(`card gallery: updated (${gallery.length} cards)`);
      writeJSON(legendsPath, buildLegendCodes(gallery));
      writeJSON(detailsPath, buildCardDetails(gallery));
    } else {
      log(`card gallery: unexpected shape (${gallery.length} cards, ${legends} legends, ${landscape} landscape) — keeping the cached art`);
    }
  } catch (err) {
    log(`card gallery failed (${err.message}) — keeping the cached art`);
  }
  // Official errata: each errata article linked from Rules and Releases is fetched once and kept.
  const errataDir = join(dataDir, 'errata');
  try {
    const urls = findErrataArticles(await fetchText(RULES_NEWS_URL));
    if (!urls.length) throw new Error('no errata articles listed (page layout changed?)');
    for (const url of urls) {
      const path = join(errataDir, `${url.split('/').filter(Boolean).pop()}.json`);
      if (existsSync(path)) continue;
      try {
        const article = parseErrataArticle(await fetchText(url), url);
        if (!article?.cards.length) throw new Error('no card errata found in it');
        writeJSON(path, article);
        log(`errata: ${article.title} (${article.cards.length} cards)`);
      } catch (err) {
        log(`errata: ${url} failed (${err.message}) — will try again next run`);
      }
    }
  } catch (err) {
    log(`errata: the article list failed (${err.message}) — keeping the cached errata`);
  }

  // Card prices (TCGplayer, via TCGCSV's daily copy): fetched only when TCGCSV has published new ones;
  // any problem keeps the cached prices.
  const pricesPath = join(dataDir, 'prices.json');
  const riftHuntPath = join(dataDir, 'rifthunt-pictures.json');
  let pricesFetched = false;
  try {
    const saved = readJSON(pricesPath, null);
    const updated = (await fetchText(PRICES_UPDATED_URL)).trim();
    if (!/^\d{4}-\d\d-\d\dT/.test(updated)) throw new Error(`unexpected last-updated "${updated.slice(0, 40)}"`);
    // PRICES_FORMAT: raise it when the file gains or changes a field, so it's fetched again
    if (saved?.updated !== updated || saved?.format !== PRICES_FORMAT) {
      const groups = await fetchPriceGroups(fetchText);
      const cards = buildPriceIndex(groups);
      if (Object.keys(cards).length < MIN_GALLERY_CARDS) throw new Error(`only ${Object.keys(cards).length} priced cards`);
      writeJSON(pricesPath, {
        format: PRICES_FORMAT, source: 'TCGplayer market price via tcgcsv.com', updated, cards, codes: buildCodePriceIndex(groups),
        // each set's release date, to put versions in order
        setDates: Object.fromEntries(groups.filter((g) => g.abbr && g.published).map((g) => [g.abbr, g.published]).sort()),
        // only what Riot's gallery lacks: printings it has are already in data/card-details.json
        extraVersions: buildExtraVersions(groups, new Set(Object.values(readJSON(detailsPath, { cards: {} }).cards).map((c) => normCode(c.code)))),
      });
      pricesFetched = true;
      log(`card prices: updated (${Object.keys(cards).length} cards, ${updated})`);
    }
  } catch (err) {
    log(`card prices failed (${err.message}) — keeping the cached prices`);
  }
  // RiftHunt's pictures, for the versions nobody else has a picture of: fetched with new prices (about
  // daily) or when missing; any problem keeps the cached ones
  if (deps.fetchJSON && (pricesFetched || !existsSync(riftHuntPath))) {
    try {
      const fresh = riftHuntPictures(await deps.fetchJSON(RIFTHUNT_BULK, RIFTHUNT_HEADERS));
      if (Object.keys(fresh.byTcg).length < 100) throw new Error(`only ${Object.keys(fresh.byTcg).length} pictures`);
      writeJSON(riftHuntPath, { source: 'RiftHunt (rifthunt.com)', ...fresh });
      log(`RiftHunt pictures: updated (${Object.keys(fresh.byTcg).length} printings)`);
    } catch (err) {
      log(`RiftHunt pictures failed (${err.message}) — keeping the cached ones`);
    }
  }
  // The dollar's rate in euros (ECB, daily), to show prices in euros; any problem keeps the cached rate.
  const fxPath = join(dataDir, 'fx.json');
  try {
    const fx = parseEcbUsdRate(await fetchText(ECB_RATES_URL));
    if (!fx) throw new Error('no USD rate in it');
    writeJSON(fxPath, fx);
  } catch (err) {
    log(`exchange rate failed (${err.message}) — keeping the cached rate`);
  }
  const prices = readJSON(pricesPath, null);
  const cards = readJSON(cardsPath, undefined);
  const legendCodes = readJSON(legendsPath, {});

  // Regenerate the site data from every cached article.
  const articles = {};
  if (existsSync(articlesDir)) {
    for (const f of readdirSync(articlesDir).filter((f) => f.endsWith('.json')).sort()) {
      const a = readJSON(join(articlesDir, f));
      articles[a.articleSlug] = a;
    }
  }
  // card details for the large card view: gallery + errata + prices, with every card's versions
  const cardDetails = readJSON(detailsPath, null);
  const errataFiles = existsSync(errataDir)
    ? readdirSync(errataDir).filter((f) => f.endsWith('.json')).sort().map((f) => readJSON(join(errataDir, f)))
    : [];
  const siteCards = cardDetails ? cardsForSite(cardDetails, errataFiles, prices, readJSON(riftHuntPath, null)) : null;
  // decklists show how many versions a card has (the same count as the large card view) and sort by cost
  const cardIndex = cards && siteCards ? withCardFacts(cards, siteCards.cards) : cards;
  const { site, details } = buildSite({ registry, articles, rosters, standings, eventDecks, legendCodes, aliases, prefixes, cards: cardIndex, prices });
  // the player list is large (every entrant of every event with standings): fetched only by the pages that use it
  const { players, ...bundled } = site;
  const today = now().slice(0, 10);
  const eventSlugs = new Set(details.map((d) => d.event.slug));
  const upcoming = schedule.filter((e) => e.end >= today)
    .map(({ rosterEventId, locatorEventId, ...e }) => (eventSlugs.has(e.slug) ? { ...e, eventSlug: e.slug } : e));
  writeJSON(join(outDir, 'src', 'data', 'site.json'), { ...bundled, playerCount: players.length, fx: readJSON(fxPath, null), upcoming });
  // when an event may be going on: the Cloudflare timer (worker/index.js) starts this update every 5 minutes then
  writeJSON(join(outDir, 'public', 'data', 'live.json'), liveWindows(schedule, registry.entries, standings, now()));
  writeJSON(join(outDir, 'public', 'data', 'players.json'), players);
  const eventsDir = join(outDir, 'public', 'data', 'events');
  mkdirSync(eventsDir, { recursive: true });
  const keep = new Set(details.map((d) => `${d.event.slug}.json`));
  for (const f of readdirSync(eventsDir)) if (!keep.has(f)) rmSync(join(eventsDir, f));
  for (const d of details) writeJSON(join(eventsDir, `${d.event.slug}.json`), d);

  if (siteCards) writeJSON(join(outDir, 'public', 'data', 'cards.json'), siteCards);

  const keys = Object.values(articles)
    .filter((a) => a.status === 'ok')
    .flatMap((a) => a.decks.map((d) => playerKey(d.player, prefixes, aliases)));
  result.suspects = suspectDuplicates(keys);
  for (const [a, b] of result.suspects) log(`possible duplicate: "${a}" ↔ "${b}" (add to data/aliases.json to merge)`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const { openBrowser } = await import('./scrape.mjs');
  const browser = await openBrowser();
  try {
    const r = await runUpdate({
      loadIndexHtml: browser.loadIndexHtml,
      scrapeArticle: browser.scrapeArticle,
      fetchText: async (url) => {
        const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      },
      fetchJSON: async (url, headers) => {
        const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0', ...headers } });
        const body = await res.json().catch(() => null);
        if (!res.ok && !body?.errors) throw new Error(`HTTP ${res.status}`);
        return body;
      },
      dataDir: join(root, 'data'),
      outDir: join(root, 'web'),
      log: (m) => console.log(m),
    });
    console.log(`\nchanged: ${r.changed.length ? r.changed.join(', ') : 'none'}`);
    console.log(`new events: ${r.added.length ? r.added.join(', ') : 'none'}`);
    console.log(`standings: ${r.standings.length ? r.standings.join(', ') : 'none'}`);
    console.log(`decklists: ${r.decklists.length ? r.decklists.join(', ') : 'none'}`);
    console.log(`unparseable: ${r.unparseable.length ? r.unparseable.join(', ') : 'none'}`);
    console.log(`failed: ${r.failed.length ? r.failed.join(', ') : 'none'}`);
  } catch (err) {
    console.error(`update failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}
