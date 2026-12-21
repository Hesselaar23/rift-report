import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placement, standingPlacement, bracketRoundName, fillMissingLegends, buildSite, linkDecksByRank } from '../lib/site.mjs';

const P = ['CTCG'];
const mk = (player, legend, champion, overallRank = null, extra = {}) => ({
  player, legend, champion, overallRank, main: [], battlefields: [], runePool: [], sideboard: [], ...extra,
});
const article = (articleSlug, decks, extra = {}) => ({
  articleSlug, url: `https://x/${articleSlug}/`, hash: 'h', title: articleSlug, lead: '', published: null,
  status: 'ok', legendMeta: [], decks, capturedAt: '2026-12-11T00:00:00.000Z', ...extra,
});

const registry = { entries: [
  { articleSlug: 'a-top-decks', slug: 'aaa-rq', name: 'Aaa Regional Qualifier', kind: 'RQ', city: 'Aaa', location: 'Aaa', date: '2026-06-01' },
  { articleSlug: 'b-top-decks', slug: 'bbb-rc', name: 'Bbb Regional Championship', kind: 'RC', city: 'Bbb', location: 'Bbb', date: null, rosterEventId: '9' },
  { articleSlug: 'c-top-decks', slug: 'ccc-rq', name: 'Ccc Regional Qualifier', kind: 'RQ', city: 'Ccc', location: 'Ccc', date: '2026-01-01' },
  { articleSlug: 'd-top-decks', slug: 'ddd-rc', name: 'Ddd Regional Championship', kind: 'RC', city: 'Ddd', location: 'Ddd', date: '2026-08-01' },
] };
const articles = {
  'a-top-decks': article('a-top-decks', [
    mk('Alanzq', 'Diana, Scorn of the Moon', 'Diana, Bladed', 1, {
      main: [{ n: 3, name: 'X' }, { n: 2, name: 'Y' }],
      battlefields: [{ n: 1, name: 'B1' }, { n: 1, name: 'B2' }],
      sideboard: [{ n: 2, name: 'S' }],
    }),
    mk('CTCG Collin K', 'Azir, Emperor of the Sands', 'Azir, Sovereign', null),
  ], { published: '2026-06-02' }),
  'b-top-decks': article('b-top-decks', [mk('Collin K', 'Kennen, Heart of the Tempest', 'Kennen, Swift', 3)], { published: '2026-07-01' }),
  'd-top-decks': article('d-top-decks', [], { status: 'unparseable' }),
};
const rosters = {
  'bbb-rc': { eventId: '9', players: ['Alanzq', 'Zed'] },
  'ddd-rc': { eventId: '10', players: ['Q'] },
};
const input = { registry, articles, rosters, aliases: {}, prefixes: P };

test('placement tiers', () => {
  assert.deepEqual(placement(1), { label: 'Champion', tier: 't1' });
  assert.deepEqual(placement(2), { label: 'Finalist', tier: 't2' });
  assert.deepEqual(placement(3), { label: 'Top 4', tier: 't4' });
  assert.deepEqual(placement(8), { label: 'Top 8', tier: 't8' });
  assert.deepEqual(placement(16), { label: 'Top 16', tier: 't16' });
  assert.deepEqual(placement(17), { label: 'Best of', tier: 'bo' });
  assert.deepEqual(placement(null), { label: 'Best of', tier: 'bo' });
});

test('events: sorted by date desc, empty events dropped, roster-only kept, date falls back to published', () => {
  const { site } = buildSite(input);
  assert.deepEqual(site.events.map((e) => e.slug), ['ddd-rc', 'bbb-rc', 'aaa-rq']);
  const [d, b, a] = site.events;
  assert.deepEqual(a, {
    slug: 'aaa-rq', name: 'Aaa Regional Qualifier', kind: 'RQ', date: '2026-06-01', location: 'Aaa',
    deckCount: 2, rosterCount: null, hasDecks: true, standingsCount: null, inProgress: false,
    champion: { player: 'Alanzq', playerSlug: 'alanzq', legend: 'Diana, Scorn of the Moon' },
    sourceUrl: 'https://x/a-top-decks/', standingsUrl: null,
  });
  assert.equal(b.date, '2026-07-01');
  assert.equal(b.rosterCount, 2);
  assert.equal(b.champion, null);
  assert.equal(d.hasDecks, false);
  assert.equal(d.deckCount, 0);
  assert.equal(d.rosterCount, 1);
  assert.equal(d.sourceUrl, null);
});

test('players: only people with published decks; results across events, newest first', () => {
  const { site } = buildSite(input);
  assert.deepEqual(site.players.map((p) => p.slug), ['alanzq', 'collin-k']);
  const collin = site.players[1];
  assert.equal(collin.name, 'Collin K');
  assert.deepEqual(collin.handles, ['CTCG Collin K', 'Collin K']);
  assert.deepEqual(collin.results.map((r) => [r.eventSlug, r.tier, r.placement]), [
    ['bbb-rc', 't4', 'Top 4'],
    ['aaa-rq', 'bo', 'Best of'],
  ]);
  assert.deepEqual(collin.results[0], {
    eventSlug: 'bbb-rc', eventName: 'Bbb Regional Championship', date: '2026-07-01', kind: 'RC',
    deckId: 'bbb-rc-0', placement: 'Top 4', tier: 't4', overallRank: 3,
    legend: 'Kennen, Heart of the Tempest', champion: 'Kennen, Swift',
  });
});

test('event details: deck ids, player links, counts, roster links', () => {
  const { details } = buildSite(input);
  const a = details.find((x) => x.event.slug === 'aaa-rq');
  assert.deepEqual(a.decks.map((d) => [d.id, d.playerSlug]), [['aaa-rq-0', 'alanzq'], ['aaa-rq-1', 'collin-k']]);
  assert.deepEqual(a.decks[0].counts, { main: 5, battlefields: 2, sideboard: 2 });
  assert.equal(a.roster, null);
  const b = details.find((x) => x.event.slug === 'bbb-rc');
  assert.deepEqual(b.roster, [{ name: 'Alanzq', playerSlug: 'alanzq' }, { name: 'Zed', playerSlug: null }]);
  const d = details.find((x) => x.event.slug === 'ddd-rc');
  assert.deepEqual(d.decks, []);
  assert.equal(details.length, 3);
});

test('decks are ordered by overall rank, unranked last', () => {
  const arts = { ...articles, 'a-top-decks': article('a-top-decks', [
    mk('U', 'L1, a', 'C1, a', null), mk('Two', 'L2, a', 'C2, a', 2), mk('One', 'L3, a', 'C3, a', 1),
  ]) };
  const { details } = buildSite({ ...input, articles: arts });
  const a = details.find((x) => x.event.slug === 'aaa-rq');
  assert.deepEqual(a.decks.map((d) => [d.player, d.id]), [['One', 'aaa-rq-2'], ['Two', 'aaa-rq-1'], ['U', 'aaa-rq-0']]);
});

test('output is deterministic regardless of input key order', () => {
  const reversed = Object.fromEntries(Object.entries(articles).reverse());
  const one = JSON.stringify(buildSite(input));
  assert.equal(JSON.stringify(buildSite(input)), one);
  assert.equal(JSON.stringify(buildSite({ ...input, articles: reversed })), one);
});

test('a deck with no legend is kept, and the spotlight skips it', () => {
  const arts = { 'a-top-decks': article('a-top-decks', [mk('Frodan', '', 'Zed, Unknown', 234), mk('Alanzq', 'Diana, Scorn', 'Diana, Bladed', 1)]) };
  const { details, site } = buildSite({ ...input, articles: arts, rosters: {} });
  const a = details.find((x) => x.event.slug === 'aaa-rq');
  assert.equal(a.decks.length, 2);
  assert.deepEqual(a.legendSpotlight.map((s) => s.legend), ['Diana']);
  assert.equal(site.players.find((p) => p.slug === 'frodan').results[0].legend, '');
});

test('fillMissingLegends: champion seen in another deck → that legend, flagged', () => {
  const arts = {
    x: article('x', [mk('A', 'Leona, Radiant Dawn', 'Leona, Determined')]),
    h: article('h', [mk('Frodan', '', 'Leona, Determined', 234)]),
  };
  const out = fillMissingLegends(arts);
  assert.equal(out.h.decks[0].legend, 'Leona, Radiant Dawn');
  assert.equal(out.h.decks[0].legendInferred, true);
  assert.equal(out.x.decks[0].legendInferred, undefined);
  assert.equal(arts.h.decks[0].legend, '', 'input not mutated');
});

test('fillMissingLegends: unseen champion, one legend with the same character name → used', () => {
  const arts = { h: article('h', [mk('B', '', "Kai'Sa, Survivor")], {
    legendMeta: [{ legend: 'Kai’sa, Daughter of the Void', day1: 1, day2: 0, pctDay1: '1%', pctDay2: '0%' }],
  }) };
  const out = fillMissingLegends(arts);
  assert.equal(out.h.decks[0].legend, 'Kai’sa, Daughter of the Void');
  assert.equal(out.h.decks[0].legendInferred, true);
});

test('fillMissingLegends: two possible legends → left blank', () => {
  const arts = { h: article('h', [mk('C', '', 'Leona, Blah')], {
    legendMeta: [
      { legend: 'Leona, Radiant Dawn', day1: 1, day2: 0, pctDay1: '', pctDay2: '' },
      { legend: 'Leona, Zealot', day1: 1, day2: 0, pctDay1: '', pctDay2: '' },
    ],
  }) };
  const out = fillMissingLegends(arts);
  assert.equal(out.h.decks[0].legend, '');
  assert.equal(out.h.decks[0].legendInferred, undefined);
});

test('an inferred legend carries its flag into the deck and the player result', () => {
  const arts = {
    'a-top-decks': article('a-top-decks', [mk('Frodan', '', 'Leona, Determined', 234)]),
    'b-top-decks': article('b-top-decks', [mk('A', 'Leona, Radiant Dawn', 'Leona, Determined', 1)]),
  };
  const { details, site } = buildSite({ ...input, articles: arts, rosters: {} });
  const deck = details.find((x) => x.event.slug === 'aaa-rq').decks[0];
  assert.equal(deck.legend, 'Leona, Radiant Dawn');
  assert.equal(deck.legendInferred, true);
  assert.equal(site.players.find((p) => p.slug === 'frodan').results[0].legendInferred, true);
});

test('fillMissingLegends: spelling variants of one legend are not "ambiguous"', () => {
  const arts = {
    x: article('x', [mk('A', "Kai'Sa, Daughter of the Void", "Kai'Sa, Evolutionary")]),
    h: article('h', [mk('B', '', "Kai'Sa, Survivor")], {
      legendMeta: [{ legend: 'Kai’sa, Daughter of the Void', day1: 1, day2: 0, pctDay1: '', pctDay2: '' }],
    }),
  };
  const out = fillMissingLegends(arts);
  assert.equal(out.h.decks[0].legend, "Kai'Sa, Daughter of the Void", 'deck spelling preferred');
  assert.equal(out.h.decks[0].legendInferred, true);
});

test('fillMissingLegends: a bare name in a legend table does not compete with the full legend name', () => {
  const arts = {
    x: article('x', [mk('A', 'Diana, Scorn of the Moon', 'Diana, Bladed')]),
    h: article('h', [mk('B', '', 'Diana, Pale')], {
      legendMeta: [{ legend: 'Diana', day1: 1, day2: 0, pctDay1: '', pctDay2: '' }],
    }),
  };
  assert.equal(fillMissingLegends(arts).h.decks[0].legend, 'Diana, Scorn of the Moon');
});

test('a registry entry with no article but a roster is a roster-only event (review #1: RC before its results)', () => {
  const reg = { entries: [...registry.entries, { slug: 'vegas-rc', name: 'North American Regional Championship', kind: 'RC', city: 'Las Vegas', location: 'LV', date: '2026-12-11', rosterEventId: '1' }] };
  const { site, details } = buildSite({ ...input, registry: reg, rosters: { ...rosters, 'vegas-rc': { eventId: '1', players: ['Alanzq', 'Nobody'] } } });
  const ev = site.events.find((e) => e.slug === 'vegas-rc');
  assert.equal(ev.hasDecks, false);
  assert.equal(ev.champion, null);
  assert.equal(ev.sourceUrl, null);
  assert.equal(ev.rosterCount, 2);
  const d = details.find((x) => x.event.slug === 'vegas-rc');
  assert.deepEqual(d.roster.map((p) => p.playerSlug), ['alanzq', null]);
});

test('with a card index, card lines, legends and champions carry their art; unknown cards stay plain', () => {
  const cards = {
    'legend:scorn of the moon': { img: 'diana-legend.png' },
    'diana, bladed': { img: 'diana-unit.png' },
    x: { img: 'x.png' },
    b1: { img: 'b1.png', land: true },
  };
  const { site, details } = buildSite({ ...input, cards });
  const deck = details.find((d) => d.event.slug === 'aaa-rq').decks.find((d) => d.player === 'Alanzq');
  assert.equal(deck.legendImg, 'diana-legend.png');
  assert.equal(deck.championImg, 'diana-unit.png');
  assert.deepEqual(deck.main, [{ n: 3, name: 'X', img: 'x.png' }, { n: 2, name: 'Y' }]);
  assert.deepEqual(deck.battlefields[0], { n: 1, name: 'B1', img: 'b1.png', land: true });
  assert.deepEqual(site.legendArt, { 'Diana, Scorn of the Moon': 'diana-legend.png' });
});

test('without a card index the output has no art and an empty legendArt', () => {
  const { site, details } = buildSite(input);
  assert.deepEqual(site.legendArt, {});
  const deck = details.find((d) => d.event.slug === 'aaa-rq').decks[0];
  assert.equal('legendImg' in deck, false);
  assert.equal('img' in deck.main[0], false);
});

test('a legend misspelled with a leading "the" is shown and counted as the official legend', () => {
  const cards = { 'legend:fire below the mountain': { img: 'ornn-legend.png' } };
  const arts = { 'a-top-decks': article('a-top-decks', [
    mk('A', 'Ornn, the Fire Below the Mountain', 'Ornn, Forge God', 1),
    mk('B', 'Ornn, Fire Below the Mountain', 'Ornn, Forge God', 2),
  ]) };
  const { site, details } = buildSite({ ...input, articles: arts, rosters: {}, cards });
  const decks = details.find((d) => d.event.slug === 'aaa-rq').decks;
  assert.deepEqual(decks.map((d) => d.legend), ['Ornn, Fire Below the Mountain', 'Ornn, Fire Below the Mountain']);
  assert.deepEqual(decks.map((d) => d.legendImg), ['ornn-legend.png', 'ornn-legend.png']);
  assert.deepEqual(site.legendArt, { 'Ornn, Fire Below the Mountain': 'ornn-legend.png' });
  assert.equal(site.players.find((p) => p.name === 'A').results[0].legend, 'Ornn, Fire Below the Mountain');
});

const standing = (name, rank, legend, day2, finish = null, w = 5, l = 1, d = 0) =>
  ({ name, legend, rank, wins: w, losses: l, draws: d, points: 3 * w + d, day2, finish });
const legendCodes = { 'unl-193': 'Vex, Gloomist', 'sfd-195': 'Irelia, Blade Dancer' };

test('standingPlacement: top cut finishes, Top 16 only once completed, then Day 2 / Day 1', () => {
  assert.deepEqual(standingPlacement({ rank: 1, finish: 1, day2: true }, true), { label: 'Champion', tier: 't1' });
  assert.deepEqual(standingPlacement({ rank: 4, finish: 4, day2: true }, true), { label: 'Top 4', tier: 't4' });
  assert.deepEqual(standingPlacement({ rank: 12, finish: null, day2: true }, true), { label: 'Top 16', tier: 't16' });
  assert.deepEqual(standingPlacement({ rank: 12, finish: null, day2: true }, false), { label: 'Day 2', tier: 'd2' });
  assert.deepEqual(standingPlacement({ rank: 200, finish: null, day2: false }, true), { label: 'Day 1', tier: 'd1' });
});

test('an event with only official standings gets a champion, standings, a legend table and player results', () => {
  const standings = { 'ddd-rc': { eventId: '10', status: 'COMPLETED', day1Rounds: 6, swissRounds: 12, topCut: 8, players: [
    standing('Q', 1, 'unl-193', true, 1, 9, 1, 2),
    standing('CTCG Collin K', 2, 'sfd-195', true, 2),
    standing('Newbie', 30, 'unl-193', false),
    standing('Nolegend', 31, null, false),
  ] } };
  const { site, details } = buildSite({ ...input, standings, legendCodes });
  const ev = site.events.find((e) => e.slug === 'ddd-rc');
  assert.deepEqual(ev.champion, { player: 'Q', playerSlug: 'q', legend: 'Vex, Gloomist' });
  assert.equal(ev.standingsCount, 4);
  assert.equal(ev.standingsUrl, 'https://playriftbound.com/en-US/events/10');
  assert.equal(ev.inProgress, false);
  assert.equal(ev.hasDecks, false);

  const d = details.find((x) => x.event.slug === 'ddd-rc');
  assert.deepEqual(d.standings[0], {
    rank: 1, player: 'Q', playerSlug: 'q', legend: 'Vex, Gloomist', record: '9-1-2', points: 29, day2: true,
    placement: 'Champion', tier: 't1', deckId: null, matches: [],
  });
  assert.equal(d.standings[3].legend, null);
  assert.deepEqual(d.legendMeta, [
    { legend: 'Vex', day1: 2, day2: 1, pctDay1: '66.7%', pctDay2: '50.0%' },
    { legend: 'Irelia', day1: 1, day2: 1, pctDay1: '33.3%', pctDay2: '50.0%' },
  ]);

  // standings players get pages; Collin keeps his deck results and gains this placement
  assert.deepEqual(site.players.map((p) => p.slug), ['alanzq', 'collin-k', 'newbie', 'nolegend', 'q']);
  const collin = site.players.find((p) => p.slug === 'collin-k');
  assert.deepEqual(collin.results[0], {
    eventSlug: 'ddd-rc', eventName: 'Ddd Regional Championship', date: '2026-08-01', kind: 'RC', deckId: null,
    placement: 'Finalist', tier: 't2', overallRank: 2, legend: 'Irelia, Blade Dancer', champion: '', record: '5-1-0', points: 15,
  });
  assert.equal(collin.results.length, 3);
});

test('a player with both a published deck and a standing at one event has one result, with the record added', () => {
  const standings = { 'bbb-rc': { eventId: '9', status: 'COMPLETED', day1Rounds: 6, swissRounds: 12, topCut: 8, players: [
    standing('Someone', 1, 'unl-193', true, 1),
    standing('Collin K', 3, 'sfd-195', true, 4, 9, 2, 1),
  ] } };
  const { site, details } = buildSite({ ...input, standings, legendCodes });
  const collin = site.players.find((p) => p.slug === 'collin-k');
  const atB = collin.results.filter((r) => r.eventSlug === 'bbb-rc');
  assert.equal(atB.length, 1);
  assert.equal(atB[0].deckId, 'bbb-rc-0');
  assert.equal(atB[0].record, '9-2-1');
  // the article's champion is unknown here, so the standings' champion is used
  assert.equal(site.events.find((e) => e.slug === 'bbb-rc').champion.player, 'Someone');
  assert.equal(details.find((x) => x.event.slug === 'bbb-rc').standings.length, 2);
});

test('an event still in progress has no champion and no Top 16 yet', () => {
  const standings = { 'ddd-rc': { eventId: '10', status: 'IN_PROGRESS', day1Rounds: 6, swissRounds: 7, topCut: 8, players: [
    standing('Q', 1, 'unl-193', true),
  ] } };
  const { site, details } = buildSite({ ...input, standings, legendCodes });
  const ev = site.events.find((e) => e.slug === 'ddd-rc');
  assert.equal(ev.champion, null);
  assert.equal(ev.inProgress, true);
  assert.equal(details.find((x) => x.event.slug === 'ddd-rc').standings[0].placement, 'Day 2');
});

test('bracket rounds are named back from the final', () => {
  assert.deepEqual([0, 1, 2].map((i) => bracketRoundName(i, 3)), ['Quarterfinals', 'Semifinals', 'Final']);
  assert.deepEqual([0, 1].map((i) => bracketRoundName(i, 4)), ['Round of 16', 'Quarterfinals']);
});

test('the bracket gets round names, player links and legends', () => {
  const standings = { 'ddd-rc': { eventId: '10', status: 'COMPLETED', day1Rounds: 6, swissRounds: 12, topCut: 2, players: [
    standing('Q', 1, 'unl-193', true, 1),
    standing('CTCG Collin K', 2, 'sfd-195', true, 2),
  ], bracket: [[{ status: 'COMPLETED', sides: [
    { name: 'Q', seed: 2, wins: 2, winner: true },
    { name: 'CTCG Collin K', seed: 1, wins: 1, winner: false },
  ] }]] } };
  const { details } = buildSite({ ...input, standings, legendCodes });
  const d = details.find((x) => x.event.slug === 'ddd-rc');
  assert.deepEqual(d.bracket, [{ name: 'Final', matches: [{ status: 'COMPLETED', sides: [
    { name: 'Q', seed: 2, wins: 2, winner: true, playerSlug: 'q', legend: 'Vex, Gloomist', deckId: null },
    { name: 'CTCG Collin K', seed: 1, wins: 1, winner: false, playerSlug: 'collin-k', legend: 'Irelia, Blade Dancer', deckId: null },
  ] }] }]);
  assert.equal(details.find((x) => x.event.slug === 'aaa-rq').bracket, null);
});

test('decks fetched from the event page become the event\'s decklists, linked from standings and player pages', () => {
  const withId = (p, playerId, matches = []) => ({ ...p, playerId, matches });
  const standings = { 'ddd-rc': { eventId: '10', status: 'COMPLETED', day1Rounds: 6, swissRounds: 12, topCut: 8, players: [
    withId(standing('Q', 1, 'unl-193', true, 1), 'pq', [
      { stage: 'swiss', round: 1, opponent: 'Newbie', result: 'W', games: '2-0' },
      { stage: 'swiss', round: 2, opponent: null, result: 'W', games: '', bye: true },
    ]),
    withId(standing('Newbie', 30, 'unl-193', false), 'pn'),
    withId(standing('Nodeck', 31, null, false), 'px'),
  ] } };
  const deck = (legend) => ({ player: 'x', text: `Legend:\n1 ${legend}\n\nChampion:\n1 Vex, Apathetic\n\nMainDeck:\n3 X` });
  const eventDecks = { 'ddd-rc': { eventId: '10', decks: { pq: deck('Vex, Gloomist'), pn: deck('Vex, Gloomist'), px: null } } };
  const { site, details } = buildSite({ ...input, standings, eventDecks, legendCodes });
  const d = details.find((x) => x.event.slug === 'ddd-rc');
  assert.equal(d.event.hasDecks, true);
  assert.deepEqual(d.decks.map((x) => [x.id, x.player, x.overallRank, x.placement, x.tier]), [
    ['ddd-rc-0', 'Q', 1, 'Champion', 't1'],
    ['ddd-rc-1', 'Newbie', 30, 'Day 1', 'd1'],
  ]);
  assert.deepEqual(d.standings.map((x) => x.deckId), ['ddd-rc-0', 'ddd-rc-1', null]);
  assert.deepEqual(d.standings[0].matches, [
    { stage: 'swiss', round: 1, opponent: 'Newbie', result: 'W', games: '2-0', opponentSlug: 'newbie' },
    { stage: 'swiss', round: 2, opponent: null, result: 'W', games: '', bye: true, opponentSlug: null },
  ]);
  const q = site.players.find((p) => p.slug === 'q');
  assert.deepEqual(q.results.map((r) => [r.eventSlug, r.deckId, r.placement, r.record]), [['ddd-rc', 'ddd-rc-0', 'Champion', '5-1-0']]);
  assert.equal(site.players.find((p) => p.slug === 'nodeck').results[0].deckId, null);
});

test('linkDecksByRank: an article name that matches nobody links to the same rank when the legend agrees', () => {
  const ranked = [
    { key: 'eclipsefactor', name: 'EclipseFactor', rank: 1, legendName: 'Master Yi, Wuju Bladesman' },
    { key: 'gormfaobhar', name: 'Gormfaobhar', rank: 2, legendName: 'Draven, Glorious Executioner' },
    { key: 'nrwghosterdriver', name: 'NRWGhosterdriver', rank: 3, legendName: null },
    { key: 'someone', name: 'Someone', rank: 4, legendName: null },
    { key: 'alanzq', name: 'DSG Alanzq', rank: 5, legendName: null },
  ];
  const decks = [
    { key: 'factor', player: 'Factor', legend: 'Master Yi, Wuju Bladesman', overallRank: 1 },
    { key: 'mom sky', player: 'mom sky', legend: 'Yasuo, Unforgiven', overallRank: 2 },
    { key: 'ghosterdriver', player: 'Ghosterdriver', legend: 'Viktor, Herald of the Arcane', overallRank: 3 },
    { key: 'unrelated', player: 'Unrelated', legend: 'Jinx, Loose Cannon', overallRank: 4 },
    { key: 'alanzq', player: 'Alanzq1', legend: 'Lux, Lady of Luminosity', overallRank: 5 },
  ];
  linkDecksByRank(decks, ranked);
  assert.deepEqual(decks.map((d) => d.key), ['eclipsefactor', 'mom sky', 'nrwghosterdriver', 'unrelated', 'alanzq']);
  // rows without a legend take their deck's
  assert.deepEqual(ranked.map((p) => p.legendName), [
    'Master Yi, Wuju Bladesman', 'Draven, Glorious Executioner', 'Viktor, Herald of the Arcane', null, 'Lux, Lady of Luminosity',
  ]);
});

test('linkDecksByRank: a row that already has its own deck is not taken by another', () => {
  const ranked = [{ key: 'samdsherman', name: 'ASC samdsherman', rank: 1, legendName: 'Teemo, Swift Scout' }];
  const decks = [
    { key: 'samdsherman', player: 'SAMDSHERMAN', legend: 'Teemo, Swift Scout', overallRank: 1 },
    { key: 'amdsherman', player: 'AMDSHERMAN', legend: 'Teemo, Swift Scout', overallRank: 1 },
  ];
  linkDecksByRank(decks, ranked);
  assert.deepEqual(decks.map((d) => d.key), ['samdsherman', 'amdsherman']);
});

test('a Best Ofs article tags its picks among the event page decks; without event decks, its decks are the event', () => {
  const withId = (p, playerId) => ({ ...p, playerId, matches: [] });
  const reg = { entries: [
    { articleSlug: 'best-ofs-for-the-e-championship', slug: 'eee-rc', name: 'E Regional Championship', kind: 'RC', city: 'E', location: 'E', date: '2026-09-01' },
    { articleSlug: 'best-ofs-for-the-f-championship', slug: 'fff-rc', name: 'F Regional Championship', kind: 'RC', city: 'F', location: 'F', date: '2026-10-01' },
  ] };
  const arts = {
    'best-ofs-for-the-e-championship': article('best-ofs-for-the-e-championship', [
      mk('Newbie', 'Vex, Gloomist', 'Vex, Apathetic', 30),
      mk('Ghost', 'Irelia, Blade Dancer', 'Irelia, Fervent', 99), // not on the event page: added
    ]),
    'best-ofs-for-the-f-championship': article('best-ofs-for-the-f-championship', [mk('Solo', 'Vex, Gloomist', 'Vex, Apathetic', 40)]),
  };
  const standings = { 'eee-rc': { eventId: '11', status: 'COMPLETED', day1Rounds: 6, swissRounds: 12, topCut: 8, players: [
    withId(standing('Q', 1, 'unl-193', true, 1), 'pq'),
    withId(standing('Newbie', 30, 'unl-193', false), 'pn'),
  ] } };
  const text = 'Legend:\n1 Vex, Gloomist\n\nChampion:\n1 Vex, Apathetic\n\nMainDeck:\n3 X';
  const eventDecks = { 'eee-rc': { eventId: '11', decks: { pq: { player: 'Q', text }, pn: { player: 'Newbie', text } } } };
  const { site, details } = buildSite({ ...input, registry: reg, articles: arts, standings, eventDecks, legendCodes });

  const e = details.find((x) => x.event.slug === 'eee-rc');
  assert.deepEqual(e.decks.map((d) => [d.player, Boolean(d.bestOf), Boolean(d.fromEventPage)]), [
    ['Q', false, true], ['Newbie', true, true], ['Ghost', true, false],
  ]);
  const f = details.find((x) => x.event.slug === 'fff-rc');
  assert.deepEqual(f.decks.map((d) => [d.player, d.bestOf]), [['Solo', true]]);
  // no event of its own
  assert.deepEqual(site.events.map((x) => x.slug).sort(), ['eee-rc', 'fff-rc']);
});
