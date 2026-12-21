import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc, fillShell, isPagePath, pageFor } from './pages.js';
import worker from './index.js';

const shell = `<html><head><title>Rift Report</title>
<meta name="description" content="x" /><link rel="canonical" href="https://riftreport.hesselaar.dev/" />
<meta property="og:title" content="x" /><meta property="og:description" content="x" />
<meta property="og:url" content="https://riftreport.hesselaar.dev/" /></head><body><div id="root"></div></body></html>`;

const ix = {
  events: [{
    slug: 'vegas-rc', name: 'Vegas Regional Championship', date: '2026-11-20', location: 'Las Vegas, NV, USA', players: 1200, decks: 64,
    champion: { player: 'A <Turtle>', playerSlug: 'a-turtle', legend: 'Kennen, Heart of the Tempest' },
    top: [{ rank: 1, placement: 'Champion', player: 'A <Turtle>', playerSlug: 'a-turtle', legend: 'Kennen, Heart of the Tempest' }],
  }],
  playerCount: 15054, deckCount: 847,
};
const turtle = { slug: 'a-turtle', name: 'A <Turtle>', results: [{ eventSlug: 'vegas-rc', eventName: 'Vegas Regional Championship', date: '2026-11-20', placement: 'Champion', record: '9-0-0', legend: 'Kennen, Heart of the Tempest' }] };
const files = { '/data/seo/events.json': ix, '/data/seo/players/a-.json': { 'a-turtle': turtle } };
const getJSON = async (p) => files[p] ?? null;

test('isPagePath: pages, not files', () => {
  for (const p of ['/', '/events', '/event/vegas-rc', '/player/a-turtle', '/nope']) assert.ok(isPagePath(p), p);
  for (const p of ['/data/players.json', '/assets/index.js', '/og.png', '/sitemap.xml', '/robots.txt']) assert.ok(!isPagePath(p), p);
});

test('an event page gets its own title, description, address and summary', async () => {
  const p = await pageFor('/event/vegas-rc', getJSON);
  assert.equal(p.status, 200);
  const html = fillShell(shell, p.meta, p.body);
  assert.match(html, /<title>Vegas Regional Championship: decklists &amp; standings · Rift Report<\/title>/);
  assert.match(html, /<meta name="description" content="Vegas Regional Championship \(November 20, 2026, Las Vegas, NV, USA\): 64 decklists and standings of 1,200 players\. Won by A &lt;Turtle&gt; with Kennen/);
  assert.match(html, /<link rel="canonical" href="https:\/\/riftreport\.hesselaar\.dev\/event\/vegas-rc"/);
  assert.match(html, /<meta property="og:url" content="https:\/\/riftreport\.hesselaar\.dev\/event\/vegas-rc"/);
  assert.match(html, /<div id="root"><main[^>]*>.*<h1>Vegas Regional Championship<\/h1>/);
  assert.match(html, /<a href="\/event\/vegas-rc\/player\/a-turtle">A &lt;Turtle&gt;<\/a>/, 'names are escaped, links are real paths');
});

test('player and player-at-event pages read the player summaries', async () => {
  const p = await pageFor('/player/a-turtle', getJSON);
  assert.equal(p.meta.title, 'A <Turtle>: Riftbound tournament results · Rift Report');
  assert.match(p.meta.description, /most recently Champion at Vegas Regional Championship with Kennen/);
  const ep = await pageFor('/event/vegas-rc/player/a-turtle', getJSON);
  assert.equal(ep.meta.title, 'A <Turtle> at Vegas Regional Championship · Rift Report');
  assert.match(ep.meta.description, /Champion, record 9-0-0, playing Kennen/);
});

test('unknown pages are 404s', async () => {
  for (const path of ['/nope', '/event/nope', '/player/zz-nobody', '/event/nope/player/a-turtle']) {
    const p = await pageFor(path, getJSON);
    assert.equal(p.status, 404, path);
    assert.match(p.meta.title, /not found/);
  }
});

test('home, events and players pages', async () => {
  const home = await pageFor('/', getJSON);
  assert.match(home.meta.description, /1 event, 15,054 players, 847 decklists/);
  assert.match(home.body, /<a href="\/event\/vegas-rc">Vegas Regional Championship<\/a>/);
  assert.equal((await pageFor('/events', getJSON)).meta.path, '/events');
  assert.equal((await pageFor('/players/', getJSON)).meta.path, '/players');
});

test('without summaries (a dev build) the plain page is served', async () => {
  const p = await pageFor('/event/vegas-rc', async () => null);
  assert.deepEqual(p, { status: 200, meta: null, body: '' });
});

test('esc escapes markup', () => assert.equal(esc(`<a href="x">&'`), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;'));

test('the Worker serves pages through the shell and files as they are', async () => {
  const env = { ASSETS: { fetch: async (req) => {
    const path = new URL(req.url).pathname;
    if (path === '/') return new Response(shell);
    if (files[path]) return Response.json(files[path]);
    if (path === '/og.png') return new Response('png');
    return new Response('nope', { status: 404 });
  } } };
  const res = await worker.fetch(new Request('https://riftreport.hesselaar.dev/event/vegas-rc'), env);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.match(await res.text(), /<title>Vegas Regional Championship/);
  assert.equal((await worker.fetch(new Request('https://riftreport.hesselaar.dev/player/nobody'), env)).status, 404);
  assert.equal(await (await worker.fetch(new Request('https://riftreport.hesselaar.dev/og.png'), env)).text(), 'png');
});
