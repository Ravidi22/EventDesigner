"use client";
// A FINISH AS A SWATCH — the colour a part is built in with its pattern laid over it, drawn in CSS
// at one fixed scale (a 3 cm stripe is as wide on every swatch, whatever the swatch's size): the
// parts tree's 14 px dots, the finish card's 96 px sample (Task 12). Solid colour; stripes and a
// chevron as linear gradients; checks as a conic tile; dots as a radial one; cane and bouclé as a
// hatch; a fabric photo as the picture itself.
import type { CSSProperties } from "react";
import { drawnPattern, PATTERN_DARKER, type CraftPattern, type Direction, type DrawnPattern } from "@/lib/catalog/finish";
import type { TreeRow } from "@/lib/catalog/editor-tree";
import { patternColour, weaveSecond } from "@/lib/scene/pattern";

/** CSS px per mm of a pattern on every swatch. */
const PX_PER_MM = 0.25;
const px = (mm: number) => Math.max(1, mm * PX_PER_MM);
/** What a colour word reads as with no colour to read it against. */
const NO_TONE = "var(--color-faint)";

/** The CSS angle bands run across, for a pattern's direction: along a part = upright bands. */
const angleOf = (d: Direction) => (d === "along" ? 90 : d === "around" ? 0 : d + 90);

/** A crafted surface as a hint of itself: what it is made of reads at 96 px, never its motif. */
function craftBackground(p: CraftPattern, base: string | undefined, c: (word: string) => string): CSSProperties {
  const dark = c(p.kind === "weave" || p.kind === "vines" || p.kind === "worn" ? (p.colour ?? PATTERN_DARKER) : PATTERN_DARKER);
  switch (p.kind) {
    case "weave": {
      const s = Math.max(3, px(p.sizeMm));
      return p.style === "herringbone" || p.style === "hex"
        ? { backgroundImage: `repeating-linear-gradient(60deg, ${dark} 0 1px, transparent 1px ${s}px), repeating-linear-gradient(-60deg, ${dark} 0 1px, transparent 1px ${s}px)` }
        : { backgroundImage: `repeating-linear-gradient(0deg, ${dark} 0 1px, transparent 1px ${s}px), repeating-linear-gradient(90deg, ${dark} 0 1px, transparent 1px ${s * 3}px)` };
    }
    case "openwork":
      return { backgroundImage: `radial-gradient(circle, ${p.glow ?? dark} 1px, transparent 1.5px)`, backgroundSize: "5px 5px" };
    case "vines":
      return { backgroundImage: `radial-gradient(ellipse 4px 1.6px at 30% 40%, ${dark} 99%, transparent), radial-gradient(ellipse 1.6px 4px at 70% 65%, ${dark} 99%, transparent)`, backgroundSize: "14px 14px" };
    case "worn":
      return { backgroundImage: `radial-gradient(ellipse 7px 4px at 30% 35%, ${dark} 40%, transparent), radial-gradient(circle 2px at 75% 70%, ${dark} 90%, transparent), radial-gradient(circle 1px at 60% 20%, ${dark} 90%, transparent)`, backgroundSize: "19px 17px" };
    case "pleats":
      return { backgroundImage: `linear-gradient(90deg, ${dark}, ${base ?? "transparent"} 60%)`, backgroundSize: `${Math.max(3, px(p.sizeMm))}px 100%` };
    case "chased":
      return { backgroundImage: `radial-gradient(circle at 35% 30%, ${base ?? "transparent"} 30%, ${dark} 95%)`, backgroundSize: p.style === "scrolls" ? "12px 12px" : "7px 7px" };
    case "grain":
      return { backgroundImage: `repeating-radial-gradient(ellipse 9px 40px at 40% 50%, transparent 0 3px, ${dark} 4px)`, backgroundSize: "36px 100%" };
    case "marbled":
      return { backgroundImage: `repeating-radial-gradient(ellipse 12px 7px at 30% 60%, ${dark} 0 2px, ${base ?? "transparent"} 4px, ${p.hot ?? dark} 6px)`, backgroundSize: "26px 22px" };
    case "plume":
      return { backgroundImage: `repeating-linear-gradient(60deg, ${dark} 0 0.6px, transparent 0.6px 3px)`, backgroundSize: "9px 100%" };
    case "quilted":
      return p.style === "channels"
        ? { backgroundImage: `repeating-linear-gradient(90deg, ${dark} 0 1px, transparent 1px 6px)` }
        : { backgroundImage: [p.style === "squares" ? 0 : 55, p.style === "squares" ? 90 : -55].map((a) => `repeating-linear-gradient(${a}deg, ${dark} 0 1px, transparent 1px 7px)`).join(", ") };
    case "brushed":
      return { backgroundImage: `radial-gradient(ellipse 9px 5px at 30% 35%, ${dark}, transparent), radial-gradient(ellipse 5px 8px at 75% 70%, ${dark}, transparent)`, backgroundSize: "23px 19px" };
    case "vitrage":
      return { backgroundImage: `conic-gradient(${p.colours[1]} 25%, ${p.colours[2]} 0 50%, ${p.colours[0]} 0 75%, ${p.colours[3]} 0)`, backgroundSize: "16px 16px" };
  }
}

function background(p: DrawnPattern, base: string | undefined): CSSProperties {
  const c = (word: string) => (base ? patternColour(word, base) : word.startsWith("#") ? word : NO_TONE);
  switch (p.kind) {
    case "stripes": {
      let at = 0;
      const stops = p.colours.map((col, i) => {
        const from = at;
        at += px(p.widthsMm[i] ?? p.widthsMm[0] ?? 10);
        return `${c(col)} ${from}px ${at}px`;
      });
      return { backgroundImage: `repeating-linear-gradient(${angleOf(p.direction)}deg, ${stops.join(", ")})` };
    }
    case "checks": {
      const s = px(p.sizeMm);
      return {
        backgroundImage: `conic-gradient(${c(p.colours[0])} 25%, ${c(p.colours[1])} 0 50%, ${c(p.colours[0])} 0 75%, ${c(p.colours[1])} 0)`,
        backgroundSize: `${s * 2}px ${s * 2}px`,
      };
    }
    case "chevron": {
      const s = px(p.sizeMm);
      const a = c(p.colours[0]);
      return {
        backgroundColor: c(p.colours[1]),
        backgroundImage: `linear-gradient(135deg, ${a} 25%, transparent 25%), linear-gradient(225deg, ${a} 25%, transparent 25%), linear-gradient(315deg, ${a} 25%, transparent 25%), linear-gradient(45deg, ${a} 25%, transparent 25%)`,
        backgroundPosition: `-${s / 2}px 0, -${s / 2}px 0, 0 0, 0 0`,
        backgroundSize: `${s}px ${s}px`,
      };
    }
    case "dots": {
      const r = px(p.dotMm) / 2;
      const step = px(p.dotMm + p.gapMm);
      return {
        backgroundColor: c(p.colours[0]),
        backgroundImage: `radial-gradient(circle, ${c(p.colours[1])} ${r}px, transparent ${r + 0.5}px)`,
        backgroundSize: `${step}px ${step}px`,
      };
    }
    case "cane":
    case "boucle": {
      const second = base ? weaveSecond(p, base) : p.colour && p.colour.startsWith("#") ? p.colour : NO_TONE;
      return p.kind === "cane"
        ? { backgroundImage: `repeating-linear-gradient(45deg, ${second} 0 1px, transparent 1px 4px), repeating-linear-gradient(-45deg, ${second} 0 1px, transparent 1px 4px)` }
        : { backgroundImage: `radial-gradient(circle, ${second} 0.8px, transparent 1.3px)`, backgroundSize: "3px 3px" };
    }
    case "weave":
    case "vines":
    case "worn":
    case "openwork":
    case "pleats":
    case "chased":
    case "grain":
    case "marbled":
    case "plume":
    case "quilted":
    case "brushed":
    case "vitrage":
      return craftBackground(p, base, c);
    case "image":
      return { backgroundImage: `url("${p.url}")`, backgroundSize: `${px(p.tileMm)}px ${px(p.tileMm)}px` };
  }
}

const ROUNDING = { circle: "rounded-full", square: "rounded-[3px]", card: "rounded-md", strip: "rounded-[3px]" } as const;

/** `shape`: a tree dot (circle), a shape's square, the finish card's sample (card — rounded-md) or a
 *  preview strip `size` tall across its whole row (strip). */
export function FinishSwatch({ look, size, shape }: { look: TreeRow["look"]; size: number; shape: "circle" | "square" | "card" | "strip" }) {
  const colour = look?.colour;
  const pattern = drawnPattern(look?.pattern);
  const style: CSSProperties = { width: shape === "strip" ? "100%" : size, height: size, backgroundColor: colour, ...(pattern ? background(pattern, colour) : {}) };
  return (
    <span
      aria-hidden
      className={`${shape === "strip" ? "block" : "inline-block shrink-0"} overflow-hidden border border-border ${ROUNDING[shape]} ${colour || pattern ? "" : "bg-inset"}`}
      style={style}
    />
  );
}
