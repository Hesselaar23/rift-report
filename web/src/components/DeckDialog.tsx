import type { CardLine, Deck, EventSummary } from "@/types";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { TierBadge } from "./TierBadge";
import { PlayerLink } from "./PlayerLink";
import { CardArt } from "./CardArt";
import { InferredMark, splitLegend } from "./LegendName";
import { DeckTools } from "./DeckTools";
import { byCost } from "@/lib/cards";

const total = (cards: CardLine[]) => cards.reduce((a, c) => a + (c.n || 0), 0);

/** One deck section as a grid of card images. `min` is the smallest card width in px. */
function CardSection({ title, cards, min, width, className }: {
  title: string;
  cards: CardLine[];
  min: number;
  width: number;
  className?: string;
}) {
  if (!cards?.length) return null;
  return (
    <section className={className}>
      <h4 className="mb-2.5 flex items-baseline gap-2 text-[11px] font-semibold uppercase tracking-wider rb-gold">
        {title} <span className="text-muted-foreground">{total(cards)}</span>
      </h4>
      <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))` }}>
        {cards.map((c, i) => (
          <CardArt key={`${c.name}-${i}`} name={c.name} img={c.img} land={c.land} n={c.n} versions={c.versions} width={width} />
        ))}
      </div>
    </section>
  );
}

/** A deck's cards by section, with where the list came from. */
export function DeckCards({ deck, event, className, withLegend }: {
  deck: Deck;
  event: EventSummary;
  className?: string;
  /** show the legend and chosen champion too (the dialog has them in its header) */
  withLegend?: boolean;
}) {
  const heads = withLegend ? [
    deck.legend && { title: "Legend", name: deck.legend, img: deck.legendImg },
    deck.champion && { title: "Chosen champion", name: deck.champion, img: deck.championImg },
  ].filter((x): x is { title: string; name: string; img: string | undefined } => Boolean(x)) : [];
  return (
    <div className={cn("space-y-6", className)}>
      <DeckTools deck={deck} />
      {heads.length > 0 && (
        <div className="flex flex-wrap gap-6">
          {heads.map((h) => (
            <section key={h.title}>
              <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider rb-gold">{h.title}</h4>
              <CardArt name={h.name} img={h.img} width={180} className="w-32 sm:w-36" />
              <p className="mt-1.5 max-w-36 text-xs text-muted-foreground">{h.name}</p>
            </section>
          ))}
        </div>
      )}
      <CardSection title="Main deck" cards={byCost(deck.main)} min={92} width={180} />
      <div className={cn("grid gap-6", deck.sideboard.length > 0 && "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]")}>
        <div className="space-y-6">
          <CardSection title="Battlefields" cards={deck.battlefields} min={150} width={240} />
          <CardSection title="Rune pool" cards={deck.runePool} min={72} width={120} />
        </div>
        <CardSection title="Sideboard" cards={byCost(deck.sideboard)} min={84} width={150} />
      </div>
      {(deck.fromEventPage ? event.standingsUrl : event.sourceUrl) && (
        <p className="text-[11px] text-muted-foreground">
          {deck.fromEventPage ? "Decklist as submitted on the " : "Decklist from "}
          <a className="underline hover:text-foreground" href={(deck.fromEventPage ? event.standingsUrl : event.sourceUrl)!} target="_blank" rel="noopener">
            {deck.fromEventPage ? "official event page" : "Riot's article"}
          </a>
          {deck.bestOf && (deck.fromEventPage ? "; picked for Riot's Best Ofs" : ", picked for its Best Ofs")}
          ; card art from Riot's official card gallery.
        </p>
      )}
    </div>
  );
}

export function DeckDialog({ deck, event, open, onOpenChange }: {
  deck: Deck | null;
  event: EventSummary;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  if (!deck) return null;
  const { name: legendName, sub: legendSub } = splitLegend(deck.legend);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // flex column: the scroll area takes whatever height the header leaves (header height varies on phones)
        className="flex max-h-[94dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(1240px,calc(100vw-2rem))]"
        // don't focus the first card on open (that would pop up its name caption)
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader className="flex-row items-end gap-4 space-y-0 border-b p-4 sm:p-5">
          <div className="flex shrink-0 gap-2.5">
            {deck.legendImg && <CardArt name={deck.legend} img={deck.legendImg} width={120} className="w-20 sm:w-28" />}
            {deck.championImg && <CardArt name={deck.champion} img={deck.championImg} width={120} className="w-20 sm:w-28" />}
          </div>
          <div className="min-w-0 flex-1">
            <TierBadge tier={deck.tier} className="mb-2">{deck.placement}</TierBadge>
            <DialogTitle className="text-xl sm:text-2xl">
              {legendName || <span className="italic text-muted-foreground">Legend not listed</span>}
              {deck.legendInferred && <InferredMark />}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {[legendSub, deck.champion && `Champion: ${deck.champion}`].filter(Boolean).join(" · ")}
            </DialogDescription>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 text-sm">
              <span className="font-semibold rb-teal"><PlayerLink name={deck.player} slug={deck.playerSlug} /></span>
              {deck.overallRank && <span className="font-bold rb-gold">#{deck.overallRank} overall</span>}
              <span className="text-xs text-muted-foreground">{event.name}</span>
            </div>
          </div>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <DeckCards deck={deck} event={event} className="p-4 sm:p-5" />
        </div>
      </DialogContent>
    </Dialog>
  );
}
