// A small event shaped like the old organized-play site's API: five players, a Swiss round on
// each day (Eve gets a bye on day 1 and drops), and a final between the top two.
const rel = (id, handle, legend) => ({
  player: { id, best_identifier: `Real Name ${id}` },
  user_event_status: { best_identifier: handle, ...(legend ? { deck_defining_card: { name: legend } } : {}) },
});
const P = {
  1: rel(1, 'Alice', 'Kennen, Heart of the Tempest'),
  2: rel(2, 'Bob  the  Builder', 'Riven, The Exile'),
  3: rel(3, 'Cara'),
  4: rel(4, 'Dan', 'Riven, The Exile'),
  5: rel(5, 'Eve', "Kai'Sa, Daughter of the Void"),
};
const match = (a, b, winner, gw, gl, gd = 0, extra = {}) => ({
  status: 'COMPLETE', players: b ? [a, b] : [a], winning_player: winner,
  games_won_by_winner: gw, games_won_by_loser: gl, games_drawn: gd,
  match_is_bye: false, match_is_loss: false,
  player_match_relationships: (b ? [a, b] : [a]).map((id) => P[id]), ...extra,
});
const row = (id, rank) => ({ ...P[id], id, rank, record: 'ignored' });

export const data = {
  event: {
    id: 99,
    tournament_phases: [
      { id: 1, round_type: 'SWISS', status: 'COMPLETE', rounds: [{ id: 11, round_number: 1 }] },
      { id: 2, round_type: 'SWISS', status: 'COMPLETE', rounds: [{ id: 12, round_number: 2 }] },
      { id: 3, round_type: 'RANKED_SINGLE_ELIMINATION', status: 'COMPLETE', rounds: [{ id: 13, round_number: 3 }] },
    ],
  },
  matches: {
    11: [
      match(1, 2, 1, 2, 1),
      match(3, 4, null, 0, 0, 3, { match_is_intentional_draw: true }),
      match(5, null, 5, null, null, 0, { match_is_bye: true }),
    ],
    12: [match(1, 3, 1, 2, 0), match(2, 4, 2, 2, 0)],
    13: [match(2, 1, 2, 2, 1)],
  },
  // final ranks: the final's winner first
  standings: [row(2, 1), row(1, 2), row(5, 3), row(3, 4), row(4, 5)],
  swissStandings: [row(1, 1), row(2, 2), row(5, 3), row(3, 4), row(4, 5)],
};
