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
