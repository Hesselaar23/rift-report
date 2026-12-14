import { useState } from "react";
import type { Deck, EventSummary, PlayerSummary } from "@/types";
import { eventBySlug, loadEvent } from "@/lib/data";
import { baseLegend, fmtDate, TIER_LABEL, TIER_ORDER } from "@/lib/format";
import { href } from "@/lib/route";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TierBadge } from "./TierBadge";
import { DeckDialog } from "./DeckDialog";
import { LegendName } from "./LegendName";
import { Stat } from "./EventView";

function mostPlayed(p: PlayerSummary): string {
  const counts = new Map<string, number>();
  for (const r of p.results) {
    const l = baseLegend(r.legend);
    if (l) counts.set(l, (counts.get(l) ?? 0) + 1);
  }
  const top = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return top ? top[0] : "—";
}

export function PlayerPage({ player: p }: { player: PlayerSummary }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<{ deck: Deck; event: EventSummary } | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const best = [...p.results].sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier])[0];
  const events = new Set(p.results.map((r) => r.eventSlug)).size;
  const aliases = p.handles.filter((h) => h !== p.name);

  async function openDeck(eventSlug: string, deckId: string) {
    setLoading(deckId);
    setError(null);
    try {
      const detail = await loadEvent(eventSlug);
      const deck = detail.decks.find((d) => d.id === deckId);
      if (!deck) throw new Error("deck not found");
      setActive({ deck, event: detail.event });
      setOpen(true);
    } catch (err) {
      setError(`Couldn't load that deck: ${(err as Error).message}`);
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <a href={href({ name: "players" })} className="text-xs font-bold uppercase tracking-[0.2em] rb-gold hover:underline">
          Players
        </a>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold leading-none rb-title">{p.name}</h1>
        {aliases.length > 0 && <p className="mt-2 text-sm text-muted-foreground">Also listed as {aliases.join(", ")}</p>}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Stat k="Events" v={events} />
          <Stat k="Best finish" v={TIER_LABEL[best.tier]} highlight />
          <Stat k="Most-played legend" v={mostPlayed(p)} />
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Results</h2>
        {error && <Card className="p-4 text-sm text-destructive">{error}</Card>}
        <Card className="p-0 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Finish</TableHead>
                <TableHead>Legend</TableHead>
                <TableHead className="hidden md:table-cell">Champion</TableHead>
                <TableHead className="text-right">Deck</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.results.map((r) => (
                <TableRow key={`${r.eventSlug}-${r.deckId ?? "standing"}`}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{fmtDate(r.date)}</TableCell>
                  <TableCell>
                    <a href={href({ name: "event", slug: r.eventSlug })} className="font-medium hover:underline">
                      {eventBySlug(r.eventSlug)?.name ?? r.eventName}
                    </a>
                  </TableCell>
                  <TableCell>
                    <TierBadge tier={r.tier}>{r.placement}</TierBadge>
                    {r.overallRank != null && <span className="ml-2 text-xs text-muted-foreground">#{r.overallRank} overall</span>}
                    {r.record && <span className="ml-2 text-xs tabular-nums text-muted-foreground">{r.record}</span>}
                  </TableCell>
                  <TableCell><LegendName legend={r.legend} inferred={r.legendInferred} short /></TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">{r.champion || "—"}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {r.record && (
                      <Button size="sm" variant="ghost" className="mr-1" asChild>
                        <a href={href({ name: "eventPlayer", slug: r.eventSlug, player: p.slug })}>Details</a>
                      </Button>
                    )}
                    {r.deckId ? (
                      <Button size="sm" variant="outline" disabled={loading === r.deckId} onClick={() => openDeck(r.eventSlug, r.deckId!)}>
                        {loading === r.deckId ? "Loading…" : "Deck"}
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">Not published</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </section>

      {active && <DeckDialog deck={active.deck} event={active.event} open={open} onOpenChange={setOpen} />}
    </div>
  );
}
