// Legend against legend at one event, worked out from the standings: every match between two
// players whose legend is known, Swiss and top cut. Legends are grouped by champion ("Kennen").
// No imports with "@/" so Node's type stripping can run the tests directly.
import type { Standing } from "../types.ts";

export type MatchupCell = {
  /** matches, from the row legend's side */
  w: number; l: number; d: number;
  /** games, from the row legend's side */
  gamesWon: number; gamesLost: number;
};
export type LegendTotals = MatchupCell & {
  legend: string;
  /** players on this legend */
  players: number;
  /** mirror matches, not counted in w/l/d */
  mirrors: number;
};
export type Matchups = {
  /** most matches first (mirrors included) */
  legends: LegendTotals[];
  /** row legend → column legend → their matches; a mirror is counted once, as w+l+d from either side */
  cells: Map<string, Map<string, MatchupCell>>;
};

const base = (s: string) => s.split(",")[0].trim();
const empty = (): MatchupCell => ({ w: 0, l: 0, d: 0, gamesWon: 0, gamesLost: 0 });

/** "2-1" or "1-1-1" → [won, lost]; a bye or an intentional draw has no score */
function games(score: string): [number, number] | null {
  const m = score.match(/^(\d+)-(\d+)(?:-\d+)?$/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

export const matchCount = (c: MatchupCell) => c.w + c.l + c.d;
/** share of decided matches won (draws count as half), 0–1; null without matches */
export const winRate = (c: MatchupCell) => (matchCount(c) ? (c.w + c.d / 2) / matchCount(c) : null);

export function matchups(standings: Standing[]): Matchups {
  const byName = new Map(standings.map((s) => [s.player, s]));
  const cells = new Map<string, Map<string, MatchupCell>>();
  const totals = new Map<string, LegendTotals>();
  const total = (legend: string) => {
    let t = totals.get(legend);
    if (!t) totals.set(legend, (t = { legend, ...empty(), players: 0, mirrors: 0 }));
    return t;
  };
  const cell = (a: string, b: string) => {
    const row = cells.get(a) ?? cells.set(a, new Map()).get(a)!;
    return row.get(b) ?? row.set(b, empty()).get(b)!;
  };

  for (const s of standings) {
    if (!s.legend) continue;
    const mine = base(s.legend);
    total(mine).players++;
    for (const m of s.matches) {
      if (m.bye || !m.opponent) continue;
      const theirs = byName.get(m.opponent)?.legend;
      if (!theirs) continue;
      const opp = base(theirs);
      // a mirror shows up in both players' lists: count it once
      if (opp === mine && s.player > m.opponent) continue;
      const c = cell(mine, opp);
      c[m.result === "W" ? "w" : m.result === "L" ? "l" : "d"]++;
      const g = games(m.games);
      if (g) {
        c.gamesWon += g[0];
        c.gamesLost += g[1];
      }
      const t = total(mine);
      if (opp === mine) t.mirrors++;
      else {
        t[m.result === "W" ? "w" : m.result === "L" ? "l" : "d"]++;
        if (g) {
          t.gamesWon += g[0];
          t.gamesLost += g[1];
        }
      }
    }
  }

  const legends = [...totals.values()].sort((a, b) =>
    matchCount(b) + b.mirrors - (matchCount(a) + a.mirrors) || b.players - a.players || (a.legend < b.legend ? -1 : 1));
  return { legends, cells };
}
