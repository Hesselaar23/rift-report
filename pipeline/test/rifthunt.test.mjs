import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riftHuntPictures, pictureFor, printKey } from '../lib/rifthunt.mjs';
import { cardsForSite } from '../lib/cardinfo.mjs';

const bulk = {
  fetched: '2026-12-17T00:00:00Z',
  cards: [
    { name: 'Chaos Rune', riftboundId: 'ven-r05b', tcgId: '709747', imgUrl: 'https://rifthunt.com/img/cards/ven-r05b-p.webp', artist: 'Pixelverse' },
    { name: 'Akali, Rogue Assassin (Metal)', riftboundId: 'opp-139-166', tcgId: '722790', imgUrl: 'https://rifthunt.com/img/cards/ven-139-mb-p.webp' },
    { name: 'Akali, Rogue Assassin', riftboundId: 'opp-139-166', tcgId: '700001', imgUrl: 'https://rifthunt.com/img/cards/ven-139-p.webp' },
    { name: 'Lee Sin, Blind Monk (Metal)', riftboundId: 'opp-257-298', tcgId: '669256', imgUrl: 'https://tcgplayer-cdn.tcgplayer.com/product/669256_in_1000x1000.jpg' },
  ],
};

test('riftHuntPictures: by TCGplayer product and by printing (metal apart); TCGplayer-hosted pictures left out', () => {
  const p = riftHuntPictures(bulk);
  assert.deepEqual(Object.keys(p.byTcg), ['700001', '709747', '722790']);
  assert.deepEqual(p.byTcg['709747'], { image: 'https://rifthunt.com/img/cards/ven-r05b-p.webp', artist: 'Pixelverse' });
  assert.equal(p.byPrint[printKey('OPP', '139/166', true)].image, 'https://rifthunt.com/img/cards/ven-139-mb-p.webp');
  assert.equal(p.byPrint[printKey('OPP', '139/166', false)].image, 'https://rifthunt.com/img/cards/ven-139-p.webp');
  assert.equal(p.fetched, '2026-12-17T00:00:00Z');
});

test('pictureFor: the product first, else the same printing ("Prize Wall" metal = the "Best Of" metal picture)', () => {
  const p = riftHuntPictures(bulk);
  assert.equal(pictureFor(p, { id: 709747, abbr: 'VEN', number: 'R05b', variant: null }).artist, 'Pixelverse');
  assert.equal(pictureFor(p, { id: 722791, abbr: 'OPP', number: '139/166', variant: 'Metal · Prize Wall' }).image, 'https://rifthunt.com/img/cards/ven-139-mb-p.webp');
  assert.equal(pictureFor(p, { id: 1, abbr: 'OPP', number: '999/166', variant: null }), null);
  assert.equal(pictureFor(null, { id: 709747 }), null);
});

test('cardsForSite: a version without a TCGplayer picture gets RiftHunt\'s, credited, with its artist; else none', () => {
  const details = { refs: {}, cards: { std: { name: 'Chaos Rune', type: 'rune', code: 'OGN-166/298', artist: 'Greg' } } };
  const v = (id, number, image) => ({ id, number, abbr: 'VEN', set: 'Vendetta', published: '2026-07-31', rarity: null, variant: null, image, usd: 15, url: 'u' });
  const prices = { extraVersions: { 'chaos rune': [v(709747, 'R05b', null), v(709311, 'R05a', 'https://tcg/709311.jpg'), v(5, 'R05z', null)] } };
  const site = cardsForSite(details, [], prices, riftHuntPictures(bulk));
  const c = site.cards['tcg-709747'];
  assert.equal(c.image, 'https://rifthunt.com/img/cards/ven-r05b-p.webp');
  assert.equal(c.imageSource, 'RiftHunt');
  assert.equal(c.artist, 'Pixelverse');
  assert.equal(site.cards['tcg-709311'].imageSource, undefined, "TCGplayer's own picture");
  assert.equal(site.cards['tcg-5'].noImage, true);
});

test('cardsForSite: with no picture anywhere, a twin\'s: same set and number, same metal-ness, sold another way', () => {
  const details = { refs: {}, cards: { std: { name: 'Lee Sin', subtitle: 'Blind Monk', type: 'unit', code: 'OGN-257/298' } } };
  const v = (id, variant, image) => ({ id, number: '257/298', abbr: 'OPP', set: 'OPP', published: '2025-10-31', rarity: 'Promo', variant, image, usd: 9, url: 'u' });
  const prices = { extraVersions: { 'lee sin, blind monk': [
    v(1, null, 'https://tcg/1.jpg'), v(2, 'Metal · Best Of', 'https://tcg/2.jpg'), v(3, 'Metal · Prize Wall', null),
  ] } };
  const site = cardsForSite(details, [], prices, null);
  assert.equal(site.cards['tcg-3'].image, 'https://tcg/2.jpg', 'the metal twin, not the plain promo');
  assert.equal(site.cards['tcg-3'].imageOf, 'Metal · Best Of');
  assert.equal(site.cards['tcg-3'].noImage, undefined);
});

test('cardsForSite: a metal card with no picture anywhere shows the standard card\'s (same art), said so', () => {
  const details = { refs: {}, cards: { riot195: { name: 'Green Father', type: 'legend', tags: ['Ivern'], code: 'UNL-195/219', artist: 'Envar Studio' } } };
  const prices = { extraVersions: { 'ivern, green father': [
    { id: 696690, number: '195/219', abbr: 'OPP', set: 'OPP', published: '2025-10-31', rarity: 'Promo', variant: 'Metal · Prize Wall', image: null, usd: 1800, url: 'u' },
    { id: 7, number: '999/219', abbr: 'OPP', set: 'OPP', published: '2025-10-31', rarity: 'Promo', variant: 'Metal · Prize Wall', image: null, usd: 1, url: 'u' },
  ] } };
  const site = cardsForSite(details, [], prices, null);
  assert.equal(site.cards['tcg-696690'].image, 'riot195');
  assert.equal(site.cards['tcg-696690'].imageOf, 'standard');
  assert.equal(site.cards['tcg-696690'].artist, 'Envar Studio', "the standard card's artist");
  assert.equal(site.cards['tcg-7'].noImage, true, 'no standard printing with that number');
});
