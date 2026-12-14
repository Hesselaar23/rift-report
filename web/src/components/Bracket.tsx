import type { BracketRound, BracketSide } from "@/types";
import { Card } from "@/components/ui/card";
import { artSrc } from "@/lib/cards";
import { baseLegend } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Trophy } from "lucide-react";
import { PlayerLink } from "./PlayerLink";

/**
 * Top cut as a bracket. A grid with one row per first-round match: a match in round r spans 2^r rows,
 * so it sits centred between the two matches that feed it. Connector lines live in the 2rem column gap.
 */
export function Bracket({ rounds, onOpenDeck }: { rounds: BracketRound[]; onOpenDeck?: (deckId: string) => void }) {
  const first = rounds[0]?.matches.length ?? 0;
  if (!first) return null;
  const final = rounds[rounds.length - 1].matches[0];
  const champion = final?.sides.find((s) => s.winner) ?? null;
  const cols = rounds.length + 1;

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Top {first * 2}</h2>
      <div className="overflow-x-auto pb-2">
        <div
          className="grid gap-x-8"
          style={{
            gridTemplateColumns: `repeat(${rounds.length}, minmax(210px, 1fr)) minmax(170px, 0.8fr)`,
            gridTemplateRows: `auto repeat(${first}, minmax(0, 1fr))`,
            minWidth: cols * 220,
          }}
        >
          {rounds.map((r, ri) => (
            <div key={r.name} className="pb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
              style={{ gridColumn: ri + 1, gridRow: 1 }}>
              {r.name}
            </div>
          ))}
          <div className="pb-2 text-[11px] font-bold uppercase tracking-wider rb-gold" style={{ gridColumn: cols, gridRow: 1 }}>
            Champion
          </div>

          {rounds.map((r, ri) => {
            const span = 2 ** ri;
            return r.matches.map((m, mi) => (
              <div key={`${ri}-${mi}`} className="relative flex items-center py-1.5"
                style={{ gridColumn: ri + 1, gridRow: `${2 + mi * span} / span ${span}` }}>
                {/* line in from the previous round */}
                {ri > 0 && <span className="absolute -left-4 top-1/2 w-4 border-t border-border" />}
                {/* line out to the next round (or the champion), joining this match's pair */}
                <span className="absolute -right-4 top-1/2 w-4 border-t border-border" />
                {ri < rounds.length - 1 && (
                  <span className={cn("absolute -right-4 h-1/2 w-4 border-r border-border", mi % 2 === 0 ? "top-1/2" : "top-0")} />
                )}
                <Card className="w-full gap-0 overflow-hidden p-0">
                  {m.sides.map((s, si) => (
                    <Side key={si} side={s} done={m.status === "COMPLETED"} divider={si > 0} onOpenDeck={onOpenDeck} />
                  ))}
                  {m.sides.length === 0 && <div className="px-3 py-4 text-xs text-muted-foreground">To be decided</div>}
                </Card>
              </div>
            ));
          })}

          <div className="relative flex items-center py-1.5" style={{ gridColumn: cols, gridRow: `2 / span ${first}` }}>
            <span className="absolute -left-4 top-1/2 w-4 border-t border-border" />
            <Card className="w-full items-center gap-2 border-[color-mix(in_oklab,var(--rb-gold)_35%,transparent)] bg-[color-mix(in_oklab,var(--rb-gold)_8%,transparent)] p-4 text-center">
              {champion?.legendImg ? (
                // wrapped: Card styles a first-child <img> as a full-width header image
                <div className="shrink-0">
                  <img {...artSrc(champion.legendImg, 96)} alt="" loading="lazy" decoding="async"
                    className="size-16 rounded-full object-cover object-[50%_20%] ring-2 ring-[var(--rb-gold)]" />
                </div>
              ) : (
                <Trophy className="size-8 rb-gold" />
              )}
              {champion?.name ? (
                <>
                  <PlayerLink name={champion.name} slug={champion.playerSlug} className="text-base font-extrabold rb-gold" />
                  {champion.legend && <span className="text-xs text-muted-foreground">{baseLegend(champion.legend)}</span>}
                </>
              ) : (
                <span className="text-sm text-muted-foreground">To be decided</span>
              )}
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
}

function Side({ side: s, done, divider, onOpenDeck }: {
  side: BracketSide; done: boolean; divider: boolean; onOpenDeck?: (deckId: string) => void;
}) {
  const lost = done && !s.winner;
  return (
    <div className={cn("flex items-center gap-2 px-2.5 py-2 text-sm", divider && "border-t", s.winner && "bg-[color-mix(in_oklab,var(--rb-gold)_7%,transparent)]")}>
      <span className="w-4 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{s.seed ?? ""}</span>
      {s.legendImg ? (
        <img {...artSrc(s.legendImg, 48)} alt="" loading="lazy" decoding="async"
          className={cn("size-7 shrink-0 rounded-full object-cover object-[50%_20%]", lost && "opacity-50 grayscale")} />
      ) : (
        <span className="size-7 shrink-0 rounded-full bg-muted" />
      )}
      <span className="min-w-0 flex-1 leading-tight">
        <PlayerLink name={s.name ?? "TBD"} slug={s.playerSlug}
          className={cn("block truncate", s.winner ? "font-bold text-foreground" : lost ? "text-muted-foreground" : "font-semibold")} />
        {s.legend && (
          s.deckId && onOpenDeck ? (
            <button type="button" onClick={() => onOpenDeck(s.deckId!)} title="Show deck"
              className="block max-w-full truncate text-left text-[11px] text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground">
              {baseLegend(s.legend)} · deck
            </button>
          ) : <span className="block truncate text-[11px] text-muted-foreground">{baseLegend(s.legend)}</span>
        )}
      </span>
      <span className={cn("w-4 text-right font-bold tabular-nums", s.winner ? "rb-gold" : "text-muted-foreground")}>{done || s.wins ? s.wins : ""}</span>
    </div>
  );
}
