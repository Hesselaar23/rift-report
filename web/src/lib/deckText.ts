// A deck as plain text, in the "Legend: / Champion: / MainDeck: / Battlefields: / Runes: / Sideboard:"
// layout players paste into deck builders and event registration.
import type { CardLine, Deck } from "../types.ts";

export function deckText(deck: Pick<Deck, "legend" | "champion" | "main" | "battlefields" | "runePool" | "sideboard">): string {
  const lines = (cards: CardLine[]) => cards.map((c) => `${c.n} ${c.name}`);
  const sections: [string, string[]][] = [
    ["Legend", deck.legend ? [`1 ${deck.legend}`] : []],
    ["Champion", deck.champion ? [`1 ${deck.champion}`] : []],
    ["MainDeck", lines(deck.main)],
    ["Battlefields", lines(deck.battlefields)],
    ["Runes", lines(deck.runePool)],
    ["Sideboard", lines(deck.sideboard)],
  ];
  return sections
    .filter(([, l]) => l.length)
    .map(([title, l]) => `${title}:\n${l.join("\n")}`)
    .join("\n\n") + "\n";
}

/** Every card of the deck once with its total count (legend, champion, main deck, battlefields, runes
 *  and sideboard), as "3 Cleave". */
export function buyList(deck: Pick<Deck, "legend" | "champion" | "main" | "battlefields" | "runePool" | "sideboard">): string[] {
  const counts = new Map<string, number>();
  const add = (n: number, name: string) => counts.set(name, (counts.get(name) ?? 0) + n);
  if (deck.legend) add(1, deck.legend);
  if (deck.champion) add(1, deck.champion);
  for (const c of [...deck.main, ...deck.battlefields, ...deck.runePool, ...deck.sideboard]) if (c.n > 0) add(c.n, c.name);
  return [...counts].map(([name, n]) => `${n} ${name}`);
}

/** TCGplayer's Mass Entry with the deck filled in, ready to add to the cart (the cheapest copies). */
export function massEntryUrl(deck: Parameters<typeof buyList>[0]): string {
  return `https://www.tcgplayer.com/massentry?productline=${encodeURIComponent("Riftbound League of Legends Trading Card Game")}&c=${encodeURIComponent(buyList(deck).join("||"))}`;
}

export const eur = (x: number) =>
  x.toLocaleString("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: x >= 100 ? 0 : 2 });

export const usd = (x: number) =>
  x.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: x >= 100 ? 0 : 2 });
