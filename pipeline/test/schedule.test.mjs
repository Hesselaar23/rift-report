import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  listAnnouncementArticles, parseDateRange, eventIdOf, parseScheduleArticle, mergeSchedule, liveWindow, liveWindows, registryFromSchedule,
} from '../lib/schedule.mjs';
import { upsertFromArticle } from '../lib/registry.mjs';

const page = (title, publishDate, body) =>
  `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { page: { blades: [
    { type: 'articleMasthead', title, publishDate },
    { richText: { type: 'html', body } },
  ] } } } })}</script>`;
const cell = (t) => `<td><p style="text-align:center;">${t}</p></td>`;
const row = (...cells) => `<tr>${cells.map(cell).join('')}</tr>`;
const table = (...rows) => `<table><tbody>${rows.join('')}</tbody></table>`;

// the early-2027 article's layout: an Event column naming each event
const early = page('Riftbound Premier Play: Early 2027 Events', '2026-09-23T16:00:00.000Z', table(
  row('<strong>Dates</strong>', '<strong>Event</strong>', '<strong>Venue</strong>', '<strong>City</strong>', '<strong>Hashtag</strong>'),
  row('February 12-14, 2027', 'Riftbound Regional Philadelphia', 'Pennsylvania Convention Center', 'Philadelphia, PA, USA', '#RBRPhiladelphia'),
  row('March 26-28, 2027', 'Riftbound Continental Dallas', 'Kay Bailey Convention Center', 'Dallas, TX, USA', '#RCDallas'),
));
// the 2027 Premier Play article's layout: no Event column, the kind from the heading and hashtag; other tables too
const premier = page('Riftbound 2027 Premier Play', '2026-10-26T16:00:00.000Z', [
  table(row('Placement', 'Regional', 'Continental'), row('1st', '80', '150')),
  '<h2>Continentals</h2>',
  table(row('Set', 'Dates', 'City', 'Venue', 'Hashtag'), row('Set 8', 'August 13-15, 2027', 'London, England', 'Excel', '#RBCLondon')),
  '<p>Here is our Regional schedule:</p>',
  table(row('Set', 'Dates', 'City', 'Venue', 'Hashtag'),
    row('Legacy', 'February 12-14, 2027', 'Philadelphia, USA', 'Pennsylvania Convention Center', '#RBRPhiladelphia'),
    row('Legacy', 'March 5-7, 2027', 'Auckland, New Zealand', 'Auckland Showgrounds', '#RBRAuckland'),
    row('TBA', 'Dates to come', 'Somewhere', '', '')),
].join(''));

test('announcement articles: organized-play news that isn\'t a results article', () => {
  const html = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ items: [
    { url: '/en-us/news/organizedplay/riftbound-2027-premier-play/' },
    { url: '/en-us/news/organizedplay/vegas-top-decks/' },
    { url: '/en-us/news/announcements/2026-roadmap/' },
  ] })}</script>`;
  assert.deepEqual(listAnnouncementArticles(html), [
    { slug: 'riftbound-2027-premier-play', url: 'https://playriftbound.com/en-us/news/organizedplay/riftbound-2027-premier-play/' },
  ]);
});

test('date ranges: within a month, across months and years, one day; nothing without a year', () => {
  assert.deepEqual(parseDateRange('February 12-14, 2027'), { start: '2027-02-12', end: '2027-02-14' });
  assert.deepEqual(parseDateRange('February 26 – March 1, 2027'), { start: '2027-02-26', end: '2027-03-01' });
  assert.deepEqual(parseDateRange('December 30 - January 1, 2028'), { start: '2027-12-30', end: '2028-01-01' });
  assert.deepEqual(parseDateRange('Jan. 22, 2027'), { start: '2027-01-22', end: '2027-01-22' });
  assert.equal(parseDateRange('February 12-14'), null);
  assert.equal(parseDateRange('Dates to come'), null);
});

test('event tables: with an Event column, and without one (kind from the hashtag); other tables are skipped', () => {
  assert.deepEqual(parseScheduleArticle(early, 'u1'), {
    url: 'u1', title: 'Riftbound Premier Play: Early 2027 Events', published: '2026-09-23', events: [
      { name: 'Riftbound Regional Philadelphia', kind: 'REGIONAL', city: 'Philadelphia', location: 'Philadelphia, PA, USA', venue: 'Pennsylvania Convention Center', start: '2027-02-12', end: '2027-02-14' },
      { name: 'Riftbound Continental Dallas', kind: 'CONTINENTAL', city: 'Dallas', location: 'Dallas, TX, USA', venue: 'Kay Bailey Convention Center', start: '2027-03-26', end: '2027-03-28' },
    ],
  });
  assert.deepEqual(parseScheduleArticle(premier, 'u2').events, [
    { name: 'Riftbound Continental London', kind: 'CONTINENTAL', city: 'London', location: 'London, England', venue: 'Excel', set: 'Set 8', start: '2027-08-13', end: '2027-08-15' },
    { name: 'Riftbound Regional Philadelphia', kind: 'REGIONAL', city: 'Philadelphia', location: 'Philadelphia, USA', venue: 'Pennsylvania Convention Center', set: 'Legacy', start: '2027-02-12', end: '2027-02-14' },
    { name: 'Riftbound Regional Auckland', kind: 'REGIONAL', city: 'Auckland', location: 'Auckland, New Zealand', venue: 'Auckland Showgrounds', set: 'Legacy', start: '2027-03-05', end: '2027-03-07' },
  ]);
});

test('merge: an announced event replaces a hand-written one in the same city, keeping its slug and event id', () => {
  const hand = [
    { slug: 'philly', name: 'Philadelphia', kind: 'REGIONAL', city: 'Philadelphia', location: 'Philadelphia', start: '2027-02-13', end: '2027-02-14', confirmed: false, rosterEventId: '42' },
    { slug: 'somewhere-2027', name: 'Somewhere', kind: 'REGIONAL', city: 'Somewhere', location: 'Somewhere', start: '2027-01-01', end: '2027-01-02', confirmed: false },
  ];
  const merged = mergeSchedule(hand, [parseScheduleArticle(early, 'u1'), parseScheduleArticle(premier, 'u2')]);
  assert.deepEqual(merged.map((e) => [e.slug, e.start, e.confirmed, e.source ?? null]), [
    ['somewhere-2027', '2027-01-01', false, null],
    ['philly', '2027-02-12', true, 'u2'],
    ['auckland-regional-2027', '2027-03-05', true, 'u2'],
    ['dallas-continental-2027', '2027-03-26', true, 'u1'],
    ['london-continental-2027', '2027-08-13', true, 'u2'],
  ]);
  const philly = merged.find((e) => e.slug === 'philly');
  assert.equal(philly.rosterEventId, '42');
  assert.equal(philly.set, 'Legacy', 'the later article adds the set');
});

test('live windows: every time zone, left out once over or once the standings are final', () => {
  assert.deepEqual(liveWindow({ start: '2027-02-12', end: '2027-02-14' }), { from: '2027-02-11T10:00:00.000Z', to: '2027-02-15T12:00:00.000Z' });
  const schedule = [
    { slug: 'a', start: '2027-02-12', end: '2027-02-14' },
    { slug: 'b', start: '2027-01-01', end: '2027-01-02' },
    { slug: 'c', start: '2027-02-12', end: '2027-02-14' },
  ];
  const entries = [{ slug: 'd', date: '2027-02-20', locatorEventId: '1' }, { slug: 'e', date: '2027-02-20' }];
  assert.deepEqual(liveWindows(schedule, entries, { c: { status: 'COMPLETED' } }, '2027-02-01T00:00:00.000Z'), { windows: [
    { slug: 'a', from: '2027-02-11T10:00:00.000Z', to: '2027-02-15T12:00:00.000Z' },
    { slug: 'd', from: '2027-02-19T10:00:00.000Z', to: '2027-02-23T12:00:00.000Z' },
  ] });
});

test('scheduled events with an event id join the registry once; their results article links to them', () => {
  const schedule = [
    { slug: 'philadelphia-regional-2027', name: 'Riftbound Regional Philadelphia', kind: 'REGIONAL', city: 'Philadelphia', location: 'Philadelphia, USA', venue: 'PCC', start: '2027-02-12', end: '2027-02-14', confirmed: true, rosterEventId: '42' },
    { slug: 'madrid-regional-2027', name: 'Riftbound Regional Madrid', kind: 'REGIONAL', city: 'Madrid', location: 'Madrid, Spain', start: '2027-02-05', end: '2027-02-07', confirmed: true },
  ];
  const { registry, added } = registryFromSchedule({ entries: [] }, schedule);
  assert.deepEqual(added, [{
    slug: 'philadelphia-regional-2027', name: 'Riftbound Regional Philadelphia', kind: 'REGIONAL', city: 'Philadelphia',
    location: 'PCC, Philadelphia, USA', date: '2027-02-12', endDate: '2027-02-14', rosterEventId: '42',
  }]);
  assert.equal(registryFromSchedule(registry, schedule).added.length, 0);

  const up = upsertFromArticle(registry, { articleSlug: 'philadelphias-top-decks', title: "Philadelphia's Top Decks", lead: '', published: '2027-02-18T16:00:00.000Z' });
  assert.equal(up.added, null);
  assert.equal(up.linked, 'philadelphia-regional-2027');
  assert.equal(up.registry.entries[0].articleSlug, 'philadelphias-top-decks');
});

test('a hand-written event id may be the event page link', () => {
  assert.equal(eventIdOf('https://playriftbound.com/en-US/events/117670866933751199?tab=standings'), '117670866933751199');
  assert.equal(eventIdOf(' 117670866933751199 '), '117670866933751199');
  const hand = [{ slug: 'a', name: 'A', kind: 'REGIONAL', city: 'A', location: 'A', start: '2027-01-01', end: '2027-01-02', confirmed: false, rosterEventId: 'https://playriftbound.com/en-US/events/42424242' }];
  assert.equal(mergeSchedule(hand, [])[0].rosterEventId, '42424242');
});
