import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPriceIndex, buildCodePriceIndex, buildExtraVersions, splitProductName, fetchPriceIndex, groupsUrl, productsUrl, pricesUrl, parseEcbUsdRate } from '../lib/prices.mjs';
import { deckPrice } from '../lib/site.mjs';

const card = (productId, name, number = '001/221') => ({
  productId, name, url: `https://www.tcgplayer.com/product/${productId}`, extendedData: [{ name: 'Number', value: number }],
});

test('buildPriceIndex keeps the cheapest printing of each card and skips sealed product', () => {
  const index = buildPriceIndex([
    {
      products: [card(1, 'Not So Fast'), card(2, 'Ahri, Nine-Tailed Fox'), card(3, 'Ahri, Nine-Tailed Fox (Signature)'), { productId: 4, name: 'Booster Box', url: 'x', extendedData: [] }],
      prices: [
        { productId: 1, marketPrice: 4.0, subTypeName: 'Foil' },
        { productId: 1, marketPrice: 1.39, subTypeName: 'Normal' },
        { productId: 2, marketPrice: null, lowPrice: 9.5, subTypeName: 'Normal' },
        { productId: 3, marketPrice: 120, subTypeName: 'Foil' },
        { productId: 4, marketPrice: 99, subTypeName: 'Normal' },
      ],
    },
    { products: [card(5, 'Not So Fast')], prices: [{ productId: 5, marketPrice: 2.5, subTypeName: 'Normal' }] },
  ]);
  assert.deepEqual(index, {
    'ahri, nine-tailed fox': { usd: 9.5, url: 'https://www.tcgplayer.com/product/2' },
    'not so fast': { usd: 1.39, url: 'https://www.tcgplayer.com/product/1' },
  });
});

test('fetchPriceIndex reads every set', async () => {
  const pages = {
    [groupsUrl()]: { results: [{ groupId: 7 }] },
    [productsUrl(7)]: { results: [card(1, 'Gust')] },
    [pricesUrl(7)]: { results: [{ productId: 1, marketPrice: 0.25 }] },
  };
  const index = await fetchPriceIndex(async (url) => JSON.stringify(pages[url]));
  assert.deepEqual(index, { gust: { usd: 0.25, url: 'https://www.tcgplayer.com/product/1' } });
});

test('deckPrice adds up legend, champion, main, battlefields and runes; sideboard apart; unknown cards counted', () => {
  const index = { 'vex, gloomist': { usd: 10 }, 'vex, apathetic': { usd: 5 }, 'not so fast': { usd: 1.5 }, 'sunken temple': { usd: 0.5 }, 'chaos rune': { usd: 0.1 }, gust: { usd: 0.25 } };
  const price = deckPrice({
    legend: 'Vex, Gloomist', champion: 'Vex, Apathetic',
    main: [{ n: 3, name: 'Not So Fast!' }, { n: 2, name: 'Made Up Card Name' }],
    battlefields: [{ n: 1, name: 'Sunken Temple' }],
    runePool: [{ n: 12, name: 'Chaos Rune' }],
    sideboard: [{ n: 4, name: 'Gust' }, { n: 1, name: 'Another Fake' }],
  }, index);
  assert.deepEqual(price, { usd: 21.2, sideboardUsd: 1, missing: 2, missingSideboard: 1 });
});

test('parseEcbUsdRate reads the USD rate and its date; nonsense gives null', () => {
  assert.deepEqual(parseEcbUsdRate("<Cube time='2026-12-15'>\n<Cube currency='USD' rate='1.0733'/>"), { date: '2026-12-15', usdPerEur: 1.0733 });
  assert.equal(parseEcbUsdRate("<Cube time='2026-12-15'><Cube currency='USD' rate='107.33'/>"), null);
  assert.equal(parseEcbUsdRate(''), null);
});

test('buildCodePriceIndex: each printing by its collector code', () => {
  const index = buildCodePriceIndex([{
    abbr: 'SFD',
    products: [card(1, 'Sett, Brawler (Overnumbered)', '232/221'), card(2, 'Sett, Brawler (Signature)', '232*/221'), card(3, 'Mind Rune', '')],
    prices: [{ productId: 1, marketPrice: 3 }, { productId: 2, marketPrice: 9.5, subTypeName: 'Foil' }, { productId: 2, marketPrice: 120 }, { productId: 3, marketPrice: 1 }],
  }, { abbr: 'OGN', products: [card(4, 'Sett, Brawler (Alternate Art)', '164a/298')], prices: [{ productId: 4, marketPrice: 3.03 }] }]);
  assert.deepEqual(index, {
    'OGN-164A/298': { usd: 3.03, url: 'https://www.tcgplayer.com/product/4' },
    'SFD-232*/221': { usd: 9.5, url: 'https://www.tcgplayer.com/product/2' },
    'SFD-232/221': { usd: 3, url: 'https://www.tcgplayer.com/product/1' },
  });
});

test('buildExtraVersions: the printings Riot lacks, oldest set first; basic runes only with their alternate arts; no tokens', () => {
  const prod = (id, name, number, rarity) => ({ ...card(id, name, number), imageUrl: `https://tcgplayer-cdn.tcgplayer.com/product/${id}_200w.jpg`, extendedData: [{ name: 'Number', value: number }, { name: 'Rarity', value: rarity }] });
  const v = buildExtraVersions([
    { abbr: 'GRFT', name: 'Gift of the Rift Bundle', published: '2026-12-04', products: [prod(9, 'Fury Rune (R01c)', 'R01c', 'Showcase')], prices: [{ productId: 9, marketPrice: 0.75 }] },
    { abbr: 'OGN', name: 'Origins', published: '2025-10-31', products: [
      prod(1, 'Fury Rune', '007/298', 'Common'), prod(2, 'Fury Rune (B)', '007b/298', 'Promo'), prod(3, 'Sett, Brawler', '164/298', 'Epic'),
    ], prices: [{ productId: 2, marketPrice: 2.9 }] },
    { abbr: 'OPP', name: 'Organized Play Promos', published: '2025-10-31', products: [
      prod(4, "Kai'Sa, Daughter of the Void (Metal) (Best Of)", '001', 'Promo'), prod(5, 'Bomb // Gold', 'T01', 'Token'),
      { ...prod(7, 'Gem Jammer', '007/221', 'Promo'), imageCount: 0 },
    ], prices: [{ productId: 4, marketPrice: 900 }] },
    { abbr: 'RAD', name: 'Radiance', published: '2026-10-23', products: [prod(6, 'Fury Rune', 'R01', 'Common')], prices: [] },
  ], new Set(['OGN-164/298']));
  assert.deepEqual(Object.keys(v), ['fury rune', 'gem jammer', 'kaisa, daughter of the void']);
  assert.equal(v['gem jammer'][0].image, null, 'no picture on TCGplayer: kept, without one');
  assert.deepEqual(v['fury rune'].map((x) => [x.abbr, x.number, x.rarity, x.usd, x.variant]), [['OGN', '007b/298', 'Promo', 2.9, null], ['GRFT', 'R01c', 'Showcase', 0.75, null]]);
  assert.equal(v['fury rune'][0].image, 'https://tcgplayer-cdn.tcgplayer.com/product/2_in_1000x1000.jpg');
  assert.deepEqual(v['kaisa, daughter of the void'].map((x) => [x.set, x.variant, x.usd]), [['Organized Play Promos', 'Metal · Best Of', 900]]);
  assert.deepEqual(splitProductName('Sett, Brawler (Alternate Art)'), { base: 'Sett, Brawler', tags: ['Alternate Art'] });
});
