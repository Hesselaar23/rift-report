import { test } from "node:test";
import assert from "node:assert/strict";
import { affiliateUrl, artUrl, byCost, needsRotation } from "./cards.ts";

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

test("affiliateUrl: a TCGplayer page goes through the affiliate link; other links don't", () => {
  assert.equal(
    affiliateUrl("https://www.tcgplayer.com/product/709747/chaos-rune?x=1&y=2"),
    "https://partner.tcgplayer.com/c/8472427/1780961/21018?u=https%3A%2F%2Fwww.tcgplayer.com%2Fproduct%2F709747%2Fchaos-rune%3Fx%3D1%26y%3D2",
  );
  assert.equal(affiliateUrl("https://example.com/tcgplayer.com"), "https://example.com/tcgplayer.com");
  assert.equal(affiliateUrl("https://evil-tcgplayer.com/x"), "https://evil-tcgplayer.com/x");
  assert.equal(affiliateUrl("not a url"), "not a url");
});
