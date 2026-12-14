import { useEffect, useMemo, useState } from "react";
import type { Deck, EventDetail, EventSummary, Standing } from "@/types";
import { loadEvent } from "@/lib/data";
import { EventContext } from "@/lib/eventContext";
import { baseLegend, fmtDate, topCutRoundName } from "@/lib/format";
import { fmtRec, gameScore, pct, playerStats } from "@/lib/playerStats";
import { href } from "@/lib/route";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardArt } from "./CardArt";
import { DeckCards, DeckDialog } from "./DeckDialog";
import { LegendName } from "./LegendName";
import { PlayerLink } from "./PlayerLink";
import { Stat } from "./EventView";
import { TierBadge } from "./TierBadge";

const RESULT = { W: "Win", L: "Loss", D: "Draw" } as const;

/** One player at one event: finish, stats, every match with the opponent's legend and finish, and the deck. */
export function EventPlayerView({ event: e, playerSlug }: { event: EventSummary; playerSlug: string }) {
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [oppDeck, setOppDeck] = useState<Deck | null>(null);
  const [oppOpen, setOppOpen] = useState(false);

  useEffect(() => {
    let live = true;
    loadEvent(e.slug).then((d) => live && setDetail(d), (err: Error) => live && setError(err.message));
    return () => { live = false; };
  }, [e.slug]);

  const row = detail?.standings?.find((s) => s.playerSlug === playerSlug) ?? null;
  const deck = detail?.decks.find((d) => (row?.deckId ? d.id === row.deckId : d.playerSlug === playerSlug)) ?? null;
  const stats = useMemo(
    () => (row && detail?.standings ? playerStats(row, detail.standings, detail.rounds?.day1 ?? null) : null),
    [row, detail],
  );
  const name = row?.player ?? deck?.player ?? null;
  const openDeck = (id: string) => {
    const d = detail?.decks.find((x) => x.id === id);
    if (d) { setOppDeck(d); setOppOpen(true); }
  };

  const back = (
    <a href={href({ name: "event", slug: e.slug })} className="text-xs font-bold uppercase tracking-[0.2em] rb-gold hover:underline">
      ← {e.name}
    </a>
  );
  if (error) return <div className="space-y-4">{back}<Card className="p-5 text-sm text-destructive">Couldn't load this event: {error}</Card></div>;
  if (!detail) {
    return (
      <div className="space-y-4" aria-busy="true">
        {back}
        <Card className="h-40 animate-pulse bg-muted/40" />
        <Card className="h-64 animate-pulse bg-muted/40" />
      </div>
    );
  }
  if (!name) {
    return (
      <div className="space-y-4">
        {back}
        <Card className="p-5 text-sm text-muted-foreground">
          No results for this player at {e.name}.{" "}
          <a className="underline hover:text-foreground" href={href({ name: "player", slug: playerSlug })}>See all their events</a>
        </Card>
      </div>
    );
  }

  const legend = row?.legend ?? deck?.legend ?? null;
  const legendImg = row?.legendImg ?? deck?.legendImg;
  const placement = row?.placement ?? deck?.placement ?? "";
  const tier = row?.tier ?? deck?.tier ?? "d1";
  const field = detail.standings?.length ?? e.standingsCount ?? null;
  const topCutRounds = detail.bracket?.length ?? 0;

  return (
    <EventContext.Provider value={e.slug}>
      <div className="space-y-8">
        <header className="flex items-end gap-5">
          {legendImg && <CardArt name={legend ?? ""} img={legendImg} width={160} className="hidden w-28 shrink-0 sm:block" />}
          <div className="min-w-0 flex-1">
            {back}
            <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold leading-none rb-title">{name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              <TierBadge tier={tier}>{placement}</TierBadge>
              {legend ? <span className="font-semibold"><LegendName legend={legend} /></span> : <span className="text-muted-foreground">Legend not listed</span>}
              <span className="text-muted-foreground">{fmtDate(e.date)}{e.location ? ` · ${e.location}` : ""}</span>
            </div>
            <a href={href({ name: "player", slug: playerSlug })} className="mt-2 inline-block text-sm rb-teal hover:underline">
              All of {name}'s events →
            </a>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat k="Finish" v={row ? `#${row.rank}` : deck?.overallRank ? `#${deck.overallRank}` : "—"} sub={field ? `of ${field}` : undefined} highlight />
          <Stat k="Swiss record" v={row?.record ?? "—"} sub={row ? `${row.points} pts` : undefined} />
          <Stat k="Games" v={stats && stats.gamesWon + stats.gamesLost ? `${stats.gamesWon}-${stats.gamesLost}` : "—"} sub={stats?.gameWinPct != null ? pct(stats.gameWinPct) : undefined} />
          <Stat k="Opponents' win %" v={pct(stats?.oppMatchWinPct ?? null)} />
          {stats?.stages.map((s) => <Stat key={s.key} k={s.label} v={fmtRec(s.rec)} />)}
          {stats && <Stat k="Match win %" v={pct(stats.matchWinPct)} />}
        </section>

        {row && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Matches</h2>
            <Card className="overflow-hidden p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Round</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead>Games</TableHead>
                    <TableHead>Opponent</TableHead>
                    <TableHead className="hidden sm:table-cell">Legend</TableHead>
                    <TableHead className="hidden md:table-cell">Their finish</TableHead>
                    <TableHead className="text-right">Deck</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {row.matches.map((m) => {
                    const opp: Standing | undefined = m.opponent ? stats?.byName.get(m.opponent) : undefined;
                    const day2Start = detail.rounds?.day1 != null && m.stage === "swiss" && m.round === detail.rounds.day1 + 1;
                    const topStart = m.stage === "top" && m.round === 1;
                    return (
                      <TableRow key={`${m.stage}-${m.round}`} className={cn((day2Start || topStart) && "border-t-2 border-t-[color-mix(in_oklab,var(--rb-gold)_40%,transparent)]")}>
                        <TableCell className="whitespace-nowrap text-xs uppercase tracking-wide text-muted-foreground">
                          {m.stage === "top" ? topCutRoundName(m.round, topCutRounds) : `Round ${m.round}`}
                        </TableCell>
                        <TableCell className={cn("font-bold", m.result === "W" ? "rb-teal" : m.result === "L" ? "text-muted-foreground" : "rb-gold")}>
                          {RESULT[m.result]}
                        </TableCell>
                        <TableCell className="tabular-nums text-muted-foreground">{gameScore(m.games) ? m.games : "—"}</TableCell>
                        <TableCell className="font-medium">
                          {m.bye ? <span className="italic text-muted-foreground">Bye</span> : (
                            <>
                              <PlayerLink name={m.opponent ?? "Unknown"} slug={opp?.playerSlug ?? m.opponentSlug} className="rb-teal" />
                              {opp && <span className="ml-1.5 text-xs text-muted-foreground sm:hidden">{opp.legend ? baseLegend(opp.legend) : ""}</span>}
                            </>
                          )}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          {opp?.legend ? <LegendName legend={opp.legend} short /> : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell className="hidden md:table-cell whitespace-nowrap">
                          {opp ? (
                            <>
                              <TierBadge tier={opp.tier}>{opp.placement}</TierBadge>
                              <span className="ml-2 text-xs tabular-nums text-muted-foreground">#{opp.rank} · {opp.record}</span>
                            </>
                          ) : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          {opp?.deckId && (
                            <Button size="sm" variant="outline" onClick={() => openDeck(opp.deckId!)}>Deck</Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          </section>
        )}

        {stats && stats.vsLegend.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Against each legend</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {stats.vsLegend.map((r) => (
                <Card key={r.legend} className="flex-row items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0 truncate font-medium"><LegendName legend={r.legend} short /></span>
                  <span className="shrink-0 text-sm tabular-nums">
                    <b className={r.w > r.l ? "rb-teal" : r.l > r.w ? "text-muted-foreground" : "rb-gold"}>{fmtRec(r)}</b>
                    {r.gamesWon + r.gamesLost > 0 && <span className="ml-2 text-xs text-muted-foreground">games {r.gamesWon}-{r.gamesLost}</span>}
                  </span>
                </Card>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">
            Deck{deck?.champion && <span className="ml-2 text-sm font-normal text-muted-foreground">Champion: {deck.champion}</span>}
          </h2>
          {deck ? (
            <Card className="p-4 sm:p-5"><DeckCards deck={deck} event={e} /></Card>
          ) : (
            <Card className="p-5 text-sm text-muted-foreground">
              {e.inProgress ? "Decklists are published when the event is over." : "This player's decklist wasn't published."}
            </Card>
          )}
        </section>

        <DeckDialog deck={oppDeck} event={e} open={oppOpen} onOpenChange={setOppOpen} />
      </div>
    </EventContext.Provider>
  );
}
