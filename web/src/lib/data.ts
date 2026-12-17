import { useEffect, useState } from "react";
import type { CardData, EventDetail, EventSummary, PlayerSummary, SiteData, UpcomingEvent } from "@/types";
import site from "@/data/site.json";
import { localToday } from "@/lib/format";

export const SITE = site as SiteData;

export const eventBySlug = (slug: string) => SITE.events.find((e) => e.slug === slug);

function fetchJSON<T>(path: string, init?: RequestInit): Promise<T> {
  return fetch(path, init).then((r) => {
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

/** The event's file again, past the browser cache: the update rewrites it during the event. */
export function reloadEvent(slug: string): Promise<EventDetail> {
  const p = fetchJSON<EventDetail>(`./data/events/${slug}.json`, { cache: "no-cache" });
  p.then(() => cache.set(slug, p), () => {});
  return p;
}

/** The next n announced events not over yet (the bundled list is as of the last update). */
export const upcomingEvents = (n: number, today = localToday()): UpcomingEvent[] =>
  SITE.upcoming.filter((u) => u.end >= today).slice(0, n);

/** Going on today, by the visitor's calendar. */
export const isUnderway = (u: UpcomingEvent, today = localToday()) => u.start <= today && today <= u.end;

/** While an event is going on, its page reloads its data this often (the update runs every 5 minutes then). */
const LIVE_REFRESH_MS = 5 * 60_000;

/** An event whose standings may still change: unfinished standings, or scheduled for today. */
export const isLiveEvent = (e: EventSummary) =>
  e.inProgress || SITE.upcoming.some((u) => u.eventSlug === e.slug && isUnderway(u));

/**
 * One event's detail; while the event is live it's fetched again every few minutes, so standings and
 * pairings follow the event without a reload. updatedAt: when the shown data was loaded (live only).
 */
export function useEventDetail(summary: EventSummary) {
  const [state, setState] = useState<{ detail: EventDetail | null; error: string | null; updatedAt: Date | null }>(
    { detail: null, error: null, updatedAt: null });
  const slug = summary.slug;
  const live = isLiveEvent(state.detail?.event ?? summary);
  useEffect(() => {
    let on = true;
    loadEvent(slug).then(
      (d) => on && setState({ detail: d, error: null, updatedAt: new Date() }),
      (err: Error) => on && setState((s) => ({ ...s, error: err.message })),
    );
    return () => { on = false; };
  }, [slug]);
  useEffect(() => {
    if (!live) return;
    let on = true;
    const tick = () => reloadEvent(slug).then(
      (d) => on && setState({ detail: d, error: null, updatedAt: new Date() }),
      () => {}, // keep showing what we have; the next tick tries again
    );
    const id = setInterval(tick, LIVE_REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { on = false; clearInterval(id); document.removeEventListener("visibilitychange", onVisible); };
  }, [slug, live]);
  return { ...state, live };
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
