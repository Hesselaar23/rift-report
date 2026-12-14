// Decklists from official event pages. The page loads a player's deck on demand through Riot's
// events API with a persisted (pre-registered) query, sent by its ID with the page's client headers.
// The ID and client version come from the page's scripts (the query manifest chunk and the
// "Esports Web" client), so a redeploy of Riot's site can change them: requests then fail with
// PersistedQueryNotFound or 4xx, and the updater stops asking after a few failures in a row.

export const DECK_API = 'https://events.playriftbound.com/api/gql';
export const DECK_QUERY_NAME = 'GetRbOpponentDeck';
export const DECK_QUERY_ID = 'dd66846295e1fc50895da30556de1e4d2ff38fdf4f2c0214c7026f8684fba9b0';
export const DECK_HEADERS = {
  accept: 'application/json',
  'apollo-require-preflight': 'true',
  'apollographql-client-name': 'Esports Web',
  'apollographql-client-version': '887b5c6',
};

/** The GET url for one player's deck at one event. */
export function deckUrl(eventId, playerId) {
  const q = new URLSearchParams({
    operationName: DECK_QUERY_NAME,
    variables: JSON.stringify({ eventId, playerId }),
    extensions: JSON.stringify({ persistedQuery: { version: 1, sha256Hash: DECK_QUERY_ID } }),
  });
  return `${DECK_API}?${q}`;
}

/**
 * The deck text from an API response, or null when the player has no visible deck.
 * Throws on API errors, so the caller can tell "no deck" from "the API changed".
 * @param {any} body parsed JSON response @returns {string|null}
 */
export function deckTextFrom(body) {
  if (body?.errors?.length) throw new Error(body.errors.map((e) => e.message).join('; '));
  if (!body || !('data' in body)) throw new Error('unexpected response');
  const text = body.data?.competePlayerById?.tournamentConfig?.deck?.deckText;
  return typeof text === 'string' && text.trim() ? text : null;
}

/** Section header (letters only, lowercased) → section. Card-type groupings count as main deck. */
const SECTIONS = {
  legend: 'legend', legends: 'legend',
  champion: 'champion', chosenchampion: 'champion', championunit: 'champion', champions: 'champion',
  maindeck: 'main', mainboard: 'main', main: 'main', deck: 'main',
  unit: 'main', units: 'main', spell: 'main', spells: 'main', gear: 'main', gears: 'main',
  battlefield: 'battlefields', battlefields: 'battlefields',
  runes: 'runePool', rune: 'runePool', runepool: 'runePool', runedeck: 'runePool',
  sideboard: 'sideboard', side: 'sideboard', sideboards: 'sideboard', sidedeck: 'sideboard',
};

const RUNE = /^(mind|calm|chaos|body|fury|order)(?:\s+runes?)?$/i;

/**
 * The section a line starts, or null. "Main Deck:", "Rune Deck", "Unit : ( 16 )", "Legend :", and with
 * counts: "1 Legend", "40 Main Deck", "Units — 18", "Spells: 24x", "Sideboard (10)".
 */
function sectionOf(line) {
  const m = line.match(/^(?:\d+\s*x?\s+)?([A-Za-z][A-Za-z ]*?)\s*(?:[:—–-]\s*)?(?:\(?\s*\d+\s*x?\s*\)?)?\s*:?\s*$/i);
  if (!m) return null;
  return SECTIONS[m[1].toLowerCase().replace(/[^a-z]/g, '')] ?? null;
}

/** "3 Defy", "3x Defy", "Defy x3", "Defy (3)", "Defy — 3", "1 Diana, Scorn of the Moon [UNL-234]" → card line */
export function parseCardLine(line) {
  let s = line.replace(/[‑–—]/g, (c) => (c === '‑' ? '-' : '—')).replace(/’/g, "'").trim();
  s = s.replace(/\s*\[[^\]]*\]\s*$/, '').trim();
  let n = 1;
  let m;
  if ((m = s.match(/^(\d+)\s*[x×]?\s*(?=\D)(.+)$/i))) [n, s] = [Number(m[1]), m[2]];
  else if ((m = s.match(/^(.+?)\s*(?:[x×]\s*(\d+)|\(\s*(\d+)\s*\)|[—:-]\s*(\d+))$/i))) [n, s] = [Number(m[2] ?? m[3] ?? m[4]), m[1]];
  s = s.replace(/^[x×]\s+/i, '').trim();
  // "Nasus - Curator of the Sands" / "Nasus — Curator…" → "Nasus, Curator of the Sands"
  if (!s.includes(',')) s = s.replace(/\s+[—-]\s+/, ', ');
  return { n, name: s };
}

/**
 * Deck text as the player submitted it ("Legend:\n1 Kennen, Heart of the Tempest\n\nMainDeck:\n3 Baron
 * Nashor…", but also "3x Defy", "Defy x3", missing or renamed headers) → the deck shape the articles give.
 * Lines before any header count as main deck.
 * @param {string} text
 */
export function parseDeckText(text) {
  const out = { legend: [], champion: [], main: [], battlefields: [], runePool: [], sideboard: [] };
  let section = 'main';
  /** A card where it doesn't fit (a non-rune under Runes, a 4th battlefield, a 2nd champion) starts an unlabelled block:
   *  the main deck while that is still empty, else the sideboard. */
  const overflow = () => (out.main.length ? 'sideboard' : 'main');
  const add = (card) => {
    const rune = card.name.match(RUNE);
    if (rune) {
      out.runePool.push({ n: card.n, name: `${rune[1][0].toUpperCase()}${rune[1].slice(1).toLowerCase()} Rune` });
      return;
    }
    const full = section === 'runePool'
      || (section === 'battlefields' && out.battlefields.length >= 3)
      || ((section === 'legend' || section === 'champion') && out[section].length >= 1);
    if (full) section = overflow();
    out[section].push(card);
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const next = sectionOf(line);
    if (next) { section = next; continue; }
    // "Legend: Kennen, Heart of the Tempest" on one line
    const inline = line.match(/^([A-Za-z ]+):\s*(.+)$/);
    if (inline && sectionOf(`${inline[1]}:`)) {
      section = sectionOf(`${inline[1]}:`);
      add(parseCardLine(inline[2]));
      continue;
    }
    add(parseCardLine(line));
  }
  return {
    legend: out.legend[0]?.name ?? '',
    champion: out.champion[0]?.name ?? '',
    main: out.main,
    battlefields: out.battlefields,
    runePool: out.runePool,
    sideboard: out.sideboard,
  };
}
