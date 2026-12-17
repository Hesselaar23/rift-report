// Card prices: TCGplayer market prices for Riftbound, from TCGCSV's free daily copy of TCGplayer's
// catalog (https://tcgcsv.com, no key needed). Keyed like the card art index, so the same lookup
// (exact name, then the closest name) finds a decklist card's price.

export const PRICES_BASE = 'https://tcgcsv.com/tcgplayer';
/** TCGplayer's category for Riftbound League of Legends Trading Card Game */
export const RIFTBOUND_CATEGORY = 89;
export const PRICES_UPDATED_URL = 'https://tcgcsv.com/last-updated.txt';
export const groupsUrl = () => `${PRICES_BASE}/${RIFTBOUND_CATEGORY}/groups`;
export const productsUrl = (groupId) => `${PRICES_BASE}/${RIFTBOUND_CATEGORY}/${groupId}/products`;
export const pricesUrl = (groupId) => `${PRICES_BASE}/${RIFTBOUND_CATEGORY}/${groupId}/prices`;

const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/['’‘`]/g, '').replace(/\s+/g, ' ').trim();
/** "Ahri, Nine-Tailed Fox (Signature)" and "Mind Rune (R03a)" are printings of the same card */
const baseName = (name) => name.replace(/\s*\([^)]*\)\s*$/, '');

/**
 * @param {{ products: any[], prices: any[] }[]} groups one entry per set, as TCGCSV serves them
 * @returns {Record<string, { usd: number, url: string }>} card name (normalized) → its cheapest copy:
 *   the lowest market price over every printing (alt arts, foils, reprints), and that product's page
 */
export function buildPriceIndex(groups) {
  const best = {};
  for (const { products, prices } of groups) {
    const byId = new Map();
    for (const p of prices) {
      const usd = p.marketPrice ?? p.lowPrice ?? p.midPrice;
      if (typeof usd !== 'number' || !(usd > 0)) continue;
      const cur = byId.get(p.productId);
      if (cur == null || usd < cur) byId.set(p.productId, usd);
    }
    for (const prod of products) {
      // cards carry a collector number; sealed product (boxes, bundles) doesn't
      if (!prod.extendedData?.some((e) => e.name === 'Number')) continue;
      const usd = byId.get(prod.productId);
      if (usd == null) continue;
      const key = norm(baseName(prod.name));
      if (!best[key] || usd < best[key].usd) best[key] = { usd, url: prod.url };
    }
  }
  return Object.fromEntries(Object.keys(best).sort().map((k) => [k, best[k]]));
}

/** "OGN-164a/298" → "OGN-164A/298": a printing's collector code, as Riot's gallery and TCGplayer write it */
export const normCode = (code) => code.trim().toUpperCase();

/**
 * Each printing's own price, by collector code (set abbreviation + TCGplayer's Number): the standard,
 * alternate art (164a), signature (232*), overnumbered and promo versions are separate products.
 * @param {{ abbr?: string, products: any[], prices: any[] }[]} groups
 * @returns {Record<string, { usd: number, url: string }>}
 */
export function buildCodePriceIndex(groups) {
  const out = {};
  for (const { abbr, products, prices } of groups) {
    if (!abbr) continue;
    const byId = new Map();
    for (const p of prices) {
      const usd = p.marketPrice ?? p.lowPrice ?? p.midPrice;
      if (typeof usd !== 'number' || !(usd > 0)) continue;
      const cur = byId.get(p.productId);
      if (cur == null || usd < cur) byId.set(p.productId, usd);
    }
    for (const prod of products) {
      const number = prod.extendedData?.find((e) => e.name === 'Number')?.value;
      const usd = byId.get(prod.productId);
      if (!number || usd == null) continue;
      const key = normCode(number.includes('-') ? number : `${abbr}-${number}`);
      if (!out[key] || usd < out[key].usd) out[key] = { usd, url: prod.url };
    }
  }
  return Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
}

/**
 * @typedef {{ id: number, number: string, abbr: string, set: string, published: string|null, rarity: string|null,
 *   variant: string|null, image: string|null, usd: number|null, url: string }} ExtraVersion
 */

/** The six basic runes: their plain reprints in later sets aren't versions, only their alternate arts. */
export const BASIC_RUNE = /^(Fury|Calm|Mind|Body|Chaos|Order) Rune$/;

/** "Kai'Sa, Daughter of the Void (Metal) (Best Of)" → the card's name and the version's tags */
export function splitProductName(name) {
  const tags = [];
  let base = name.trim();
  for (let m; (m = base.match(/\s*\(([^()]*)\)$/)); ) {
    tags.unshift(m[1].trim());
    base = base.slice(0, m.index).trim();
  }
  return { base, tags };
}

/**
 * TCGplayer's printings that Riot's gallery lacks (promos, Nexus Night and prize-wall cards, metal
 * cards, signatures, oversized battlefields, the basic runes' alternate arts): every card product
 * (it has a collector number) whose code isn't one of `skipCodes`, with or without a picture. A basic rune counts only with a
 * letter after its number (R01b): its plain reprints aren't versions. Image: TCGplayer's largest.
 * @param {{ abbr?: string|null, name?: string|null, published?: string|null, products: any[], prices: any[] }[]} groups
 * @param {Set<string>} [skipCodes] normalized codes of printings already known (Riot's gallery)
 * @returns {Record<string, { id: number, number: string, abbr: string, set: string, published: string|null,
 *   rarity: string|null, variant: string|null, image: string|null, usd: number|null, url: string }[]>}
 *   card name (normalized) → its versions, oldest set first
 */
export function buildExtraVersions(groups, skipCodes = new Set()) {
  const out = {};
  for (const { abbr, name, published, products, prices } of groups) {
    const usdOf = new Map();
    for (const p of prices) {
      const usd = p.marketPrice ?? p.lowPrice ?? p.midPrice;
      if (typeof usd === 'number' && usd > 0 && !(usdOf.get(p.productId) <= usd)) usdOf.set(p.productId, usd);
    }
    for (const prod of products) {
      const ext = Object.fromEntries((prod.extendedData ?? []).map((e) => [e.name, e.value]));
      const number = ext.Number;
      if (!number) continue;
      if (skipCodes.has(normCode(number.includes('-') ? number : `${abbr}-${number}`))) continue;
      const { base, tags } = splitProductName(prod.name);
      if (base.includes('//')) continue; // tokens
      if (BASIC_RUNE.test(base) && !/[a-z]$/i.test(number.split('/')[0])) continue;
      (out[norm(base)] ??= []).push({
        id: prod.productId, number, abbr: abbr ?? '', set: name ?? abbr ?? '', published: published ?? null,
        rarity: ext.Rarity ?? null,
        // the rune's own letter ("R01c", "A") says nothing the number doesn't
        variant: tags.filter((t) => !/^[A-Z]?\d*[a-z]?$/i.test(t) || /^\d+$/.test(t)).join(' · ') || null,
        // TCGplayer has no picture of some promos yet (imageCount 0: its links answer 403)
        image: prod.imageUrl && prod.imageCount !== 0 ? prod.imageUrl.replace(/_\d+w\.(jpg|png)$/, '_in_1000x1000.$1') : null,
        usd: usdOf.get(prod.productId) ?? null, url: prod.url,
      });
    }
  }
  for (const list of Object.values(out)) list.sort((a, b) => (a.published ?? '').localeCompare(b.published ?? '') || a.number.localeCompare(b.number) || a.id - b.id);
  return Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
}

/**
 * Every Riftbound set from TCGCSV: its abbreviation ("OGN"), products and prices.
 * @param {(url: string) => Promise<string>} fetchText
 */
export async function fetchPriceGroups(fetchText) {
  const groups = JSON.parse(await fetchText(groupsUrl())).results ?? [];
  const sets = [];
  for (const g of groups) {
    const products = JSON.parse(await fetchText(productsUrl(g.groupId))).results ?? [];
    const prices = JSON.parse(await fetchText(pricesUrl(g.groupId))).results ?? [];
    sets.push({ abbr: g.abbreviation ?? null, name: g.name ?? null, published: g.publishedOn?.slice(0, 10) ?? null, products, prices });
  }
  return sets;
}

/** @param {(url: string) => Promise<string>} fetchText */
export const fetchPriceIndex = async (fetchText) => buildPriceIndex(await fetchPriceGroups(fetchText));

/** The European Central Bank's reference rates of the last working day (public, no key needed). */
export const ECB_RATES_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

/**
 * US dollars per euro from the ECB's daily rates, to show TCGplayer's dollar prices in euros.
 * @param {string} xml @returns {{ date: string, usdPerEur: number } | null}
 */
export function parseEcbUsdRate(xml) {
  const date = xml.match(/time=['"](\d{4}-\d\d-\d\d)['"]/)?.[1];
  const rate = Number(xml.match(/currency=['"]USD['"]\s+rate=['"]([\d.]+)['"]/)?.[1]);
  // a dollar has been worth between 0.8 and 1.6 euros for decades: anything else is a bad read
  if (!date || !(rate > 0.6 && rate < 2)) return null;
  return { date, usdPerEur: rate };
}
