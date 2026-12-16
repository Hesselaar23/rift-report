// Card text symbols → pieces to draw. The gallery writes symbols as ":rb_might:" and
// ":rb_energy_2:"; Riot's errata articles write them as "[M]", "[2]", "[C]" (a rune of the card's
// domain), "[A]" (a rune of any domain) and "[E]" (exhaust). Keywords stay in brackets: "[Action]".

export const GLYPH_BASE = "https://assetcdn.rgpub.io/public/live/riot-shared/player-experiences/riot-glyphs/rb/latest/";

export type TextPiece =
  | { kind: "text"; text: string }
  | { kind: "energy"; n: number }
  | { kind: "glyph"; name: string; label: string }
  | { kind: "keyword"; label: string };

const GLYPH_LABEL: Record<string, string> = { might: "Might", exhaust: "Exhaust", rune_rainbow: "Any rune" };
const glyph = (name: string): TextPiece => ({
  kind: "glyph",
  name,
  label: GLYPH_LABEL[name] ?? `${name.replace(/^rune_/, "").replace(/^\w/, (c) => c.toUpperCase())} rune`,
});

/** One line of card text as pieces. `domains`: the card's domains, for "[C]". */
export function cardTextPieces(line: string, domains: string[] = []): TextPiece[] {
  const out: TextPiece[] = [];
  const push = (p: TextPiece) => {
    const last = out[out.length - 1];
    if (p.kind === "text" && last?.kind === "text") last.text += p.text;
    else out.push(p);
  };
  let at = 0;
  for (const m of line.matchAll(/:rb_([a-z0-9_]+):|\[([^\]\n]{1,24})\]/g)) {
    if (m.index > at) push({ kind: "text", text: line.slice(at, m.index) });
    at = m.index + m[0].length;
    const code = m[1];
    const inner = m[2];
    if (code) {
      const energy = code.match(/^energy_(\d+)$/);
      if (energy) push({ kind: "energy", n: Number(energy[1]) });
      else if (code === "might" || code === "exhaust" || code.startsWith("rune_")) push(glyph(code));
      else push({ kind: "text", text: m[0] });
    } else if (/^\d+$/.test(inner)) push({ kind: "energy", n: Number(inner) });
    else if (inner === "M") push(glyph("might"));
    else if (inner === "E") push(glyph("exhaust"));
    else if (inner === "A") push(glyph("rune_rainbow"));
    else if (inner === "C") push(glyph(domains.length === 1 ? `rune_${domains[0]}` : "rune_rainbow"));
    else if (inner === ">" || inner === ">>") push({ kind: "text", text: " ▸ " });
    else if (inner.toUpperCase() === "NO TEXT") continue;
    else push({ kind: "keyword", label: inner });
  }
  if (at < line.length) push({ kind: "text", text: line.slice(at) });
  return out;
}
