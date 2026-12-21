import { useState } from "react";
import type { EventSummary } from "@/types";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { baseLegend, fmtDate, KIND_LABEL } from "@/lib/format";
import { useEventDetail } from "@/lib/data";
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

/** "Live · updated 14:05": the page fetches the event again every few minutes while it's going on. */
export function LivePill({ updatedAt }: { updatedAt: Date | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-300"
      title="This page refreshes the standings every 5 minutes while the event is going on">
      <span className="size-1.5 animate-pulse rounded-full bg-red-400" />
      Live{updatedAt && <span className="font-normal text-muted-foreground"> · updated {updatedAt.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>}
    </span>
  );
}

function ChampionValue({ e }: { e: EventSummary }) {
  return e.champion ? <PlayerLink name={e.champion.player} slug={e.champion.playerSlug} /> : <>—</>;
}

export function EventView({ summary }: { summary: EventSummary }) {
  const { detail, error, live, updatedAt } = useEventDetail(summary);
  // the event file is newer than the bundled summary while the event is going on
  const e = detail?.event ?? summary;
  const [deck, setDeck] = useState<Deck | null>(null);
  const [deckOpen, setDeckOpen] = useState(false);
  const openDeck = (id: string) => {
    const d = detail?.decks.find((x) => x.id === id);
    if (d) { setDeck(d); setDeckOpen(true); }
  };

  return (
    <EventContext.Provider value={e.slug}>
    <div className="space-y-8">
      <header>
        <div className="text-xs font-bold uppercase tracking-[0.2em] rb-gold">{KIND_LABEL[e.kind]}</div>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold leading-none rb-title">{e.name}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Pill icon={<CalendarDays className="size-3.5" />}>{fmtDate(e.date)}</Pill>
          {e.location && <Pill icon={<MapPin className="size-3.5" />}>{e.location}</Pill>}
          {live && <LivePill updatedAt={updatedAt} />}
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
              Riot Organized Play article{e.sourceUrl.includes("best-of") ? " (Best Ofs)" : " (Top Decks)"}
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
