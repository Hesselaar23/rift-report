// Pictures of the printings nobody else has one of yet: RiftHunt (rifthunt.com), a free fan card
// database whose bulk file has a picture of every printing, promos included. Its terms: free for any
// use, a link back appreciated; card names, text and images are Riot's (Fan Content policy).

export const RIFTHUNT_BULK = 'https://api.rifthunt.com/bulk/cards';
// RiftHunt asks for a user agent that names the project
export const RIFTHUNT_HEADERS = { 'user-agent': 'riftbound-regionals-fansite/1.0' };

/** A printing's place: set, collector number and whether it's the metal card ("opp|139/166|metal"). */
export const printKey = (abbr, number, metal) =>
  `${String(abbr).toLowerCase()}|${String(number).toLowerCase().replace(/^[a-z]{2,}-/, '').replace(/-/g, '/')}|${metal ? 'metal' : ''}`;

/**
 * The pictures (and artists) RiftHunt has, by TCGplayer product id and by printing. Pictures hosted by
 * TCGplayer are left out: where TCGplayer lacks one, its link doesn't work.
 * @param {{ cards: any[] }} bulk RiftHunt's /bulk/cards
 * @returns {{ fetched: string|null, byTcg: Record<string, { image: string, artist?: string }>,
 *   byPrint: Record<string, { image: string, artist?: string }> }}
 */
export function riftHuntPictures(bulk) {
  const byTcg = {};
  const byPrint = {};
  for (const c of bulk?.cards ?? []) {
    const image = c.imgUrl;
    if (!image || /tcgplayer/i.test(image)) continue;
    const pic = { image, ...(c.artist ? { artist: c.artist } : {}) };
    if (c.tcgId) byTcg[String(c.tcgId)] = pic;
    // "opp-139-166" → OPP 139/166; "ven-r05b" → VEN r05b
    const m = String(c.riftboundId ?? '').match(/^([a-z0-9]+)-(.+)$/i);
    if (m) {
      const key = printKey(m[1], m[2], /\(Metal\)/i.test(c.name));
      if (!byPrint[key]) byPrint[key] = pic;
    }
  }
  const sort = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  return { fetched: bulk?.fetched ?? null, byTcg: sort(byTcg), byPrint: sort(byPrint) };
}

/** A version's RiftHunt picture: by its TCGplayer product, else by set, number and metal-ness. */
export function pictureFor(pictures, v) {
  if (!pictures) return null;
  return pictures.byTcg?.[String(v.id)] ?? pictures.byPrint?.[printKey(v.abbr, v.number, /\bMetal\b/i.test(v.variant ?? ''))] ?? null;
}
