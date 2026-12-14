import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStandings, decodeFlight } from '../lib/standings.mjs';

import { tournament, html, page } from './fixtures/event-page.mjs';

test('decodeFlight joins streamed chunks and parses JSON rows', () => {
  const rows = decodeFlight(html);
  assert.ok(rows.has('62'));
  assert.equal(rows.get('a')[0].standings.length, 5);
});

test('parseStandings: final rank from the bracket, record from the last Swiss round', () => {
  const s = parseStandings(html);
  assert.equal(s.status, 'COMPLETED');
  assert.equal(s.day1Rounds, 1);
  assert.equal(s.swissRounds, 2);
  assert.equal(s.topCut, 2);
  assert.deepEqual(s.players.map((p) => [p.rank, p.name, p.legend, `${p.wins}-${p.losses}-${p.draws}`, p.points, p.day2, p.finish]), [
    [1, 'Bob', 'sfd-195', '2-0-0', 6, true, 1],
    [2, 'Alice', 'unl-193', '2-0-0', 6, true, 2],
    [3, 'Dan', null, '1-1-0', 3, true, null],
    [4, 'Cara', 'ogn-247', '0-2-0', 0, true, null],
    [5, 'Eve', 'unl-193', '0-1-0', 0, false, null],
  ]);
});

test('parseStandings returns null for a page without a tournament or before round 1 ends', () => {
  assert.equal(parseStandings('<html>nothing</html>'), null);
  const unstarted = structuredClone(tournament);
  unstarted.status = 'REGISTRATION';
  for (const st of unstarted.stages) for (const sec of st.sections) for (const r of sec.rounds) r.endOfRoundStandings = [];
  assert.equal(parseStandings(page([['62', ['$', 'div', null, { tournament: unstarted }]]])), null);
});

test('an unfinished bracket gives no finishes yet', () => {
  const live = structuredClone(tournament);
  live.status = 'IN_PROGRESS';
  live.stages[1].sections[0].rounds[0].matches[0].status = 'IN_PROGRESS';
  live.stages[1].sections[0].rounds[0].endOfRoundStandings = [];
  const s = parseStandings(page([['62', ['$', 'div', null, { tournament: live }]]]));
  assert.equal(s.status, 'IN_PROGRESS');
  assert.deepEqual(s.players.map((p) => [p.name, p.rank, p.finish]), [['Alice', 1, null], ['Bob', 2, null], ['Dan', 3, null], ['Cara', 4, null], ['Eve', 5, null]]);
});

test('parseStandings reads the top cut bracket in bracket order, with games won and seeds', () => {
  assert.deepEqual(parseStandings(html).bracket, [[{
    status: 'COMPLETED',
    sides: [
      { name: 'Alice', seed: 1, wins: 1, winner: false },
      { name: 'Bob', seed: 2, wins: 2, winner: true },
    ],
  }]]);
});

test('parseStandings lists every match a player played, with byes and game scores', () => {
  const s = parseStandings(html);
  const of = (name) => s.players.find((p) => p.name === name);
  assert.deepEqual(of('Bob').matches, [
    { stage: 'swiss', round: 1, opponent: 'Cara', result: 'W', games: '' },
    { stage: 'swiss', round: 2, opponent: 'Cara', result: 'W', games: '' },
    { stage: 'top', round: 1, opponent: 'Alice', result: 'W', games: '2-1' },
  ]);
  assert.deepEqual(of('Dan').matches[0], { stage: 'swiss', round: 1, opponent: null, result: 'W', games: '', bye: true });
  assert.equal(of('Alice').matches.at(-1).games, '1-2');
  assert.equal(of('Alice').playerId, 'p1');
});
