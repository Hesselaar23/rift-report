import { useState } from "react";
import { cn } from "@/lib/utils";
import { Art, CardZoom } from "./CardZoom";
import { Layers } from "lucide-react";

/**
 * One card: official art with a count badge; the name shows on hover/focus (tap on mobile).
 * Unknown cards, or art that fails to load, fall back to a tile with the card's name.
 * Clicking a card with art shows it larger.
 */
export function CardArt({ name, img, land, n, versions, width = 160, className }: {
  name: string;
  img?: string;
  land?: boolean;
  n?: number;
  /** how many printings the card has; shown as a badge when more than one */
  versions?: number;
  width?: number;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const showArt = img && !broken;
  return (
    <>
    <figure
      tabIndex={0}
      title={name}
      {...(showArt ? {
        role: "button",
        "aria-label": `${name}: show larger`,
        onClick: () => setZoomed(true),
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setZoomed(true); }
        },
      } : {})}
      className={cn(
        "group relative m-0 overflow-hidden rounded-[6%/4.5%] bg-muted/40 outline-none ring-ring/60 focus-visible:ring-2",
        showArt && "cursor-zoom-in",
        land ? "aspect-[1039/744]" : "aspect-[744/1039]",
        className
      )}
    >
      {showArt ? (
        <Art img={img} land={land} name={name} width={width} onError={() => setBroken(true)} hover />
      ) : (
        <div className="flex size-full items-center justify-center border border-dashed border-border p-2 text-center text-xs font-semibold text-muted-foreground">
          {name}
        </div>
      )}
      {n != null && (
        <span className="absolute right-1.5 top-1.5 rounded-md bg-black/80 px-1.5 py-0.5 text-xs font-extrabold tabular-nums text-[var(--rb-gold2)] shadow">
          ×{n}
        </span>
      )}
      {showArt && versions != null && versions > 1 && (
        <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white/90 shadow"
          title={`${versions} versions: alternate art, signature or reprints. Click to see them.`}>
          <Layers className="size-3" />{versions}
        </span>
      )}
      {showArt && (
        <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-full bg-black/80 px-2 py-1 text-[11px] font-semibold leading-tight text-white transition-transform group-hover:translate-y-0 group-focus:translate-y-0">
          {name}
        </figcaption>
      )}
    </figure>
    {showArt && zoomed && <CardZoom name={name} img={img} land={land} open={zoomed} onOpenChange={setZoomed} />}
    </>
  );
}
