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

export const KIND_LABEL = {
  RC: "Regional Championship", RQ: "Regional Qualifier", SIDE: "Side Event", REGIONAL: "Regional", CONTINENTAL: "Continental",
} as const;
/** the short badge on event cards */
export const KIND_BADGE = { RC: "Championship", RQ: "Qualifier", SIDE: "Side event", REGIONAL: "Regional", CONTINENTAL: "Continental" } as const;

/** "Feb 12–14, 2027", "Feb 26 – Mar 1, 2027", "Dec 30, 2027 – Jan 1, 2028" (dates as written, no time zone) */
export function fmtDateRange(start: string, end: string): string {
  const d = (s: string, o: Intl.DateTimeFormatOptions) => new Date(s).toLocaleDateString(undefined, { ...o, timeZone: "UTC" });
  if (start === end) return d(start, { year: "numeric", month: "short", day: "numeric" });
  const [sy, sm] = start.split("-");
  const [ey, em] = end.split("-");
  if (sy === ey && sm === em) return `${d(start, { month: "short", day: "numeric" })}–${d(end, { day: "numeric" })}, ${ey}`;
  if (sy === ey) return `${d(start, { month: "short", day: "numeric" })} – ${d(end, { month: "short", day: "numeric" })}, ${ey}`;
  return `${d(start, { year: "numeric", month: "short", day: "numeric" })} – ${d(end, { year: "numeric", month: "short", day: "numeric" })}`;
}

/** The local calendar date, "2027-02-12". */
export const localToday = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** Lower is better: champion first, best-of (no top cut placement) last. */
export const TIER_ORDER: Record<Tier, number> = { t1: 0, t2: 1, t4: 2, t8: 3, t16: 4, bo: 5, d2: 6, d1: 7 };

const DAY_MS = 86_400_000;

/** "Today", "Tomorrow", "In 5 days", "In 3 weeks", "In 2 months" */
export function countdown(start: string, today: string): string {
  const days = Math.round((Date.parse(start) - Date.parse(today)) / DAY_MS);
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 14) return `In ${days} days`;
  if (days < 60) return `In ${Math.round(days / 7)} weeks`;
  return `In ${Math.round(days / 30.4)} months`;
}
