// The site's card file (web/public/data/cards.json): the gallery's details for each printing, with
// the newest official errata and the card's market price. Loaded only when someone opens a card.
import { errataByName, errataFor } from './errata.mjs';
import { normCode, BASIC_RUNE } from './prices.mjs';
import { pictureFor } from './rifthunt.mjs';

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
 * @param {ReturnType<import('./rifthunt.mjs').riftHuntPictures> | null} [pictures] RiftHunt's, for versions without one
 * @param {{ updated?: string, cards?: Record<string, { usd: number, url: string }>,
 *   codes?: Record<string, { usd: number, url: string }>,
 *   extraVersions?: Record<string, import('./prices.mjs').ExtraVersion[]>, setDates?: Record<string, string> } | null} prices
 */
export function cardsForSite(details, articles, prices, pictures = null) {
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
  addVersions(cards, details, prices, pictures);
  return { refs: details.refs, pricesUpdated: prices?.updated ?? null, cards };
}

/** A printing with a letter after its number: alternate art or promo (OGN-007a/298, RAD-R01b). */
const isAltArt = (code) => /^[A-Z]+-[A-Z]?\d+[a-z]/.test(code);

/** The names TCGplayer may give a card: "name, subtitle", "champion, title" for legends, the bare name. */
function namesOf(c) {
  return [
    ...(c.subtitle ? [`${c.name}, ${c.subtitle}`] : []),
    ...(c.type === 'legend' ? (c.tags ?? []).map((t) => `${t}, ${c.name}`) : []),
    c.name,
  ].map(norm);
}

/**
 * Adds the printings Riot's gallery lacks to each card's versions, from TCGplayer (its picture,
 * price and version name; the rest of the details are the card's): promos, Nexus Night and prize
 * wall cards, metal cards, signatures, oversized battlefields. They come after the gallery's
 * printings, oldest set first. The basic runes list the Origins rune, then every alternate art
 * (gallery and TCGplayer together) oldest set first, without their plain reprints.
 * Changes `cards` in place: TCGplayer versions are added as "tcg-<product id>".
 */
function addVersions(cards, details, prices, pictures) {
  const extra = prices?.extraVersions ?? {};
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
  // each gallery card's printings (sorted already), and which name leads to which card; a bare name
  // shared by several cards (units "Jinx, Rebel" and "Jinx, Demolitionist") leads nowhere
  const groups = new Map();
  const nameTo = new Map();
  for (const [img, c] of Object.entries(cards)) {
    const k = versionKey(c);
    if (!groups.has(k)) groups.set(k, c.versions ?? [img]);
    for (const n of namesOf(c)) nameTo.set(n, nameTo.has(n) && nameTo.get(n) !== k ? null : k);
  }
  const known = new Set(Object.values(cards).map((c) => normCode(c.code)));
  const extrasOf = new Map();
  for (const [name, list] of Object.entries(extra)) {
    const k = nameTo.get(name);
    if (!k) continue;
    for (const v of list) {
      if (known.has(normCode(`${v.abbr}-${v.number}`))) continue;
      (extrasOf.get(k) ?? extrasOf.set(k, new Map()).get(k)).set(v.id, v);
    }
  }
  // TCGplayer's picture; else RiftHunt's (credited); else a twin's: the same printing sold another way
  // (a metal card from the prize wall and from Best Of, a serial-numbered bundle card), said so;
  // else none yet, which the site says too. The artist is RiftHunt's when it knows it.
  const metal = (v) => /\bMetal\b/i.test(v.variant ?? '');
  const pictureOf = (v, list, sameArt) => {
    const rh = pictureFor(pictures, v);
    const imageOf = (t) => t.image ?? pictureFor(pictures, t)?.image;
    const twin = list.find((t) => t !== v && t.abbr === v.abbr && t.number === v.number && metal(t) === metal(v) && imageOf(t));
    let pic;
    if (v.image) pic = { image: v.image };
    else if (rh) pic = { image: rh.image, imageSource: 'RiftHunt' };
    else if (twin) {
      pic = { image: imageOf(twin), ...(twin.image ? {} : { imageSource: 'RiftHunt' }), ...(twin.variant ? { imageOf: twin.variant } : {}) };
    } else if (metal(v) && sameArt(v)) {
      // a metal card has the standard card's art: Riot's picture of that, said so
      pic = { image: sameArt(v), imageOf: 'standard', ...(cards[sameArt(v)].artist ? { artist: cards[sameArt(v)].artist } : {}) };
    } else pic = { noImage: true };
    return { ...(rh?.artist ? { artist: rh.artist } : {}), ...pic };
  };
  for (const [k, gallery] of groups) {
    const base = cards[gallery[0]];
    // the gallery printing with the same collector number (UNL-195/219 for a metal 195/219)
    const sameArt = (v) => gallery.find((i) => cards[i].code.replace(/^[A-Z]+-/, '') === v.number);
    const rune = BASIC_RUNE.test(base.name);
    const tcg = [...(extrasOf.get(k)?.values() ?? [])];
    if (!tcg.length && !rune) continue;
    const { code: _c, rarity: _r, artist: _a, set: _s, price: _p, versions: _v, ...shared } = base;
    const added = tcg.map((v) => {
      const key = `tcg-${v.id}`;
      cards[key] = {
        ...shared, code: v.number, set: v.set, ...pictureOf(v, tcg, sameArt),
        ...(v.variant ? { variant: v.variant } : {}),
        ...(rarityRef(v.rarity) ? { rarity: rarityRef(v.rarity) } : {}),
        ...(v.usd != null ? { price: { usd: v.usd, url: v.url } } : {}),
      };
      return { key, date: v.published ?? '', code: `${v.abbr}-${v.number}` };
    });
    let versions;
    if (rune) {
      const std = gallery.find((i) => /^OGN-\d+\/\d+$/.test(cards[i].code)) ?? gallery.find((i) => !isAltArt(cards[i].code)) ?? gallery[0];
      const setDate = { ...prices?.setDates, ...Object.fromEntries(tcg.filter((v) => v.published).map((v) => [v.abbr, v.published])) };
      const alts = [
        ...gallery.filter((i) => i !== std && isAltArt(cards[i].code)).map((i) => ({ key: i, date: setDate[cards[i].code.split('-')[0]] ?? '', code: cards[i].code })),
        ...added,
      ].sort((a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
      versions = [std, ...alts.map((a) => a.key)];
    } else {
      versions = [...gallery, ...added.map((a) => a.key)];
    }
    if (versions.length < 2) continue;
    for (const key of new Set([...gallery, ...versions])) cards[key].versions = versions;
  }
}
