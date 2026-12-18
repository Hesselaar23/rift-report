// Card art is hotlinked from Riot's official CDN, which resizes and converts on the fly.
export const IMG_BASE = "https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/";

export const artUrl = (img: string, w: number) => `${IMG_BASE}${img}?accountingTag=RB&w=${w}&fm=webp`;

/** src + srcSet for a card shown about `w` CSS pixels wide (2x for sharp screens). A full URL (a
 *  version Riot's gallery lacks, pictured by TCGplayer) is used as it is. */
export const artSrc = (img: string, w: number) => (/^https?:\/\//.test(img) ? { src: img } : {
  src: artUrl(img, w),
  srcSet: `${artUrl(img, w)} 1x, ${artUrl(img, w * 2)} 2x`,
});

/** Riot's file names end in "-<width>x<height>.png". A landscape card (battlefield) stored as an
 *  upright file has to be turned 90° to fill its landscape frame. */
export function needsRotation(img: string, land: boolean | undefined): boolean {
  const m = img.match(/-(\d+)x(\d+)\.\w+$/);
  return Boolean(land && m && Number(m[2]) > Number(m[1]));
}

/** Cheapest first: energy, then power (rune cost), then name. Cards without an energy cost (or not
 *  found in the gallery) come last, in their decklist order. */
export function byCost<T extends { name: string; e?: number; p?: number }>(cards: T[]): T[] {
  return cards
    .map((c, i) => ({ c, i }))
    .sort((a, b) => {
      const ea = a.c.e ?? Infinity, eb = b.c.e ?? Infinity;
      if (ea !== eb) return ea - eb;
      if (ea === Infinity) return a.i - b.i;
      return (a.c.p ?? 0) - (b.c.p ?? 0) || a.c.name.localeCompare(b.c.name) || a.i - b.i;
    })
    .map(({ c }) => c);
}

/** The site's TCGplayer affiliate link (Impact). A purchase after a click earns the site a commission. */
export const TCGPLAYER_AFFILIATE = "https://partner.tcgplayer.com/c/8472427/1780961/21018";

/** A TCGplayer page through the affiliate link, which lands on that same page. Other links stay as they are. */
export function affiliateUrl(url: string): string {
  try {
    const host = new URL(url).hostname;
    if (host !== "tcgplayer.com" && !host.endsWith(".tcgplayer.com")) return url;
  } catch {
    return url;
  }
  return `${TCGPLAYER_AFFILIATE}?u=${encodeURIComponent(url)}`;
}
