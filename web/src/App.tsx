import { eventBySlug, usePlayers } from "@/lib/data";
import { href } from "@/lib/route";
import { useRoute } from "@/lib/useRoute";
import { EventView } from "@/components/EventView";
import { EventPlayerView } from "@/components/EventPlayerView";
import { Loading, NotFound } from "@/components/NotFound";
import { PlayersIndex } from "@/components/PlayersIndex";
import { PlayerPage } from "@/components/PlayerPage";
import { Home } from "@/components/Home";
import { EventsIndex } from "@/components/EventCard";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";
import { useEffect } from "react";
import { eventsTitle, eventTitle, homeTitle, notFoundTitle, playersTitle, playerTitle } from "@/lib/pageMeta";
import type { Route } from "@/lib/route";

/** The tab title for this page (player pages set theirs once they know the name). */
function useTitle(route: Route) {
  useEffect(() => {
    const ev = "slug" in route ? eventBySlug(route.slug) : undefined;
    let t = homeTitle;
    if (route.name === "events") t = eventsTitle;
    else if (route.name === "players") t = playersTitle;
    else if (route.name === "event") t = ev ? eventTitle(ev.name) : notFoundTitle;
    // player pages set their own title (they know the name); React runs this effect after theirs
    else if (route.name === "player") return;
    else if (route.name === "eventPlayer") { if (!ev) document.title = notFoundTitle; return; }
    else if (route.name === "notFound") t = notFoundTitle;
    document.title = t;
  }, [route]);
}

const pill = (active: boolean) =>
  cn(
    "shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap",
    active
      ? "border-transparent bg-gradient-to-b from-[var(--rb-gold2)] to-[var(--rb-gold)] text-[#241a06]"
      : "bg-card text-muted-foreground hover:text-foreground"
  );

function PlayerRoute({ slug }: { slug: string }) {
  const { players, error } = usePlayers();
  const name = players?.find((x) => x.slug === slug)?.name;
  useEffect(() => { document.title = name ? playerTitle(name) : players ? notFoundTitle : playersTitle; }, [name, players]);
  if (error) return <p className="py-10 text-center text-muted-foreground">{error}</p>;
  if (!players) return <Loading />;
  const p = players.find((x) => x.slug === slug);
  return p ? <PlayerPage player={p} /> : <NotFound what="player" />;
}

export default function App() {
  const route = useRoute();
  useTitle(route);

  let page: React.ReactNode;
  if (route.name === "home") page = <Home />;
  else if (route.name === "events") page = <EventsIndex />;
  else if (route.name === "event") {
    const e = eventBySlug(route.slug);
    page = e ? <EventView key={e.slug} summary={e} /> : <NotFound what="event" />;
  } else if (route.name === "eventPlayer") {
    const e = eventBySlug(route.slug);
    page = e ? <EventPlayerView key={`${e.slug}/${route.player}`} event={e} playerSlug={route.player} /> : <NotFound what="event" />;
  } else if (route.name === "players") page = <PlayersIndex />;
  else if (route.name === "player") {
    page = <PlayerRoute key={route.slug} slug={route.slug} />;
  }
  else page = <NotFound />;

  return (
    <TooltipProvider delayDuration={150}>
      <div className="min-h-dvh rb-app-bg">
        <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-3">
            <a href={href({ name: "home" })} className="flex shrink-0 items-center gap-2.5 font-extrabold tracking-tight" aria-label="Rift Report home">
              <Logo size={28} /> <span className="hidden sm:inline">Rift Report</span>
            </a>
            <nav className="ml-auto flex gap-1.5">
              <a href={href({ name: "home" })} className={pill(route.name === "home")}>Home</a>
              <a href={href({ name: "events" })} className={pill(route.name === "events" || route.name === "event" || route.name === "eventPlayer")}>Events</a>
              <a href={href({ name: "players" })} className={pill(route.name === "players" || route.name === "player")}>Players</a>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-5 py-8">{page}</main>

        <footer className="mt-10 border-t">
          <div className="mx-auto max-w-6xl px-5 py-6 text-xs leading-relaxed text-muted-foreground">
            Fan-made viewer over <b className="text-foreground/80">official Riot Organized Play</b> data (playriftbound.com),
            refreshed every few hours. Not affiliated with or endorsed by Riot Games. Riftbound and League of Legends are
            trademarks of Riot Games, Inc. Card prices are TCGplayer market prices; links to TCGplayer are affiliate
            links, so a purchase through one supports this site at no extra cost to you.
          </div>
        </footer>
      </div>
    </TooltipProvider>
  );
}
