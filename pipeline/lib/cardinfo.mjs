// The site's card file (web/public/data/cards.json): the gallery's details for each printing, with
// the newest official errata and the card's market price. Loaded only when someone opens a card.
import { errataByName, errataFor } from './errata.mjs';
import { normCode, BASIC_RUNE } from './prices.mjs';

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
 *   codes?: Record<string, { usd: number, url: string }>,
 *   runeVersions?: Record<string, { id: number, number: string, abbr: string, set: string, published: string|null,
 *     rarity: string|null, image: string|null, usd: number|null, url: string }[]> } | null} prices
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
  runeVersions(cards, details, prices);
  return { refs: details.refs, pricesUpdated: prices?.updated ?? null, cards };
}

/** A printing with a letter after its number: alternate art or promo (OGN-007a/298, RAD-R01b). */
const isAltArt = (code) => /^[A-Z]+-[A-Z]?\d+[a-z]/.test(code);

/**
 * The basic runes' versions: the Origins rune, then every alternate art, oldest set first, from Riot's
 * gallery and, for the many promos it lacks (Nexus Night, Gift of the Rift...), from TCGplayer (its
 * picture and price; the rest of the details are the rune's). Plain reprints in later sets aren't
 * versions. Changes `cards` in place: TCGplayer versions are added as "tcg-<product id>".
 */
function runeVersions(cards, details, prices) {
  const refByLabel = new Map(Object.entries(details.refs).map(([id, r]) => [r.label.toLowerCase(), id]));
  const rarityRef = (label) => {
    if (!label) return undefined;
    let id = refByLabel.get(label.toLowerCase());
    if (!id) {
      id = `tcg-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      details.refs[id] = { label, icon: null };
      refByLabel.set(label.toLowerCase(), id);
    }
    return id;
  };
  const byName = new Map();
  for (const [img, c] of Object.entries(cards)) {
    if (c.type === 'rune' || BASIC_RUNE.test(c.name)) (byName.get(c.name) ?? byName.set(c.name, []).get(c.name)).push(img);
  }
  for (const [name, imgs] of byName) {
    if (!BASIC_RUNE.test(name)) continue;
    const base = imgs.find((i) => /^OGN-\d+\/\d+$/.test(cards[i].code)) ?? imgs.find((i) => !isAltArt(cards[i].code));
    if (!base) continue;
    const setDate = {};
    const tcg = prices?.runeVersions?.[norm(name)] ?? [];
    for (const v of tcg) if (v.published) setDate[v.abbr] = v.published;
    const alts = imgs.filter((i) => isAltArt(cards[i].code)).map((i) => ({ key: i, abbr: cards[i].code.split('-')[0], code: cards[i].code }));
    const have = new Set(alts.map((a) => normCode(a.code)));
    const { code: _c, rarity: _r, artist: _a, set: _s, price: _p, versions: _v, ...shared } = cards[base];
    for (const v of tcg) {
      const code = `${v.abbr}-${v.number}`;
      if (have.has(normCode(code)) || !v.image) continue;
      const key = `tcg-${v.id}`;
      cards[key] = {
        ...shared, code: v.number, set: v.set, image: v.image,
        ...(rarityRef(v.rarity) ? { rarity: rarityRef(v.rarity) } : {}),
        ...(v.usd != null ? { price: { usd: v.usd, url: v.url } } : {}),
      };
      alts.push({ key, abbr: v.abbr, code });
    }
    alts.sort((a, b) => (setDate[a.abbr] ?? '').localeCompare(setDate[b.abbr] ?? '') || a.code.localeCompare(b.code));
    const versions = [base, ...alts.map((a) => a.key)];
    for (const k of [...imgs, ...alts.map((a) => a.key)]) cards[k].versions = versions;
  }
}
