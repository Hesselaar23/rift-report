// Event registry (data/events.registry.json): one entry per results article. Entries the owner
// has written or edited are never overwritten; unknown articles get a derived entry.
import { slugify, cmp } from './identity.mjs';

/** @typedef {{ articleSlug?: string, slug: string, name: string, kind: 'RC'|'RQ'|'SIDE', city: string,
 *   location: string, date: string|null, rosterEventId?: string, locatorEventId?: string }} RegistryEntry */
/** @typedef {{ entries: RegistryEntry[] }} Registry */

const TOP_DECKS = /[’']s?\s+Top Decks\s*$/i;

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
 * @returns {{ registry: Registry, added: RegistryEntry|null }}
 */
export function upsertFromArticle(reg, a) {
  if (reg.entries.some((e) => e.articleSlug === a.articleSlug)) return { registry: reg, added: null };
  const kind = inferKind(a.title, a.lead);
  const city = cityFromTitle(a.title);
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
