import { useEffect, useState } from "react";
import type { EventDetail, EventSummary } from "@/types";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { baseLegend, fmtDate, KIND_LABEL } from "@/lib/format";
import { loadEvent } from "@/lib/data";
import { Roster } from "./Roster";
import { Standings } from "./Standings";
import { Bracket } from "./Bracket";
import { DeckDialog } from "./DeckDialog";
import type { Deck } from "@/types";
import { LegendMeta } from "./LegendMeta";
import { Matchups } from "./Matchups";
import { DeckGrid } from "./DeckGrid";
import { CalendarDays, MapPin } from "lucide-react";
import { PlayerLink } from "./PlayerLink";
import { EventContext } from "@/lib/eventContext";

export function Stat({ k, v, sub, highlight }: { k: string; v: React.ReactNode; sub?: string; highlight?: boolean }) {
  return (
    <Card className={cn("gap-0 p-4", highlight && "border-[color-mix(in_oklab,var(--rb-gold)_35%,transparent)] bg-[color-mix(in_oklab,var(--rb-gold)_8%,transparent)]")}>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{k}</div>
      <div className={cn("mt-1 text-2xl font-extrabold leading-tight", highlight && "rb-gold")}>
        {v}{sub && <span className="text-sm font-semibold text-muted-foreground"> {sub}</span>}
      </div>
    </Card>
  );
}

export function Pill({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
      {icon}{children}
    </span>
  );
}

function ChampionValue({ e }: { e: EventSummary }) {
  return e.champion ? <PlayerLink name={e.champion.player} slug={e.champion.playerSlug} /> : <>—</>;
}

export function EventView({ summary: e }: { summary: EventSummary }) {
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [deckOpen, setDeckOpen] = useState(false);
  const openDeck = (id: string) => {
    const d = detail?.decks.find((x) => x.id === id);
    if (d) { setDeck(d); setDeckOpen(true); }
  };
  useEffect(() => {
    let live = true;
    loadEvent(e.slug).then((d) => live && setDetail(d), (err: Error) => live && setError(err.message));
    return () => { live = false; };
  }, [e.slug]);

  return (
    <EventContext.Provider value={e.slug}>
    <div className="space-y-8">
      <header>
        <div className="text-xs font-bold uppercase tracking-[0.2em] rb-gold">{KIND_LABEL[e.kind]}</div>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold leading-none rb-title">{e.name}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Pill icon={<CalendarDays className="size-3.5" />}>{fmtDate(e.date)}</Pill>
          {e.location && <Pill icon={<MapPin className="size-3.5" />}>{e.location}</Pill>}
        </div>

        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {e.hasDecks || e.standingsCount != null ? (
            <>
              <Stat k="Champion" v={<ChampionValue e={e} />} highlight />
              <Stat k="Winning legend" v={e.champion?.legend ? baseLegend(e.champion.legend) : "—"} />
              <Stat k="Published decks" v={e.hasDecks ? e.deckCount : e.inProgress ? "Event in progress" : e.decksPrivate ? "Not public" : "Not yet published"} />
              <Stat k={e.standingsCount != null ? "Players" : e.rosterCount != null ? "Players enrolled" : "Legends in top decks"}
                v={e.standingsCount ?? e.rosterCount ?? (detail ? detail.legendSpotlight.length : "…")} />
            </>
          ) : (
            <>
              <Stat k="Players enrolled" v={e.rosterCount ?? "—"} highlight />
              <Stat k="Decklists" v="Not yet published" />
            </>
          )}
        </div>
      </header>

      {error && <Card className="p-5 text-sm text-destructive">Couldn't load this event's details: {error}</Card>}
      {!detail && !error && (
        <div className="space-y-3" aria-busy="true">
          <Card className="h-40 animate-pulse bg-muted/40" />
          <Card className="h-64 animate-pulse bg-muted/40" />
        </div>
      )}
      {detail && (
        <>
          {detail.bracket && <Bracket rounds={detail.bracket} onOpenDeck={openDeck} />}
          {detail.legendMeta.length > 0 && <LegendMeta legendMeta={detail.legendMeta} />}
          {detail.standings && <Matchups standings={detail.standings} />}
          {detail.decks.length > 0 && <DeckGrid decks={detail.decks} event={e} />}
          {detail.standings && <Standings detail={detail} onOpenDeck={openDeck} />}
          <DeckDialog deck={deck} event={e} open={deckOpen} onOpenChange={setDeckOpen} />
          {/* a roster has no results to show per player: its names go to the player's own page */}
          {detail.roster && !detail.standings && (
            <EventContext.Provider value={null}><Roster detail={detail} /></EventContext.Provider>
          )}
        </>
      )}

      {(e.sourceUrl || e.standingsUrl) && (
        <p className="text-xs text-muted-foreground">
          Source:{" "}
          {e.sourceUrl && (
            <a className="underline hover:text-foreground" href={e.sourceUrl} target="_blank" rel="noopener">
              Riot Organized Play: Top Decks article
            </a>
          )}
          {e.sourceUrl && e.standingsUrl && " · "}
          {e.standingsUrl && (
            <a className="underline hover:text-foreground" href={e.standingsUrl} target="_blank" rel="noopener">
              official event page (standings)
            </a>
          )}
        </p>
      )}
    </div>
    </EventContext.Provider>
  );
}
