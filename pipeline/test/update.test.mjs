import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runUpdate } from '../update.mjs';
import { tournament, eventPage, html as completedPage } from './fixtures/event-page.mjs';
import { data as locatorData } from './fixtures/locator-event.mjs';
import { LOCATOR_API } from '../lib/locator.mjs';
import { eventPage as riotEventPage } from './fixtures/riot-event-page.mjs';

const indexHtml = (paths) =>
  `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ items: paths.map((url) => ({ url })), limit: 200, totalItems: 2 })}</script>`;

const legendTable = [['Legend', '# Day 1', '# Day 2', '% Day 1', '% Day 2'], ['Diana', '10', '2', '5%', '6%']];
const deckTable = (player, rank, legend = 'Diana, Scorn of the Moon') => [
  [`${player}\nOverall Ranking: #${rank}`],
  [`Legend:\n${legend}\nChampion:\nDiana, Bladed\nMain Deck:\n3 Moonfall`, 'Battlefields:\n1 Star Spring\nSideboard:\n2 Ward'],
];
const scraped = (title, decks) => ({ title, lead: '', published: '2026-05-02', tables: [legendTable, ...decks] });

function setup({ registry = { entries: [
  { articleSlug: 'vancouvers-top-decks', slug: 'vancouver-rq', name: 'Vancouver Regional Qualifier', kind: 'RQ', city: 'Vancouver', location: 'Vancouver, Canada', date: '2026-06-04' },
] } } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'rb-update-'));
  const dataDir = join(root, 'data');
  const outDir = join(root, 'web');
  mkdirSync(join(dataDir, 'articles'), { recursive: true });
  writeFileSync(join(dataDir, 'events.registry.json'), JSON.stringify(registry));
  writeFileSync(join(dataDir, 'aliases.json'), '{}');
  writeFileSync(join(dataDir, 'team-prefixes.json'), '["CTCG"]');
  return { root, dataDir, outDir };
}

const pages = {
  'https://playriftbound.com/en-us/news/organizedplay/vancouvers-top-decks/': scraped('Vancouver’s Top Decks', [deckTable('Alanzq', 1)]),
  'https://playriftbound.com/en-us/news/organizedplay/lilles-top-decks/': scraped('Lille’s Top Decks', [deckTable('CTCG Collin K', 2)]),
};
const twoArticles = indexHtml(['/en-us/news/organizedplay/vancouvers-top-decks', '/en-us/news/organizedplay/lilles-top-decks']);

function deps(dirs, over = {}) {
  const logs = [];
  return {
    loadIndexHtml: async () => twoArticles,
    scrapeArticle: async (url) => {
      if (!pages[url]) throw new Error(`unexpected ${url}`);
      return structuredClone(pages[url]);
    },
    fetchText: async () => { throw new Error('no network in tests'); },
    dataDir: dirs.dataDir,
    outDir: dirs.outDir,
    log: (m) => logs.push(m),
    logs,
    ...over,
  };
}

/** every file under dir → content */
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    if (!existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[p] = readFileSync(p, 'utf8');
    }
  };
  walk(dir);
  return out;
}
const readJSON = (p) => JSON.parse(readFileSync(p, 'utf8'));

test('happy path: caches articles, registers the new event, writes site data', async () => {
  const dirs = setup();
  const r = await runUpdate(deps(dirs));
  assert.deepEqual(r.changed, ['lilles-top-decks', 'vancouvers-top-decks']);
  assert.deepEqual(r.added, ['lilles-top-decks']);
  assert.deepEqual(r.failed, []);
  assert.deepEqual(r.unparseable, []);
  const cache = readJSON(join(dirs.dataDir, 'articles', 'lilles-top-decks.json'));
  assert.equal(cache.status, 'ok');
  assert.equal(cache.url, 'https://playriftbound.com/en-us/news/organizedplay/lilles-top-decks/');
  assert.equal(cache.decks[0].player, 'CTCG Collin K');
  const reg = readJSON(join(dirs.dataDir, 'events.registry.json'));
  assert.ok(reg.entries.some((e) => e.slug === 'lille-rq'));
  const site = readJSON(join(dirs.outDir, 'src', 'data', 'site.json'));
  assert.deepEqual(site.events.map((e) => e.slug).sort(), ['lille-rq', 'vancouver-rq']);
  assert.equal(site.players, undefined);
  assert.equal(site.playerCount, 2);
  const players = readJSON(join(dirs.outDir, 'public', 'data', 'players.json'));
  assert.deepEqual(players.map((p) => p.slug), ['alanzq', 'collin-k']);
  assert.ok(existsSync(join(dirs.outDir, 'public', 'data', 'events', 'lille-rq.json')));
  assert.ok(existsSync(join(dirs.outDir, 'public', 'data', 'events', 'vancouver-rq.json')));
});

test('a rerun with nothing new changes no file at all', async () => {
  const dirs = setup();
  await runUpdate(deps(dirs, { now: () => '2026-12-11T00:00:00.000Z' }));
  const before = snapshot(dirs.root);
  const r = await runUpdate(deps(dirs, { now: () => '2030-01-01T00:00:00.000Z' }));
  assert.deepEqual(r.changed, []);
  assert.deepEqual(r.added, []);
  assert.deepEqual(snapshot(dirs.root), before);
});

test('an unparseable article keeps an existing good cache', async () => {
  const dirs = setup();
  await runUpdate(deps(dirs));
  const good = readFileSync(join(dirs.dataDir, 'articles', 'vancouvers-top-decks.json'), 'utf8');
  const broken = { ...pages, 'https://playriftbound.com/en-us/news/organizedplay/vancouvers-top-decks/': { title: 'Vancouver’s Top Decks', lead: '', published: null, tables: [[['Some', 'new', 'layout']]] } };
  const r = await runUpdate(deps(dirs, { scrapeArticle: async (url) => structuredClone(broken[url]) }));
  assert.deepEqual(r.unparseable, ['vancouvers-top-decks']);
  assert.equal(readFileSync(join(dirs.dataDir, 'articles', 'vancouvers-top-decks.json'), 'utf8'), good);
  const site = readJSON(join(dirs.outDir, 'src', 'data', 'site.json'));
  assert.equal(site.events.find((e) => e.slug === 'vancouver-rq').deckCount, 1);
});

test('an unparseable article with no cache is recorded as unparseable and left off the site', async () => {
  const dirs = setup();
  const broken = { ...pages, 'https://playriftbound.com/en-us/news/organizedplay/lilles-top-decks/': { title: 'Lille’s Top Decks', lead: '', published: null, tables: [] } };
  const r = await runUpdate(deps(dirs, { scrapeArticle: async (url) => structuredClone(broken[url]) }));
  assert.deepEqual(r.unparseable, ['lilles-top-decks']);
  assert.equal(readJSON(join(dirs.dataDir, 'articles', 'lilles-top-decks.json')).status, 'unparseable');
  const site = readJSON(join(dirs.outDir, 'src', 'data', 'site.json'));
  assert.deepEqual(site.events.map((e) => e.slug), ['vancouver-rq']);
});

test('an index that fails to load rejects before anything is written', async () => {
  const dirs = setup();
  const before = snapshot(dirs.root);
  await assert.rejects(runUpdate(deps(dirs, { loadIndexHtml: async () => { throw new Error('503'); } })), /503/);
  assert.deepEqual(snapshot(dirs.root), before);
});

test('an index with no results articles rejects (page layout probably changed)', async () => {
  const dirs = setup();
  await assert.rejects(runUpdate(deps(dirs, { loadIndexHtml: async () => indexHtml(['/en-us/news/patch-notes']) })), /no results articles/i);
});

test('one failed article keeps its cache; the others still update', async () => {
  const dirs = setup();
  await runUpdate(deps(dirs));
  const vanc = readFileSync(join(dirs.dataDir, 'articles', 'vancouvers-top-decks.json'), 'utf8');
  const newer = { ...pages, 'https://playriftbound.com/en-us/news/organizedplay/lilles-top-decks/': scraped('Lille’s Top Decks', [deckTable('CTCG Collin K', 2), deckTable('Bob', 5)]) };
  const r = await runUpdate(deps(dirs, {
    scrapeArticle: async (url) => {
      if (url.includes('vancouver')) throw new Error('timeout');
      return structuredClone(newer[url]);
    },
  }));
  assert.deepEqual(r.failed, ['vancouvers-top-decks']);
  assert.deepEqual(r.changed, ['lilles-top-decks']);
  assert.equal(readFileSync(join(dirs.dataDir, 'articles', 'vancouvers-top-decks.json'), 'utf8'), vanc);
});

test('every article failing rejects', async () => {
  const dirs = setup();
  await assert.rejects(runUpdate(deps(dirs, { scrapeArticle: async () => { throw new Error('timeout'); } })), /all .*failed/i);
});

test('a registry event id fetches the roster once; an existing roster file is kept', async () => {
  const dirs = setup({ registry: { entries: [
    { articleSlug: 'vancouvers-top-decks', slug: 'vancouver-rq', name: 'Vancouver Regional Qualifier', kind: 'RQ', city: 'Vancouver', location: 'Vancouver, Canada', date: '2026-06-04', rosterEventId: '42' },
  ] } });
  const calls = [];
  let players = ['Alanzq', 'Zed'];
  const fetchText = async (url) => {
    if (url.includes("card-gallery")) throw new Error("no gallery in this test");
    if (url.includes("tcgcsv")) throw new Error("no prices in this test");
    if (url.includes('rules-and-releases')) throw new Error('no errata in this test');
    if (url.includes('ecb.europa.eu')) throw new Error('no exchange rate in this test');
    calls.push(url);
    return players.map((n) => `{\\"__typename\\":\\"CompetePlayer\\",\\"displayName\\":\\"${n}\\"}`).join('');
  };
  await runUpdate(deps(dirs, { fetchText }));
  assert.deepEqual(calls, ['https://playriftbound.com/en-US/events/42']);
  assert.deepEqual(readJSON(join(dirs.dataDir, 'rosters', 'vancouver-rq.json')), { eventId: '42', players: ['Alanzq', 'Zed'] });
  players = ['Someone else'];
  await runUpdate(deps(dirs, { fetchText }));
  assert.deepEqual(readJSON(join(dirs.dataDir, 'rosters', 'vancouver-rq.json')).players, ['Alanzq', 'Zed']);
});

test('event page standings are refetched until the event is completed, then kept', async () => {
  const dirs = setup({ registry: { entries: [
    { slug: 'test-rc', name: 'Test Regional Championship', kind: 'RC', city: 'Vegas', location: 'Vegas', date: '2026-12-11', rosterEventId: '7' },
  ] } });
  const live = structuredClone(tournament);
  live.status = 'IN_PROGRESS';
  live.stages[1].sections[0].rounds[0].endOfRoundStandings = [];
  live.stages[1].sections[0].rounds[0].matches[0].status = 'IN_PROGRESS';
  let current = eventPage(live);
  const calls = [];
  const fetchText = async (url) => {
    if (url.includes('card-gallery')) throw new Error('no gallery in this test');
    if (url.includes("tcgcsv")) throw new Error("no prices in this test");
    if (url.includes('rules-and-releases')) throw new Error('no errata in this test');
    if (url.includes('ecb.europa.eu')) throw new Error('no exchange rate in this test');
    calls.push(url);
    return current;
  };
  const legends = { 'unl-193': 'Vex, Gloomist', 'sfd-195': 'Irelia, Blade Dancer', 'ogn-247': "Kai'Sa, Daughter of the Void" };
  writeFileSync(join(dirs.dataDir, 'legends.json'), JSON.stringify(legends));

  const r1 = await runUpdate(deps(dirs, { fetchText }));
  assert.deepEqual(r1.standings, ['test-rc']);
  assert.equal(readJSON(join(dirs.dataDir, 'standings', 'test-rc.json')).status, 'IN_PROGRESS');

  current = completedPage;
  const r2 = await runUpdate(deps(dirs, { fetchText }));
  assert.deepEqual(r2.standings, ['test-rc']);
  const saved = readJSON(join(dirs.dataDir, 'standings', 'test-rc.json'));
  assert.equal(saved.status, 'COMPLETED');
  assert.equal(saved.eventId, '7');
  assert.equal(saved.players[0].name, 'Bob');

  const detail = readJSON(join(dirs.outDir, 'public', 'data', 'events', 'test-rc.json'));
  assert.equal(detail.event.champion.player, 'Bob');
  assert.equal(detail.event.champion.legend, 'Irelia, Blade Dancer');
  assert.equal(detail.standings.length, 5);

  const r3 = await runUpdate(deps(dirs, { fetchText }));
  assert.deepEqual(r3.standings, []);
  assert.equal(calls.length, 2);

  // standings saved by an older parser are read again once
  const path = join(dirs.dataDir, 'standings', 'test-rc.json');
  const { bracket, version, ...old } = readJSON(path);
  writeFileSync(path, JSON.stringify(old));
  const r4 = await runUpdate(deps(dirs, { fetchText }));
  assert.deepEqual(r4.standings, ['test-rc']);
  assert.equal(calls.length, 3);
  assert.equal(readJSON(path).bracket.length, 1);
});

test('possible duplicate players are reported and logged', async () => {
  const dirs = setup();
  const dup = { ...pages, 'https://playriftbound.com/en-us/news/organizedplay/lilles-top-decks/': scraped('Lille’s Top Decks', [deckTable('Alan zq', 2)]) };
  const d = deps(dirs, { scrapeArticle: async (url) => structuredClone(dup[url]) });
  const r = await runUpdate(d);
  assert.deepEqual(r.suspects, [['alan zq', 'alanzq']]);
  assert.ok(d.logs.some((l) => l.includes('possible duplicate') && l.includes('alanzq')));
});

test('stale event detail files are removed', async () => {
  const dirs = setup();
  mkdirSync(join(dirs.outDir, 'public', 'data', 'events'), { recursive: true });
  writeFileSync(join(dirs.outDir, 'public', 'data', 'events', 'gone-rq.json'), '{}');
  await runUpdate(deps(dirs));
  assert.deepEqual(readdirSync(join(dirs.outDir, 'public', 'data', 'events')).sort(), ['lille-rq.json', 'vancouver-rq.json']);
});

test('an article that lost its legend table is unparseable and keeps the good cache (review #2)', async () => {
  const dirs = setup();
  await runUpdate(deps(dirs));
  const good = readFileSync(join(dirs.dataDir, 'articles', 'vancouvers-top-decks.json'), 'utf8');
  const noLegend = { ...pages, 'https://playriftbound.com/en-us/news/organizedplay/vancouvers-top-decks/': { title: 'Vancouver’s Top Decks', lead: '', published: null, tables: [deckTable('Alanzq', 1), deckTable('Bob', 5)] } };
  const r = await runUpdate(deps(dirs, { scrapeArticle: async (url) => structuredClone(noLegend[url]) }));
  assert.deepEqual(r.unparseable, ['vancouvers-top-decks']);
  assert.equal(readFileSync(join(dirs.dataDir, 'articles', 'vancouvers-top-decks.json'), 'utf8'), good);
});

// --- card gallery (official) ---
const IMG = 'https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/';
/** n cards; the first 40 fillers are legends and the next 40 landscape battlefields, like the real gallery. */
const galleryHtml = (n, { legends = true } = {}) => {
  const items = [{ name: 'Moonfall', publicCode: 'OGN-001/298', orientation: 'portrait', cardType: { type: [{ id: 'spell' }] }, cardImage: { url: `${IMG}moonfall.png?accountingTag=RB` } }];
  for (let i = 1; i < n; i++) {
    const type = legends && i <= 40 ? 'legend' : legends && i <= 80 ? 'battlefield' : 'unit';
    items.push({ name: `Filler ${i}`, publicCode: `OGN-${i}/999`, orientation: type === 'battlefield' ? 'landscape' : 'portrait', cardType: { type: [{ id: type }] }, cardImage: { url: `${IMG}f${i}.png` } });
  }
  return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ cards: { items } })}</script>`;
};
const withGallery = (html) => async (url) => {
  if (url.includes('card-gallery')) return html;
  throw new Error('no network in tests');
};

test('the card gallery is cached in data/cards.json and its art reaches the decks', async () => {
  const dirs = setup();
  await runUpdate(deps(dirs, { fetchText: withGallery(galleryHtml(600)) }));
  const cards = readJSON(join(dirs.dataDir, 'cards.json'));
  assert.deepEqual(cards.moonfall, { img: 'moonfall.png' });
  const ev = readJSON(join(dirs.outDir, 'public', 'data', 'events', 'vancouver-rq.json'));
  assert.deepEqual(ev.decks[0].main[0], { n: 3, name: 'Moonfall', img: 'moonfall.png' });
});

test('a failed or suspiciously small gallery keeps the cached cards and the run still succeeds', async () => {
  const dirs = setup();
  await runUpdate(deps(dirs, { fetchText: withGallery(galleryHtml(600)) }));
  const good = readFileSync(join(dirs.dataDir, 'cards.json'), 'utf8');
  const d1 = deps(dirs, { fetchText: withGallery(galleryHtml(3)) });
  await runUpdate(d1);
  assert.equal(readFileSync(join(dirs.dataDir, 'cards.json'), 'utf8'), good);
  assert.ok(d1.logs.some((l) => l.includes('card gallery')));
  await runUpdate(deps(dirs)); // fetchText throws
  assert.equal(readFileSync(join(dirs.dataDir, 'cards.json'), 'utf8'), good);
  const ev = readJSON(join(dirs.outDir, 'public', 'data', 'events', 'vancouver-rq.json'));
  assert.equal(ev.decks[0].main[0].img, 'moonfall.png', 'art still comes from the cache');
});

test('a gallery that parses but has lost its legends or landscape cards keeps the cached art (review)', async () => {
  const dirs = setup();
  await runUpdate(deps(dirs, { fetchText: withGallery(galleryHtml(600)) }));
  const good = readFileSync(join(dirs.dataDir, 'cards.json'), 'utf8');
  const d = deps(dirs, { fetchText: withGallery(galleryHtml(600, { legends: false })) });
  await runUpdate(d);
  assert.equal(readFileSync(join(dirs.dataDir, 'cards.json'), 'utf8'), good);
  assert.ok(d.logs.some((l) => l.includes('card gallery') && l.includes('keeping')));
});

test('decklists of a completed event are fetched once per player; a failing API stops after 5 tries', async () => {
  const dirs = setup({ registry: { entries: [
    { slug: 'test-rc', name: 'Test Regional Championship', kind: 'RC', city: 'Vegas', location: 'Vegas', date: '2026-12-11', rosterEventId: '7' },
  ] } });
  const fetchText = async (url) => {
    if (url.includes('card-gallery')) throw new Error('no gallery in this test');
    if (url.includes("tcgcsv")) throw new Error("no prices in this test");
    return completedPage;
  };
  const asked = [];
  const deckText = 'Legend:\n1 Vex, Gloomist\n\nChampion:\n1 Vex, Apathetic\n\nMainDeck:\n3 Moonfall\n\nRunes:\n12 Chaos Rune';
  let broken = false;
  const fetchJSON = async (url, headers) => {
    assert.equal(headers['apollographql-client-name'], 'Esports Web');
    const { playerId } = JSON.parse(new URL(url).searchParams.get('variables'));
    asked.push(playerId);
    if (broken) return { errors: [{ message: 'PersistedQueryNotFound' }] };
    const deck = playerId === 'p4' ? null : { deckText, legend: 'unl-193', visibility: 'FULL_LIST' };
    return { data: { competePlayerById: { tournamentConfig: { deck } } } };
  };
  // fixture standings say nothing about visibility: mark them public
  const r1 = await runUpdate(deps(dirs, { fetchText, fetchJSON, sleep: async () => {} }));
  assert.deepEqual(r1.decklists, []);
  const sp = join(dirs.dataDir, 'standings', 'test-rc.json');
  writeFileSync(sp, JSON.stringify({ ...readJSON(sp), deckVisibility: 'FULL_LIST' }));

  const r2 = await runUpdate(deps(dirs, { fetchText, fetchJSON, sleep: async () => {} }));
  assert.deepEqual(r2.decklists, ['test-rc']);
  assert.deepEqual(asked.sort(), ['p1', 'p2', 'p3', 'p4', 'p5']);
  const saved = readJSON(join(dirs.dataDir, 'decklists', 'test-rc.json'));
  assert.equal(saved.decks.p4, null);
  assert.equal(saved.decks.p2.text, deckText);
  assert.equal(saved.decks.p2.player, 'Bob');
  const detail = readJSON(join(dirs.outDir, 'public', 'data', 'events', 'test-rc.json'));
  assert.equal(detail.decks.length, 4);
  assert.equal(detail.decks[0].player, 'Bob');

  // nothing left to fetch: no requests
  await runUpdate(deps(dirs, { fetchText, fetchJSON, sleep: async () => {} }));
  assert.equal(asked.length, 5);

  // a broken API: stops after 5 failures in a row and keeps what it had
  const d2 = setup({ registry: { entries: [
    { slug: 'test-rc', name: 'Test Regional Championship', kind: 'RC', city: 'Vegas', location: 'Vegas', date: '2026-12-11', rosterEventId: '7' },
  ] } });
  mkdirSync(join(d2.dataDir, 'standings'), { recursive: true });
  const many = { ...readJSON(sp), players: Array.from({ length: 9 }, (_, i) => ({ ...readJSON(sp).players[0], name: `P${i}`, playerId: `x${i}` })) };
  writeFileSync(join(d2.dataDir, 'standings', 'test-rc.json'), JSON.stringify(many));
  broken = true;
  asked.length = 0;
  const logs = deps(d2, { fetchText, fetchJSON, sleep: async () => {} });
  await runUpdate(logs);
  assert.equal(asked.length, 5);
  assert.ok(logs.logs.some((l) => l.includes('stopped after 5 failed requests')));
});

test('card prices are fetched when TCGCSV has new ones, priced into decks, and kept when it fails', async () => {
  const dirs = setup();
  const products = Array.from({ length: 600 }, (_, i) => ({
    productId: i, name: i === 0 ? 'Moonfall' : `Card ${i}`, url: `https://www.tcgplayer.com/product/${i}`,
    extendedData: [{ name: 'Number', value: '001/221' }],
  }));
  let updated = '2026-12-13T20:06:24+0000';
  const calls = [];
  let down = false;
  const fetchText = async (url) => {
    if (url.includes('card-gallery')) throw new Error('no gallery in this test');
    if (url.includes('rules-and-releases')) throw new Error('no errata in this test');
    if (url.includes('ecb.europa.eu')) throw new Error('no exchange rate in this test');
    calls.push(url);
    if (down) throw new Error('HTTP 503');
    if (url.endsWith('last-updated.txt')) return `${updated}\n`;
    if (url.endsWith('/groups')) return JSON.stringify({ results: [{ groupId: 1 }] });
    if (url.endsWith('/products')) return JSON.stringify({ results: products });
    if (url.endsWith('/prices')) return JSON.stringify({ results: products.map((p) => ({ productId: p.productId, marketPrice: 2 })) });
    throw new Error(`unexpected ${url}`);
  };
  await runUpdate(deps(dirs, { fetchText }));
  const saved = JSON.parse(readFileSync(join(dirs.dataDir, 'prices.json'), 'utf8'));
  assert.equal(saved.updated, updated);
  assert.deepEqual(saved.cards.moonfall, { usd: 2, url: 'https://www.tcgplayer.com/product/0' });
  const detail = JSON.parse(readFileSync(join(dirs.outDir, 'public', 'data', 'events', 'vancouver-rq.json'), 'utf8'));
  assert.equal(detail.decks[0].price.usd, 6); // 3 Moonfall; the rest of the fixture deck has no price
  assert.equal(detail.decks[0].price.asOf, updated);

  // same date: only the date is checked
  calls.length = 0;
  await runUpdate(deps(dirs, { fetchText }));
  assert.deepEqual(calls, ['https://tcgcsv.com/last-updated.txt']);

  // TCGCSV down: the cached prices stay
  down = true;
  const d3 = deps(dirs, { fetchText });
  await runUpdate(d3);
  assert.ok(d3.logs.some((m) => m.startsWith('card prices failed')));
  assert.equal(JSON.parse(readFileSync(join(dirs.dataDir, 'prices.json'), 'utf8')).updated, updated);
});

test('old event site standings: fetched until completed, then kept; the legend name and page link reach the site', async () => {
  const dirs = setup({ registry: { entries: [
    { slug: 'test-eu', name: 'Test European Championship', kind: 'RC', city: 'Stuttgart', location: 'Stuttgart', date: '2026-11-06', locatorEventId: '99' },
  ] } });
  let current = structuredClone(locatorData);
  current.event.tournament_phases[2].status = 'IN_PROGRESS';
  current.matches[13] = [];
  const calls = [];
  const fetchJSON = async (url) => {
    if (!url.startsWith(LOCATOR_API)) throw new Error('not in this test'); // RiftHunt's pictures
    calls.push(url);
    const path = url.replace(LOCATOR_API, '');
    if (path === '/events/99/') return current.event;
    const round = Number(path.match(/tournament-rounds\/(\d+)/)[1]);
    if (path.includes('/matches/')) return { results: current.matches[round], next: null };
    return { results: round === 13 ? current.standings : current.swissStandings, next: null };
  };
  const fetchText = async () => { throw new Error('no network in this test'); };

  const r1 = await runUpdate(deps(dirs, { fetchText, fetchJSON, sleep: async () => {} }));
  assert.deepEqual(r1.standings, ['test-eu']);
  const path = join(dirs.dataDir, 'standings', 'test-eu.json');
  assert.equal(readJSON(path).status, 'IN_PROGRESS');

  current = structuredClone(locatorData);
  const r2 = await runUpdate(deps(dirs, { fetchText, fetchJSON, sleep: async () => {} }));
  assert.deepEqual(r2.standings, ['test-eu']);
  const saved = readJSON(path);
  assert.equal(saved.status, 'COMPLETED');
  assert.equal(saved.source, 'locator');
  assert.equal(saved.eventId, '99');

  const detail = readJSON(join(dirs.outDir, 'public', 'data', 'events', 'test-eu.json'));
  assert.equal(detail.event.champion.player, 'Bob the Builder');
  assert.equal(detail.event.champion.legend, 'Riven, The Exile');
  assert.equal(detail.event.standingsUrl, 'https://locator.riftbound.uvsgames.com/events/99');
  assert.equal(detail.standings.length, 5);
  assert.equal(detail.bracket.length, 1);
  // no decklists are asked for: the old site doesn't give them out
  assert.ok(!calls.some((u) => u.includes('deck')));

  const before = calls.length;
  const r3 = await runUpdate(deps(dirs, { fetchText, fetchJSON, sleep: async () => {} }));
  assert.deepEqual(r3.standings, []);
  assert.equal(calls.length, before);
});

test('old event site: a failed fetch keeps the cached standings', async () => {
  const dirs = setup({ registry: { entries: [
    { slug: 'test-eu', name: 'Test European Championship', kind: 'RC', city: 'Stuttgart', location: 'Stuttgart', date: '2026-11-06', locatorEventId: '99' },
  ] } });
  const path = join(dirs.dataDir, 'standings', 'test-eu.json');
  mkdirSync(join(dirs.dataDir, 'standings'), { recursive: true });
  const cached = { eventId: '99', source: 'locator', version: 0, status: 'IN_PROGRESS', players: [], bracket: [] };
  writeFileSync(path, JSON.stringify(cached));
  const d = deps(dirs, {
    fetchText: async () => { throw new Error('no network in this test'); },
    fetchJSON: async () => ({ error: 'Failed to fetch data', status: 503 }),
  });
  const r = await runUpdate(d);
  assert.deepEqual(r.standings, []);
  assert.deepEqual(readJSON(path), cached);
  assert.ok(d.logs.some((m) => m.includes('test-eu failed on the old event site')));
});

test('errata articles are fetched once each and reach the site card file with the gallery details', async () => {
  const dirs = setup();
  const errataPage = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ blades: [
    { type: 'articleMasthead', title: 'Some Errata', publishDate: '2026-01-14T02:00:00.000Z' },
    { richText: { body: '<h2>Moonfall</h2><h5>[NEW TEXT]</h5><p>New words.</p><h4>▲</h4><h5>[OLD TEXT]</h5><p>Old words.</p>' } },
  ] })}</script>`;
  const calls = [];
  const fetchText = async (url) => {
    if (url.includes('card-gallery')) return galleryHtml(600);
    calls.push(url);
    if (url.endsWith('/rules-and-releases/')) return '<a href="/en-us/news/rules-and-releases/some-errata">';
    if (url.endsWith('/some-errata/')) return errataPage;
    throw new Error('no network in tests');
  };
  await runUpdate(deps(dirs, { fetchText }));
  assert.equal(readJSON(join(dirs.dataDir, 'errata', 'some-errata.json')).cards[0].text, 'New words.');
  const site = readJSON(join(dirs.outDir, 'public', 'data', 'cards.json'));
  assert.equal(site.cards['moonfall.png'].name, 'Moonfall');
  assert.deepEqual(site.cards['moonfall.png'].errata, {
    text: 'New words.', oldText: 'Old words.',
    source: { title: 'Some Errata', url: 'https://playriftbound.com/en-us/news/rules-and-releases/some-errata/', published: '2026-01-14' },
  });

  // a second run only checks the list
  calls.length = 0;
  await runUpdate(deps(dirs, { fetchText }));
  assert.deepEqual(calls.filter((u) => u.includes('rules-and-releases')), ['https://playriftbound.com/en-us/news/rules-and-releases/']);
});

test('the ECB dollar rate is cached in data/fx.json and bundled with the site; a failure keeps it', async () => {
  const dirs = setup();
  let xml = "<Cube time='2026-12-15'><Cube currency='JPY' rate='160.1'/><Cube currency='USD' rate='1.0733'/></Cube>";
  const fetchText = async (url) => {
    if (url.includes('ecb.europa.eu')) return xml;
    throw new Error('no network in tests');
  };
  await runUpdate(deps(dirs, { fetchText }));
  assert.deepEqual(readJSON(join(dirs.dataDir, 'fx.json')), { date: '2026-12-15', usdPerEur: 1.0733 });
  assert.deepEqual(readJSON(join(dirs.outDir, 'src', 'data', 'site.json')).fx, { date: '2026-12-15', usdPerEur: 1.0733 });
  xml = '<html>maintenance</html>';
  const d2 = deps(dirs, { fetchText });
  await runUpdate(d2);
  assert.ok(d2.logs.some((m) => m.startsWith('exchange rate failed')));
  assert.equal(readJSON(join(dirs.dataDir, 'fx.json')).usdPerEur, 1.0733);
});

test('upcoming events: announcements are read, re-read while they list events, and reach the site and the live windows', async () => {
  const dirs = setup();
  const announce = '/en-us/news/organizedplay/riftbound-premier-play-early-2027-events';
  const local = '/en-us/news/organizedplay/riftbound-2027-local-play';
  const body = '<table><tr><td>Dates</td><td>Event</td><td>City</td></tr>'
    + '<tr><td>February 12-14, 2027</td><td>Riftbound Regional Philadelphia</td><td>Philadelphia, PA, USA</td></tr>'
    + '<tr><td>December 1-2, 2026</td><td>Riftbound Regional Past</td><td>Past, USA</td></tr></table>';
  const page = (b) => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ blades: [
    { type: 'articleMasthead', title: 'Early 2027 Events', publishDate: '2026-09-23T16:00:00.000Z' }, { richText: { body: b } }] })}</script>`;
  const calls = [];
  const fetchText = async (url) => {
    calls.push(url);
    if (url.endsWith(`${announce}/`)) return page(body);
    if (url.endsWith(`${local}/`)) return page('<p>Local play.</p>');
    throw new Error('no network in tests');
  };
  const index = indexHtml(['/en-us/news/organizedplay/vancouvers-top-decks', '/en-us/news/organizedplay/lilles-top-decks', announce, local]);
  writeFileSync(join(dirs.dataDir, 'schedule.json'), JSON.stringify({ entries: [
    { slug: 'philly', name: 'Philadelphia', kind: 'REGIONAL', city: 'Philadelphia', location: 'Philadelphia', start: '2027-02-12', end: '2027-02-14', confirmed: false, locatorEventId: '99' },
  ] }));
  const now = () => '2026-12-17T00:00:00.000Z';
  await runUpdate(deps(dirs, { fetchText, loadIndexHtml: async () => index, now }));
  const site = readJSON(join(dirs.outDir, 'src', 'data', 'site.json'));
  assert.deepEqual(site.upcoming.map((e) => [e.slug, e.name, e.start, e.confirmed]), [['philly', 'Riftbound Regional Philadelphia', '2027-02-12', true]]);
  assert.equal(site.upcoming[0].locatorEventId, undefined, 'event ids stay out of the site');
  assert.deepEqual(readJSON(join(dirs.outDir, 'public', 'data', 'live.json')).windows.map((w) => w.slug), ['philly']);
  assert.ok(readJSON(join(dirs.dataDir, 'events.registry.json')).entries.some((e) => e.slug === 'philly' && e.locatorEventId === '99'));

  calls.length = 0;
  await runUpdate(deps(dirs, { fetchText, loadIndexHtml: async () => index, now }));
  assert.deepEqual(calls.filter((u) => u.includes('organizedplay')), [`https://playriftbound.com${announce}/`], 'the article without events is read once');
});

test('event page discovery: a news link to the event page is found, checked and joins the registry', async () => {
  const dirs = setup();
  writeFileSync(join(dirs.dataDir, 'schedule.json'), JSON.stringify({ entries: [
    { slug: 'madrid-regional-2027', name: 'Riftbound Regional Madrid', kind: 'REGIONAL', city: 'Madrid', location: 'Madrid, Spain', venue: 'IFEMA Madrid', start: '2027-02-05', end: '2027-02-07', confirmed: true },
  ] }));
  const article = '/en-us/news/announcements/eyes-on-madrid-what-to-know';
  const index = indexHtml(['/en-us/news/organizedplay/vancouvers-top-decks', '/en-us/news/organizedplay/lilles-top-decks', article]);
  const side = riotEventPage({ id: '117800000000000002', name: 'Side event', type: 'SIDE_EVENT', startsAt: '2027-02-05T08:00:00Z', city: 'Madrid', lat: 40.46, lng: -3.61 });
  const main = riotEventPage({ id: '117800000000000001', name: 'Riftbound Regional Madrid', startsAt: '2027-02-05T08:00:00Z', city: 'Madrid', lat: 40.46, lng: -3.61 });
  const text = {
    [`https://playriftbound.com${article}/`]: '<a href="/en-US/events/117800000000000001">standings</a> <a href="/en-US/events/117800000000000002">side</a>',
    'https://playriftbound.com/en-US/events/117800000000000001': main,
    'https://playriftbound.com/en-US/events/117800000000000002': side,
  };
  const calls = [];
  const fetchText = async (url) => { calls.push(url); if (text[url]) return text[url]; throw new Error('no network in tests'); };
  const fetchJSON = async (url) => {
    calls.push(url);
    if (url.startsWith('https://nominatim.openstreetmap.org/')) return [{ lat: '40.4664', lon: '-3.6172' }];
    if (url.startsWith('https://playriftbound.com/api/gql')) return { data: { competeTournamentSearch: { edges: [] } } };
    throw new Error('no network in tests');
  };
  const d = deps(dirs, { fetchText, fetchJSON, loadIndexHtml: async () => index, now: () => '2027-02-05T10:00:00.000Z', sleep: async () => {} });
  await runUpdate(d);
  const found = readJSON(join(dirs.dataDir, 'discovered-events.json'));
  assert.equal(found.found['madrid-regional-2027'].rosterEventId, '117800000000000001');
  assert.equal(found.found['madrid-regional-2027'].via, 'news link');
  assert.deepEqual(found.rejected, ['117800000000000002'], 'the side event is never checked again');
  assert.deepEqual(readJSON(join(dirs.dataDir, 'venues.json'))['madrid-regional-2027'], { query: 'IFEMA Madrid, Madrid, Spain', lat: 40.4664, lng: -3.6172 });
  assert.ok(readJSON(join(dirs.dataDir, 'events.registry.json')).entries.some((e) => e.slug === 'madrid-regional-2027' && e.rosterEventId === '117800000000000001'));
  assert.ok(d.logs.some((m) => m.startsWith('event page found: Riftbound Regional Madrid')));

  calls.length = 0;
  await runUpdate(deps(dirs, { fetchText, fetchJSON, loadIndexHtml: async () => index, now: () => '2027-02-05T10:05:00.000Z', sleep: async () => {} }));
  assert.ok(!calls.some((u) => u.includes('nominatim') || u.includes('/api/gql') || u.includes(article)), 'found: no more searching');
});

test('withCardFacts: decklist cards get their version count, energy and power from the card file', async () => {
  const { withCardFacts } = await import('../update.mjs');
  const index = { 'sett, brawler': { img: 's.png', versions: 9 }, 'fury rune': { img: 'r.png' }, 'blind fury': { img: 'b.png' } };
  const site = { 's.png': { energy: 3, power: '1', versions: ['s.png', 's2.png'] }, 'r.png': {}, 'b.png': { energy: 0 } };
  assert.deepEqual(withCardFacts(index, site), {
    'sett, brawler': { img: 's.png', versions: 2, e: 3, p: 1 },
    'fury rune': { img: 'r.png' },
    'blind fury': { img: 'b.png', e: 0 },
  });
});
