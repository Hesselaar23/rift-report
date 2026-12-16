import { test } from "node:test";
import assert from "node:assert/strict";
import { cardTextPieces } from "./cardText.ts";

test("gallery symbols: energy, runes, might and exhaust; keywords stay as keywords", () => {
  assert.deepEqual(cardTextPieces("[Equip] :rb_energy_1::rb_rune_order:, :rb_exhaust:: +2 :rb_might:."), [
    { kind: "keyword", label: "Equip" },
    { kind: "text", text: " " },
    { kind: "energy", n: 1 },
    { kind: "glyph", name: "rune_order", label: "Order rune" },
    { kind: "text", text: ", " },
    { kind: "glyph", name: "exhaust", label: "Exhaust" },
    { kind: "text", text: ": +2 " },
    { kind: "glyph", name: "might", label: "Might" },
    { kind: "text", text: "." },
  ]);
});

test("errata symbols: [C] is the card's domain rune, [A] any rune, digits are energy", () => {
  assert.deepEqual(cardTextPieces("[1][C], [E]: Hide for [A]. Play a 2 [M] token.", ["fury"]), [
    { kind: "energy", n: 1 },
    { kind: "glyph", name: "rune_fury", label: "Fury rune" },
    { kind: "text", text: ", " },
    { kind: "glyph", name: "exhaust", label: "Exhaust" },
    { kind: "text", text: ": Hide for " },
    { kind: "glyph", name: "rune_rainbow", label: "Any rune" },
    { kind: "text", text: ". Play a 2 " },
    { kind: "glyph", name: "might", label: "Might" },
    { kind: "text", text: " token." },
  ]);
  assert.deepEqual(cardTextPieces("[C]", ["fury", "mind"]), [{ kind: "glyph", name: "rune_rainbow", label: "Any rune" }]);
});

test("plain text is one piece; [NO TEXT] is dropped", () => {
  assert.deepEqual(cardTextPieces("Draw 1."), [{ kind: "text", text: "Draw 1." }]);
  assert.deepEqual(cardTextPieces("[NO TEXT]"), []);
});
