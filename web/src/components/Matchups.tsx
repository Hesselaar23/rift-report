import { useMemo, useState } from "react";
import type { Standing } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { matchups, matchCount, winRate, type MatchupCell } from "@/lib/matchups";

/** Legends shown in the grid until "All legends" is picked. */
const TOP = 10;

const pctText = (x: number | null) => (x == null ? "—" : `${Math.round(x * 1000) / 10}%`);
const rec = (c: MatchupCell) => `${c.w}-${c.l}-${c.d}`;
const gameRate = (c: MatchupCell) => (c.gamesWon + c.gamesLost ? c.gamesWon / (c.gamesWon + c.gamesLost) : null);

/** Green above 50%, red below; faint when only a few matches were played. */
function cellStyle(c: MatchupCell | undefined): React.CSSProperties | undefined {
  const r = c ? winRate(c) : null;
  if (c == null || r == null) return undefined;
  const strength = Math.min(1, Math.abs(r - 0.5) * 2) * Math.min(1, matchCount(c) / 10);
  const color = r >= 0.5 ? "#3fbf7f" : "#e5585a";
  return { backgroundColor: `color-mix(in oklab, ${color} ${Math.round(8 + strength * 45)}%, transparent)` };
}

export function Matchups({ standings }: { standings: Standing[] }) {
  const [all, setAll] = useState(false);
  const { legends, cells } = useMemo(() => matchups(standings), [standings]);
  if (legends.length < 2) return null;
  const shown = all ? legends : legends.slice(0, TOP);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle>Legend matchups</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            Every match between two players with a known legend, Swiss and top cut. Win rate counts a draw as half a win;
            mirror matches are left out of a legend's own win rate. Hover a cell for the full record.
          </p>
        </div>
        {legends.length > TOP && (
          <div className="inline-flex shrink-0 rounded-lg border p-0.5 text-xs">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                onClick={() => setAll(v)}
                className={cn("rounded-md px-3 py-1.5 transition-colors",
                  all === v ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {v ? `All legends (${legends.length})` : `Top ${TOP}`}
              </button>
            ))}
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Legend</TableHead>
                <TableHead className="text-right">Players</TableHead>
                <TableHead className="text-right">Matches</TableHead>
                <TableHead className="text-right">Record</TableHead>
                <TableHead className="text-right">Win rate</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Games</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Game win rate</TableHead>
                <TableHead className="hidden text-right md:table-cell">Mirrors</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((t) => (
                <TableRow key={t.legend}>
                  <TableCell className="font-medium">{t.legend}</TableCell>
                  <TableCell className="text-right tabular-nums">{t.players}</TableCell>
                  <TableCell className="text-right tabular-nums">{matchCount(t)}</TableCell>
                  <TableCell className="text-right tabular-nums">{rec(t)}</TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">{pctText(winRate(t))}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{t.gamesWon}-{t.gamesLost}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{pctText(gameRate(t))}</TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">{t.mirrors}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div>
          <p className="mb-2 text-xs text-muted-foreground">
            Row legend's win rate against the column legend, with the number of matches below it.
          </p>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-card p-2 text-left font-medium text-muted-foreground">vs →</th>
                  {shown.map((col) => (
                    <th key={col.legend} className="p-2 text-center font-medium text-muted-foreground whitespace-nowrap">{col.legend}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.legend} className="border-t">
                    <th scope="row" className="sticky left-0 z-10 bg-card p-2 text-left font-medium whitespace-nowrap">{row.legend}</th>
                    {shown.map((col) => {
                      const c = cells.get(row.legend)?.get(col.legend);
                      const mirror = row.legend === col.legend;
                      const n = c ? matchCount(c) : 0;
                      const title = !c || !n ? `${row.legend} vs ${col.legend}: no matches`
                        : mirror ? `${row.legend} mirror: ${n} match${n === 1 ? "" : "es"}`
                        : `${row.legend} vs ${col.legend}: ${rec(c)} in ${n} match${n === 1 ? "" : "es"} (${pctText(winRate(c))}), games ${c.gamesWon}-${c.gamesLost}`;
                      return (
                        <td key={col.legend} title={title} style={mirror ? undefined : cellStyle(c)}
                          className={cn("min-w-[64px] border-l p-2 text-center tabular-nums", mirror && "bg-muted/40")}>
                          {!n ? <span className="text-muted-foreground/50">·</span> : mirror ? (
                            <span className="text-muted-foreground">mirror<span className="block text-[10px]">{n}</span></span>
                          ) : (
                            <>
                              <span className="font-semibold">{pctText(winRate(c!))}</span>
                              <span className="block text-[10px] text-muted-foreground">{n}</span>
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
