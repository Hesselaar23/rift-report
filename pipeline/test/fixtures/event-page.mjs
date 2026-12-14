// A small official event page: 5 players, 2 Swiss rounds over two days, then a final.
const player = (id, name, legend) => ({
  __typename: 'CompetePlayer', displayName: name, id: `p${id}`,
  tournamentConfig: { __typename: 'RbPlayerTournamentConfig', deck: { __typename: 'RbDeck', legend, visibility: 'FULL_LIST' } },
});
const entry = (id, rank, w, l, d) => ({ esportsTeamId: id, rank, matchWins: w, matchLosses: l, matchDraws: d, matchPoints: 3 * w + d });
const match = (a, b, winner, status = 'COMPLETED') => ({
  esportsMatchId: `${a}-${b}`, status,
  teamOutcomes: [{ esportsTeamId: a, outcome: winner === a ? 'WIN' : 'LOSS' }, { esportsTeamId: b, outcome: winner === b ? 'WIN' : 'LOSS' }],
  teams: [],
});

// 5 players: 1 Swiss round on day 1, 1 on day 2 (E is cut), then a final between A and B.
export const tournament = {
  name: 'Test RC', status: 'COMPLETED',
  config: { roundCount: 1, secondSwissStage: { roundCount: 1, entryPointThreshold: 3 } },
  tournamentParticipants: [
    { esportsTeamId: 't1', player: player(1, 'Alice', 'unl-193') },
    { esportsTeamId: 't2', player: player(2, 'Bob', 'sfd-195') },
    { esportsTeamId: 't3', player: player(3, 'Cara', 'ogn-247') },
    { esportsTeamId: 't4', player: player(4, 'Dan', null) },
    { esportsTeamId: 't5', player: player(5, 'Eve', 'unl-193') },
  ],
  stages: [
    { sections: [{ type: 'SWISS', rounds: [
      { roundNumber: 1, matches: [match('t1', 't5', 't1'), match('t2', 't3', 't2'), { ...match('t4', 'bye-opponent-t4', 't4'), esportsMatchId: 'bye' }],
        endOfRoundStandings: [entry('t1', 1, 1, 0, 0), entry('t2', 2, 1, 0, 0), entry('t4', 3, 1, 0, 0), entry('t3', 4, 0, 1, 0), entry('t5', 5, 0, 1, 0)] },
      { roundNumber: 2, matches: [match('t1', 't4', 't1'), match('t2', 't3', 't2')],
        endOfRoundStandings: [entry('t1', 1, 2, 0, 0), entry('t2', 2, 2, 0, 0), entry('t4', 3, 1, 1, 0), entry('t3', 4, 0, 2, 0), entry('t5', 5, 0, 1, 0)] },
    ] }] },
    { sections: [{ type: 'SINGLE_ELIM',
      seeding: { entries: [{ esportsTeamId: 't1', index: 1 }, { esportsTeamId: 't2', index: 2 }] },
      columns: [{ cells: [{ contents: ['r1_m1'] }] }],
      rounds: [
        // the final's standings are a back-reference into another row, as on the real page
        { roundNumber: 1, endOfRoundStandings: '$a:0:standings', matches: [{
          ...match('t1', 't2', 't2'), structuralId: 'r1_m1',
          games: [
            { teamOutcomes: [{ esportsTeamId: 't1', outcome: 'WIN' }, { esportsTeamId: 't2', outcome: 'LOSS' }] },
            { teamOutcomes: [{ esportsTeamId: 't1', outcome: 'LOSS' }, { esportsTeamId: 't2', outcome: 'WIN' }] },
            { teamOutcomes: [{ esportsTeamId: 't1', outcome: 'LOSS' }, { esportsTeamId: 't2', outcome: 'WIN' }] },
          ],
        }] },
      ] }] },
  ],
};
export const finalStandings = [entry('t2', 1, 3, 0, 0), entry('t1', 2, 2, 1, 0), entry('t4', 3, 1, 1, 0), entry('t3', 4, 0, 2, 0), entry('t5', 5, 0, 1, 0)];

export const page = (rows) => {
  const flight = rows.map(([id, v]) => `${id}:${JSON.stringify(v)}\n`).join('');
  // split the flight data over two pushes, the way Next.js streams it
  const half = Math.floor(flight.length / 2);
  return `<html><script>self.__next_f.push([0])</script>` +
    `<script>self.__next_f.push([1,${JSON.stringify(flight.slice(0, half))}])</script>` +
    `<script>self.__next_f.push([1,${JSON.stringify(flight.slice(half))}])</script></html>`;
};
export const html = page([['1', '"$Sreact.fragment"'], ['a', [{ standings: finalStandings }]], ['62', ['$', 'div', null, { tournament }]]]);


/** an event page for any tournament object */
export const eventPage = (t) => page([['62', ['$', 'div', null, { tournament: t }]]]);
