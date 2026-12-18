import { test } from "node:test";
import assert from "node:assert/strict";
import { artUrl, byCost, needsRotation } from "./cards.ts";

test("artUrl asks Riot's CDN for a resized webp", () => {
  assert.equal(artUrl("abc-744x1039.png", 200), "https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/abc-744x1039.png?accountingTag=RB&w=200&fm=webp");
});

test("a landscape card stored as an upright file needs rotating; others don't", () => {
  assert.equal(needsRotation("x-744x1039.png", true), true);
  assert.equal(needsRotation("x-1039x744.png", true), false);
  assert.equal(needsRotation("x-744x1039.png", false), false);
  assert.equal(needsRotation("no-dimensions.png", true), false);
});

test("byCost: energy, then power, then name; cards without a cost last in their own order", () => {
  const deck = [
    { name: "Unknown B" }, { name: "Big", e: 6, p: 2 }, { name: "Zed", e: 1, p: 1 }, { name: "Unknown A" },
    { name: "Ace", e: 1, p: 1 }, { name: "Cheap", e: 1 }, { name: "Free", e: 0, p: 1 }, { name: "Two", e: 2 },
  ];
  assert.deepEqual(byCost(deck).map((c) => c.name), ["Free", "Cheap", "Ace", "Zed", "Two", "Big", "Unknown B", "Unknown A"]);
  assert.deepEqual(deck[0].name, "Unknown B", "the deck itself is left as it was");
});
