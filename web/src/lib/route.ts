// Routes are plain paths (/event/houston-rq), so search engines see every page. Old links used
// hashes (#/event/houston-rq); routeFromLocation still reads those (main.tsx rewrites them).
// No imports, so Node's type stripping can run the tests directly, and the Worker shares the shapes.
export type Route =
  | { name: "home" }
  | { name: "event"; slug: string }
  | { name: "players" }
  | { name: "events" }
  | { name: "player"; slug: string }
  /** one player at one event: their matches, opponents, stats and deck */
  | { name: "eventPlayer"; slug: string; player: string }
  | { name: "notFound" };

const SLUG = /^[a-z0-9][a-z0-9-]*$/;

/** A path ("/event/x", "event/x/") or an old hash ("#/event/x") to its route. */
export function parseRoute(path: string): Route {
  const p = path.replace(/^#/, "").replace(/^\/+/, "").replace(/\/+$/, "");
  if (p === "") return { name: "home" };
  const parts = p.split("/");
  if (parts.length === 1 && parts[0] === "players") return { name: "players" };
  if (parts.length === 1 && parts[0] === "events") return { name: "events" };
  if (parts.length === 2 && SLUG.test(parts[1])) {
    if (parts[0] === "event") return { name: "event", slug: parts[1] };
    if (parts[0] === "player") return { name: "player", slug: parts[1] };
  }
  if (parts.length === 4 && parts[0] === "event" && parts[2] === "player" && SLUG.test(parts[1]) && SLUG.test(parts[3])) {
    return { name: "eventPlayer", slug: parts[1], player: parts[3] };
  }
  return { name: "notFound" };
}

/** An old hash link (#/event/x) as its path, or null for any other hash. */
export const pathFromOldHash = (hash: string): string | null => (/^#\//.test(hash) ? hash.slice(1) : null);

export function href(r: Route): string {
  switch (r.name) {
    case "home": return "/";
    case "event": return `/event/${r.slug}`;
    case "players": return "/players";
    case "events": return "/events";
    case "player": return `/player/${r.slug}`;
    case "eventPlayer": return `/event/${r.slug}/player/${r.player}`;
    case "notFound": return "/404";
  }
}

/** Should a click on a link with this href stay in the app (instead of loading a new page)? */
export const isAppLink = (h: string | null): h is string =>
  !!h && h.startsWith("/") && !h.startsWith("//") && !h.startsWith("/data/") && !/\.\w+$/.test(h);
