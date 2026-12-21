// Event registry (data/events.registry.json): one entry per results article. Entries the owner
// has written or edited are never overwritten; unknown articles get a derived entry.
import { slugify, cmp } from './identity.mjs';

/** @typedef {{ articleSlug?: string, slug: string, name: string, kind: 'RC'|'RQ'|'SIDE'|'REGIONAL'|'CONTINENTAL',
 *   city: string, location: string, date: string|null, endDate?: string, rosterEventId?: string,
 *   locatorEventId?: string }} RegistryEntry */
/** @typedef {{ entries: RegistryEntry[] }} Registry */

const TOP_DECKS = /[’']s?\s+Top Decks\s*$/i;

/** "Best Ofs for the North American Championship" → "North American": the championship it picks decks from */
const BEST_OFS = /\bbest[\s-]*ofs?\s+(?:for|from|of)\s+the\s+(.+?)\s+(?:regional\s+)?championship\b/i;
export const bestOfsRegion = (title) => title.match(BEST_OFS)?.[1].trim() ?? null;

/** @param {string} s */
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep, c) => sep + c.toUpperCase());

/** @param {string} title @param {string} lead @returns {'RC'|'RQ'} */
// Title only: RQ articles' opening paragraphs mention the Championship as what players qualify for.
export function inferKind(title, _lead) {
  return /Championship/i.test(title) ? 'RC' : 'RQ';
}

/** @param {string} title @returns {string} the city, or "" when the title doesn't follow the pattern */
export function cityFromTitle(title) {
  if (!TOP_DECKS.test(title)) return '';
  const city = title.replace(TOP_DECKS, '').trim();
  return city === city.toUpperCase() ? titleCase(city) : city;
}

/**
 * @param {Registry} reg
 * @param {{ articleSlug: string, title: string, lead: string, published: string|null }} a
 * @returns {{ registry: Registry, added: RegistryEntry|null, linked?: string, waiting?: string }}
 */
export function upsertFromArticle(reg, a) {
  if (reg.entries.some((e) => e.articleSlug === a.articleSlug)) return { registry: reg, added: null };
  // a "Best Ofs" article is a selection of decks from a championship: it belongs to that event (its decks
  // get a Best Ofs tag there), never an event of its own. Until the championship is listed, it waits.
  const region = bestOfsRegion(a.title);
  if (region) {
    const want = region.toLowerCase();
    const day = a.published?.slice(0, 10) ?? null;
    const target = reg.entries
      .filter((e) => e.kind === 'RC' && !e.articleSlug && e.name.toLowerCase().includes(want)
        && (!day || !e.date || (e.date <= day && Date.parse(day) - Date.parse(e.date) <= 60 * 86_400_000)))
      .sort((x, y) => cmp(y.date ?? '', x.date ?? ''))[0];
    if (!target) return { registry: reg, added: null, waiting: region };
    const entries = reg.entries.map((e) => (e === target ? { articleSlug: a.articleSlug, ...e } : e));
    return { registry: { ...reg, entries }, added: null, linked: target.slug };
  }
  const kind = inferKind(a.title, a.lead);
  const city = cityFromTitle(a.title);
  // the results of an event already listed (added from the schedule, without an article): link the two
  const held = city && a.published && reg.entries.find((e) => !e.articleSlug && e.date && slugify(e.city) === slugify(city)
    && a.published.slice(0, 10) >= e.date && Date.parse(a.published) - Date.parse(e.date) <= 21 * 86_400_000);
  if (held) {
    const entries = reg.entries.map((e) => (e === held ? { articleSlug: a.articleSlug, ...e } : e));
    return { registry: { ...reg, entries }, added: null, linked: held.slug };
  }
  const base = city ? `${slugify(city)}-${kind.toLowerCase()}` : slugify(a.articleSlug);
  const taken = new Set(reg.entries.map((e) => e.slug));
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  const added = {
    articleSlug: a.articleSlug,
    slug,
    name: city ? `${city} Regional ${kind === 'RC' ? 'Championship' : 'Qualifier'}` : titleCase(a.title.trim()),
    kind,
    city,
    location: city,
    date: a.published,
  };
  const entries = [...reg.entries, added].sort((x, y) => cmp(x.articleSlug ?? '', y.articleSlug ?? '') || cmp(x.slug, y.slug));
  return { registry: { ...reg, entries }, added };
}
