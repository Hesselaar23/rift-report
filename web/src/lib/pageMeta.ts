// Page titles and descriptions, shared by the app (document.title) and the Worker (the HTML that
// search engines and link previews see), plus the small per-page summaries the Worker reads
// (built by web/scripts/seo.mjs into dist/data/seo/). No imports but types, so the Worker and
// Node's type stripping can use it as it is.
import type { EventDetail, PlayerSummary } from "../types.ts";

export const SITE_NAME = "Rift Report";
export const ORIGIN = "https://riftreport.hesselaar.dev";

export type SeoEvent = {
  slug: string;
  name: string;
  date: string | null;
  location: string;
  /** players in the standings, else the roster; null when neither is known */
  players: number | null;
  decks: number;
  champion: { player: string; playerSlug: string; legend: string } | null;
  /** best finishers, best first (at most 8) */
  top: { rank: number | null; placement: string; player: string; playerSlug: string; legend: string | null }[];
};
export type SeoResult = {
  eventSlug: string;
  eventName: string;
  date: string | null;
  placement: string;
  record?: string;
  legend: string;
};
export type SeoPlayer = { slug: string; name: string; results: SeoResult[] };
/** dist/data/seo/events.json */
export type SeoIndex = { events: SeoEvent[]; playerCount: number; deckCount: number };

export type Meta = { title: string; description: string; path: string };

export const homeTitle = `${SITE_NAME} — Riftbound tournament decks & results`;
export const eventsTitle = `All Riftbound events · ${SITE_NAME}`;
export const playersTitle = `Riftbound players · ${SITE_NAME}`;
export const eventTitle = (name: string) => `${name}: decklists & standings · ${SITE_NAME}`;
export const playerTitle = (name: string) => `${name}: Riftbound tournament results · ${SITE_NAME}`;
export const eventPlayerTitle = (name: string, eventName: string) => `${name} at ${eventName} · ${SITE_NAME}`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2026-06-13" → "June 13, 2026" */
export function longDate(iso: string | null): string {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : "";
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export const homeMeta = (ix: SeoIndex): Meta => ({
  title: homeTitle,
  description:
    `Decklists, standings and players from every Riftbound regional qualifier, championship and Nation Clash: ` +
    `${plural(ix.events.length, "event")}, ${plural(ix.playerCount, "player")}, ${plural(ix.deckCount, "decklist")}.`,
  path: "/",
});

export const eventsMeta = (ix: SeoIndex): Meta => ({
  title: eventsTitle,
  description: `Every Riftbound regional qualifier, championship and Nation Clash with published results: ${plural(ix.events.length, "event")}, with standings, top decks and legend meta.`,
  path: "/events",
});

export const playersMeta = (ix: SeoIndex): Meta => ({
  title: playersTitle,
  description: `Look up any of ${plural(ix.playerCount, "player")} who played a Riftbound regional or championship: their finishes, records, legends and decks.`,
  path: "/players",
});

export function eventMeta(e: SeoEvent): Meta {
  const when = [longDate(e.date), e.location].filter(Boolean).join(", ");
  const facts = [
    e.decks ? plural(e.decks, "decklist") : null,
    e.players ? `standings of ${plural(e.players, "player")}` : null,
  ].filter(Boolean).join(" and ");
  const won = e.champion ? ` Won by ${e.champion.player} with ${e.champion.legend}.` : "";
  return {
    title: eventTitle(e.name),
    description: `${e.name}${when ? ` (${when})` : ""}${facts ? `: ${facts}` : ""}.${won}`,
    path: `/event/${e.slug}`,
  };
}

export function playerMeta(p: SeoPlayer): Meta {
  const n = p.results.length;
  const best = p.results[0];
  return {
    title: playerTitle(p.name),
    description:
      `${p.name}'s Riftbound results at ${plural(n, "event")}` +
      (best ? `, most recently ${best.placement} at ${best.eventName}${best.legend ? ` with ${best.legend}` : ""}` : "") +
      `. Finishes, records, legends and decks.`,
    path: `/player/${p.slug}`,
  };
}

export function eventPlayerMeta(p: SeoPlayer, r: SeoResult): Meta {
  const bits = [r.placement, r.record ? `record ${r.record}` : null, r.legend ? `playing ${r.legend}` : null].filter(Boolean);
  return {
    title: eventPlayerTitle(p.name, r.eventName),
    description: `${p.name} at ${r.eventName}${bits.length ? `: ${bits.join(", ")}` : ""}. Matches, opponents and deck.`,
    path: `/event/${r.eventSlug}/player/${p.slug}`,
  };
}

export const notFoundTitle = `Page not found · ${SITE_NAME}`;

// ---- building the summaries (web/scripts/seo.mjs) ----

export function seoEvent(d: EventDetail): SeoEvent {
  const e = d.event;
  const top: SeoEvent["top"] = d.standings?.length
    ? [...d.standings].sort((a, b) => a.rank - b.rank).slice(0, 8)
      .map((s) => ({ rank: s.rank, placement: s.placement, player: s.player, playerSlug: s.playerSlug, legend: s.legend }))
    : d.decks.filter((x) => x.overallRank != null).sort((a, b) => a.overallRank! - b.overallRank!).slice(0, 8)
      .map((x) => ({ rank: x.overallRank, placement: x.placement, player: x.player, playerSlug: x.playerSlug, legend: x.legend }));
  return {
    slug: e.slug, name: e.name, date: e.date, location: e.location,
    players: e.standingsCount ?? e.rosterCount, decks: e.deckCount, champion: e.champion, top,
  };
}

/** Results newest first, as on the player page. */
export const seoPlayer = (p: PlayerSummary): SeoPlayer => ({
  slug: p.slug,
  name: p.name,
  results: [...p.results].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .map((r) => ({ eventSlug: r.eventSlug, eventName: r.eventName, date: r.date, placement: r.placement, legend: r.legend, ...(r.record ? { record: r.record } : {}) })),
});

/** Players are split over small files by the start of their slug, so a page reads only a few KB. */
export const playerShard = (slug: string) => slug.slice(0, 2);

const xmlEscape = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

/** sitemap.xml: the fixed pages, every event and every player. */
export function sitemap(ix: SeoIndex, playerSlugs: string[]): string {
  const paths = ["/", "/events", "/players", ...ix.events.map((e) => `/event/${e.slug}`), ...playerSlugs.map((s) => `/player/${s}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    paths.map((p) => `<url><loc>${xmlEscape(ORIGIN + p)}</loc></url>`).join("\n") + `\n</urlset>\n`;
}
