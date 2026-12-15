// Official event pages (playriftbound.com/en-US/events/<id>) → final standings.
// The page is a Next.js app: its data is React "flight" rows pushed as strings
// (self.__next_f.push([1,"..."])), and later rows point back at earlier objects with
// "$<row>:<path>" references, so we decode the rows and resolve those references.
import { cmp } from './identity.mjs';

/** @param {string} html @returns {Map<string, any>} row id -> parsed JSON row */
export function decodeFlight(html) {
  let flight = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try { flight += JSON.parse(m[1]); } catch { /* a malformed chunk only loses its own rows */ }
  }
  const rows = new Map();
  for (const line of flight.split('\n')) {
    const m = line.match(/^([0-9a-f]+):([[{].*)$/s);
    if (!m) continue;
    try { rows.set(m[1], JSON.parse(m[2])); } catch { /* not a JSON row */ }
  }
  return rows;
}

/** A resolver for "$<row>:<path>" references (one level at a time; callers resolve as they walk). */
function resolver(rows) {
  /** @returns {any} */
  const r = (o, depth = 0) => {
    if (depth < 20 && typeof o === 'string') {
      const m = o.match(/^\$([0-9a-f]+(?::[^$]*)?)$/);
      if (m && rows.has(m[1].split(':')[0])) {
        // a path can run through objects that are themselves references, so resolve at every step
        const [id, ...path] = m[1].split(':');
        let v = rows.get(id);
        for (const k of path) v = r(v, depth + 1)?.[k];
        return r(v, depth + 1);
      }
    }
    return o;
  };
  return r;
}

/** The tournament object on an event page, or null. */
export function findTournament(rows) {
  const r = resolver(rows);
  let found = null;
  const seen = new Set();
  const walk = (o) => {
    o = r(o);
    if (found || !o || typeof o !== 'object' || seen.has(o)) return;
    seen.add(o);
    if (Array.isArray(r(o.stages)) && o.config && 'status' in o) { found = o; return; }
    for (const v of Array.isArray(o) ? o : Object.values(o)) walk(v);
  };
  for (const row of rows.values()) walk(row);
  return found ? { t: found, r } : null;
}

/** Bump when parseStandings returns more or different fields, so saved standings are read again. */
export const STANDINGS_VERSION = 3;

const isBye = (teamId) => typeof teamId === 'string' && teamId.startsWith('bye');

/**
 * @typedef {{ stage: 'swiss'|'top', round: number, opponent: string|null, result: 'W'|'L'|'D',
 *   games: string, bye?: true }} PlayedMatch  games: games won-lost(-drawn) by this player, e.g. "2-1"
 * @typedef {{ name: string, playerId: string|null, legend: string|null, legendName?: string|null, rank: number, wins: number, losses: number, draws: number,
 *   points: number, day2: boolean, finish: 1|2|4|8|16|32|null, matches: PlayedMatch[] }} Standing
 * @typedef {{ name: string|null, seed: number|null, wins: number, winner: boolean }} BracketSide
 * @typedef {{ status: string, sides: BracketSide[] }} BracketMatch
 * @typedef {{ status: string, day1Rounds: number|null, swissRounds: number, topCut: number,
 *   players: Standing[], bracket: BracketMatch[][], url?: string }} Standings
 *   legend: a legend code (Riot's event pages); legendName: the legend's name (the old event site, see locator.mjs);
 *   url: the event's page, when it isn't on playriftbound.com
 */

/**
 * Final standings from an event page, or null when the page has no tournament or no finished round.
 * rank is the final rank (top cut first, by bracket finish), wins/losses/draws/points the Swiss record.
 * @param {string} html @returns {Standings|null}
 */
export function parseStandings(html) {
  const found = findTournament(decodeFlight(html));
  if (!found) return null;
  const { t, r } = found;
  const arr = (o) => (Array.isArray(r(o)) ? r(o).map((x) => r(x)).filter((x) => x != null) : []);

  const swiss = [];
  const elim = [];
  const seeds = new Map();
  /** bracket slot ("r1_m2") -> position within its round, from the section's columns */
  const slot = new Map();
  for (const stage of arr(t.stages)) {
    for (const sec of arr(stage.sections)) {
      const rounds = arr(sec.rounds).sort((a, b) => a.roundNumber - b.roundNumber);
      if (r(sec.type) === 'SINGLE_ELIM') {
        elim.push(...rounds);
        for (const e of arr(r(sec.seeding)?.entries)) seeds.set(r(e.esportsTeamId), r(e.index));
        for (const col of arr(sec.columns)) {
          arr(col.cells).flatMap((c) => arr(c.contents)).forEach((id, i) => slot.set(id, i));
        }
      } else swiss.push(...rounds);
    }
  }
  const standingsOf = (round) => arr(round?.endOfRoundStandings);
  const played = [...swiss, ...elim].filter((x) => standingsOf(x).length);
  if (!played.length) return null;

  // team id -> player (name, legend code), from the participant list and every match
  const teams = new Map();
  const addPlayer = (teamId, player) => {
    player = r(player);
    if (!teamId || isBye(teamId) || !player?.displayName || teams.has(teamId)) return;
    const deck = r(r(r(player.tournamentConfig)?.deck));
    teams.set(teamId, { name: player.displayName, playerId: r(player.id) ?? null, legend: deck?.legend ?? null });
  };
  for (const p of arr(t.tournamentParticipants)) addPlayer(r(p.esportsTeamId), p.player);
  for (const round of [...swiss, ...elim]) {
    for (const m of arr(round.matches)) {
      for (const team of arr(m.teams)) addPlayer(r(team.esportsTeamId), arr(team.players)[0]);
    }
  }

  // Day 2: whoever played a Swiss match after the first day's rounds.
  const config = r(t.config) ?? {};
  const day1Rounds = Number.isInteger(r(config.roundCount)) && r(r(config.secondSwissStage)?.roundCount) ? r(config.roundCount) : null;
  const day2 = new Set();
  if (day1Rounds != null) {
    for (const round of swiss.slice(day1Rounds)) {
      for (const m of arr(round.matches)) {
        for (const o of arr(m.teamOutcomes)) if (!isBye(r(o.esportsTeamId))) day2.add(r(o.esportsTeamId));
      }
    }
  }

  // Top cut: a loser in the last round finishes 2nd, the round before 4th, and so on.
  const finish = new Map();
  elim.forEach((round, i) => {
    const size = 2 ** (elim.length - i);
    for (const m of arr(round.matches)) {
      if (r(m.status) !== 'COMPLETED') continue;
      for (const o of arr(m.teamOutcomes)) {
        const id = r(o.esportsTeamId);
        if (r(o.outcome) === 'LOSS') finish.set(id, size);
        else if (r(o.outcome) === 'WIN' && i === elim.length - 1) finish.set(id, 1);
      }
    }
  });

  // Every match each player played, round by round.
  const RESULT = { WIN: 'W', LOSS: 'L', TIE: 'D' };
  const history = new Map();
  const played_ = (id) => history.get(id) ?? (history.set(id, []), history.get(id));
  const addRound = (round, stage, number) => {
    for (const m of arr(round.matches)) {
      const outcomes = arr(m.teamOutcomes).map((o) => ({ id: r(o.esportsTeamId), result: RESULT[r(o.outcome)] }));
      if (!outcomes.length || outcomes.some((o) => !o.result)) continue;
      const games = arr(m.games).map((g) => new Map(arr(g.teamOutcomes).map((o) => [r(o.esportsTeamId), r(o.outcome)])));
      for (const o of outcomes) {
        if (isBye(o.id)) continue;
        const opp = outcomes.find((x) => x.id !== o.id);
        if (!opp || isBye(opp.id)) {
          played_(o.id).push({ stage, round: number, opponent: null, result: o.result, games: '', bye: true });
          continue;
        }
        const count = (v) => games.filter((g) => g.get(o.id) === v).length;
        const [w, l, d] = [count('WIN'), count('LOSS'), count('TIE')];
        played_(o.id).push({
          stage, round: number, opponent: teams.get(opp.id)?.name ?? null, result: o.result,
          // a draw with no game won either way (intentional draws come as all-drawn games) has no score
          games: w + l === 0 ? '' : `${w}-${l}${d ? `-${d}` : ''}`,
        });
      }
    }
  };
  swiss.forEach((round, i) => addRound(round, 'swiss', i + 1));
  elim.forEach((round, i) => addRound(round, 'top', i + 1));

  const lastSwiss = [...swiss].reverse().find((x) => standingsOf(x).length);
  const record = new Map(standingsOf(lastSwiss).map((e) => [r(e.esportsTeamId), e]));
  const final = standingsOf(played[played.length - 1]);

  const players = [];
  for (const e of final) {
    const id = r(e.esportsTeamId);
    const who = teams.get(id);
    if (!who) continue;
    const s = record.get(id) ?? e;
    players.push({
      name: who.name,
      playerId: who.playerId,
      legend: who.legend,
      rank: r(e.rank),
      wins: r(s.matchWins) ?? 0,
      losses: r(s.matchLosses) ?? 0,
      draws: r(s.matchDraws) ?? 0,
      points: r(s.matchPoints) ?? 0,
      day2: day2.has(id) || finish.has(id),
      finish: finish.get(id) ?? null,
      matches: history.get(id) ?? [],
    });
  }
  players.sort((a, b) => a.rank - b.rank || cmp(a.name, b.name));

  // Top cut bracket, in bracket order, with games won per side.
  const bracket = elim.map((round) => arr(round.matches)
    .map((m, i) => ({ m, pos: slot.get(r(m.structuralId)) ?? 1000 + i }))
    .sort((a, b) => a.pos - b.pos)
    .map(({ m }) => {
      const outcome = new Map(arr(m.teamOutcomes).map((o) => [r(o.esportsTeamId), r(o.outcome)]));
      const ids = [...new Set([...arr(m.teams).map((tm) => r(tm.esportsTeamId)), ...outcome.keys()])].filter((id) => !isBye(id));
      const wins = (id) => arr(m.games).filter((g) => arr(g.teamOutcomes).some((o) => r(o.esportsTeamId) === id && r(o.outcome) === 'WIN')).length;
      return {
        status: String(r(m.status) ?? 'UNKNOWN'),
        sides: ids.map((id) => ({
          name: teams.get(id)?.name ?? null,
          seed: seeds.get(id) ?? null,
          wins: wins(id),
          winner: r(m.status) === 'COMPLETED' && outcome.get(id) === 'WIN',
        })),
      };
    }));

  return {
    status: String(r(t.status) ?? 'UNKNOWN'),
    day1Rounds,
    swissRounds: swiss.length,
    topCut: elim.length ? 2 ** elim.length : 0,
    deckVisibility: String(r(config.deckVisibility) ?? 'UNKNOWN'),
    players,
    bracket,
  };
}
