import { test } from "node:test";
import assert from "node:assert/strict";
import { matchups, winRate, matchCount } from "./matchups.ts";
import type { PlayedMatch, Standing } from "../types.ts";

const m = (opponent: string | null, result: "W" | "L" | "D", games: string, extra: Partial<PlayedMatch> = {}): PlayedMatch =>
  ({ stage: "swiss", round: 1, opponent, opponentSlug: null, result, games, ...extra });
const row = (player: string, legend: string | null, matches: PlayedMatch[]): Standing =>
  ({ rank: 1, player, playerSlug: player, legend, record: "", points: 0, day2: false, placement: "", tier: "bo", deckId: null, matches });

const standings = [
  row("Ann", "Kennen, Heart of the Tempest", [m("Bob", "W", "2-1"), m("Cid", "W", "2-0"), m(null, "W", "", { bye: true })]),
  row("Bob", "Riven, The Exile", [m("Ann", "L", "1-2"), m("Dee", "D", "1-1-1")]),
  row("Cid", "Kennen, Heart of the Tempest", [m("Ann", "L", "0-2"), m("Eve", "W", "2-0")]),
  row("Dee", "Riven, The Exile", [m("Bob", "D", "1-1-1")]),
  // no legend: her matches count for nobody
  row("Eve", null, [m("Cid", "L", "0-2")]),
];

test("matchups: each legend pair from both sides, games included", () => {
  const { cells } = matchups(standings);
  assert.deepEqual(cells.get("Kennen")!.get("Riven"), { w: 1, l: 0, d: 0, gamesWon: 2, gamesLost: 1 });
  assert.deepEqual(cells.get("Riven")!.get("Kennen"), { w: 0, l: 1, d: 0, gamesWon: 1, gamesLost: 2 });
});

test("matchups: a mirror match is counted once, and kept out of the legend's win rate", () => {
  const { cells, legends } = matchups(standings);
  assert.equal(matchCount(cells.get("Kennen")!.get("Kennen")!), 1);
  assert.equal(matchCount(cells.get("Riven")!.get("Riven")!), 1);
  const kennen = legends.find((l) => l.legend === "Kennen")!;
  assert.deepEqual([kennen.players, kennen.w, kennen.l, kennen.d, kennen.mirrors], [2, 1, 0, 0, 1]);
  assert.equal(winRate(kennen), 1);
});

test("matchups: byes and opponents without a legend are left out; most-played legend first", () => {
  const { legends, cells } = matchups(standings);
  assert.deepEqual(legends.map((l) => l.legend), ["Kennen", "Riven"]);
  assert.equal(cells.get("Kennen")!.size, 2);
});

test("winRate counts a draw as half a win, and is null without matches", () => {
  assert.equal(winRate({ w: 1, l: 0, d: 1, gamesWon: 0, gamesLost: 0 }), 0.75);
  assert.equal(winRate({ w: 0, l: 0, d: 0, gamesWon: 0, gamesLost: 0 }), null);
});
