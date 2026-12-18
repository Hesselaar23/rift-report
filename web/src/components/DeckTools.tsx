import { useEffect, useState } from "react";
import { Check, Copy, ShoppingCart } from "lucide-react";
import type { Deck } from "@/types";
import { deckText, massEntryUrl } from "@/lib/deckText";
import { affiliateUrl } from "@/lib/cards";
import { SITE } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { Price } from "./Price";
import { Button } from "@/components/ui/button";

/** Copy the list as text, and what the deck costs at TCGplayer. */
export function DeckTools({ deck }: { deck: Deck }) {
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(deckText(deck));
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  }

  const p = deck.price;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Button size="sm" variant="outline" onClick={copy}>
        {copied === "ok" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied === "ok" ? "Copied" : copied === "failed" ? "Couldn't copy" : "Copy decklist"}
      </Button>
      <Button size="sm" variant="outline" asChild>
        <a
          href={affiliateUrl(massEntryUrl(deck))}
          target="_blank"
          rel="sponsored noopener noreferrer"
          title="Opens TCGplayer's Mass Entry with the whole deck (sideboard included), ready to add to your cart. Affiliate link: a purchase supports this site, at no extra cost to you."
        >
          <ShoppingCart className="size-3.5" />
          Buy deck on TCGplayer
        </a>
      </Button>
      {p && p.usd > 0 && (
        <div className="text-sm">
          <span className="font-bold rb-gold">≈ <Price usd={p.usd} /></span>
          {p.sideboardUsd > 0 && <span className="text-muted-foreground"> + <Price usd={p.sideboardUsd} /> sideboard</span>}
          <span className="ml-2 text-[11px] text-muted-foreground">
            cheapest copies at TCGplayer market price{p.asOf ? `, ${fmtDate(p.asOf.slice(0, 10))}` : ""}
            {SITE.fx ? ` · euros at the ECB rate of ${fmtDate(SITE.fx.date)}` : ""}
            {p.missing + p.missingSideboard > 0 && ` · ${p.missing + p.missingSideboard} card${p.missing + p.missingSideboard === 1 ? "" : "s"} without a price`}
          </span>
        </div>
      )}
    </div>
  );
}
