import type { EventSummary } from "@/types";
import { SITE } from "@/lib/data";
import { artSrc } from "@/lib/cards";
import { baseLegend, fmtDate, KIND_LABEL } from "@/lib/format";
import { href } from "@/lib/route";
import { Card } from "@/components/ui/card";
import { Trophy, Users } from "lucide-react";

export function EventCard({ e }: { e: EventSummary }) {
  const art = e.champion?.legend ? SITE.legendArt[e.champion.legend] : undefined;
  return (
    <a href={href({ name: "event", slug: e.slug })} className="group block">
      <Card className="h-full gap-0 overflow-hidden p-0 transition-all group-hover:-translate-y-0.5 group-hover:border-ring/60 group-hover:shadow-lg">
        <div className="relative h-36 overflow-hidden bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--rb-gold)_18%,transparent),transparent_70%)]">
          {art ? (
            <img {...artSrc(art, 360)} alt="" loading="lazy" decoding="async"
              className="size-full object-cover object-[50%_22%] [mask-image:linear-gradient(to_bottom,black_50%,transparent)]" />
          ) : (
            <div className="flex size-full items-center justify-center text-muted-foreground">
              <Users className="size-10 opacity-40" />
            </div>
          )}
          <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rb-gold">
            {e.kind === "RC" ? "Championship" : e.kind === "SIDE" ? "Side event" : "Qualifier"}
          </span>
        </div>
        <div className="space-y-1.5 p-4 pt-2">
          <div className="text-base font-extrabold leading-tight group-hover:underline">{e.name}</div>
          <div className="text-xs text-muted-foreground">
            {fmtDate(e.date)}{e.location ? ` · ${e.location}` : ""}
          </div>
          {e.champion ? (
            <div className="flex items-center gap-1.5 pt-1 text-sm">
              <Trophy className="size-3.5 shrink-0 rb-gold" />
              <span className="truncate font-semibold rb-teal">{e.champion.player}</span>
              {e.champion.legend && <span className="truncate text-muted-foreground">· {baseLegend(e.champion.legend)}</span>}
            </div>
          ) : (
            <div className="pt-1 text-sm font-semibold rb-gold">{e.inProgress ? "In progress" : "Decks not published yet"}</div>
          )}
          <div className="text-xs text-muted-foreground">
            {[e.hasDecks && `${e.deckCount} decklists`, (e.standingsCount ?? e.rosterCount) != null && `${e.standingsCount ?? e.rosterCount} players`].filter(Boolean).join(" · ") || KIND_LABEL[e.kind]}
          </div>
        </div>
      </Card>
    </a>
  );
}

export function EventGrid({ events }: { events: EventSummary[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
      {events.map((e) => <EventCard key={e.slug} e={e} />)}
    </div>
  );
}

export function EventsIndex() {
  return (
    <div className="space-y-6">
      <header>
        <div className="text-xs font-bold uppercase tracking-[0.2em] rb-gold">Events</div>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold leading-none rb-title">Every Regional</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {SITE.events.length} Regional Qualifiers, Championships and side events with published results, newest first.
        </p>
      </header>
      <EventGrid events={SITE.events} />
    </div>
  );
}
