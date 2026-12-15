import { useMemo, useState } from "react";
import type { PlayerSummary } from "@/types";
import { SITE, usePlayers } from "@/lib/data";
import { baseLegend, TIER_LABEL, TIER_ORDER } from "@/lib/format";
import { href } from "@/lib/route";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TierBadge } from "./TierBadge";
import { Search } from "lucide-react";

const LIMIT = 200;

type Row = { p: PlayerSummary; best: PlayerSummary["results"][number]; events: number; legends: string[]; search: string };

const rowsOf = (players: PlayerSummary[]): Row[] => players
  .map((p) => {
    const best = [...p.results].sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier])[0];
    return {
      p,
      best,
      events: new Set(p.results.map((r) => r.eventSlug)).size,
      legends: [...new Set(p.results.map((r) => baseLegend(r.legend)).filter(Boolean))],
      search: [p.name, ...p.handles].join("\n").toLowerCase(),
    };
  })
  .sort((a, b) =>
    TIER_ORDER[a.best.tier] - TIER_ORDER[b.best.tier] ||
    b.events - a.events ||
    (a.p.name.toLowerCase() < b.p.name.toLowerCase() ? -1 : a.p.name.toLowerCase() > b.p.name.toLowerCase() ? 1 : 0));

export function PlayersIndex() {
  const [q, setQ] = useState("");
  const { players, error } = usePlayers();
  const rows = useMemo(() => (players ? rowsOf(players) : []), [players]);
  const matches = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? rows.filter((r) => r.search.includes(n)) : rows;
  }, [q, rows]);

  return (
    <div className="space-y-6">
      <header>
        <div className="text-xs font-bold uppercase tracking-[0.2em] rb-gold">Players</div>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold leading-none rb-title">Every published result</h1>
        <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
          Everyone with a published deck or an official placement at a Regional Qualifier or Championship: {SITE.playerCount} players
          across {SITE.events.length} events. Events with official standings list every entrant; the others only the top finishers and decks Riot published.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players…" className="pl-9" autoFocus />
        </div>
        <span className="text-sm text-muted-foreground">{matches.length} player{matches.length === 1 ? "" : "s"}</span>
      </div>

      <div className="grid gap-2">
        {matches.slice(0, LIMIT).map(({ p, best, events, legends }) => (
          <a key={p.slug} href={href({ name: "player", slug: p.slug })} className="group">
            <Card className="flex-row flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors group-hover:border-ring/60">
              <span className="min-w-40 flex-1 font-semibold rb-teal group-hover:underline">{p.name}</span>
              <span className="text-xs text-muted-foreground">{legends.join(" · ")}</span>
              <span className="w-20 text-right text-xs text-muted-foreground">{events} event{events === 1 ? "" : "s"}</span>
              <TierBadge tier={best.tier} className="w-20 justify-center">{TIER_LABEL[best.tier]}</TierBadge>
            </Card>
          </a>
        ))}
      </div>
      {matches.length > LIMIT && (
        <p className="text-center text-sm text-muted-foreground">Showing {LIMIT} of {matches.length}; refine your search to see the rest.</p>
      )}
      {(error || !players) && <p className="py-10 text-center text-muted-foreground">{error ?? "Loading players…"}</p>}
      {players && matches.length === 0 && <p className="py-10 text-center text-muted-foreground">No players match.</p>}
    </div>
  );
}
