// One player's numbers at one event, worked out from the event's standings.
// No imports with "@/" so Node's type stripping can run the tests directly.
import type { PlayedMatch, Standing } from "../types.ts";

export type Rec = { w: number; l: number; d: number };
export type LegendRecord = Rec & { legend: string; gamesWon: number; gamesLost: number };

export type PlayerStats = {
  /** Swiss rounds on day 1, day 2 and the top cut (day 2 only when the event had one) */
  stages: { key: "day1" | "day2" | "swiss" | "top"; label: string; rec: Rec }[];
  gamesWon: number;
  gamesLost: number;
  /** share of games won, 0–1; null without game scores */
  gameWinPct: number | null;
  /** Swiss points / 3 per round, 0–1 */
  matchWinPct: number | null;
  /** opponents' average match win %, each at least 1/3 (the usual tiebreaker) */
  oppMatchWinPct: number | null;
  /** record against each legend faced, most-played first */
  vsLegend: LegendRecord[];
  /** opponents by name */
  byName: Map<string, Standing>;
};

const empty = (): Rec => ({ w: 0, l: 0, d: 0 });
const add = (r: Rec, m: PlayedMatch) => {
  if (m.result === "W") r.w++;
  else if (m.result === "L") r.l++;
  else r.d++;
};
export const fmtRec = (r: Rec) => `${r.w}-${r.l}-${r.d}`;

/** "2-1" → [2, 1]; a bye or an intentional draw has no score */
export function gameScore(games: string): [number, number] | null {
  const m = games.match(/^(\d+)-(\d+)$/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

const swissMatchWin = (s: Standing): number | null => {
  const n = s.matches.filter((m) => m.stage === "swiss").length;
  return n ? s.points / (3 * n) : null;
};

export function playerStats(row: Standing, standings: Standing[], day1Rounds: number | null): PlayerStats {
  const byName = new Map(standings.map((s) => [s.player, s]));
  const day1 = empty(), day2 = empty(), swiss = empty(), top = empty();
  let gamesWon = 0, gamesLost = 0, scored = 0;
  const legends = new Map<string, LegendRecord>();
  const oppPcts: number[] = [];

  for (const m of row.matches) {
    if (m.stage === "top") add(top, m);
    else {
      add(swiss, m);
      add(day1Rounds != null && m.round > day1Rounds ? day2 : day1, m);
    }
    const g = gameScore(m.games);
    if (g) {
      gamesWon += g[0];
      gamesLost += g[1];
      scored++;
    }
    if (m.bye || !m.opponent) continue;
    const opp = byName.get(m.opponent);
    if (m.stage === "swiss" && opp) {
      const pct = swissMatchWin(opp);
      if (pct != null) oppPcts.push(Math.max(pct, 1 / 3));
    }
    const legend = opp?.legend;
    if (legend) {
      const r = legends.get(legend) ?? { legend, ...empty(), gamesWon: 0, gamesLost: 0 };
      add(r, m);
      if (g) {
        r.gamesWon += g[0];
        r.gamesLost += g[1];
      }
      legends.set(legend, r);
    }
  }

  const split = day1Rounds != null && day2.w + day2.l + day2.d > 0;
  const stages: PlayerStats["stages"] = split
    ? [{ key: "day1", label: "Day 1", rec: day1 }, { key: "day2", label: "Day 2", rec: day2 }]
    : [{ key: "swiss", label: "Swiss", rec: swiss }];
  if (top.w + top.l + top.d > 0) stages.push({ key: "top", label: "Top cut", rec: top });

  return {
    stages,
    gamesWon,
    gamesLost,
    gameWinPct: scored && gamesWon + gamesLost ? gamesWon / (gamesWon + gamesLost) : null,
    matchWinPct: swissMatchWin(row),
    oppMatchWinPct: oppPcts.length ? oppPcts.reduce((a, b) => a + b, 0) / oppPcts.length : null,
    vsLegend: [...legends.values()].sort((a, b) =>
      b.w + b.l + b.d - (a.w + a.l + a.d) || b.w - a.w || (a.legend < b.legend ? -1 : 1)),
    byName,
  };
}

export const pct = (x: number | null) => (x == null ? "—" : `${Math.round(x * 1000) / 10}%`);
