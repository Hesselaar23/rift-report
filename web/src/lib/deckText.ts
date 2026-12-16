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

export const eur = (x: number) =>
  x.toLocaleString("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: x >= 100 ? 0 : 2 });

export const usd = (x: number) =>
  x.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: x >= 100 ? 0 : 2 });
