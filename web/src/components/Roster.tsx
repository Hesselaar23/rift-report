import { useMemo, useState } from "react";
import type { EventDetail } from "@/types";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { PlayerLink } from "./PlayerLink";

export function Roster({ detail }: { detail: EventDetail }) {
  const [q, setQ] = useState("");
  const roster = detail.roster ?? [];
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return roster.filter((p) => !n || p.name.toLowerCase().includes(n));
  }, [roster, q]);

  return (
    <section className="space-y-4">
      {!detail.event.hasDecks && (
        <Card className="border-[color-mix(in_oklab,var(--rb-gold)_30%,transparent)] bg-[color-mix(in_oklab,var(--rb-gold)_7%,transparent)]">
          <div className="p-5 text-sm leading-relaxed text-muted-foreground">
            <span className="rb-gold font-semibold">Decklists aren't published yet.</span>{" "}
            Riot publishes legends and decklists in a "Top Decks" article after the event. Until then only the
            enrolled player list is public. This page updates itself every few hours, so the decks appear here once Riot
            publishes them.
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {detail.event.hasDecks ? "Full roster" : "Enrolled players"}{" "}
          <span className="text-sm font-normal text-muted-foreground">({roster.length})</span>
        </h2>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players…" className="pl-9" />
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2">
        {filtered.map((p, i) => (
          <Card key={p.name} className="flex-row items-center gap-2 px-3 py-2.5 text-sm">
            <span className="min-w-6 text-[11px] tabular-nums text-muted-foreground">{i + 1}</span>
            <PlayerLink name={p.name} slug={p.playerSlug} className={p.playerSlug ? "truncate font-semibold rb-teal" : "truncate"} />
          </Card>
        ))}
      </div>
      {filtered.length === 0 && <p className="py-10 text-center text-muted-foreground">No players match.</p>}
    </section>
  );
}
