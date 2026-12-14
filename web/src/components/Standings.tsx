import { Fragment, useMemo, useState } from "react";
import type { EventDetail } from "@/types";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { ChevronDown, Search } from "lucide-react";
import { PlayerLink } from "./PlayerLink";
import { LegendName } from "./LegendName";
import { TierBadge } from "./TierBadge";
import { MatchList } from "./MatchList";

type Filter = "all" | "day2";
const PAGE = 64;

/** Official final standings from the event page: rank, player, legend, Swiss record; a row opens its matches. */
export function Standings({ detail, onOpenDeck }: { detail: EventDetail; onOpenDeck: (deckId: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const topCutRounds = detail.bracket?.length ?? 0;
  const standings = useMemo(() => detail.standings ?? [], [detail.standings]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);
  const day2 = standings.filter((s) => s.day2).length;

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return standings.filter((s) =>
      (filter === "all" || s.day2) && (!n || `${s.player} ${s.legend ?? ""}`.toLowerCase().includes(n)));
  }, [standings, q, filter]);
  const visible = q.trim() ? rows : rows.slice(0, shown);

  return (
    <section className="space-y-4">
      {!detail.event.hasDecks && (
        <Card className="border-[color-mix(in_oklab,var(--rb-gold)_30%,transparent)] bg-[color-mix(in_oklab,var(--rb-gold)_7%,transparent)]">
          <div className="p-5 text-sm leading-relaxed text-muted-foreground">
            <span className="rb-gold font-semibold">
              {detail.event.inProgress ? "This event is still being played." : "Decklists aren't published yet."}
            </span>{" "}
            These are the official standings and legends from Riot's event page.
            {detail.event.inProgress
              ? " They update every few hours until the event is over."
              : " Full decklists appear here once Riot publishes its \"Top Decks\" article."}
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {detail.event.inProgress ? "Current standings" : "Final standings"}{" "}
          <span className="text-sm font-normal text-muted-foreground">({standings.length} players, {day2} in Day 2)</span>
        </h2>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="inline-flex rounded-lg border p-0.5 text-xs">
            {(["all", "day2"] as Filter[]).map((f) => (
              <button key={f} onClick={() => setFilter(f)}
                className={cn("rounded-md px-3 py-1.5 transition-colors",
                  filter === f ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {f === "all" ? "Everyone" : "Day 2"}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search player or legend…" className="pl-9" />
          </div>
        </div>
      </div>

      <Card className="overflow-hidden p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 text-right">#</TableHead>
              <TableHead>Player</TableHead>
              <TableHead>Legend</TableHead>
              <TableHead className="text-right">Record</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Points</TableHead>
              <TableHead className="hidden md:table-cell">Finish</TableHead>
              <TableHead className="text-right">Deck</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((s) => {
              const id = `${s.rank}-${s.player}`;
              const expanded = open === id;
              return (
              <Fragment key={id}>
              <TableRow className="cursor-pointer" onClick={() => setOpen(expanded ? null : id)} aria-expanded={expanded}>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <ChevronDown className={cn("size-3.5 transition-transform", !expanded && "-rotate-90")} />
                    {s.rank}
                  </span>
                </TableCell>
                <TableCell><PlayerLink name={s.player} slug={s.playerSlug} className="font-semibold rb-teal" /></TableCell>
                <TableCell><LegendName legend={s.legend ?? ""} short /></TableCell>
                <TableCell className="text-right tabular-nums">{s.record}</TableCell>
                <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">{s.points}</TableCell>
                <TableCell className="hidden md:table-cell"><TierBadge tier={s.tier}>{s.placement}</TierBadge></TableCell>
                <TableCell className="text-right">
                  {s.deckId ? (
                    <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); onOpenDeck(s.deckId!); }}>Deck</Button>
                  ) : <span className="text-xs text-muted-foreground">—</span>}
                </TableCell>
              </TableRow>
              {expanded && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7} className="whitespace-normal bg-muted/20 p-3">
                    <MatchList matches={s.matches} topCutRounds={topCutRounds} />
                  </TableCell>
                </TableRow>
              )}
              </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </Card>
      {rows.length === 0 && <p className="py-10 text-center text-muted-foreground">No players match.</p>}
      {!q.trim() && rows.length > shown && (
        <div className="text-center">
          <Button variant="outline" onClick={() => setShown(rows.length)}>Show all {rows.length}</Button>
        </div>
      )}
    </section>
  );
}
