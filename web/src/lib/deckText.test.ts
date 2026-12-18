import { test } from "node:test";
import assert from "node:assert/strict";
import { buyList, deckText, massEntryUrl, usd } from "./deckText.ts";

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

test("buyList: every card once with its total, legend and champion included", () => {
  const deck = {
    legend: "Annie, Dark Child", champion: "Annie, Stubborn",
    main: [{ n: 3, name: "Cleave" }, { n: 2, name: "Annie, Stubborn" }],
    battlefields: [{ n: 1, name: "Zaun Warrens" }], runePool: [{ n: 6, name: "Fury Rune" }],
    sideboard: [{ n: 1, name: "Cleave" }, { n: 0, name: "Nothing" }],
  };
  assert.deepEqual(buyList(deck), ["1 Annie, Dark Child", "3 Annie, Stubborn", "4 Cleave", "1 Zaun Warrens", "6 Fury Rune"]);
  assert.equal(
    massEntryUrl(deck),
    "https://www.tcgplayer.com/massentry?productline=Riftbound%20League%20of%20Legends%20Trading%20Card%20Game&c=1%20Annie%2C%20Dark%20Child%7C%7C3%20Annie%2C%20Stubborn%7C%7C4%20Cleave%7C%7C1%20Zaun%20Warrens%7C%7C6%20Fury%20Rune",
  );
});
