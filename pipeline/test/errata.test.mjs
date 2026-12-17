import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findErrataArticles, parseErrataArticle, errataByName, errataFor } from '../lib/errata.mjs';
import { parseGallery, buildCardDetails, htmlToText } from '../lib/cards.mjs';
import { cardsForSite } from '../lib/cardinfo.mjs';

const BASE = 'https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/';
const page = (title, publishDate, body) =>
  `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { page: { blades: [
    { type: 'articleMasthead', title, publishDate },
    { richText: { type: 'html', body } },
  ] } } } })}</script>`;

// the Spiritforged article's layout: <h1> names, <h5> markers
const spiritforged = page('Riftbound Spiritforged Errata', '2026-01-14T02:00:00.000Z', [
  '<p><a href="x.pdf">[Download Card Errata]</a></p><p>Hey Riftbounders!</p>',
  '<h1><strong><em>Origins Cards</em></strong></h1>',
  '<h1><strong>Icathian Rain</strong></h1><h5><strong>[NEW TEXT]&nbsp;</strong></h5>',
  '<p>Deal 2 to a unit.</p><p>Deal 2 to a unit.</p>',
  '<h4><strong>▲</strong></h4><h5><strong>[OLD TEXT]</strong></h5>',
  '<p>Do this 6 times:</p><p>Deal 2 to a unit. (You can choose different units.)</p><hr>',
  '<h1></h1><h1><strong>Arise!</strong></h1><h5>[NEW TEXT]</h5><p>Ready up to two of them.</p><h4>▲</h4><h5>[OLD TEXT]</h5><p>Ready two of them.</p>',
].join('\n'));
// the Unleashed article's layout: <h2> names, markers in <p>
const unleashed = page('Unleashed Errata Updates', '2026-04-03T01:00:00.000Z', [
  '<h1>Unleashed Cards</h1><h2>Leblanc, Deceiver</h2>',
  '<p><strong>[NEW TEXT]&nbsp;</strong></p><p>Then do this: It becomes a copy &amp; more.</p><p>▲</p>',
  '<p><strong>[OLD TEXT]</strong></p><p>It becomes a copy.</p><hr>',
].join(''));
const origins = page('Riftbound: Origins Card Errata', '2025-10-28T01:00:00.000Z',
  '<h2>Icathian Rain</h2><h5>[NEW TEXT]</h5><p>An older wording.</p><h4>▲</h4><h5>[OLD TEXT]</h5><p>Do this 6 times:</p>');

test('findErrataArticles: errata articles from the Rules and Releases page, once each', () => {
  const html = '<a href="/en-us/news/rules-and-releases/unleashed-errata-updates">x</a>'
    + '<a href="/en-us/news/rules-and-releases/riftbound-origins-faq">x</a>'
    + '"url":"/en-us/news/rules-and-releases/unleashed-errata-updates"';
  assert.deepEqual(findErrataArticles(html), ['https://playriftbound.com/en-us/news/rules-and-releases/unleashed-errata-updates/']);
});

test('parseErrataArticle: new and printed text per card; section titles are skipped', () => {
  const a = parseErrataArticle(spiritforged, 'u');
  assert.equal(a.title, 'Riftbound Spiritforged Errata');
  assert.equal(a.published, '2026-01-14');
  assert.deepEqual(a.cards, [
    { name: 'Icathian Rain', text: 'Deal 2 to a unit.\nDeal 2 to a unit.', oldText: 'Do this 6 times:\nDeal 2 to a unit. (You can choose different units.)' },
    { name: 'Arise!', text: 'Ready up to two of them.', oldText: 'Ready two of them.' },
  ]);
  assert.deepEqual(parseErrataArticle(unleashed, 'u').cards, [
    { name: 'Leblanc, Deceiver', text: 'Then do this: It becomes a copy & more.', oldText: 'It becomes a copy.' },
  ]);
  assert.equal(parseErrataArticle('<html></html>', 'u'), null);
});

test('errataByName: the newest article wins; legends match on "champion, title"', () => {
  const by = errataByName([spiritforged, origins, unleashed].map((h, i) => parseErrataArticle(h, `u${i}`)));
  assert.equal(errataFor(by, { name: 'Icathian Rain', subtitle: "Kai'Sa", type: 'spell' }).text, 'Deal 2 to a unit.\nDeal 2 to a unit.');
  assert.equal(errataFor(by, { name: 'Icathian Rain', type: 'spell' }).source.title, 'Riftbound Spiritforged Errata');
  assert.equal(errataFor(by, { name: 'Deceiver', type: 'legend', tags: ['LeBlanc'] }).oldText, 'It becomes a copy.');
  assert.equal(errataFor(by, { name: 'Moonfall', type: 'spell' }), null);
});

test('htmlToText: paragraphs and line breaks become lines, entities are decoded', () => {
  assert.equal(htmlToText('<p>[Action] (Play now.)<br />Deal 3 &gt; 2 &amp; more.</p><p>Draw 1.</p>'), '[Action] (Play now.)\nDeal 3 > 2 & more.\nDraw 1.');
  assert.equal(htmlToText(undefined), '');
});

test('card details: gallery fields per printing, a shared domain table, errata and price for the site', () => {
  const ref = (id, label, file) => ({ id, label, icon: { url: `${BASE}${file}?accountingTag=RB` } });
  const item = {
    id: 'ogn-248-298', name: 'Icathian Rain', subtitle: "Kai'Sa", publicCode: 'OGN-248/298', orientation: 'portrait',
    cardType: { type: [{ id: 'spell', label: 'Spell', icon: { url: `${BASE}spell-64x64.png` } }], superType: [{ id: 'signature', label: 'Signature' }] },
    rarity: { value: ref('epic', 'Epic', 'epic.png') },
    domain: { values: [ref('fury', 'Fury', 'fury.png'), ref('mind', 'Mind', 'mind.png')] },
    set: { value: { id: 'OGN', label: 'Origins' } },
    energy: { value: { id: 7, label: '7' } }, power: { value: { id: 3, label: '3' } },
    illustrator: { values: [{ id: 'k', label: 'Kudos Productions' }] },
    text: { richText: { body: '<p>Do this 6 times: Deal 2 to a unit.</p>' } },
    tags: { tags: ["Kai'Sa"] },
    cardImage: { url: `${BASE}rain-744x1039.png?accountingTag=RB` },
  };
  const html = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ cards: { items: [item] } })}</script>`;
  const details = buildCardDetails(parseGallery(html));
  assert.deepEqual(details.refs, { epic: { label: 'Epic', icon: 'epic.png' }, fury: { label: 'Fury', icon: 'fury.png' }, mind: { label: 'Mind', icon: 'mind.png' } });
  assert.deepEqual(details.cards['rain-744x1039.png'], {
    name: 'Icathian Rain', subtitle: "Kai'Sa", type: 'spell', code: 'OGN-248/298', tags: ["Kai'Sa"],
    typeLabel: 'Spell', typeIcon: 'spell-64x64.png', superType: 'Signature', set: 'Origins', energy: 7, power: 3,
    text: 'Do this 6 times: Deal 2 to a unit.', artist: 'Kudos Productions', rarity: 'epic', domains: ['fury', 'mind'],
  });

  const site = cardsForSite(details, [parseErrataArticle(spiritforged, 'https://x/errata/')],
    { updated: '2026-12-13', cards: { 'icathian rain': { usd: 4.24, url: 'https://tcg/rain' } } });
  const rain = site.cards['rain-744x1039.png'];
  assert.equal(rain.errata.text, 'Deal 2 to a unit.\nDeal 2 to a unit.');
  assert.deepEqual(rain.errata.source, { title: 'Riftbound Spiritforged Errata', url: 'https://x/errata/', published: '2026-01-14' });
  assert.deepEqual(rain.price, { usd: 4.24, url: 'https://tcg/rain', cheapest: true }, 'no price for this printing: the cheapest one');
  assert.equal(site.pricesUpdated, '2026-12-13');
  const own = cardsForSite(details, [], { cards: { 'icathian rain': { usd: 4.24, url: 'u1' } }, codes: { 'OGN-248/298': { usd: 5.1, url: 'u2' } } });
  assert.deepEqual(own.cards['rain-744x1039.png'].price, { usd: 5.1, url: 'u2' }, "the printing's own price");
  assert.equal(own.cards['rain-744x1039.png'].versions, undefined, 'one printing: no versions list');
});

test('versions: every printing of a card, standard first, then alt art, overnumbered, signature, promos', () => {
  const c = (code) => ({ name: 'Sett', subtitle: 'Brawler', type: 'unit', code });
  const details = { refs: {}, cards: {
    sig: c('SFD-232*/221'), over: c('SFD-232/221'), promo: c('VEN-SP4/006'), alt: c('OGN-164a/298'), std: c('OGN-164/298'),
    other: { name: 'Sett', subtitle: 'Kingpin', type: 'unit', code: 'OGN-240/298' },
  } };
  const site = cardsForSite(details, [], null);
  for (const k of ['sig', 'over', 'promo', 'alt', 'std']) assert.deepEqual(site.cards[k].versions, ['std', 'alt', 'over', 'sig', 'promo']);
  assert.equal(site.cards.other.versions, undefined);
});

test('rune versions: the Origins rune, then every alternate art from the gallery and TCGplayer; reprints are not versions', () => {
  const r = (code, rarity) => ({ name: 'Fury Rune', type: 'rune', code, rarity, text: 'Add 1 Fury.', domains: ['fury'] });
  const details = { refs: { common: { label: 'Common', icon: 'c.png' }, showcase: { label: 'Showcase', icon: 's.png' } }, cards: {
    ogn: r('OGN-007/298', 'common'), ogna: r('OGN-007a/298', 'showcase'), rad: r('RAD-R01', 'common'), rada: r('RAD-R01a', 'showcase'),
  } };
  const v = (id, abbr, number, published, rarity, usd, variant = null) => ({ id, number, abbr, set: abbr, published, rarity, variant, image: `https://img/${id}.jpg`, usd, url: `https://tcg/${id}` });
  const prices = { setDates: { OGN: '2025-10-31', RAD: '2026-10-23', GRFT: '2026-12-04' }, extraVersions: { 'fury rune': [
    v(1, 'OGN', '007a/298', '2025-10-31', 'Showcase', 1.37), v(2, 'OGN', '007b/298', '2025-10-31', 'Promo', 2.9),
    v(3, 'RAD', 'R01a', '2026-10-23', 'Showcase', 2.23), v(4, 'GRFT', 'R01c', '2026-12-04', 'Showcase', 0.75),
  ] } };
  const site = cardsForSite(details, [], prices);
  const want = ['ogn', 'ogna', 'tcg-2', 'rada', 'tcg-4'];
  for (const k of ['ogn', 'ogna', 'rad', 'rada', 'tcg-2', 'tcg-4']) assert.deepEqual(site.cards[k].versions, want, k);
  assert.deepEqual(site.cards['tcg-2'], {
    name: 'Fury Rune', type: 'rune', text: 'Add 1 Fury.', domains: ['fury'], code: '007b/298', set: 'OGN', image: 'https://img/2.jpg',
    rarity: 'tcg-promo', price: { usd: 2.9, url: 'https://tcg/2' }, versions: want,
  });
  assert.deepEqual(site.refs['tcg-promo'], { label: 'Promo', icon: null });
  assert.equal(site.cards['tcg-4'].rarity, 'showcase', 'a known rarity uses its icon');
});

test('other cards: the gallery printings, then the promos it lacks; a name shared by several cards matches none', () => {
  const sett = (code) => ({ name: 'Sett', subtitle: 'Brawler', type: 'unit', code, text: 'Hit.' });
  const details = { refs: {}, cards: { std: sett('OGN-164/298'), alt: sett('OGN-164a/298'), boss: { name: 'Sett', subtitle: 'The Boss', type: 'unit', code: 'OGN-269/298' } } };
  const v = (id, abbr, number, published, variant) => ({ id, number, abbr, set: abbr, published, rarity: 'Promo', variant, image: `https://img/${id}.jpg`, usd: 5, url: 'u' });
  const site = cardsForSite(details, [], { extraVersions: {
    'sett, brawler': [v(2, 'PR', '164/298', '2025-10-31', 'Launch Exclusive'), v(1, 'OPP', '164a/298', '2025-10-31', null), v(3, 'OGN', '164a/298', '2025-10-31', null)],
    sett: [v(4, 'OPP', '269/298', '2025-10-31', null)],
  } });
  assert.equal(site.cards['tcg-2'].image, 'https://img/2.jpg');
  assert.deepEqual(site.cards.std.versions, ['std', 'alt', 'tcg-2', 'tcg-1'], 'OGN-164a is the gallery printing already');
  assert.equal(site.cards['tcg-2'].variant, 'Launch Exclusive');
  assert.equal(site.cards['tcg-2'].text, 'Hit.', "the card's own details");
  assert.equal(site.cards.boss.versions, undefined, 'the bare name "Sett" is ambiguous');
});

test('a version without any picture is still listed, marked so', () => {
  const details = { refs: {}, cards: { std: { name: 'Gem Jammer', type: 'unit', code: 'SFD-007/221' } } };
  const site = cardsForSite(details, [], { extraVersions: { 'gem jammer': [
    { id: 5, number: '007/221', abbr: 'OPP', set: 'OPP', published: '2025-10-31', rarity: 'Promo', variant: null, image: null, usd: 3, url: 'u' },
  ] } });
  assert.deepEqual(site.cards.std.versions, ['std', 'tcg-5']);
  assert.equal(site.cards['tcg-5'].noImage, true);
  assert.equal(site.cards['tcg-5'].image, undefined);
});
