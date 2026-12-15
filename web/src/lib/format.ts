import type { Tier } from "@/types";

export const shortName = (name: string) =>
  name.replace("Regional Championship", "RC").replace("Regional Qualifier", "RQ");

export const baseLegend = (s: string) => s.split(",")[0].trim();

export const fmtDate = (s: string | null) => {
  if (!s) return "Date unknown";
  try {
    return new Date(s).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  } catch {
    return s;
  }
};

export const TIER_LABEL: Record<Tier, string> = {
  t1: "Champion",
  t2: "Finalist",
  t4: "Top 4",
  t8: "Top 8",
  t16: "Top 16",
  bo: "Best of",
  d2: "Day 2",
  d1: "Day 1",
};

/** Top cut round names counted back from the final (pipeline/lib/site.mjs bracketRoundName). */
export function topCutRoundName(round: number, rounds: number): string {
  const left = rounds - round + 1;
  if (left === 1) return "Final";
  if (left === 2) return "Semifinals";
  if (left === 3) return "Quarterfinals";
  return `Round of ${2 ** left}`;
}

export const KIND_LABEL = { RC: "Regional Championship", RQ: "Regional Qualifier", SIDE: "Side Event" } as const;

/** Lower is better: champion first, best-of (no top cut placement) last. */
export const TIER_ORDER: Record<Tier, number> = { t1: 0, t2: 1, t4: 2, t8: 3, t16: 4, bo: 5, d2: 6, d1: 7 };
