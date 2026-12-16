import { useEffect, useState } from "react";
import type { CardData, EventDetail, PlayerSummary, SiteData } from "@/types";
import site from "@/data/site.json";

export const SITE = site as SiteData;

export const eventBySlug = (slug: string) => SITE.events.find((e) => e.slug === slug);

function fetchJSON<T>(path: string): Promise<T> {
  return fetch(path).then((r) => {
    if (!r.ok) throw new Error(`Could not load ${path} (HTTP ${r.status})`);
    return r.json() as Promise<T>;
  });
}

const cache = new Map<string, Promise<EventDetail>>();
/** Per-event detail (decks, legend table, roster) lives in public/data/events/<slug>.json. */
export function loadEvent(slug: string): Promise<EventDetail> {
  let p = cache.get(slug);
  if (!p) {
    p = fetchJSON<EventDetail>(`./data/events/${slug}.json`);
    p.catch(() => cache.delete(slug));
    cache.set(slug, p);
  }
  return p;
}

let players: Promise<PlayerSummary[]> | null = null;
/** Every player with a result (thousands): public/data/players.json, too large to bundle. */
export function loadPlayers(): Promise<PlayerSummary[]> {
  if (!players) {
    players = fetchJSON<PlayerSummary[]>("./data/players.json");
    players.catch(() => { players = null; });
  }
  return players;
}

/** The player list once loaded (null until then), or the error that stopped it. */
export function usePlayers(): { players: PlayerSummary[] | null; error: string | null } {
  const [state, setState] = useState<{ players: PlayerSummary[] | null; error: string | null }>({ players: null, error: null });
  useEffect(() => {
    let live = true;
    loadPlayers().then(
      (p) => live && setState({ players: p, error: null }),
      (err: Error) => live && setState({ players: null, error: err.message }),
    );
    return () => { live = false; };
  }, []);
  return state;
}

let cards: Promise<CardData> | null = null;
/** Card details (text, errata, domains, price), fetched the first time someone opens a card. */
export function loadCards(): Promise<CardData> {
  if (!cards) {
    cards = fetchJSON<CardData>("./data/cards.json");
    cards.catch(() => { cards = null; });
  }
  return cards;
}
