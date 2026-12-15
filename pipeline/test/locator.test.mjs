import { test } from 'node:test';
import assert from 'node:assert/strict';
import { standingsFromLocator, fetchLocatorEvent, LOCATOR_API } from '../lib/locator.mjs';
import { data } from './fixtures/locator-event.mjs';

test('standingsFromLocator: Swiss record from the matches, final rank and finish from the top cut', () => {
  const s = standingsFromLocator(data);
  assert.equal(s.status, 'COMPLETED');
  assert.equal(s.day1Rounds, 1);
  assert.equal(s.swissRounds, 2);
  assert.equal(s.topCut, 2);
  assert.equal(s.deckVisibility, 'HIDDEN');
  assert.equal(s.url, 'https://locator.riftbound.uvsgames.com/events/99');
  assert.deepEqual(s.players.map((p) => [p.rank, p.name, p.legendName, `${p.wins}-${p.losses}-${p.draws}`, p.points, p.day2, p.finish]), [
    [1, 'Bob the Builder', 'Riven, The Exile', '1-1-0', 3, true, 1],
    [2, 'Alice', 'Kennen, Heart of the Tempest', '2-0-0', 6, true, 2],
    [3, 'Eve', "Kai'Sa, Daughter of the Void", '1-0-0', 3, false, null],
    [4, 'Cara', null, '0-1-1', 1, true, null],
    [5, 'Dan', 'Riven, The Exile', '0-1-1', 1, true, null],
  ]);
});

test('standingsFromLocator: matches from each side, byes and intentional draws', () => {
  const s = standingsFromLocator(data);
  const of = (name) => s.players.find((p) => p.name === name).matches;
  assert.deepEqual(of('Alice'), [
    { stage: 'swiss', round: 1, opponent: 'Bob the Builder', result: 'W', games: '2-1' },
    { stage: 'swiss', round: 2, opponent: 'Cara', result: 'W', games: '2-0' },
    { stage: 'top', round: 1, opponent: 'Bob the Builder', result: 'L', games: '1-2' },
  ]);
  assert.deepEqual(of('Cara')[0], { stage: 'swiss', round: 1, opponent: 'Dan', result: 'D', games: '' });
  assert.deepEqual(of('Eve'), [{ stage: 'swiss', round: 1, opponent: null, result: 'W', games: '', bye: true }]);
});

test('standingsFromLocator: never uses the account name, only the event handle', () => {
  assert.ok(!JSON.stringify(standingsFromLocator(data)).includes('Real Name'));
});

test('standingsFromLocator: the bracket seeds from the Swiss standings', () => {
  const s = standingsFromLocator(data);
  assert.deepEqual(s.bracket, [[{
    status: 'COMPLETED',
    sides: [
      { name: 'Alice', seed: 1, wins: 1, winner: false },
      { name: 'Bob the Builder', seed: 2, wins: 2, winner: true },
    ],
  }]]);
});

test('standingsFromLocator: an unfinished event is in progress, with no finishes yet', () => {
  const live = structuredClone(data);
  live.event.tournament_phases[2].status = 'IN_PROGRESS';
  live.matches[13] = [];
  const s = standingsFromLocator(live);
  assert.equal(s.status, 'IN_PROGRESS');
  assert.ok(s.players.every((p) => p.finish === null));
  assert.equal(standingsFromLocator({ ...data, standings: [] }), null);
});

test('fetchLocatorEvent: reads every page of every round, and both standings', async () => {
  const urls = [];
  const fetchJSON = async (url) => {
    urls.push(url.replace(LOCATOR_API, ''));
    if (url.endsWith('/events/99/')) return data.event;
    const round = Number(url.match(/tournament-rounds\/(\d+)/)[1]);
    const page = Number(url.match(/page=(\d+)/)[1]);
    if (url.includes('/matches/')) {
      // round 11 comes in two pages
      const rows = data.matches[round];
      if (round !== 11) return { results: rows, next: null };
      return page === 1 ? { results: rows.slice(0, 2), next: 2 } : { results: rows.slice(2), next: null };
    }
    return { results: round === 13 ? data.standings : data.swissStandings, next: null };
  };
  const got = await fetchLocatorEvent(fetchJSON, 99);
  assert.deepEqual(got.matches[11].length, 3);
  assert.deepEqual(got.standings, data.standings);
  assert.deepEqual(got.swissStandings, data.swissStandings);
  assert.ok(urls.includes('/tournament-rounds/11/matches/paginated/?page=2&page_size=500'));
});

test('fetchLocatorEvent: an API error is thrown, not read as an empty event', async () => {
  await assert.rejects(fetchLocatorEvent(async () => ({ error: 'Failed to fetch data', status: 401 }), 99), /Failed to fetch data/);
});

test('standingsFromLocator: a finished round with no result in any match was never played and is left out', () => {
  const d = structuredClone(data);
  d.event.tournament_phases[0].rounds.unshift({ id: 10, round_number: 0, status: 'COMPLETE' });
  const unreported = (a, b) => ({ ...structuredClone(d.matches[12][0]), players: [a, b], winning_player: null,
    games_won_by_winner: 0, games_won_by_loser: 0, games_drawn: 0, match_is_intentional_draw: false });
  // the odd player out still got a loss in it
  d.matches[10] = [unreported(1, 2), unreported(3, 4), { ...structuredClone(d.matches[11][2]), match_is_bye: false, match_is_loss: true, winning_player: null }];
  const s = standingsFromLocator(d);
  assert.equal(s.swissRounds, 2);
  assert.equal(s.day1Rounds, 1);
  assert.deepEqual(s.players.map((p) => `${p.wins}-${p.losses}-${p.draws}`), ['1-1-0', '2-0-0', '1-0-0', '0-1-1', '0-1-1']);
  assert.equal(s.players.find((p) => p.name === 'Alice').matches[0].round, 1);
});
