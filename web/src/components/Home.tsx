import { useMemo, useState } from "react";
import type { PlayerResult, PlayerSummary, Tier } from "@/types";
import { SITE, usePlayers } from "@/lib/data";
import { artSrc } from "@/lib/cards";
import { baseLegend, TIER_LABEL, TIER_ORDER } from "@/lib/format";
import { href } from "@/lib/route";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EventGrid } from "./EventCard";
import { UpcomingEvents } from "./Upcoming";
import { TierBadge } from "./TierBadge";
import { Search } from "lucide-react";

const TOP8: Tier[] = ["t1", "t2", "t4", "t8"];
const isTop8 = (r: PlayerResult) => TOP8.includes(r.tier);
const byName = (a: string, b: string) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0);
const LIST = 10;
/** The rankings count Qualifiers and Championships only, not side events like the Nation Clash. */
const ranked = (p: PlayerSummary) => p.results.filter((r) => r.kind !== "SIDE");

const totalDecks = SITE.events.reduce((a, e) => a + e.deckCount, 0);

/** Legends ranked by top-8 finishes across every event (then wins, then decks). */
function metaOf(players: PlayerSummary[]) {
  const results = players.flatMap(ranked);
  const m = new Map<string, { legend: string; top8: number; wins: number; decks: number }>();
  for (const r of results) {
    if (!r.legend) continue;
    const s = m.get(r.legend) ?? { legend: r.legend, top8: 0, wins: 0, decks: 0 };
    s.decks++;
    if (isTop8(r)) s.top8++;
    if (r.tier === "t1") s.wins++;
    m.set(r.legend, s);
  }
  return [...m.values()]
    .filter((s) => s.top8 > 0)
    .sort((a, b) => b.top8 - a.top8 || b.wins - a.wins || b.decks - a.decks || byName(a.legend, b.legend))
    .slice(0, LIST);
}

/** Players ranked by top-8 finishes (then wins, then events). */
const consistentOf = (players: PlayerSummary[]) => players
  .map((p) => ({ p, results: ranked(p) }))
  .filter(({ results }) => results.length > 0)
  .map(({ p, results }) => {
    const top8 = results.filter(isTop8).length;
    return {
      p,
      top8,
      wins: results.filter((r) => r.tier === "t1").length,
      events: new Set(results.map((r) => r.eventSlug)).size,
      best: [...results].sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier])[0].tier,
      legends: [...new Set(results.map((r) => baseLegend(r.legend)).filter(Boolean))].slice(0, 3),
    };
  })
  .filter((x) => x.top8 > 0)
  .sort((a, b) => b.top8 - a.top8 || b.wins - a.wins || b.events - a.events || byName(a.p.name, b.p.name))
  .slice(0, LIST);

function PlayerSearch({ players }: { players: PlayerSummary[] | null }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n || !players) return [];
    return players.filter((p) => [p.name, ...p.handles].some((h) => h.toLowerCase().includes(n))).slice(0, 8);
  }, [q, players]);
  return (
    <div className="relative w-full sm:w-80">
      <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players…" className="pl-9" aria-label="Search players" />
      {q.trim() && (
        <Card className="absolute inset-x-0 top-full z-20 mt-1 gap-0 p-1">
          {!players ? <div className="px-3 py-2 text-sm text-muted-foreground">Loading players…</div> : hits.length ? hits.map((p) => (
            <a key={p.slug} href={href({ name: "player", slug: p.slug })} className="rounded-md px-3 py-2 text-sm hover:bg-muted">
              {p.name}
            </a>
          )) : <div className="px-3 py-2 text-sm text-muted-foreground">No players match.</div>}
        </Card>
      )}
    </div>
  );
}

function SectionTitle({ title, sub, more }: { title: string; sub?: string; more?: { label: string; to: string } }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      {more && <a href={more.to} className="text-sm font-semibold rb-teal hover:underline">{more.label} →</a>}
    </div>
  );
}

export function Home() {
  const { players, error } = usePlayers();
  const META = useMemo(() => (players ? metaOf(players) : []), [players]);
  const CONSISTENT = useMemo(() => (players ? consistentOf(players) : []), [players]);
  const status = error ?? (players ? null : "Loading…");
  const maxTop8 = META[0]?.top8 ?? 1;
  return (
    <div className="space-y-12">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.2em] rb-gold">Riftbound Organized Play</div>
          <h1 className="mt-2 text-4xl sm:text-5xl font-extrabold leading-none rb-title">Riftbound Regionals</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            <b className="text-foreground">{SITE.events.length}</b> events ·{" "}
            <b className="text-foreground">{SITE.playerCount}</b> players ·{" "}
            <b className="text-foreground">{totalDecks}</b> decklists. Updated every few hours from Riot's published results.
          </p>
        </div>
        <PlayerSearch players={players} />
      </header>

      {SITE.upcoming.length > 0 && (
        <section>
          <SectionTitle title="Upcoming events" sub="The next premier events Riot has announced. While one is on, its standings update every 5 minutes." />
          <UpcomingEvents />
        </section>
      )}

      <section>
        <SectionTitle title="Latest results" more={{ label: "All events", to: href({ name: "events" }) }} />
        <EventGrid events={SITE.events.slice(0, 8)} />
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section>
          <SectionTitle title="Meta across all events" sub="Legends by top-8 finishes" />
          <Card className="gap-0 p-2">
            {status && <p className="px-2 py-1.5 text-sm text-muted-foreground">{status}</p>}
            {META.map((s) => {
              const art = SITE.legendArt[s.legend];
              return (
                <div key={s.legend} className="flex items-center gap-3 rounded-lg px-2 py-1.5">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md bg-muted/40">
                    {art && <img {...artSrc(art, 80)} alt="" loading="lazy" className="size-full object-cover object-[50%_20%]" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{baseLegend(s.legend)}</span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        <b className="text-foreground">{s.top8}</b> top 8{s.wins ? ` · ${s.wins} win${s.wins > 1 ? "s" : ""}` : ""}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-gradient-to-r from-[var(--rb-teal)] to-[#5b8cff]" style={{ width: `${(100 * s.top8) / maxTop8}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </Card>
        </section>

        <section>
          <SectionTitle title="Most consistent players" sub="Most top-8 finishes" more={{ label: "All players", to: href({ name: "players" }) }} />
          <Card className="gap-0 p-2">
            {status && <p className="px-2 py-1.5 text-sm text-muted-foreground">{status}</p>}
            {CONSISTENT.map(({ p, top8, wins, best, legends }, i) => (
              <a key={p.slug} href={href({ name: "player", slug: p.slug })} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50">
                <span className="w-5 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold rb-teal">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{legends.join(" · ")}</span>
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  <b className="text-foreground">{top8}</b> top 8{wins ? ` · ${wins} win${wins > 1 ? "s" : ""}` : ""}
                </span>
                <TierBadge tier={best} className="hidden w-20 justify-center sm:inline-flex">{TIER_LABEL[best]}</TierBadge>
              </a>
            ))}
          </Card>
        </section>
      </div>
    </div>
  );
}
