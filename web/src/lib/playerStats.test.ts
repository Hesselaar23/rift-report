import { test } from "node:test";
import assert from "node:assert/strict";
import { playerStats, gameScore, fmtRec, pct } from "./playerStats.ts";
import type { PlayedMatch, Standing } from "../types.ts";

const m = (stage: "swiss" | "top", round: number, opponent: string | null, result: "W" | "L" | "D", games: string, bye?: true): PlayedMatch =>
  ({ stage, round, opponent, opponentSlug: null, result, games, ...(bye ? { bye } : {}) });
const row = (player: string, legend: string | null, points: number, matches: PlayedMatch[]): Standing =>
  ({ rank: 1, player, playerSlug: player.toLowerCase(), legend, record: "", points, day2: true, placement: "", tier: "d2", deckId: null, matches });

test("gameScore reads game scores and skips byes and draws", () => {
  assert.deepEqual(gameScore("2-1"), [2, 1]);
  assert.equal(gameScore(""), null);
});

test("playerStats splits the record by day, counts games, and computes the tiebreakers", () => {
  const me = row("Me", "Kennen, Heart of the Tempest", 7, [
    m("swiss", 1, null, "W", "", true),
    m("swiss", 2, "Ann", "W", "2-1"),
    m("swiss", 3, "Bob", "L", "0-2"),
    m("swiss", 4, "Ann", "D", ""),
    m("top", 1, "Bob", "W", "2-0"),
  ]);
  const ann = row("Ann", "Vex, Gloomist", 1, [m("swiss", 2, "Me", "L", "1-2"), m("swiss", 3, "X", "L", "0-2"), m("swiss", 4, "Me", "D", "")]);
  const bob = row("Bob", "Sett, The Boss", 9, [m("swiss", 1, "Y", "W", "2-0"), m("swiss", 2, "Z", "W", "2-0"), m("swiss", 3, "Me", "W", "2-0")]);
  const s = playerStats(me, [me, ann, bob], 2);

  assert.deepEqual(s.stages.map((x) => [x.label, fmtRec(x.rec)]), [["Day 1", "2-0-0"], ["Day 2", "0-1-1"], ["Top cut", "1-0-0"]]);
  assert.equal(s.gamesWon, 4);
  assert.equal(s.gamesLost, 3);
  assert.equal(pct(s.gameWinPct), "57.1%");
  assert.equal(pct(s.matchWinPct), "58.3%"); // 7 points of 12
  // Ann 1/9 → floored to 1/3 (twice), Bob 9/9 = 1
  assert.equal(pct(s.oppMatchWinPct), "55.6%");
  assert.deepEqual(s.vsLegend.map((r) => [r.legend, fmtRec(r)]), [["Sett, The Boss", "1-1-0"], ["Vex, Gloomist", "1-0-1"]]);
});

test("playerStats without a day split shows one Swiss stage", () => {
  const me = row("Me", null, 3, [m("swiss", 1, "Ann", "W", "2-0")]);
  const s = playerStats(me, [me], null);
  assert.deepEqual(s.stages.map((x) => x.label), ["Swiss"]);
});
