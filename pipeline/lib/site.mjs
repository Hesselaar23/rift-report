// Turn the committed caches (registry, parsed articles, rosters, aliases) into the site's data:
// one small bundled SiteData plus one EventDetail per event. Pure and deterministic.
import { playerKey, assignSlugs, cmp } from './identity.mjs';
import { lookupCard, canonicalLegend, splitGluedCards } from './cards.mjs';
import { parseDeckText } from './eventdecks.mjs';

/** @param {number|null} rank @returns {{ label: string, tier: 't1'|'t2'|'t4'|'t8'|'t16'|'bo' }} */
export function placement(rank) {
  if (rank == null) return { label: 'Best of', tier: 'bo' };
  if (rank === 1) return { label: 'Champion', tier: 't1' };
  if (rank === 2) return { label: 'Finalist', tier: 't2' };
  if (rank <= 4) return { label: 'Top 4', tier: 't4' };
  if (rank <= 8) return { label: 'Top 8', tier: 't8' };
  if (rank <= 16) return { label: 'Top 16', tier: 't16' };
  return { label: 'Best of', tier: 'bo' };
}

/** Riot's "Best Ofs for the … Championship" articles: a selection of decks from that event */
export const BEST_OFS_SLUG = /(^|-)best-ofs?(-|$)/;

const normName = (s) => s.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
const character = (s) => normName(s.split(',')[0]);
const sum = (cards) => cards.reduce((a, c) => a + (c.n || 0), 0);
const byKey = (o) => Object.keys(o).sort().map((k) => o[k]);

/**
 * Fill a missing legend from the chosen champion when exactly one legend fits.
 * @template {{ status: string, decks: any[], legendMeta: { legend: string }[] }} A
 * @param {Record<string, A>} articles @returns {Record<string, A>}
 */
export function fillMissingLegends(articles) {
  const ok = byKey(articles).filter((a) => a.status === 'ok');
  /** champion (exact) -> normalized legend -> spelling */
  const pairs = new Map();
  /** character -> normalized legend -> { spelling, fromDeck } */
  const byChar = new Map();
  const addCandidate = (legend, fromDeck) => {
    const c = character(legend);
    if (!byChar.has(c)) byChar.set(c, new Map());
    const m = byChar.get(c);
    const n = normName(legend);
    const cur = m.get(n);
    if (!cur || (fromDeck && !cur.fromDeck) || (fromDeck === cur.fromDeck && legend < cur.spelling)) {
      m.set(n, { spelling: legend, fromDeck });
    }
  };
  for (const a of ok) {
    for (const d of a.decks) {
      if (!d.legend) continue;
      addCandidate(d.legend, true);
      if (d.champion) {
        if (!pairs.has(d.champion)) pairs.set(d.champion, new Map());
        const m = pairs.get(d.champion);
        const n = normName(d.legend);
        if (!m.has(n) || d.legend < m.get(n)) m.set(n, d.legend);
      }
    }
    for (const row of a.legendMeta) if (row.legend) addCandidate(row.legend, false);
  }
  const fromCharacter = (champion) => {
    const m = byChar.get(character(champion));
    if (!m) return null;
    let cands = [...m.values()];
    if (cands.some((c) => c.spelling.includes(','))) cands = cands.filter((c) => c.spelling.includes(','));
    return cands.length === 1 ? cands[0].spelling : null;
  };
  const guess = (champion) => {
    const p = pairs.get(champion);
    if (p && p.size === 1) return [...p.values()][0];
    return fromCharacter(champion);
  };
  return Object.fromEntries(Object.entries(articles).map(([k, a]) => {
    if (a.status !== 'ok') return [k, a];
    const decks = a.decks.map((d) => {
      if (d.legend || !d.champion) return d;
      const legend = guess(d.champion);
      return legend ? { ...d, legend, legendInferred: true } : d;
    });
    return [k, { ...a, decks }];
  }));
}

/**
 * Placement from official standings. Top cut finishes and Top 16 only once the event is completed.
 * @param {{ rank: number, finish: number|null, day2: boolean }} p @param {boolean} completed
 * @returns {{ label: string, tier: 't1'|'t2'|'t4'|'t8'|'t16'|'d2'|'d1' }}
 */
export function standingPlacement(p, completed) {
  if (p.finish === 1) return { label: 'Champion', tier: 't1' };
  if (p.finish === 2) return { label: 'Finalist', tier: 't2' };
  if (p.finish === 4) return { label: 'Top 4', tier: 't4' };
  if (p.finish === 8) return { label: 'Top 8', tier: 't8' };
  if (completed && p.rank <= 16) return { label: 'Top 16', tier: 't16' };
  return p.day2 ? { label: 'Day 2', tier: 'd2' } : { label: 'Day 1', tier: 'd1' };
}

/** "Final", "Semifinals", "Quarterfinals", then "Round of 16" and up, counted back from the final. */
export function bracketRoundName(index, rounds) {
  const left = rounds - index;
  if (left === 1) return 'Final';
  if (left === 2) return 'Semifinals';
  if (left === 3) return 'Quarterfinals';
  return `Round of ${2 ** left}`;
}

const pct = (n, total) => (total ? `${((n / total) * 100).toFixed(1)}%` : '');

/** Legend table (Day 1 field vs Day 2) from standings, by champion, like the articles' tables. */
export function legendMetaFromStandings(players) {
  const rows = new Map();
  const total1 = players.filter((p) => p.legendName).length;
  const total2 = players.filter((p) => p.legendName && p.day2).length;
  for (const p of players) {
    if (!p.legendName) continue;
    const legend = p.legendName.split(',')[0].trim();
    const r = rows.get(legend) ?? { legend, day1: 0, day2: 0 };
    r.day1++;
    if (p.day2) r.day2++;
    rows.set(legend, r);
  }
  return [...rows.values()]
    .sort((a, b) => b.day1 - a.day1 || cmp(a.legend, b.legend))
    .map((r) => ({ ...r, pctDay1: pct(r.day1, total1), pctDay2: pct(r.day2, total2) }));
}

const dateDesc = (a, b) => {
  if (a.date === b.date) return 0;
  if (a.date == null) return 1;
  if (b.date == null) return -1;
  return a.date < b.date ? 1 : -1;
};

/**
 * @param {{ registry: { entries: any[] }, articles: Record<string, any>, rosters: Record<string, { eventId: string, players: string[] }>,
 *   standings?: Record<string, import('./standings.mjs').Standings>, legendCodes?: Record<string, string>,
 *   eventDecks?: Record<string, { eventId: string, decks: Record<string, any> }>,
 *   aliases: Record<string,string>, prefixes: string[], cards?: Record<string, {img: string, land?: true}> }} input
 */
/**
 * What a deck costs to buy: the cheapest copy of every card (TCGplayer market price). The deck is
 * the legend, chosen champion, main deck, battlefields and runes; the sideboard is priced apart.
 * Cards with no price are counted in `missing` rather than guessed.
 * @param {{ legend?: string, champion?: string, main: {n:number,name:string}[], battlefields: {n:number,name:string}[], runePool: {n:number,name:string}[], sideboard: {n:number,name:string}[] }} d
 * @param {Record<string, { usd: number }>} index
 */
export function deckPrice(d, index) {
  let missing = 0;
  const cost = (lines) => lines.reduce((sum, l) => {
    const hit = lookupCard(index, l.name);
    if (!hit) missing += l.n || 0;
    return sum + (hit ? hit.usd * (l.n || 0) : 0);
  }, 0);
  const heads = [d.legend, d.champion].filter(Boolean).map((name) => ({ n: 1, name }));
  const fix = (lines) => splitGluedCards(lines, index);
  const usd = cost([...heads, ...fix(d.main), ...fix(d.battlefields), ...fix(d.runePool)]);
  const missingDeck = missing;
  const sideboardUsd = cost(fix(d.sideboard));
  const round = (x) => Math.round(x * 100) / 100;
  return { usd: round(usd), sideboardUsd: round(sideboardUsd), missing: missingDeck, missingSideboard: missing - missingDeck };
}

const squash = (s) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Article decks whose name matches nobody in the standings (the article spells it differently,
 * e.g. "Factor" for "EclipseFactor") are linked to the standings row with the same final rank,
 * but only when that row has no deck of its own and the legend agrees. A row without a legend
 * needs the names to contain one another instead. The row then gets the deck's legend when it
 * had none. Mutates decks[].key and ranked[].legendName.
 * @param {{key: string, player: string, legend?: string, overallRank?: number|null}[]} decks
 * @param {{key: string, name: string, rank: number, legendName: string|null}[]} ranked
 */
export function linkDecksByRank(decks, ranked) {
  const rowKeys = new Set(ranked.map((p) => p.key));
  const claimed = new Set(decks.map((d) => d.key).filter((k) => rowKeys.has(k)));
  for (const d of decks) {
    if (rowKeys.has(d.key) || d.overallRank == null) continue;
    const row = ranked.find((p) => p.rank === d.overallRank);
    if (!row || claimed.has(row.key)) continue;
    const a = squash(d.player);
    const b = squash(row.name);
    const agrees = row.legendName
      ? Boolean(d.legend) && row.legendName === d.legend
      : Boolean(a && b) && (a.includes(b) || b.includes(a));
    if (!agrees) continue;
    d.key = row.key;
    claimed.add(row.key);
  }
  // a row without a legend takes the one from its deck
  const legendOf = new Map(decks.filter((d) => d.legend).map((d) => [d.key, d.legend]));
  for (const p of ranked) if (!p.legendName && legendOf.has(p.key)) p.legendName = legendOf.get(p.key);
}

export function buildSite({ registry, articles, rosters, standings = {}, eventDecks = {}, legendCodes = {}, aliases, prefixes, cards, prices = null }) {
  /** card line + its art (when the official gallery knows it) */
  const withArt = (l) => {
    const a = cards ? lookupCard(cards, l.name) : null;
    return a ? { ...l, ...a } : l;
  };
  /** a deck section with lines that lost their line break split up again, with art */
  const fix = (list) => splitGluedCards(list, cards).map(withArt);
  const legendArt = {};
  // fix legend spellings first, so a misspelled legend counts with the real one (also when inferring legends)
  const spelled = Object.fromEntries(Object.entries(articles).map(([k, a]) => [k, a?.decks
    ? { ...a, decks: a.decks.map((d) => (d.legend ? { ...d, legend: canonicalLegend(cards, d.legend) } : d)) }
    : a]));
  const filled = fillMissingLegends(spelled);
  const keyOf = (handle) => playerKey(handle, prefixes, aliases);

  // 1. events with their decks (article order gives stable deck ids)
  const events = [];
  for (const entry of [...registry.entries].sort((a, b) => cmp(a.articleSlug ?? '', b.articleSlug ?? '') || cmp(a.slug, b.slug))) {
    const art = filled[entry.articleSlug];
    const okArt = art && art.status === 'ok' ? art : null;
    const roster = rosters[entry.slug] ?? null;
    const st = standings[entry.slug]?.players?.length ? standings[entry.slug] : null;
    const ranked = st
      // Riot's event pages give a legend code; the old event site gives the legend's name
      ? st.players.map((p) => ({
        ...p,
        legendName: (p.legend && legendCodes[p.legend]) || (p.legendName ? canonicalLegend(cards, p.legendName) : null) || null,
        key: keyOf(p.name),
      }))
      : [];
    // decks from the article; without one, the decks fetched from the event page (in standings order).
    // A "Best Ofs" article is a pick of decks: with the event page's decks, those stay and the picked
    // ones are tagged (a pick missing from the event page is added); without, its decks are the event's.
    const fetched = eventDecks[entry.slug]?.decks ?? {};
    const bestOfs = Boolean(okArt && BEST_OFS_SLUG.test(entry.articleSlug ?? ''));
    const pageDecks = ranked
      .filter((p) => p.playerId && fetched[p.playerId])
      .map((p) => {
        const pl = standingPlacement(p, st.status === 'COMPLETED');
        const parsed = parseDeckText(fetched[p.playerId].text);
        // no battlefield section (a list without headers): the gallery knows which cards are battlefields
        if (!parsed.battlefields.length && cards) {
          const isField = (c) => lookupCard(cards, c.name)?.land;
          parsed.battlefields = parsed.main.filter(isField);
          parsed.main = parsed.main.filter((c) => !isField(c));
        }
        // the event page's legend is official; the typed one is only a fallback
        return { ...parsed, legend: p.legendName ?? parsed.legend, player: p.name, overallRank: p.rank, placement: pl.label, tier: pl.tier, fromEventPage: true };
      });
    const articleDecks = (okArt?.decks ?? []).map((d) => (bestOfs ? { ...d, bestOf: true } : d));
    let raw = articleDecks.length ? articleDecks : pageDecks;
    if (bestOfs && pageDecks.length) {
      const picked = new Set(articleDecks.map((d) => keyOf(d.player)));
      const onPage = new Set(pageDecks.map((d) => keyOf(d.player)));
      raw = [
        ...pageDecks.map((d) => (picked.has(keyOf(d.player)) ? { ...d, bestOf: true } : d)),
        ...articleDecks.filter((d) => !onPage.has(keyOf(d.player))),
      ];
    }
    if (!raw.length && !roster && !st) continue;
    const decks = raw
      .map((d, i) => ({ d, i }))
      .sort((x, y) => (x.d.overallRank ?? Infinity) - (y.d.overallRank ?? Infinity) || x.i - y.i)
      .map(({ d, i }) => ({ ...d, id: `${entry.slug}-${i}`, key: keyOf(d.player) }));
    if (st?.status === 'COMPLETED') linkDecksByRank(decks, ranked);
    events.push({
      entry, okArt, roster, decks, st, ranked,
      date: entry.date ?? okArt?.published ?? null,
    });
  }
  events.sort((a, b) => dateDesc(a, b) || cmp(a.entry.slug, b.entry.slug));

  // 2. player slugs (people with a published deck or an official placement get a page)
  const slugs = assignSlugs(events.flatMap((e) => [...e.decks.map((d) => d.key), ...e.ranked.map((p) => p.key)]));
  const legendImgOf = (legend) => {
    const img = cards && legend ? lookupCard(cards, legend, { legend: true })?.img : undefined;
    if (img) legendArt[legend] = img;
    return img;
  };

  // 3. per-event summary + detail
  const details = [];
  const summaries = [];
  const players = new Map();
  for (const e of events) {
    const { entry, okArt, roster, decks, st, ranked } = e;
    const completed = st?.status === 'COMPLETED';
    const deckChamp = decks.find((d) => d.overallRank === 1);
    const standChamp = ranked.find((p) => p.finish === 1);
    const champ = deckChamp
      ?? (standChamp ? { player: standChamp.name, key: standChamp.key, legend: standChamp.legendName ?? '' } : null);
    if (champ?.legend) legendImgOf(champ.legend);
    const summary = {
      slug: entry.slug,
      name: entry.name,
      kind: entry.kind,
      date: e.date,
      location: entry.location,
      deckCount: decks.length,
      rosterCount: roster ? roster.players.length : null,
      hasDecks: decks.length > 0,
      standingsCount: st ? st.players.length : null,
      inProgress: Boolean(st && !completed),
      // a finished event whose organizers kept the decklists private: they won't be published later
      ...(completed && st.deckVisibility === 'HIDDEN' ? { decksPrivate: true } : {}),
      champion: champ ? { player: champ.player, playerSlug: slugs.get(champ.key), legend: champ.legend } : null,
      sourceUrl: okArt ? okArt.url : null,
      standingsUrl: st?.url ?? (st?.eventId ? `https://playriftbound.com/en-US/events/${st.eventId}` : null),
    };
    summaries.push(summary);

    const spotlight = new Map();
    const outDecks = decks.map(({ key, fromEventPage, ...d }) => {
      const p = fromEventPage ? { label: d.placement, tier: d.tier } : placement(d.overallRank);
      if (d.legend) {
        const base = d.legend.split(',')[0].trim();
        const s = spotlight.get(base) ?? { legend: base, decks: 0, best: 9999 };
        s.decks++;
        if (d.overallRank && d.overallRank < s.best) s.best = d.overallRank;
        spotlight.set(base, s);
      }
      const slug = slugs.get(key);
      const pl = players.get(key) ?? { handles: new Set(), results: [] };
      pl.handles.add(d.player);
      pl.results.push({
        eventSlug: entry.slug, eventName: entry.name, date: e.date, kind: entry.kind, deckId: d.id,
        placement: p.label, tier: p.tier, overallRank: d.overallRank, legend: d.legend, champion: d.champion,
        ...(d.legendInferred ? { legendInferred: true } : {}),
        _player: d.player,
      });
      players.set(key, pl);
      const legendImg = legendImgOf(d.legend);
      const championImg = cards && d.champion ? lookupCard(cards, d.champion)?.img : undefined;
      return {
        ...d,
        // the list as the player submitted it on the event page (otherwise: from Riot's article)
        ...(fromEventPage ? { fromEventPage: true } : {}),
        ...(legendImg ? { legendImg } : {}),
        ...(championImg ? { championImg } : {}),
        main: fix(d.main), battlefields: fix(d.battlefields),
        runePool: fix(d.runePool), sideboard: fix(d.sideboard),
        playerSlug: slug, placement: p.label, tier: p.tier,
        ...(prices?.cards ? { price: { ...deckPrice(d, prices.cards), asOf: prices.updated ?? null } } : {}),
        counts: { main: sum(d.main), battlefields: d.battlefields.length, sideboard: sum(d.sideboard) },
      };
    });
    // official standings: a placement for everyone, merged into their deck result when they have one
    const deckResult = new Map(decks.map((d) => [d.key, d.id]));
    const slugOf = (name) => (name ? slugs.get(keyOf(name)) ?? null : null);
    const outStandings = ranked.map((p) => {
      const pl = standingPlacement(p, completed);
      const record = `${p.wins}-${p.losses}-${p.draws}`;
      const legendImg = legendImgOf(p.legendName);
      const entryOf = players.get(p.key) ?? { handles: new Set(), results: [] };
      entryOf.handles.add(p.name);
      const existing = deckResult.has(p.key) && entryOf.results.find((r) => r.deckId === deckResult.get(p.key));
      if (existing) Object.assign(existing, { record, points: p.points });
      else {
        entryOf.results.push({
          eventSlug: entry.slug, eventName: entry.name, date: e.date, kind: entry.kind, deckId: null,
          placement: pl.label, tier: pl.tier, overallRank: completed ? p.rank : null,
          legend: p.legendName ?? '', champion: '', record, points: p.points,
          _player: p.name,
        });
      }
      players.set(p.key, entryOf);
      return {
        rank: p.rank, player: p.name, playerSlug: slugs.get(p.key), legend: p.legendName,
        ...(legendImg ? { legendImg } : {}),
        record, points: p.points, day2: p.day2, placement: pl.label, tier: pl.tier,
        deckId: deckResult.get(p.key) ?? null,
        matches: (p.matches ?? []).map((m) => ({ ...m, opponentSlug: slugOf(m.opponent) })),
      };
    });

    details.push({
      event: summary,
      legendMeta: okArt?.legendMeta?.length ? okArt.legendMeta : st ? legendMetaFromStandings(ranked) : [],
      legendSpotlight: [...spotlight.values()],
      decks: outDecks,
      roster: roster
        ? roster.players.map((name) => ({ name, playerSlug: slugs.get(keyOf(name)) ?? null }))
        : null,
      standings: st ? outStandings : null,
      /** Swiss rounds on day 1 and in all, to split a player's record by day */
      rounds: st ? { day1: st.day1Rounds ?? null, swiss: st.swissRounds ?? null } : null,
      bracket: st?.bracket?.length ? st.bracket.map((matches, i) => ({
        name: bracketRoundName(i, st.bracket.length),
        matches: matches.map((m) => ({
          status: m.status,
          sides: m.sides.map((side) => {
            const row = outStandings.find((x) => x.player === side.name);
            return {
              ...side,
              playerSlug: row?.playerSlug ?? null,
              legend: row?.legend ?? null,
              deckId: row?.deckId ?? null,
              ...(row?.legendImg ? { legendImg: row.legendImg } : {}),
            };
          }),
        })),
      })) : null,
    });
  }

  // 4. player summaries
  const playerList = [...players.entries()].map(([key, pl]) => {
    const results = pl.results.sort((a, b) => dateDesc(a, b) || cmp(a.eventSlug, b.eventSlug));
    const name = results[0]._player;
    return {
      slug: slugs.get(key),
      name,
      handles: [...pl.handles].sort(),
      results: results.map(({ _player, ...r }) => r),
    };
  }).sort((a, b) => cmp(a.slug, b.slug));

  const sortedArt = {};
  for (const k of Object.keys(legendArt).sort(cmp)) sortedArt[k] = legendArt[k];
  return { site: { events: summaries, players: playerList, legendArt: sortedArt }, details };
}
