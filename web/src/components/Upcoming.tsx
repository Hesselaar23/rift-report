import type { UpcomingEvent } from "@/types";
import { isUnderway, upcomingEvents } from "@/lib/data";
import { countdown, fmtDateRange, KIND_BADGE, localToday } from "@/lib/format";
import { href } from "@/lib/route";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { MapPin } from "lucide-react";

function UpcomingCard({ u, today }: { u: UpcomingEvent; today: string }) {
  const live = isUnderway(u, today);
  const link = u.eventSlug ? { href: href({ name: "event", slug: u.eventSlug }) }
    : u.source ? { href: u.source, target: "_blank", rel: "noreferrer" } : null;
  const body = (
    <Card className={cn("h-full gap-1 p-4 transition-all", link && "group-hover:-translate-y-0.5 group-hover:border-ring/60 group-hover:shadow-lg",
      live && "border-red-500/50 bg-red-500/5")}>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rb-gold">{KIND_BADGE[u.kind]}</span>
        {live ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-red-300">
            <span className="size-1.5 animate-pulse rounded-full bg-red-400" />Live now
          </span>
        ) : (
          <span className="text-[11px] text-muted-foreground">{countdown(u.start, today)}</span>
        )}
      </div>
      <div className="mt-1 text-lg font-extrabold leading-tight group-hover:underline">{u.city}</div>
      <div className="text-sm font-semibold">{fmtDateRange(u.start, u.end)}</div>
      <div className="flex items-start gap-1 text-xs text-muted-foreground">
        <MapPin className="mt-px size-3 shrink-0" />
        <span>{[u.venue, u.location].filter(Boolean).join(" · ")}</span>
      </div>
      <div className="mt-auto flex flex-wrap gap-x-2 pt-1 text-[11px] text-muted-foreground">
        {u.set && <span>Set: {u.set}</span>}
        {!u.confirmed && <span className="font-semibold rb-gold">Not confirmed by Riot yet</span>}
      </div>
    </Card>
  );
  return link ? <a {...link} className="group block h-full" title={u.name}>{body}</a> : <div className="h-full" title={u.name}>{body}</div>;
}

/** The next five announced events, soonest first; one going on now is marked live. */
export function UpcomingEvents() {
  const today = localToday();
  const events = upcomingEvents(5, today);
  if (!events.length) return null;
  return (
    // a row that scrolls sideways on small screens, five columns on large ones
    <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible">
      {events.map((u) => (
        <div key={u.slug} className="w-[min(72vw,240px)] shrink-0 snap-start lg:w-auto">
          <UpcomingCard u={u} today={today} />
        </div>
      ))}
    </div>
  );
}
