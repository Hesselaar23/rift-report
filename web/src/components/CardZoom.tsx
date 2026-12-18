import { useEffect, useState } from "react";
import type { CardData, CardInfo } from "@/types";
import { affiliateUrl, artSrc, needsRotation, IMG_BASE } from "@/lib/cards";
import { cardTextPieces, GLYPH_BASE } from "@/lib/cardText";
import { loadCards } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ExternalLink, ImageOff } from "lucide-react";
import { Price } from "./Price";

/** The art filling its frame; a battlefield stored as an upright file is turned to fill a landscape frame. */
export function Art({ img, land, name, width, onError, hover }: {
  img: string; land?: boolean; name: string; width: number; onError?: () => void; hover?: boolean;
}) {
  return (
    <img
      {...artSrc(img, width)}
      alt={name}
      loading="lazy"
      decoding="async"
      onError={onError}
      className={
        needsRotation(img, land)
          ? // upright file in a landscape frame: pre-rotation box is (frame height × frame width)
            "absolute left-1/2 top-1/2 h-[139.65%] w-[71.6%] max-w-none -translate-x-1/2 -translate-y-1/2 rotate-90 object-cover"
          : cn("size-full object-cover", hover && "transition-transform duration-200 group-hover:scale-[1.03]")
      }
    />
  );
}

/** A version's picture: Riot's art, TCGplayer's picture, or a "no picture yet" tile when there is
 *  none (or its link breaks). */
function VersionArt({ k, c, land, name, width, small }: {
  k: string; c: CardInfo | undefined; land?: boolean; name: string; width: number; small?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  if (c?.noImage || broken) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-1 bg-muted p-2 text-center text-muted-foreground">
        <ImageOff className={small ? "size-4" : "size-8"} aria-hidden />
        {!small && <span className="text-sm">No picture of this version yet</span>}
        <span className={cn("font-medium", small ? "text-[0.6rem] leading-tight" : "text-xs")}>{c?.code}</span>
      </div>
    );
  }
  return <Art img={c?.image ?? k} land={land} name={name} width={width} onError={() => setBroken(true)} />;
}

const icon = (file: string) => `${IMG_BASE}${file}?accountingTag=RB&w=48&fm=webp`;

function Glyph({ name, label, className }: { name: string; label: string; className?: string }) {
  return <img src={`${GLYPH_BASE}${name}.svg`} alt={label} title={label} className={cn("inline-block size-[1.1em] align-[-0.2em]", className)} />;
}

function Energy({ n, className }: { n: number; className?: string }) {
  return (
    <span
      title={`${n} energy`}
      className={cn("inline-flex size-[1.25em] items-center justify-center rounded-full bg-foreground align-[-0.25em] text-[0.8em] font-extrabold text-background", className)}
    >
      {n}
    </span>
  );
}

/** Card text with its symbols drawn: energy in a circle, runes, might and exhaust as icons, keywords as tags. */
function CardText({ text, domains, className }: { text: string; domains: string[]; className?: string }) {
  return (
    <div className={cn("space-y-1.5 leading-relaxed", className)}>
      {text.split("\n").map((line, i) => (
        <p key={i}>
          {cardTextPieces(line, domains).map((p, j) =>
            p.kind === "text" ? <span key={j}>{p.text}</span>
              : p.kind === "energy" ? <Energy key={j} n={p.n} />
              : p.kind === "glyph" ? <Glyph key={j} name={p.name} label={p.label} />
              : <span key={j} className="rounded bg-muted px-1 py-px text-[0.85em] font-bold uppercase tracking-wide">{p.label}</span>
          )}
        </p>
      ))}
    </div>
  );
}

function Chip({ img, children }: { img?: string | null; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
      {img && <img src={icon(img)} alt="" className="size-4 object-contain" />}
      {children}
    </span>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="text-xs text-muted-foreground">{children}</div>;
}

/** Cost, power and might, as on the card. */
function Stats({ c }: { c: CardInfo }) {
  const domains = c.domains ?? [];
  const rune = domains.length === 1 ? `rune_${domains[0]}` : "rune_rainbow";
  const items = [
    c.energy != null && <span key="e" title="Energy cost"><Energy n={c.energy} className="text-xl" /></span>,
    c.power != null && (
      <span key="p" title="Power cost" className="inline-flex items-center gap-1 text-xl font-extrabold">
        <Glyph name={rune} label="Power" className="size-6" />{c.power}
      </span>
    ),
    c.might != null && (
      <span key="m" title="Might" className="inline-flex items-center gap-1 text-xl font-extrabold">
        <Glyph name="might" label="Might" className="size-6" />{c.might}
      </span>
    ),
    c.mightBonus != null && (
      <span key="b" title="Might bonus" className="inline-flex items-center gap-1 text-xl font-extrabold">
        +{c.mightBonus}<Glyph name="might" label="Might" className="size-6" />
      </span>
    ),
  ].filter(Boolean);
  if (!items.length) return null;
  return <div className="flex shrink-0 items-center gap-3 rounded-lg bg-muted/60 px-3 py-2">{items}</div>;
}

/** What the gallery and Riot's errata say about the card. */
function CardDetails({ c, refs, pricesUpdated }: { c: CardInfo; refs: CardData["refs"]; pricesUpdated: string | null }) {
  const domains = c.domains ?? [];
  const kind = [c.superType, c.typeLabel].filter(Boolean).join(" ");
  const rarity = c.rarity ? refs[c.rarity] : null;
  return (
    <div className="space-y-5 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {kind && <Chip img={c.typeIcon}>{kind}</Chip>}
            {rarity && <Chip img={rarity.icon}>{rarity.label}</Chip>}
            {domains.map((d) => <Chip key={d} img={refs[d]?.icon}>{refs[d]?.label ?? d}</Chip>)}
          </div>
          {!!c.tags?.length && (
            <div className="flex flex-wrap gap-1.5">
              {c.tags.map((t) => <span key={t} className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">{t}</span>)}
            </div>
          )}
        </div>
        <Stats c={c} />
      </div>

      {c.errata ? (
        <div className="space-y-3">
          <div>
            <Label>
              Errata text · from{" "}
              <a href={c.errata.source.url} target="_blank" rel="noreferrer" className="underline hover:text-foreground">
                {c.errata.source.title}
              </a>
              {c.errata.source.published ? ` (${fmtDate(c.errata.source.published)})` : ""}
            </Label>
            <CardText text={c.errata.text} domains={domains} className="mt-1.5 text-base" />
          </div>
          {c.errata.oldText && (
            <div>
              <Label>Printed text</Label>
              <CardText text={c.errata.oldText} domains={domains} className="mt-1.5 text-muted-foreground" />
            </div>
          )}
        </div>
      ) : c.text ? (
        <div>
          <Label>Card text</Label>
          <CardText text={c.text} domains={domains} className="mt-1.5 text-base" />
        </div>
      ) : null}
      {c.effect && (
        <div>
          <Label>Effect on the equipped unit</Label>
          <CardText text={c.effect} domains={domains} className="mt-1.5" />
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 border-t pt-4">
        <div>
          <Label>Set</Label>
          <div className="font-medium">{c.set ?? "—"}</div>
          {c.variant && <div className="text-xs font-semibold rb-gold">{c.variant}</div>}
          {c.imageSource === "RiftHunt" && (
            <div className="mt-0.5 text-xs text-muted-foreground">
              Picture:{" "}
              <a href="https://rifthunt.com" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">RiftHunt</a>
            </div>
          )}
          {c.imageOf && (
            <div className="mt-0.5 text-xs text-muted-foreground">
              {c.imageOf === "standard" ? "Picture of the standard card: same art" : `Picture of the ${c.imageOf} version`}
            </div>
          )}
        </div>
        <div><Label>Collector number</Label><div className="font-medium tabular-nums">{c.code}</div></div>
        <div><Label>Artist</Label><div className="font-medium">{c.artist ?? "—"}</div></div>
      </div>

      {c.price && (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/60 px-3 py-2">
          <div>
            <Label>
              {c.price.cheapest ? "Market price, cheapest version" : "Market price of this version"}
              {pricesUpdated ? ` · ${fmtDate(pricesUpdated.slice(0, 10))}` : ""}
            </Label>
            <Price usd={c.price.usd} className="text-base font-bold" />
          </div>
          <a
            href={affiliateUrl(c.price.url)}
            target="_blank"
            rel="sponsored noopener noreferrer"
            title="Affiliate link: a purchase through it supports this site, at no extra cost to you"
            className="inline-flex items-center gap-1 text-sm font-semibold rb-teal hover:underline"
          >
            TCGplayer <ExternalLink className="size-3.5" />
          </a>
        </div>
      )}
      {c.price && (
        <p className="-mt-3 text-[11px] text-muted-foreground">
          The TCGplayer link is an affiliate link: a purchase through it supports this site, at no extra cost to you.
        </p>
      )}
    </div>
  );
}

/** Every printing of the card as small art; the one shown is outlined, a click shows another. */
function Versions({ versions, cards, refs, shown, land, onPick }: {
  versions: string[]; cards: CardData["cards"]; refs: CardData["refs"]; shown: string; land?: boolean; onPick: (img: string) => void;
}) {
  return (
    <div>
      <Label>{versions.length} versions</Label>
      <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Versions">
        {versions.map((v) => {
          const c = cards[v];
          const rarity = c?.rarity ? refs[c.rarity]?.label : null;
          const label = [c?.code, c?.variant, rarity, c?.set].filter(Boolean).join(" · ");
          return (
            <button key={v} type="button" role="radio" aria-checked={v === shown} aria-label={label} title={label} onClick={() => onPick(v)}
              className={cn("relative overflow-hidden rounded-[6%/4.5%] outline-none ring-offset-2 ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring",
                land ? "aspect-[1039/744] w-24" : "aspect-[744/1039] w-14",
                v === shown ? "ring-2 ring-[var(--rb-gold)]" : "opacity-70 hover:opacity-100")}>
              <VersionArt k={v} c={c} land={land} name={c?.code ?? ""} width={120} small />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The card large, with its details beside it (below it for a battlefield, or on a narrow screen). */
export function CardZoom({ name, img, land, open, onOpenChange }: {
  name: string; img: string; land?: boolean; open: boolean; onOpenChange: (open: boolean) => void;
}) {
  const [data, setData] = useState<CardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loadCards().then((d) => live && setData(d), (e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, []);
  // the version shown: the clicked card's printing until another version is picked
  const [shown, setShown] = useState(img);
  const info = data?.cards[shown] ?? data?.cards[img];
  const versions = data?.cards[img]?.versions ?? [];
  const title = info ? (info.subtitle && info.type === "unit" ? `${info.name}, ${info.subtitle}` : info.name) : name;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[min(96vw,980px)] max-w-none gap-0 overflow-y-auto p-0 sm:max-w-none">
        <div className="border-b px-5 py-3 pr-12">
          <DialogTitle className="text-lg font-extrabold">{title}</DialogTitle>
          <DialogDescription className="sr-only">Card details</DialogDescription>
        </div>
        <div className={cn("grid gap-5 p-5", !land && "sm:grid-cols-[minmax(0,400px)_1fr]")}>
          <div
            className={cn(
              "relative mx-auto overflow-hidden rounded-[4.5%/3.2%] bg-muted/40 shadow-2xl",
              land ? "aspect-[1039/744] w-full max-w-[640px]" : "aspect-[744/1039] w-full max-w-[400px]"
            )}
          >
            <VersionArt key={shown} k={shown} c={data?.cards[shown]} land={land} name={name} width={land ? 640 : 400} />
          </div>
          <div className="min-w-0 space-y-5">
            {data && versions.length > 1 && (
              <Versions versions={versions} cards={data.cards} refs={data.refs} shown={shown} land={land} onPick={setShown} />
            )}
            {info && data ? <CardDetails c={info} refs={data.refs} pricesUpdated={data.pricesUpdated} />
              : error ? <p className="text-sm text-muted-foreground">Card details could not be loaded ({error}).</p>
              : data ? <p className="text-sm text-muted-foreground">No details for this card.</p>
              : <p className="text-sm text-muted-foreground">Loading card details…</p>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
