// The site's card file (web/public/data/cards.json): the gallery's details for each printing, with
// the newest official errata and the card's market price. Loaded only when someone opens a card.
import { errataByName, errataFor } from './errata.mjs';

const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/['’‘`]/g, '').replace(/\s+/g, ' ').trim();

/**
 * @param {{ refs: object, cards: Record<string, any> }} details from buildCardDetails
 * @param {import('./errata.mjs').ErrataArticle[]} articles
 * @param {{ updated?: string, cards?: Record<string, { usd: number, url: string }> } | null} prices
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
  const cards = {};
  for (const [img, c] of Object.entries(details.cards)) {
    const e = errataFor(byName, c);
    const p = priceOf(c);
    cards[img] = {
      ...c,
      ...(e ? { errata: { text: e.text, oldText: e.oldText, source: e.source } } : {}),
      ...(p ? { price: { usd: p.usd, url: p.url } } : {}),
    };
  }
  return { refs: details.refs, pricesUpdated: prices?.updated ?? null, cards };
}
