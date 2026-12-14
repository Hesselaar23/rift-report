import { test } from "node:test";
import assert from "node:assert/strict";
import { deckText, usd } from "./deckText.ts";

test("deckText writes every section with counts and skips empty ones", () => {
  const text = deckText({
    legend: "Kennen, Heart of the Tempest",
    champion: "Kennen, Keeper of Balance",
    main: [{ n: 3, name: "Baron Nashor" }, { n: 1, name: "Gust" }],
    battlefields: [{ n: 1, name: "Minefield" }],
    runePool: [{ n: 12, name: "Chaos Rune" }],
    sideboard: [],
  });
  assert.equal(text, [
    "Legend:\n1 Kennen, Heart of the Tempest",
    "Champion:\n1 Kennen, Keeper of Balance",
    "MainDeck:\n3 Baron Nashor\n1 Gust",
    "Battlefields:\n1 Minefield",
    "Runes:\n12 Chaos Rune",
  ].join("\n\n") + "\n");
});

test("usd rounds big totals to dollars", () => {
  assert.equal(usd(21.2), "$21.20");
  assert.equal(usd(412.6), "$413");
});
