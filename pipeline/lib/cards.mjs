// Official card gallery → card art lookup. Images are hotlinked from Riot's CDN, so the index
// only stores the file name after IMG_BASE (the client adds the base and resize params).
import { cmp } from './identity.mjs';

export const GALLERY_URL = 'https://riftbound.leagueoflegends.com/en-us/card-gallery/';
export const IMG_BASE = 'https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/';

/** @typedef {{ name: string, subtitle: string|null, type: string, orientation: string, code: string, img: string, tags?: string[], info?: CardInfo }} GalleryCard */
/**
 * Everything else the gallery says about a card, for the large card view. Icons are file names
 * after IMG_BASE; text is plain text with line breaks, keeping the gallery's symbols (":rb_might:").
 * @typedef {{ typeLabel: string, superType: string|null, rarity: Ref|null, domains: Ref[], set: string|null,
 *   energy: number|null, power: number|null, might: number|null, mightBonus: number|null,
 *   text: string, effect: string, artist: string|null, typeIcon: string|null }} CardInfo
 * @typedef {{ id: string, label: string, icon: string|null }} Ref
 */
/** @typedef {{ img: string, land?: true, versions?: number }} CardArt */

/** @param {string} html @returns {GalleryCard[]} */
export function parseGallery(html) {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) return [];
  let items = null;
  const find = (o) => {
    if (items || !o || typeof o !== 'object') return;
    if (o.cards && Array.isArray(o.cards.items)) { items = o.cards.items; return; }
    for (const v of Array.isArray(o) ? o : Object.values(o)) find(v);
  };
  find(JSON.parse(m[1]));
  if (!items) return [];
  const out = [];
  for (const it of items) {
    const url = it?.cardImage?.url;
    if (!it?.name || typeof url !== 'string' || !url.startsWith(IMG_BASE)) continue;
    out.push({
      name: it.name,
      subtitle: it.subtitle ?? null,
      type: it.cardType?.type?.[0]?.id ?? 'unknown',
      orientation: it.orientation ?? 'portrait',
      code: it.publicCode ?? it.id ?? '',
      img: url.slice(IMG_BASE.length).split('?')[0],
      tags: Array.isArray(it.tags?.tags) ? it.tags.tags.filter((t) => typeof t === 'string') : [],
      info: cardInfo(it),
    });
  }
  return out;
}

/** an icon on the card CDN, as its file name; icons elsewhere are dropped */
const iconOf = (icon) => {
  const url = icon?.url;
  return typeof url === 'string' && url.startsWith(IMG_BASE) ? url.slice(IMG_BASE.length).split('?')[0] : null;
};
const refOf = (v) => (v && typeof v.id === 'string' ? { id: v.id, label: String(v.label ?? v.id), icon: iconOf(v.icon) } : null);
const numOf = (v) => (v && Number.isFinite(Number(v.id)) ? Number(v.id) : null);

/** Rich text from the gallery or a news article → plain text, one paragraph or line per line. */
export function htmlToText(html) {
  if (typeof html !== 'string') return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h\d)>\s*/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n');
}

/** @returns {CardInfo} */
function cardInfo(it) {
  const type = it.cardType?.type?.[0];
  return {
    typeLabel: String(type?.label ?? ''),
    typeIcon: iconOf(type?.icon),
    superType: it.cardType?.superType?.[0]?.label ?? null,
    rarity: refOf(it.rarity?.value),
    domains: (it.domain?.values ?? []).map(refOf).filter(Boolean),
    set: it.set?.value?.label ?? null,
    energy: numOf(it.energy?.value),
    power: numOf(it.power?.value),
    might: numOf(it.might?.value),
    mightBonus: numOf(it.mightBonus?.value),
    text: htmlToText(it.text?.richText?.body),
    effect: htmlToText(it.effect?.richText?.body),
    artist: (it.illustrator?.values ?? []).map((v) => v?.label).filter(Boolean).join(', ') || null,
  };
}

/**
 * Card details for the large card view, by image file (one entry per printing). Domains and
 * rarities are ids into one shared table of labels and icons.
 * @param {GalleryCard[]} cards
 * @returns {{ refs: Record<string, { label: string, icon: string|null }>, cards: Record<string, object> }}
 */
export function buildCardDetails(cards) {
  const refs = {};
  const keep = (r) => {
    if (!r) return null;
    refs[r.id] ??= { label: r.label, icon: r.icon };
    return r.id;
  };
  const out = {};
  for (const c of [...cards].sort((a, b) => cmp(a.img, b.img))) {
    if (!c.info || out[c.img]) continue;
    const { rarity, domains, ...rest } = c.info;
    const entry = { name: c.name, subtitle: c.subtitle, type: c.type, code: c.code, tags: c.tags ?? [], ...rest, rarity: keep(rarity), domains: domains.map(keep) };
    // leave out empty fields: the file is downloaded whole
    out[c.img] = Object.fromEntries(Object.entries(entry).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));
  }
  return { refs: Object.fromEntries(Object.keys(refs).sort(cmp).map((k) => [k, refs[k]])), cards: out };
}

/** Case-, quote- and apostrophe-insensitive key ("Hunter's Circle" = "Hunters’ Circle"). */
const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/['’‘`]/g, '').replace(/\s+/g, ' ').trim();

/** Base printing ("SFD-185/221") before alt art ("146a"), signatures ("309*") and overnumbered prints. */
const printRank = (code) => {
  const m = code.match(/^[A-Z]+-(\d+)\/(\d+)$/);
  return m && Number(m[1]) <= Number(m[2]) ? 0 : 1;
};

/** @param {GalleryCard[]} cards @returns {Record<string, CardArt>} */
export function buildCardIndex(cards) {
  const best = new Map();
  const printings = new Map();
  const offer = (key, c) => {
    (printings.get(key) ?? printings.set(key, new Set()).get(key)).add(c.img);
    const cur = best.get(key);
    if (!cur || printRank(c.code) - printRank(cur.code) < 0 || (printRank(c.code) === printRank(cur.code) && cmp(c.code, cur.code) < 0)) {
      best.set(key, c);
    }
  };
  for (const c of cards) {
    if (c.type === 'legend') offer(`legend:${norm(c.name)}`, c);
    else if (c.subtitle) {
      offer(norm(`${c.name}, ${c.subtitle}`), c);
      // signature spells/gear carry their champion as subtitle but decklists name them bare
      if (c.type !== 'unit') offer(norm(c.name), c);
    } else offer(norm(c.name), c);
  }
  const index = {};
  for (const key of [...best.keys()].sort(cmp)) {
    const c = best.get(key);
    const versions = printings.get(key).size;
    index[key] = {
      img: c.img,
      ...(c.orientation === 'landscape' ? { land: true } : {}),
      // other printings: alternate art, signature, overnumbered, reprints and promos
      ...(versions > 1 ? { versions } : {}),
    };
  }
  return index;
}

/**
 * @param {Record<string, CardArt>} index
 * @param {string} name a decklist name ("Moonfall", "Vex, Cheerless", "Draven, Glorious Executioner")
 * @param {{ legend?: boolean }} [opts] legends are matched on their title (the part after the comma)
 * @returns {CardArt|null}
 */
export function lookupCard(index, name, opts = {}) {
  if (!name) return null;
  if (opts.legend) {
    const title = legendTitle(name);
    const hit = index[`legend:${norm(title)}`] ?? index[`legend:${norm(dropThe(title))}`];
    if (hit) return hit;
  }
  return index[norm(name)] ?? closestCard(index, name);
}

/** Letters and digits only: "Not So Fast!" = "not so fast", "Thousand Tailed Watcher" = "Thousand-Tailed Watcher". */
const squash = (s) => norm(s).replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '');
const squashed = new WeakMap();

/**
 * Typed names that match no card exactly ("Stupify", "Kai'sa Survior", "ferous forerunner") get the
 * art of the card whose name is closest, within a couple of typos; anything further off gets none.
 */
function closestCard(index, name) {
  const want = squash(name);
  if (want.length < 4) return null;
  let keys = squashed.get(index);
  if (!keys) {
    keys = Object.keys(index).filter((k) => !k.startsWith('legend:')).map((k) => [squash(k), k]);
    squashed.set(index, keys);
  }
  const limit = want.length < 8 ? 1 : want.length < 16 ? 2 : 3;
  let best = null;
  let bestDist = limit + 1;
  for (const [sq, key] of keys) {
    if (Math.abs(sq.length - want.length) >= bestDist) continue;
    const d = sq === want ? 0 : editDistance(sq, want, bestDist);
    if (d < bestDist) [best, bestDist] = [key, d];
    if (d === 0) break;
  }
  if (best) return index[best];
  // a legend written as "Kaisa daughter of the void": its title at the end of the name
  for (const key of Object.keys(index)) {
    if (!key.startsWith('legend:')) continue;
    const title = squash(key.slice(7));
    if (title.length >= 8 && want.endsWith(title)) return index[key];
  }
  return null;
}

/** Levenshtein distance, giving up (returning max) once it reaches max. */
function editDistance(a, b, max) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < low) low = cur[j];
    }
    if (low >= max) return max;
    prev = cur;
  }
  return prev[b.length];
}

const legendTitle = (name) => (name.includes(',') ? name.slice(name.indexOf(',') + 1) : name);
const dropThe = (title) => title.replace(/^\s*the\s+/i, '');

/**
 * The official spelling of a legend whose title an article prefixed with a stray "the"
 * ("Ornn, the Fire Below the Mountain" -> "Ornn, Fire Below the Mountain"); any other name is returned as is.
 * @param {Record<string, CardArt>|undefined} index
 * @param {string} name
 * @returns {string}
 */
export function canonicalLegend(index, name) {
  if (!index || !name || !name.includes(',')) return name;
  const title = legendTitle(name);
  if (index[`legend:${norm(title)}`]) return name;
  const fixed = dropThe(title);
  if (fixed === title || !index[`legend:${norm(fixed)}`]) return name;
  return `${name.slice(0, name.indexOf(','))}, ${fixed.trim()}`;
}

/**
 * Legend card codes as event pages give them ("unl-193", "ogs-019") → the name decklists use
 * ("Vex, Gloomist"). A legend's champion is the tag that is also a unit's name: Kennen's legend
 * is tagged ["Yordle", "Kennen"].
 * @param {GalleryCard[]} cards @returns {Record<string, string>}
 */
export function buildLegendCodes(cards) {
  const units = new Set(cards.filter((c) => c.type === 'unit').map((c) => c.name));
  const out = {};
  for (const c of cards) {
    const m = c.code.match(/^([A-Za-z]+)-(\d+)/);
    const tags = c.tags ?? [];
    const champion = tags.find((t) => units.has(t)) ?? tags[tags.length - 1];
    if (c.type !== 'legend' || !m || !champion) continue;
    out[`${m[1].toLowerCase()}-${m[2]}`] ??= `${champion}, ${c.name}`;
  }
  return Object.fromEntries(Object.keys(out).sort(cmp).map((k) => [k, out[k]]));
}

/**
 * Repairs decklist lines that lost a line break: "Wages of Pain3 Xin Zhao, Vigilant" (3 each) and
 * "Ruin Runner2 Se" + "a Monkey" (2 Ruin Runner, 2 Sea Monkey). A line is only split when the part
 * before the count is a real card name, so names with digits in them are left alone.
 * @param {{n: number, name: string}[]} list
 * @param {Record<string, CardArt>|undefined} index
 * @returns {{n: number, name: string}[]}
 */
export function splitGluedCards(list, index) {
  if (!index) return list;
  const isCard = (name) => Boolean(index[norm(name)]);
  const out = [];
  const queue = [...list];
  while (queue.length) {
    const c = queue.shift();
    const m = c.name.match(/^(.*[^\d\s])(\d+)\s+(.+)$/);
    if (!m || !isCard(m[1]) || isCard(c.name)) {
      out.push(c);
      continue;
    }
    out.push({ ...c, name: m[1].trim() });
    const rest = { n: Number(m[2]), name: m[3].trim() };
    const next = queue[0];
    if (!isCard(rest.name) && next) {
      // the rest was cut off mid-name and its end is the next line ("Se" + "a Monkey")
      const joined = [rest.name + next.name, `${rest.name} ${next.name}`].find(isCard);
      if (joined) {
        queue.shift();
        rest.name = joined;
      }
    }
    queue.unshift(rest);
  }
  return out;
}
