// The site's card file (web/public/data/cards.json): the gallery's details for each printing, with
// the newest official errata and the card's market price. Loaded only when someone opens a card.
import { errataByName, errataFor } from './errata.mjs';
import { normCode } from './prices.mjs';

/**
 * Versions in display order: the standard printing, alternate art (164a), overnumbered (232/221),
 * signature (232*), then promos and anything else; within each, by code.
 */
export function versionRank(code) {
  const m = code.match(/^[A-Z]+-(\d+)([a-z]?)(\*?)\/(\d+)$/);
  if (!m) return 4;
  if (m[3]) return 3;
  if (m[2]) return 1;
  return Number(m[1]) <= Number(m[4]) ? 0 : 2;
}

/** The same card in every printing: same name, and same subtitle (or, for legends, same name). */
const versionKey = (c) => (c.type === 'legend' ? `legend|${c.name}` : `${c.name}|${c.subtitle ?? ''}`);

const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/['’‘`]/g, '').replace(/\s+/g, ' ').trim();

/**
 * @param {{ refs: object, cards: Record<string, any> }} details from buildCardDetails
 * @param {import('./errata.mjs').ErrataArticle[]} articles
 * @param {{ updated?: string, cards?: Record<string, { usd: number, url: string }>,
 *   codes?: Record<string, { usd: number, url: string }> } | null} prices
 */
export function cardsForSite(details, articles, prices) {
  const byName = errataByName(articles);
  const priced = prices?.cards ?? {};
  /** price keys: "name, subtitle" for units, "champion, title" for legends, else the name */
  const priceOf = (c) => {
    const keys = [
      ...(c.subtitle ? [`${c.name}, ${c.subtitle}`] : []),
      ...(c.type === 'legend' ? (c.tags ?? []).map((t) => `${t}, ${c.name}`) : []),
      c.name,
    ];
    for (const k of keys) if (priced[norm(k)]) return priced[norm(k)];
    return null;
  };
  const groups = new Map();
  for (const [img, c] of Object.entries(details.cards)) {
    const k = versionKey(c);
    (groups.get(k) ?? groups.set(k, []).get(k)).push({ img, code: c.code });
  }
  for (const list of groups.values()) {
    list.sort((a, b) => versionRank(a.code) - versionRank(b.code) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  }
  const cards = {};
  for (const [img, c] of Object.entries(details.cards)) {
    const e = errataFor(byName, c);
    // this printing's own price; else the card's cheapest printing (marked so)
    const own = prices?.codes?.[normCode(c.code)];
    const any = own ? null : priceOf(c);
    const versions = groups.get(versionKey(c));
    cards[img] = {
      ...c,
      ...(e ? { errata: { text: e.text, oldText: e.oldText, source: e.source } } : {}),
      ...(own ? { price: { usd: own.usd, url: own.url } } : any ? { price: { usd: any.usd, url: any.url, cheapest: true } } : {}),
      ...(versions.length > 1 ? { versions: versions.map((v) => v.img) } : {}),
    };
  }
  return { refs: details.refs, pricesUpdated: prices?.updated ?? null, cards };
}
