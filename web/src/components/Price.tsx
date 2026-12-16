import { SITE } from "@/lib/data";
import { eur, usd } from "@/lib/deckText";
import { cn } from "@/lib/utils";

/**
 * A TCGplayer dollar price shown in euros (at the ECB rate of the day), with the dollar price small
 * after it. Without a rate, dollars only.
 */
export function Price({ usd: amount, className }: { usd: number; className?: string }) {
  const fx = SITE.fx;
  if (!fx) return <span className={className}>{usd(amount)}</span>;
  return (
    <span className={cn("tabular-nums", className)} title={`${usd(amount)} at TCGplayer; €1 = ${usd(fx.usdPerEur)} (ECB, ${fx.date})`}>
      {eur(amount / fx.usdPerEur)}
      <span className="ml-1 text-[0.75em] font-normal text-muted-foreground">{usd(amount)}</span>
    </span>
  );
}
