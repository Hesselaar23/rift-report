import { useMemo, useState } from "react";
import type { Deck, EventSummary } from "@/types";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { baseLegend } from "@/lib/format";
import { InferredMark, splitLegend } from "./LegendName";
import { TierBadge } from "./TierBadge";
import { PlayerLink } from "./PlayerLink";
import { artSrc } from "@/lib/cards";
import { DeckDialog } from "./DeckDialog";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Price } from "./Price";

/** Tiles shown before "Show all": an event page can have 400 decks. */
const PAGE = 48;

function DeckTile({ deck, onClick }: { deck: Deck; onClick: () => void }) {
  const { name: legendName, sub: legendSub } = splitLegend(deck.legend);
  return (
    <Card
      onClick={onClick}
      className="relative cursor-pointer overflow-hidden p-4 gap-0 transition-all hover:-translate-y-0.5 hover:border-ring/60 hover:shadow-lg"
    >
      <TierBadge tier={deck.tier} className="absolute top-0 right-0 z-10 rounded-none rounded-bl-lg">
        {deck.placement}
      </TierBadge>
      <div className="-mx-4 -mt-4 mb-3 h-28 overflow-hidden bg-muted/40">
        {deck.legendImg && (
          <img
            {...artSrc(deck.legendImg, 300)}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover object-[50%_22%] opacity-90 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]"
          />
        )}
      </div>
      <div className="text-xs font-bold text-muted-foreground">
        {deck.overallRank ? `#${deck.overallRank} overall` : "Notable deck"}
        {deck.bestOf && <span className="ml-2 whitespace-nowrap rb-gold" title="Picked for Riot's Best Ofs article">★ Best Of</span>}
      </div>
      <div className="mt-1 pr-14 text-lg font-extrabold leading-tight">
        {legendName || <span className="italic font-semibold text-muted-foreground">Legend not listed</span>}
        {deck.legendInferred && <InferredMark />}
      </div>
      {legendSub && <div className="text-xs font-semibold text-muted-foreground">{legendSub}</div>}
      <div className="mt-2 text-sm font-semibold rb-teal">▸ <PlayerLink name={deck.player} slug={deck.playerSlug} /></div>
      <div className="mt-2.5 flex gap-3 text-[11px] text-muted-foreground">
        <span>{deck.counts.main} main</span>
        <span>{deck.counts.battlefields} battlefields</span>
        <span>{deck.counts.sideboard} side</span>
        {deck.price && deck.price.usd > 0 && <span className="ml-auto font-semibold rb-gold">≈ <Price usd={deck.price.usd} /></span>}
      </div>
    </Card>
  );
}

export function DeckGrid({ decks, event }: { decks: Deck[]; event: EventSummary }) {
  const [q, setQ] = useState("");
  const [legend, setLegend] = useState("");
  const [active, setActive] = useState<Deck | null>(null);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [bestOnly, setBestOnly] = useState(false);
  const bestCount = useMemo(() => decks.filter((d) => d.bestOf).length, [decks]);
  // only worth a filter when Riot's Best Ofs picked some of the decks, not all of them
  const showBest = bestCount > 0 && bestCount < decks.length;

  const legends = useMemo(
    () => [...new Set(decks.map((d) => baseLegend(d.legend)).filter(Boolean))].sort(),
    [decks]
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return decks.filter((d) => {
      if (bestOnly && showBest && !d.bestOf) return false;
      if (legend && baseLegend(d.legend) !== legend) return false;
      if (needle && !`${d.player} ${d.legend} ${d.champion}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [decks, q, legend, bestOnly, showBest]);

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Decklists</h2>
        <p className="text-sm text-muted-foreground">
          Full published lists — click any deck for main, battlefields, rune pool &amp; sideboard. Sorted by finish.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by player or legend…"
            className="pl-9"
          />
        </div>
        {showBest && (
          <div className="flex gap-1.5" role="group" aria-label="Which decks">
            <FilterChip label="All decks" active={!bestOnly} onClick={() => setBestOnly(false)} />
            <FilterChip label={`★ Best Ofs (${bestCount})`} active={bestOnly} onClick={() => setBestOnly(true)} />
          </div>
        )}
        <span className="text-sm text-muted-foreground">{filtered.length} deck{filtered.length === 1 ? "" : "s"}</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <FilterChip label="All legends" active={legend === ""} onClick={() => setLegend("")} />
        {legends.map((l) => (
          <FilterChip key={l} label={l} active={legend === l} onClick={() => setLegend(l)} />
        ))}
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
        {filtered.slice(0, shown).map((d) => (
          <DeckTile key={d.id} deck={d} onClick={() => { setActive(d); setOpen(true); }} />
        ))}
      </div>
      {filtered.length === 0 && <p className="py-10 text-center text-muted-foreground">No decks match.</p>}
      {filtered.length > shown && (
        <div className="text-center">
          <Button variant="outline" onClick={() => setShown(filtered.length)}>Show all {filtered.length} decks</Button>
        </div>
      )}

      <DeckDialog deck={active} event={event} open={open} onOpenChange={setOpen} />
    </section>
  );
}

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <Badge
      variant={active ? "default" : "outline"}
      onClick={onClick}
      className={cn(
        "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors",
        active ? "bg-[var(--rb-teal)] text-[#042a26] hover:bg-[var(--rb-teal)]" : "hover:text-foreground"
      )}
    >
      {label}
    </Badge>
  );
}
