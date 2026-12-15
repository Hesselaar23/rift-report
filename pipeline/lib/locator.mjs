// Standings from the old organized-play site (locator.riftbound.uvsgames.com), where events before
// Riot's own event platform ran (the European Regional Championship in Stuttgart, for one). Its API
// is public without a login for events, round matches and round standings; decklists are not.
// A player is named by their event handle (user_event_status.best_identifier), never by the
// account's real name, which the API also returns.
import { cmp } from './identity.mjs';

export const LOCATOR_API = 'https://api.cloudflare.riftbound.uvsgames.com/hydraproxy/api/v2';
export const locatorPage = (eventId) => `https://locator.riftbound.uvsgames.com/events/${eventId}`;
/** Bump when standingsFromLocator returns more or different fields, so saved standings are fetched again. */
export const LOCATOR_VERSION = 1;
/** The most rows the API returns in one page; a round never has more matches than this. */
const PAGE_SIZE = 500;

/**
 * @typedef {{ id: number, round_number: number }} LocatorRound
 * @typedef {{ id: number, round_type: string, status: string, rounds: LocatorRound[] }} LocatorPhase
 * @typedef {{ event: { id: number, tournament_phases: LocatorPhase[] },
 *   matches: Record<number, any[]>, standings: any[], swissStandings: any[] }} LocatorData
 *   matches: round id → that round's matches; standings: the last round's standings rows (final rank);
 *   swissStandings: the last Swiss round's (its rank seeds the top cut)
 */

/**
 * Everything the standings need, fetched: the event, every round's matches and the final standings.
 * @param {(url: string, headers: Record<string, string>) => Promise<any>} fetchJSON
 * @param {string|number} eventId @returns {Promise<LocatorData>}
 */
export async function fetchLocatorEvent(fetchJSON, eventId) {
  const get = async (path) => {
    const body = await fetchJSON(`${LOCATOR_API}${path}`, { accept: 'application/json' });
    if (!body || typeof body !== 'object' || body.error) throw new Error(`${path}: ${body?.error ?? 'unexpected response'}`);
    return body;
  };
  /** every row of a paginated list */
  const all = async (path) => {
    const rows = [];
    for (let page = 1; page; ) {
      const body = await get(`${path}?page=${page}&page_size=${PAGE_SIZE}`);
      if (!Array.isArray(body.results)) throw new Error(`${path}: no results`);
      rows.push(...body.results);
      page = body.next ?? null;
    }
    return rows;
  };
  const event = await get(`/events/${eventId}/`);
  const rounds = (event.tournament_phases ?? []).flatMap((p) => p.rounds ?? []);
  const matches = {};
  for (const r of rounds) matches[r.id] = await all(`/tournament-rounds/${r.id}/matches/paginated/`);
  const last = rounds[rounds.length - 1];
  const standings = last ? await all(`/tournament-rounds/${last.id}/standings/paginated/`) : [];
  const swiss = (event.tournament_phases ?? []).filter((p) => p.round_type === 'SWISS').flatMap((p) => p.rounds ?? []);
  const lastSwiss = swiss[swiss.length - 1];
  const swissStandings = !lastSwiss ? [] : lastSwiss === last ? standings
    : await all(`/tournament-rounds/${lastSwiss.id}/standings/paginated/`);
  return { event, matches, standings, swissStandings };
}

/** Bracket order of seeds for a single-elimination bracket of `size`: 8 → [1, 8, 4, 5, 2, 7, 3, 6]. */
function seedOrder(size) {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

/** A match with any result in it: a winner, a draw, a bye, a no-show or a game played. */
const reported = (m) => m.winning_player != null || m.match_is_intentional_draw || m.match_is_unintentional_draw
  || m.match_is_bye || m.match_is_loss || (m.games_won_by_winner ?? 0) + (m.games_won_by_loser ?? 0) + (m.games_drawn ?? 0) > 0;

/** A player's event handle, with runs of spaces collapsed ("On  Curve  Willy"). */
const handle = (rel) => rel?.user_event_status?.best_identifier?.replace(/\s+/g, ' ').trim() || null;

/**
 * Final standings in the shape parseStandings gives (see standings.mjs), from the old site's data.
 * The record is the Swiss record, counted from the matches (the API's record includes the top cut);
 * the rank is the API's final rank. The legend is a name, not a code: it goes in legendName.
 * @param {LocatorData} data @returns {import('./standings.mjs').Standings & { url: string } | null}
 */
export function standingsFromLocator({ event, matches, standings, swissStandings = [] }) {
  const phases = event.tournament_phases ?? [];
  const swissPhases = phases.filter((p) => p.round_type === 'SWISS');
  const elimPhases = phases.filter((p) => p.round_type !== 'SWISS');
  // A finished round in which no match has a result was never played: the pairings were thrown away
  // and made again (the Nation Clash's round "0"). It is left out, so it doesn't count as a round of draws.
  // (A lone player's match doesn't count: the odd player out gets a bye or a loss with no game played.)
  const voided = (r) => {
    const paired = (matches[r.id] ?? []).filter((m) => (m.player_match_relationships ?? []).length === 2);
    return r.status === 'COMPLETE' && paired.length > 0 && !paired.some(reported);
  };
  const roundsOf = (ps) => ps.flatMap((p) => p.rounds ?? []).filter((r) => !voided(r)).sort((a, b) => a.round_number - b.round_number);
  const swiss = roundsOf(swissPhases);
  const elim = roundsOf(elimPhases);
  const played = [...swiss, ...elim].filter((r) => matches[r.id]?.length);
  if (!played.length || !standings?.length) return null;

  // user id → handle, from the standings and every match
  const names = new Map();
  const legends = new Map();
  for (const row of standings) {
    const id = row.player?.id ?? row.id;
    if (handle(row)) names.set(id, handle(row));
    const legend = row.user_event_status?.deck_defining_card?.name;
    if (legend) legends.set(id, legend);
  }
  for (const r of played) {
    for (const m of matches[r.id]) {
      for (const rel of m.player_match_relationships ?? []) {
        if (!names.has(rel.player?.id) && handle(rel)) names.set(rel.player.id, handle(rel));
      }
    }
  }

  // Every match each player played, round by round, with the games from their side.
  const history = new Map();
  const add = (id, m) => (history.get(id) ?? history.set(id, []).get(id)).push(m);
  const record = new Map();
  const tally = (id, result) => {
    const t = record.get(id) ?? { W: 0, L: 0, D: 0 };
    t[result]++;
    record.set(id, t);
  };
  const addRound = (round, stage, number) => {
    for (const m of matches[round.id] ?? []) {
      if (m.status !== 'COMPLETE') continue;
      const ids = (m.player_match_relationships ?? []).map((rel) => rel.player?.id).filter((id) => id != null);
      if (ids.length === 1) {
        // a bye, or a loss with no opponent (a no-show)
        const result = m.match_is_bye ? 'W' : m.match_is_loss ? 'L' : m.winning_player === ids[0] ? 'W' : 'L';
        add(ids[0], { stage, round: number, opponent: null, result, games: '', ...(m.match_is_bye ? { bye: true } : {}) });
        if (stage === 'swiss') tally(ids[0], result);
        continue;
      }
      if (ids.length !== 2) continue;
      const drawn = m.winning_player == null;
      const [gw, gl, gd] = [m.games_won_by_winner ?? 0, m.games_won_by_loser ?? 0, m.games_drawn ?? 0];
      for (const id of ids) {
        const opp = ids.find((x) => x !== id);
        const result = drawn ? 'D' : m.winning_player === id ? 'W' : 'L';
        const [w, l] = result === 'L' ? [gl, gw] : [gw, gl];
        add(id, {
          stage, round: number, opponent: names.get(opp) ?? null, result,
          // a draw with no game won either way (intentional draws) has no score
          games: w + l === 0 ? '' : `${w}-${l}${gd ? `-${gd}` : ''}`,
        });
        if (stage === 'swiss') tally(id, result);
      }
    }
  };
  swiss.forEach((r, i) => addRound(r, 'swiss', i + 1));
  elim.forEach((r, i) => addRound(r, 'top', i + 1));

  // Day 2: whoever played a match after the first Swiss phase.
  const day1Rounds = swissPhases.length > 1 ? roundsOf([swissPhases[0]]).length : null;
  const day2 = new Set();
  if (day1Rounds != null) {
    for (const r of swiss.slice(day1Rounds)) for (const m of matches[r.id] ?? []) for (const id of m.players ?? []) day2.add(id);
  }

  // Top cut: a loser in the last round finishes 2nd, the round before 4th, and so on.
  const finish = new Map();
  const elimPlayed = elim.filter((r) => matches[r.id]?.length);
  const complete = phases.length > 0 && phases.every((p) => p.status === 'COMPLETE');
  elimPlayed.forEach((r, i) => {
    const size = 2 ** (elim.length - i);
    for (const m of matches[r.id]) {
      if (m.status !== 'COMPLETE' || m.winning_player == null) continue;
      for (const id of m.players ?? []) {
        if (id !== m.winning_player) finish.set(id, size);
        else if (i === elim.length - 1) finish.set(id, 1);
      }
    }
  });

  // Seeds: the Swiss rank of the players in the first top-cut round, best first.
  const topCut = elim.length ? 2 ** elim.length : 0;
  const swissRank = new Map(swissStandings.map((row) => [row.player?.id ?? row.id, row.rank]));
  const firstTop = elimPlayed[0] ? matches[elimPlayed[0].id] : [];
  const seeded = [...new Set(firstTop.flatMap((m) => m.players ?? []))].sort((a, b) => (swissRank.get(a) ?? 1e9) - (swissRank.get(b) ?? 1e9));
  const seeds = new Map(seeded.map((id, i) => [id, i + 1]));

  const players = [];
  for (const row of standings) {
    const id = row.player?.id ?? row.id;
    const name = names.get(id);
    if (!name) continue;
    const t = record.get(id) ?? { W: 0, L: 0, D: 0 };
    players.push({
      name,
      playerId: null,
      legend: null,
      legendName: legends.get(id) ?? null,
      rank: row.rank,
      wins: t.W,
      losses: t.L,
      draws: t.D,
      points: 3 * t.W + t.D,
      day2: day2.has(id) || finish.has(id),
      finish: finish.get(id) ?? null,
      matches: history.get(id) ?? [],
    });
  }
  players.sort((a, b) => a.rank - b.rank || cmp(a.name, b.name));

  // Top cut bracket, in bracket order (1 v 8, 4 v 5, 2 v 7, 3 v 6), with games won per side.
  const order = seedOrder(topCut);
  /** player id → their slot in the previous round's order */
  let slot = new Map();
  const bracket = elim.map((r, i) => {
    const ms = (matches[r.id] ?? []).map((m) => {
      const ids = m.players ?? [];
      const pos = i === 0
        ? Math.min(...ids.map((id) => order.indexOf(seeds.get(id) ?? 0)).map((x) => (x < 0 ? 1e9 : x)))
        : Math.min(...ids.map((id) => slot.get(id) ?? 1e9));
      return { m, ids, pos };
    }).sort((a, b) => a.pos - b.pos);
    slot = new Map(ms.flatMap(({ ids }, k) => ids.map((id) => [id, k])));
    return ms.map(({ m, ids }) => {
      const done = m.status === 'COMPLETE';
      const sorted = i === 0 ? [...ids].sort((a, b) => (seeds.get(a) ?? 1e9) - (seeds.get(b) ?? 1e9)) : ids;
      return {
        status: done ? 'COMPLETED' : String(m.status ?? 'UNKNOWN'),
        sides: sorted.map((id) => ({
          name: names.get(id) ?? null,
          seed: seeds.get(id) ?? null,
          wins: m.winning_player == null ? (m.games_won_by_winner ?? 0) : id === m.winning_player ? (m.games_won_by_winner ?? 0) : (m.games_won_by_loser ?? 0),
          winner: done && m.winning_player === id,
        })),
      };
    });
  });

  return {
    status: complete ? 'COMPLETED' : 'IN_PROGRESS',
    day1Rounds,
    swissRounds: swiss.length,
    topCut,
    // the old site doesn't give decklists out: never fetch them
    deckVisibility: 'HIDDEN',
    url: locatorPage(event.id),
    players,
    bracket,
  };
}
