import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGallery, buildCardIndex, buildLegendCodes, lookupCard, canonicalLegend, splitGluedCards } from '../lib/cards.mjs';

const BASE = 'https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/';
const card = (name, subtitle, type, code, file, orientation = 'portrait', tag = undefined) => ({
  id: code.toLowerCase(), name, ...(subtitle ? { subtitle } : {}), publicCode: code, orientation,
  ...(tag ? { tags: { tags: [].concat(tag) } } : {}),
  cardType: { type: [{ id: type }] },
  cardImage: { url: `${BASE}${file}?accountingTag=RB`, dimensions: { width: 744, height: 1039 } },
});
const gallery = (items) =>
  `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { page: { blades: [{ cards: { items } }] } } } })}</script></html>`;

const ITEMS = [
  card('Vex', 'Cheerless', 'unit', 'SFD-146/221', 'vexbase-744x1039.png'),
  card('Vex', 'Cheerless', 'unit', 'SFD-146a/221', 'vexalt-744x1039.png'),
  card('Glorious Executioner', null, 'legend', 'SFD-242/221', 'draven-over-744x1039.png', 'portrait', 'Draven'),
  card('Glorious Executioner', null, 'legend', 'SFD-185/221', 'draven-base-744x1039.png', 'portrait', 'Draven'),
  card('Hunters’ Circle', null, 'battlefield', 'RAD-163/167', 'circle-1039x744.png', 'landscape'),
  card('Moonfall', null, 'spell', 'OGN-010/298', 'moonfall-744x1039.png'),
];

test('parseGallery reads every card with its image path', () => {
  const cards = parseGallery(gallery(ITEMS));
  assert.equal(cards.length, 6);
  const { info, ...first } = cards[0];
  assert.ok(info);
  assert.deepEqual(first, { name: 'Vex', subtitle: 'Cheerless', type: 'unit', orientation: 'portrait', code: 'SFD-146/221', img: 'vexbase-744x1039.png', tags: [] });
});

test('parseGallery returns [] when the page has no card list', () => {
  assert.deepEqual(parseGallery('<html>nothing</html>'), []);
});

test('the base printing wins over alt-art and overnumbered prints', () => {
  const idx = buildCardIndex(parseGallery(gallery(ITEMS)));
  assert.equal(lookupCard(idx, 'Vex, Cheerless').img, 'vexbase-744x1039.png');
  assert.equal(lookupCard(idx, 'Draven, Glorious Executioner', { legend: true }).img, 'draven-base-744x1039.png');
  assert.equal(lookupCard(idx, 'Vex, Cheerless').versions, 2, 'how many printings the card has');
  assert.equal(lookupCard(idx, 'Moonfall').versions, undefined, 'one printing: no count');
});

test('legends match on their title; units on name + subtitle', () => {
  const idx = buildCardIndex(parseGallery(gallery(ITEMS)));
  assert.ok(lookupCard(idx, 'Draven, Glorious Executioner', { legend: true }));
  assert.equal(lookupCard(idx, 'Vex, Cheerless', { legend: true }).img, 'vexbase-744x1039.png', 'falls back to the full name');
  assert.equal(lookupCard(idx, 'Moonfall').img, 'moonfall-744x1039.png');
});

test('matching ignores case, curly quotes and apostrophe position', () => {
  const idx = buildCardIndex(parseGallery(gallery(ITEMS)));
  const c = lookupCard(idx, "Hunter's Circle");
  assert.equal(c.img, 'circle-1039x744.png');
  assert.equal(c.land, true);
  assert.equal(lookupCard(idx, 'MOONFALL').img, 'moonfall-744x1039.png');
});

test('an unknown card gives null', () => {
  const idx = buildCardIndex(parseGallery(gallery(ITEMS)));
  assert.equal(lookupCard(idx, 'Not A Card'), null);
  assert.equal(lookupCard(idx, ''), null);
});

test('the index is deterministic: keys sorted, independent of input order', () => {
  const a = buildCardIndex(parseGallery(gallery(ITEMS)));
  const b = buildCardIndex(parseGallery(gallery([...ITEMS].reverse())));
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const keys = Object.keys(a);
  assert.deepEqual(keys, [...keys].sort());
});

test('signature spells (subtitle = champion) also match on their bare name', () => {
  const idx = buildCardIndex(parseGallery(gallery([...ITEMS, card('Stormbringer', 'Volibear', 'spell', 'OGN-250/298', 'storm-744x1039.png')])));
  assert.equal(lookupCard(idx, 'Stormbringer').img, 'storm-744x1039.png');
  assert.equal(lookupCard(idx, 'Vex'), null, 'a unit is never matched without its title');
});

test('a legend title with a stray leading "the" resolves to the official spelling', () => {
  const idx = buildCardIndex(parseGallery(gallery(ITEMS)));
  assert.equal(lookupCard(idx, 'Draven, the Glorious Executioner', { legend: true }).img, 'draven-base-744x1039.png');
  assert.equal(canonicalLegend(idx, 'Draven, the Glorious Executioner'), 'Draven, Glorious Executioner');
  assert.equal(canonicalLegend(idx, 'Draven, Glorious Executioner'), 'Draven, Glorious Executioner');
  assert.equal(canonicalLegend(idx, 'Zed, the Unknown'), 'Zed, the Unknown', 'unknown legends keep their spelling');
  assert.equal(canonicalLegend(undefined, 'Draven, the Glorious Executioner'), 'Draven, the Glorious Executioner');
  assert.equal(canonicalLegend(idx, ''), '');
});

test('buildLegendCodes maps event-page legend codes to "Champion, Title"', () => {
  const items = [
    ...ITEMS,
    card('Kennen', 'Swift', 'unit', 'VEN-010/166', 'kennen-744x1039.png'),
    card('Heart of the Tempest', null, 'legend', 'VEN-155/166', 'kennen-legend-744x1039.png', 'portrait', ['Yordle', 'Kennen']),
    card('Wuju Bladesman', 'Starter', 'legend', 'OGS-019/024', 'yi-744x1039.png', 'portrait', ['Master Yi']),
  ];
  assert.deepEqual(buildLegendCodes(parseGallery(gallery(items))), {
    'ogs-019': 'Master Yi, Wuju Bladesman',
    'sfd-185': 'Draven, Glorious Executioner',
    'sfd-242': 'Draven, Glorious Executioner',
    'ven-155': 'Kennen, Heart of the Tempest',
  });
});

test('lookupCard falls back to the closest card name for typos', () => {
  const idx = { 'not so fast': { img: 'nsf.png' }, stupefy: { img: 'stupefy.png' }, 'kaisa, survivor': { img: 'kaisa.png' }, 'legend:stupid': { img: 'l.png' }, 'legend:daughter of the void': { img: 'dotv.png' } };
  assert.equal(lookupCard(idx, "Kai'sa,  daughter of the void").img, 'dotv.png');
  assert.equal(lookupCard(idx, 'Kaisa daughter of the void').img, 'dotv.png');
  assert.equal(lookupCard(idx, 'Not So Fast!').img, 'nsf.png');
  assert.equal(lookupCard(idx, 'Stupify').img, 'stupefy.png');
  assert.equal(lookupCard(idx, "Kai'sa Survior").img, 'kaisa.png');
  assert.equal(lookupCard(idx, 'Kaisa, Survivor (Chosen Champion)').img, 'kaisa.png');
  assert.equal(lookupCard(idx, 'Something Else Entirely'), null);
  assert.equal(lookupCard(idx, 'x'), null);
});

test('splitGluedCards splits lines that lost a line break', () => {
  const idx = { 'wages of pain': {}, 'xin zhao, vigilant': {}, 'ruin runner': {}, 'sea monkey': {}, 'showstopper': {}, 'b2 bomber': {} };
  assert.deepEqual(splitGluedCards([{ n: 3, name: 'Wages of Pain3 Xin Zhao, Vigilant' }], idx),
    [{ n: 3, name: 'Wages of Pain' }, { n: 3, name: 'Xin Zhao, Vigilant' }]);
  assert.deepEqual(splitGluedCards([{ n: 2, name: 'Ruin Runner2 Se' }, { n: 1, name: 'a Monkey' }, { n: 3, name: 'Showstopper' }], idx),
    [{ n: 2, name: 'Ruin Runner' }, { n: 2, name: 'Sea Monkey' }, { n: 3, name: 'Showstopper' }]);
  assert.deepEqual(splitGluedCards([{ n: 1, name: 'B2 Bomber' }, { n: 1, name: 'Mystery9 Thing' }], idx),
    [{ n: 1, name: 'B2 Bomber' }, { n: 1, name: 'Mystery9 Thing' }]);
});
