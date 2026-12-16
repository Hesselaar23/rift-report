// Official card errata: Riot's errata articles (playriftbound.com, "Rules and Releases") give each
// changed card's new text and its printed text. The newest article wins for a card changed twice
// (Icathian Rain was changed in the Origins errata and again in the Spiritforged errata).
import { cmp } from './identity.mjs';
import { htmlToText } from './cards.mjs';

export const RULES_NEWS_URL = 'https://playriftbound.com/en-us/news/rules-and-releases/';
const ARTICLE_BASE = 'https://playriftbound.com/en-us/news/rules-and-releases/';

/**
 * @typedef {{ name: string, text: string, oldText: string }} ErrataCard
 * @typedef {{ url: string, title: string, published: string|null, cards: ErrataCard[] }} ErrataArticle
 */

/** The errata articles linked from the Rules and Releases page, as full URLs. @param {string} html */
export function findErrataArticles(html) {
  const slugs = new Set();
  for (const m of html.matchAll(/\/en-us\/news\/rules-and-releases\/([a-z0-9-]+)/g)) {
    if (/errata/.test(m[1])) slugs.add(m[1]);
  }
  return [...slugs].sort(cmp).map((slug) => `${ARTICLE_BASE}${slug}/`);
}

const nextData = (html) => {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  return m ? JSON.parse(m[1]) : null;
};

/**
 * Each card in an errata article: a heading with the card's name, then "[NEW TEXT]" paragraphs,
 * a "▲", and "[OLD TEXT]" paragraphs. Headings with no "[NEW TEXT]" after them ("Origins Cards") are
 * section titles and are skipped.
 * @param {string} html @param {string} url @returns {ErrataArticle|null}
 */
export function parseErrataArticle(html, url) {
  const data = nextData(html);
  if (!data) return null;
  let title = null;
  let published = null;
  const bodies = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (o.type === 'articleMasthead') {
      title ??= typeof o.title === 'string' ? o.title : null;
      published ??= typeof o.publishDate === 'string' ? o.publishDate.slice(0, 10) : null;
    }
    if (typeof o.richText?.body === 'string') bodies.push(o.richText.body);
    for (const v of Object.values(o)) walk(v);
  };
  walk(data);
  const blocks = [...bodies.join('\n').matchAll(/<(h[1-6]|p)\b[^>]*>([\s\S]*?)<\/\1>|<hr\s*\/?>/g)]
    .map((m) => (m[1] ? { tag: m[1], text: htmlToText(m[2]).replace(/\n/g, ' ') } : { tag: 'hr', text: '' }));

  const cards = [];
  let heading = null;
  let card = null;
  let part = null;
  const finish = () => {
    if (card?.name && card.text.length) cards.push({ name: card.name, text: card.text.join('\n'), oldText: card.old.join('\n') });
    card = null;
    part = null;
  };
  for (const { tag, text } of blocks) {
    const marker = text.replace(/\s+/g, ' ').trim().toUpperCase();
    if (marker === '[NEW TEXT]') {
      finish();
      card = { name: heading, text: [], old: [] };
      part = 'text';
    } else if (marker === '[OLD TEXT]') {
      if (card) part = 'old';
    } else if (marker === '▲') {
      if (card) part = null;
    } else if (tag === 'hr') {
      finish();
    } else if (/^h[1-3]$/.test(tag)) {
      if (text) {
        finish();
        heading = text;
      }
    } else if (tag === 'p' && card && part && text) {
      card[part === 'text' ? 'text' : 'old'].push(text);
    }
  }
  finish();
  return { url, title: title ?? url, published, cards };
}

/** Case-, quote- and apostrophe-insensitive key, as for card names. */
const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/['’‘`]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Errata by card name key ("icathian rain", "dark child, starter"): the newest article's text.
 * @param {ErrataArticle[]} articles
 * @returns {Map<string, ErrataCard & { source: { title: string, url: string, published: string|null } }>}
 */
export function errataByName(articles) {
  const sorted = [...articles].sort((a, b) => cmp(a.published ?? '', b.published ?? '') || cmp(a.url, b.url));
  const out = new Map();
  for (const a of sorted) {
    for (const c of a.cards) out.set(norm(c.name), { ...c, source: { title: a.title, url: a.url, published: a.published } });
  }
  return out;
}

/**
 * The errata for a gallery card, matched on "name, subtitle" first and then the bare name. A legend
 * is named after its champion ("LeBlanc, Deceiver"), who is one of its tags.
 * @param {Map<string, any>} byName @param {{ name: string, subtitle?: string|null, type?: string, tags?: string[] }} card
 */
export function errataFor(byName, card) {
  const names = [
    ...(card.subtitle ? [`${card.name}, ${card.subtitle}`] : []),
    ...(card.type === 'legend' ? (card.tags ?? []).map((t) => `${t}, ${card.name}`) : []),
    card.name,
  ];
  for (const n of names) {
    const hit = byName.get(norm(n));
    if (hit) return hit;
  }
  return null;
}
