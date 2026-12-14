import type { PlayedMatch } from "@/types";
import { topCutRoundName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PlayerLink } from "./PlayerLink";

const RESULT = { W: "Win", L: "Loss", D: "Draw" } as const;

/** Every match one player played at one event, round by round. */
export function MatchList({ matches, topCutRounds }: { matches: PlayedMatch[]; topCutRounds: number }) {
  if (!matches.length) return <p className="text-sm text-muted-foreground">No matches recorded.</p>;
  return (
    <ol className="grid gap-1 text-sm sm:grid-cols-2">
      {matches.map((m) => (
        <li key={`${m.stage}-${m.round}`} className="flex items-center gap-2 rounded-md border bg-card/60 px-2.5 py-1.5">
          <span className="w-24 shrink-0 text-[11px] uppercase tracking-wide text-muted-foreground">
            {m.stage === "top" ? topCutRoundName(m.round, topCutRounds) : `Round ${m.round}`}
          </span>
          <span className={cn("w-12 shrink-0 text-xs font-bold",
            m.result === "W" ? "rb-teal" : m.result === "L" ? "text-muted-foreground" : "rb-gold")}>
            {RESULT[m.result]}
          </span>
          <span className="min-w-0 flex-1 truncate">
            {m.bye ? <span className="italic text-muted-foreground">Bye</span> : (
              <>
                <span className="text-muted-foreground">vs </span>
                <PlayerLink name={m.opponent ?? "Unknown"} slug={m.opponentSlug} className="font-medium" />
              </>
            )}
          </span>
          {m.games && <span className="shrink-0 tabular-nums text-xs text-muted-foreground">{m.games}</span>}
        </li>
      ))}
    </ol>
  );
}
