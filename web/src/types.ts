// Shapes of the generated data (pipeline/lib/site.mjs writes them).
/** img: file name on Riot's CDN (see lib/cards.ts); land: landscape card (battlefields). */
/** versions: how many printings the card has (alt art, signature, reprints), when more than one */
/** A decklist line; e and p: the card's energy and power (rune) cost, when known. */
export type CardLine = { n: number; name: string; img?: string; land?: true; versions?: number; e?: number; p?: number };
/** bo: in a "best of" article without a top cut placing; d2/d1: official standings, made Day 2 or not. */
export type Tier = "t1" | "t2" | "t4" | "t8" | "t16" | "bo" | "d2" | "d1";
/** SIDE: a side event at a Championship (e.g. the Nation Clash); REGIONAL and CONTINENTAL: the 2027 names */
export type Kind = "RC" | "RQ" | "SIDE" | "REGIONAL" | "CONTINENTAL";

/** An announced premier event that hasn't finished yet (pipeline/lib/schedule.mjs). */
export type UpcomingEvent = {
  slug: string;
  name: string;
  kind: Kind;
  city: string;
  location: string;
  venue?: string;
  /** the card set the event is played with */
  set?: string;
  /** first and last day, local to the venue */
  start: string;
  end: string;
  /** announced by Riot; false: from another source, not confirmed yet */
  confirmed: boolean;
  /** the announcement */
  source?: string;
  /** the event's page on this site, once it has one */
  eventSlug?: string;
};

export type LegendMeta = { legend: string; day1: number; day2: number; pctDay1: string; pctDay2: string };

export type EventSummary = {
  slug: string;
  name: string;
  kind: Kind;
  date: string | null;
  location: string;
  deckCount: number;
  rosterCount: number | null;
  hasDecks: boolean;
  /** players in the official standings (from the event page), null when there are none */
  standingsCount: number | null;
  /** official standings exist but the event isn't finished */
  inProgress: boolean;
  /** finished, and the organizers kept the decklists private */
  decksPrivate?: true;
  champion: { player: string; playerSlug: string; legend: string } | null;
  sourceUrl: string | null;
  standingsUrl: string | null;
};

export type PlayerResult = {
  eventSlug: string;
  eventName: string;
  date: string | null;
  kind: Kind;
  /** null: an official placement without a published deck */
  deckId: string | null;
  placement: string;
  tier: Tier;
  overallRank: number | null;
  legend: string;
  champion: string;
  legendInferred?: true;
  /** Swiss record W-L-D and points, from the official standings */
  record?: string;
  points?: number;
};

export type PlayerSummary = { slug: string; name: string; handles: string[]; results: PlayerResult[] };
/** Bundled with the app; the player list itself is public/data/players.json (see loadPlayers). */
export type SiteData = {
  events: EventSummary[];
  playerCount: number;
  legendArt: Record<string, string>;
  /** ECB reference rate, to show dollar prices in euros */
  fx: { date: string; usdPerEur: number } | null;
  /** announced events not over yet, soonest first */
  upcoming: UpcomingEvent[];
};

export type Deck = {
  id: string;
  player: string;
  playerSlug: string;
  legend: string;
  legendInferred?: true;
  legendImg?: string;
  champion: string;
  championImg?: string;
  overallRank: number | null;
  placement: string;
  tier: Tier;
  /** picked for Riot's "Best Ofs" article of the event */
  bestOf?: true;
  /** the list as submitted on the official event page, not from Riot's article */
  fromEventPage?: true;
  counts: { main: number; battlefields: number; sideboard: number };
  /** cheapest copies at TCGplayer market price; missing = card copies with no price */
  price?: { usd: number; sideboardUsd: number; missing: number; missingSideboard: number; asOf: string | null };
  main: CardLine[];
  battlefields: CardLine[];
  runePool: CardLine[];
  sideboard: CardLine[];
};

/** One match a player played. games: their games won-lost(-drawn), "" for a bye or an intentional draw. */
export type PlayedMatch = {
  stage: "swiss" | "top";
  round: number;
  opponent: string | null;
  opponentSlug: string | null;
  result: "W" | "L" | "D";
  games: string;
  bye?: true;
};

export type Standing = {
  rank: number;
  player: string;
  playerSlug: string;
  legend: string | null;
  legendImg?: string;
  record: string;
  points: number;
  day2: boolean;
  placement: string;
  tier: Tier;
  deckId: string | null;
  matches: PlayedMatch[];
};

export type BracketSide = {
  name: string | null;
  seed: number | null;
  /** games won in this match */
  wins: number;
  winner: boolean;
  playerSlug: string | null;
  legend: string | null;
  legendImg?: string;
  deckId: string | null;
};
export type BracketMatch = { status: string; sides: BracketSide[] };
export type BracketRound = { name: string; matches: BracketMatch[] };

export type EventDetail = {
  event: EventSummary;
  legendMeta: LegendMeta[];
  legendSpotlight: { legend: string; decks: number; best: number }[];
  decks: Deck[];
  roster: { name: string; playerSlug: string | null }[] | null;
  standings: Standing[] | null;
  rounds?: { day1: number | null; swiss: number | null } | null;
  /** top cut, first round first */
  bracket: BracketRound[] | null;
};

/** One printing's details for the large card view (public/data/cards.json, keyed by image file). */
export type CardInfo = {
  name: string;
  subtitle?: string;
  type: string;
  code: string;
  tags?: string[];
  typeLabel?: string;
  typeIcon?: string;
  superType?: string;
  rarity?: string;
  domains?: string[];
  set?: string;
  energy?: number;
  power?: number;
  might?: number;
  mightBonus?: number;
  text?: string;
  effect?: string;
  artist?: string;
  errata?: { text: string; oldText: string; source: { title: string; url: string; published: string | null } };
  /** cheapest: no price for this printing, so the card's cheapest printing */
  price?: { usd: number; url: string; cheapest?: true };
  /** a version Riot's gallery lacks: its picture (TCGplayer's) */
  image?: string;
  /** where the picture comes from when it's neither Riot's nor TCGplayer's */
  imageSource?: "RiftHunt";
  /** the picture is that of a twin printing sold another way ("Metal · Best Of") */
  imageOf?: string;
  /** a version nobody has a picture of yet */
  noImage?: boolean;
  /** what TCGplayer calls the version: "Metal · Best Of", "Launch Exclusive", "Oversized" */
  variant?: string;
  /** every printing of the card (keys of `cards`), standard first; only when there's more than one */
  versions?: string[];
};
export type CardData = {
  /** domains and rarities: label and icon file */
  refs: Record<string, { label: string; icon: string | null }>;
  pricesUpdated: string | null;
  cards: Record<string, CardInfo>;
};
