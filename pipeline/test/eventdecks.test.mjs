import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deckUrl, deckTextFrom, parseDeckText, parseCardLine, DECK_QUERY_ID } from '../lib/eventdecks.mjs';

const TEXT = 'Legend:\n1 Kennen, Heart of the Tempest\n\nChampion:\n1 Kennen, Keeper of Balance\n\n' +
  'MainDeck:\n3 Baron Nashor\n1 Vex, Apathetic\n\nBattlefields:\n1 Minefield\n1 Zaun Warrens\n\n' +
  "Runes:\n12 Chaos Rune\n\nSideboard:\n3 An Offer You Can't Refuse";

test('deckUrl asks for the persisted deck query by id', () => {
  const u = new URL(deckUrl('117', 'p-1'));
  assert.equal(u.origin + u.pathname, 'https://events.playriftbound.com/api/gql');
  assert.equal(u.searchParams.get('operationName'), 'GetRbOpponentDeck');
  assert.deepEqual(JSON.parse(u.searchParams.get('variables')), { eventId: '117', playerId: 'p-1' });
  assert.equal(JSON.parse(u.searchParams.get('extensions')).persistedQuery.sha256Hash, DECK_QUERY_ID);
});

test('parseDeckText reads every section, including the API\'s MainDeck and Runes names', () => {
  assert.deepEqual(parseDeckText(TEXT), {
    legend: 'Kennen, Heart of the Tempest',
    champion: 'Kennen, Keeper of Balance',
    main: [{ n: 3, name: 'Baron Nashor' }, { n: 1, name: 'Vex, Apathetic' }],
    battlefields: [{ n: 1, name: 'Minefield' }, { n: 1, name: 'Zaun Warrens' }],
    runePool: [{ n: 12, name: 'Chaos Rune' }],
    sideboard: [{ n: 3, name: "An Offer You Can't Refuse" }],
  });
});

test('deckTextFrom: the text, null for no deck, an error for API errors', () => {
  const ok = { data: { competePlayerById: { tournamentConfig: { deck: { deckText: TEXT } } } } };
  assert.equal(deckTextFrom(ok), TEXT);
  assert.equal(deckTextFrom({ data: { competePlayerById: { tournamentConfig: { deck: null } } } }), null);
  assert.equal(deckTextFrom({ data: { competePlayerById: null } }), null);
  assert.throws(() => deckTextFrom({ errors: [{ message: 'PersistedQueryNotFound' }] }), /PersistedQueryNotFound/);
  assert.throws(() => deckTextFrom({}), /unexpected/);
});

test('parseCardLine reads the ways players write a count', () => {
  for (const [line, n, name] of [
    ['3 Defy', 3, 'Defy'], ['3x Defy', 3, 'Defy'], ['3X  Defy', 3, 'Defy'], ['Defy x3', 3, 'Defy'],
    ['Defy (3)', 3, 'Defy'], ['Defy — 3', 3, 'Defy'], ['Defy: 3', 3, 'Defy'], ['Defy', 1, 'Defy'],
    ['1 Diana, Scorn of the Moon [UNL-234]', 1, 'Diana, Scorn of the Moon'],
    ['Nasus - Curator of the Sands', 1, 'Nasus, Curator of the Sands'],
    ['3 Thousand-Tailed Watcher', 3, 'Thousand-Tailed Watcher'],
    ['12 Chaos Rune', 12, 'Chaos Rune'], ['3 Hunter’s Circle', 3, "Hunter's Circle"],
  ]) assert.deepEqual(parseCardLine(line), { n, name }, line);
});

test('parseDeckText copes with renamed, colon-less and card-type headers', () => {
  const text = 'Legend :\nNasus, Curator of the Sands x1\n\nChampion Unit : \nNasus, Ascended x1\n\nUnit : ( 16 )\nScuttle Crab x3\n\n' +
    'Spell : ( 23 )\nRetreat x3\n\nBattlefield:\nZaun Warrens\n\nRune Deck\n6 Order Rune\n6 Body Rune\n\nSideboard\n2x Defy';
  assert.deepEqual(parseDeckText(text), {
    legend: 'Nasus, Curator of the Sands', champion: 'Nasus, Ascended',
    main: [{ n: 3, name: 'Scuttle Crab' }, { n: 3, name: 'Retreat' }],
    battlefields: [{ n: 1, name: 'Zaun Warrens' }],
    runePool: [{ n: 6, name: 'Order Rune' }, { n: 6, name: 'Body Rune' }],
    sideboard: [{ n: 2, name: 'Defy' }],
  });
  assert.equal(parseDeckText('Legend: Vex, Gloomist\nChosen Champion:\n1 Vex, Apathetic').legend, 'Vex, Gloomist');
});

test('parseDeckText: headers with counts, unlabelled blocks after Runes, short rune names', () => {
  const a = parseDeckText('1 Legend\n1 Vex, Gloomist\n\n1 Chosen Champion\n1 Vex, Apathetic\n\n40 Main Deck\n3 Defy\n\nUnits — 18\n2x Poro\n\nSpells: 24x\n3x Stupefy\n\nSideboard (10)\n2 Gust');
  assert.equal(a.legend, 'Vex, Gloomist');
  assert.equal(a.champion, 'Vex, Apathetic');
  assert.deepEqual(a.main.map((c) => c.name), ['Defy', 'Poro', 'Stupefy']);
  assert.deepEqual(a.sideboard, [{ n: 2, name: 'Gust' }]);

  const b = parseDeckText('Legend:\n1 Diana, Scorn of the Moon\n\nBattlefields:\n1 A\n1 B\n1 C\n\nRunes:\n7 Chaos Rune\n5x Mind\n\n2 Moonfall\n3 Retreat\n\n2 Gust');
  assert.deepEqual(b.runePool, [{ n: 7, name: 'Chaos Rune' }, { n: 5, name: 'Mind Rune' }]);
  assert.deepEqual(b.main.map((c) => c.name), ['Moonfall', 'Retreat', 'Gust']);

  const c = parseDeckText('Battlefields:\n1 A\n1 B\n1 C\n1 D\n\nRunes\n6 Calm Runes\n6 order');
  assert.equal(c.battlefields.length, 3);
  assert.deepEqual(c.main, [{ n: 1, name: 'D' }]);
  assert.deepEqual(c.runePool, [{ n: 6, name: 'Calm Rune' }, { n: 6, name: 'Order Rune' }]);
});

test('parseDeckText: the main deck right after the champion, without a header', () => {
  const d = parseDeckText('Legend:\n1 Master Yi, Wuju Bladesman\n\nChosen Champion:\n1 Master Yi, Tempered\n\n3 Lonely Poro\n3 Defy\n\nBattlefields:\n1 A\n\nSideboard:\n2 Gust');
  assert.equal(d.champion, 'Master Yi, Tempered');
  assert.deepEqual(d.main.map((c) => c.name), ['Lonely Poro', 'Defy']);
  assert.deepEqual(d.sideboard, [{ n: 2, name: 'Gust' }]);
});
