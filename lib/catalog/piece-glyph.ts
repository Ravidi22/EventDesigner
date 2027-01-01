// A SETTING PIECE SEEN FROM ABOVE (EVE-147, spec §3 "The sketch" and "The crew card"): its design
// (./piece-look.ts) as a short list of SVG primitives in mm, about the piece's middle, its front (+y)
// toward the diner. The sketch paints them (porcelain, glass, metal by finish — gradients the layer
// defines ONCE) and draws each distinct look once, `<use>`d at every place; the crew card draws the
// same primitives as ink outlines for black-and-white print. The shadow is a baked shape, never an
// SVG filter (the plan-canvas rule). Pure.
import { cutleryOutline, metalOf, pieceProfile, type MetalFinish, type PieceDesign } from "./piece-look";

/** What a primitive is painted with. Words the layer maps to its gradients; `fill` = the row's
 *  colour. */
export type GlyphPaint =
  | "fill"
  | "sheen"
  | "glass"
  | "shadow"
  | "edge"
  | "highlight"
  | "none"
  | `metal-${MetalFinish}`;

/** How a primitive reads: `shadow` and `overlay` are the sketch's alone; the crew card outlines a
 *  `body` (white inside), strokes a `line` and fills a `dot` in ink. */
export type GlyphRole = "shadow" | "body" | "overlay" | "line" | "dot";

export interface GlyphPrim {
  role: GlyphRole;
  el: "circle" | "ellipse" | "path" | "image";
  cx?: number;
  cy?: number;
  r?: number;
  rx?: number;
  ry?: number;
  d?: string;
  /** An `image`'s picture, laid over the circle `r` about the middle, clipped to it. */
  href?: string;
  paint?: GlyphPaint;
  stroke?: GlyphPaint;
  /** Stroke width, mm. */
  sw?: number;
  dash?: string;
  opacity?: number;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const fin = (v: number, or = 0) => (Number.isFinite(v) ? v : or);

function polyD(points: { x: number; y: number }[], dx = 0, dy = 0): string {
  if (!points.length) return "";
  return points.map((p, i) => `${i ? "L" : "M"}${r2(p.x + dx)} ${r2(p.y + dy)}`).join("") + "Z";
}

function roundRectD(w: number, h: number, rad: number, dx = 0, dy = 0): string {
  const x = -w / 2 + dx;
  const y = -h / 2 + dy;
  const r = Math.max(0, Math.min(rad, w / 2, h / 2));
  return `M${r2(x + r)} ${r2(y)}H${r2(x + w - r)}Q${r2(x + w)} ${r2(y)} ${r2(x + w)} ${r2(y + r)}V${r2(y + h - r)}Q${r2(x + w)} ${r2(y + h)} ${r2(x + w - r)} ${r2(y + h)}H${r2(x + r)}Q${r2(x)} ${r2(y + h)} ${r2(x)} ${r2(y + h - r)}V${r2(y + r)}Q${r2(x)} ${r2(y)} ${r2(x + r)} ${r2(y)}Z`;
}

/** A scalloped disc: `n` lobes round radius R, each dipping `depth`. */
function scallopD(R: number, n: number, depth: number, dx = 0, dy = 0): string {
  const steps = n * 6;
  const pts = Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    const r = R - depth * (1 - Math.abs(Math.cos((a * n) / 2)));
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });
  return polyD(pts, dx, dy);
}

const circle = (role: GlyphRole, r: number, paint: GlyphPaint, extra: Partial<GlyphPrim> = {}): GlyphPrim => ({ role, el: "circle", cx: 0, cy: 0, r: r2(Math.max(0, r)), paint, ...extra });

/** How far the light throws a piece's shadow (down and to the right on the page), by its size. */
const throwOf = (size: number) => Math.min(5, Math.max(1.2, size * 0.015));

/** What a plate's body is painted with: glass, metal by its colour's finish, else its colour. */
function bodyPaint(material: string | undefined, colour: string | undefined): GlyphPaint {
  if (material?.startsWith("glass") || material === "crystal" || material === "acrylic") return "glass";
  if (material === "metal" || material === "mirror") return `metal-${metalOf(colour) ?? "gold"}`;
  return "fill";
}

/** A piece's top view: its design at W × L mm (a round piece's ⌀ is W), in `colour` (the shade's
 *  swatch or the row's fill). `fold` is how a napkin lies in this setting; `material` the row's. */
export function pieceTopView(design: PieceDesign, W: number, L: number, colour?: string, opts: { fold?: string; material?: string } = {}): GlyphPrim[] {
  const w = fin(W) > 0 ? W : 100;
  const l = fin(L) > 0 ? L : w;
  const out: GlyphPrim[] = [];
  switch (design.kind) {
    case "plate": {
      const R = w / 2;
      const t = throwOf(w);
      const paint = bodyPaint(opts.material, colour);
      const square = design.shape === "square";
      const body = (dx = 0, dy = 0) =>
        square ? roundRectD(2 * R, 2 * R, R * 0.12, dx, dy) : design.rim === "scalloped" ? scallopD(R, design.role === "charger" ? 36 : 24, Math.max(1.5, R * 0.025), dx, dy) : "";
      if (square || design.rim === "scalloped") {
        out.push({ role: "shadow", el: "path", d: body(t, t * 1.4), paint: "shadow", opacity: 0.16 });
        out.push({ role: "body", el: "path", d: body(), paint, stroke: "edge", sw: 0.5 });
      } else {
        out.push(circle("shadow", R, "shadow", { cx: t, cy: t * 1.4, opacity: 0.16 }));
        out.push(circle("body", R, paint, { stroke: "edge", sw: 0.5 }));
      }
      const metal = paint.startsWith("metal-");
      if (paint !== "glass") out.push(square ? { role: "overlay", el: "path", d: body(), paint: "sheen", ...(metal ? { opacity: 0.45 } : {}) } : circle("overlay", R, "sheen", metal ? { opacity: 0.45 } : {}));
      // The well: where the flange turns down, and its floor.
      const prof = pieceProfile(design, { R, H: 20 });
      const well = prof ? Math.max(...prof.slice(-3).map((q) => q.r)) : R * 0.62;
      if (design.role !== "charger" || design.rim === "wide") out.push(circle("line", well, "none", { stroke: "edge", sw: 0.6, opacity: 0.8 }));
      else {
        // A charger's flange: where it turns down to its floor, caught by the light on its inner edge.
        out.push(circle("line", R * 0.8, "none", { stroke: "edge", sw: 0.9, opacity: 1.4 }));
        out.push(circle("overlay", R * 0.815, "none", { stroke: "highlight", sw: 0.8, opacity: 0.55 }));
        if (metal) out.push(circle("overlay", R * 0.79, paint, { opacity: 0.35 }));
      }
      if (design.pattern === "image" && design.patternImage) out.push({ role: "overlay", el: "image", r: r2(well), href: design.patternImage });
      if (design.pattern === "lines") for (const k of [0.9, 0.86]) out.push(circle("line", well + (R - well) * k - (R - well) * 0.4, "none", { stroke: "edge", sw: 0.35, opacity: 0.7 }));
      if (design.pattern === "marble")
        out.push(
          { role: "overlay", el: "path", d: `M${r2(-R * 0.7)} ${r2(-R * 0.2)}Q${r2(-R * 0.2)} ${r2(-R * 0.45)} ${r2(R * 0.15)} ${r2(-R * 0.1)}T${r2(R * 0.75)} ${r2(R * 0.25)}`, paint: "none", stroke: "edge", sw: 0.5, opacity: 0.7 },
          { role: "overlay", el: "path", d: `M${r2(-R * 0.5)} ${r2(R * 0.55)}Q${r2(-R * 0.1)} ${r2(R * 0.2)} ${r2(R * 0.4)} ${r2(R * 0.45)}`, paint: "none", stroke: "edge", sw: 0.35, opacity: 0.6 },
        );
      if (design.pattern === "floral") {
        const n = 12;
        const fr = (R + well) / 2;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          out.push(circle("overlay", Math.max(1, (R - well) * 0.14), "edge", { cx: r2(Math.cos(a) * fr), cy: r2(Math.sin(a) * fr), opacity: 0.55 }));
        }
      }
      if (design.rim === "beaded" && !square) {
        const br = Math.max(1.6, Math.min(4.5, R * 0.022));
        const ring = R * 0.955;
        const n = Math.max(12, Math.min(96, Math.floor((2 * Math.PI * ring) / (br * 2.3))));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          out.push(circle("dot", br, paint === "glass" ? "glass" : paint, { cx: r2(Math.cos(a) * ring), cy: r2(Math.sin(a) * ring), stroke: "edge", sw: 0.25 }));
        }
      }
      if (design.band !== "none" && !square) out.push(circle("line", R * 0.93, "none", { stroke: `metal-${design.band}`, sw: Math.max(1.2, R * 0.022) }));
      if (paint !== "glass") out.push({ role: "overlay", el: "path", d: arcD(R * 0.97, 200, 250), paint: "none", stroke: "highlight", sw: Math.max(1, R * 0.018), opacity: 0.7 });
      return out;
    }
    case "glass": {
      const R = w / 2;
      const prof = pieceProfile(design, { R, H: 100 })!;
      const top = Math.max(...prof.map((q) => q.z));
      const lip = Math.max(...prof.filter((q) => q.z >= top - 0.5).map((q) => q.r));
      out.push(circle("shadow", R, "shadow", { cx: throwOf(w) * 1.5, cy: throwOf(w) * 2.2, opacity: 0.08 }));
      out.push(circle("body", R, "glass", { stroke: "edge", sw: 0.45 }));
      if (lip < R - 0.5) out.push(circle("line", lip, "none", { stroke: "edge", sw: 0.55, opacity: 0.9 }));
      out.push({ role: "overlay", el: "path", d: arcD(lip * 0.82, 200, 255), paint: "none", stroke: "highlight", sw: Math.max(1, R * 0.06), opacity: 0.9 });
      if (design.band !== "none") out.push(circle("line", lip, "none", { stroke: `metal-${design.band}`, sw: Math.max(0.9, R * 0.035) }));
      return out;
    }
    case "cutlery": {
      const o = cutleryOutline(design.piece, design.line, w, l);
      const t = throwOf(l) * 0.6;
      out.push({ role: "shadow", el: "path", d: polyD(o, t, t * 1.3), paint: "shadow", opacity: 0.2 });
      out.push({ role: "body", el: "path", d: polyD(o), paint: `metal-${design.finish}`, stroke: "edge", sw: 0.3 });
      if (design.shine === "gloss") out.push({ role: "overlay", el: "path", d: `M0 ${r2(l * 0.05)}L0 ${r2(l * 0.42)}`, paint: "none", stroke: "highlight", sw: Math.max(0.6, w * 0.06), opacity: 0.6 });
      return out;
    }
    case "napkin": {
      const fold = opts.fold;
      const ww = fold === "ring" ? Math.min(w, 46) : fold === "pocket" ? w * 0.9 : w;
      const ll = fold === "pocket" ? l * 0.7 : l;
      const t = throwOf(Math.max(ww, ll));
      out.push({ role: "shadow", el: "path", d: roundRectD(ww, ll, fold === "ring" ? ww / 2 : 3, t, t * 1.3), paint: "shadow", opacity: 0.14 });
      out.push({ role: "body", el: "path", d: roundRectD(ww, ll, fold === "ring" ? ww / 2 : 3), paint: "fill", stroke: "edge", sw: 0.4 });
      out.push({ role: "overlay", el: "path", d: roundRectD(ww, ll, 3), paint: "sheen", opacity: design.weave === "satin" ? 1 : design.weave === "velvet" ? 0.25 : 0.6 });
      // Satin takes one bright stroke of light down its length; velvet a few soft shadows in its pile.
      if (design.weave === "satin") out.push({ role: "overlay", el: "path", d: `M${r2(-ww * 0.2)} ${r2(-ll * 0.42)}L${r2(-ww * 0.2)} ${r2(ll * 0.42)}`, paint: "none", stroke: "highlight", sw: r2(ww * 0.1), opacity: 0.45 });
      if (design.weave === "velvet") for (const k of [-0.28, 0.02, 0.3]) out.push({ role: "overlay", el: "path", d: `M${r2(-ww * 0.38)} ${r2(ll * (k + 0.05))}L${r2(ww * 0.38)} ${r2(ll * (k - 0.05))}`, paint: "none", stroke: "edge", sw: r2(ll * 0.07), opacity: 0.22 });
      if (fold === "ring") {
        for (const k of [-0.25, 0, 0.25]) out.push({ role: "line", el: "path", d: `M${r2(-ww / 2 + 2)} ${r2(ll * k)}Q0 ${r2(ll * k + 4)} ${r2(ww / 2 - 2)} ${r2(ll * k)}`, paint: "none", stroke: "edge", sw: 0.35, opacity: 0.7 });
        return out;
      }
      // The fold: a crease down its length.
      out.push({ role: "line", el: "path", d: `M${r2(ww * 0.12)} ${r2(-ll / 2 + 2)}L${r2(ww * 0.12)} ${r2(ll / 2 - 2)}`, paint: "none", stroke: "edge", sw: 0.4, opacity: 0.8 });
      if (design.hem === "stitched") out.push({ role: "line", el: "path", d: roundRectD(ww - 10, ll - 10, 2), paint: "none", stroke: "edge", sw: 0.3, dash: "1.5 1.2", opacity: 0.8 });
      if (design.hem === "fringe")
        for (const y of [-ll / 2, ll / 2])
          for (let x = -ww / 2 + 3; x <= ww / 2 - 3; x += 4) out.push({ role: "line", el: "path", d: `M${r2(x)} ${r2(y)}L${r2(x)} ${r2(y + (y < 0 ? -4 : 4))}`, paint: "none", stroke: "edge", sw: 0.3 });
      return out;
    }
    case "ring": {
      // Standing round a rolled napkin, seen from above: a band across the napkin.
      const across = w;
      const deep = Math.min(Math.max(l * 0.5, 10), 30);
      const metal: GlyphPaint = `metal-${metalOf(colour) ?? "gold"}`;
      const t = throwOf(across);
      if (design.form === "beaded") {
        const n = 7;
        out.push({ role: "shadow", el: "path", d: roundRectD(across, deep, deep / 2, t, t), paint: "shadow", opacity: 0.12 });
        // Its band, unseen under the beads on the sketch, is what the crew card outlines.
        out.push({ role: "body", el: "path", d: roundRectD(across, across / n, across / n / 2), paint: "none" });
        for (let i = 0; i < n; i++) out.push(circle("dot", across / n / 2, metal, { cx: r2(-across / 2 + (i + 0.5) * (across / n)), cy: 0, stroke: "edge", sw: 0.25 }));
        return out;
      }
      out.push({ role: "shadow", el: "path", d: roundRectD(across, deep, 3, t, t), paint: "shadow", opacity: 0.14 });
      out.push({ role: "body", el: "path", d: roundRectD(across, deep, 3), paint: metal, stroke: "edge", sw: 0.3 });
      if (design.form === "knot") out.push(circle("dot", deep * 0.45, metal, { stroke: "edge", sw: 0.3 }));
      if (design.form === "leaf")
        out.push(
          { role: "dot", el: "ellipse", cx: r2(-deep * 0.45), cy: 0, rx: r2(deep * 0.55), ry: r2(deep * 0.28), paint: metal, stroke: "edge", sw: 0.3 },
          { role: "dot", el: "ellipse", cx: r2(deep * 0.45), cy: 0, rx: r2(deep * 0.55), ry: r2(deep * 0.28), paint: metal, stroke: "edge", sw: 0.3 },
        );
      return out;
    }
    case "menu": {
      const standing = design.stand === "standing";
      const ww = w;
      const ll = standing ? Math.min(12, l) : l;
      const t = throwOf(Math.max(ww, ll));
      out.push({ role: "shadow", el: "path", d: roundRectD(ww, ll, 1, t, t * 1.3), paint: "shadow", opacity: 0.14 });
      out.push({ role: "body", el: "path", d: roundRectD(ww, ll, 1), paint: "fill", stroke: "edge", sw: 0.4 });
      if (standing) return out;
      if (design.border !== "none") out.push({ role: "line", el: "path", d: roundRectD(ww - 8, ll - 8, 0.5), paint: "none", stroke: `metal-${design.border}`, sw: 0.8 });
      for (let i = 0; i < 6; i++) {
        const y = -ll / 2 + ll * 0.22 + i * (ll * 0.1);
        const half = (i === 0 ? 0.28 : 0.2 + ((i * 7) % 3) * 0.04) * ww;
        out.push({ role: "line", el: "path", d: `M${r2(-half)} ${r2(y)}L${r2(half)} ${r2(y)}`, paint: "none", stroke: "edge", sw: i === 0 ? 0.9 : 0.5, opacity: 0.8 });
      }
      return out;
    }
    case "placemat": {
      const t = throwOf(Math.max(w, l)) * 0.5;
      const round = design.form === "round";
      const oval = design.form === "oval";
      const shape = (dx: number, dy: number, role: GlyphRole, extra: Partial<GlyphPrim>): GlyphPrim =>
        round ? circle(role, w / 2, "fill", { cx: dx, cy: dy, ...extra }) : oval ? { role, el: "ellipse", cx: dx, cy: dy, rx: r2(w / 2), ry: r2(l / 2), paint: "fill", ...extra } : { role, el: "path", d: roundRectD(w, l, 8, dx, dy), paint: "fill", ...extra };
      out.push(shape(t, t, "shadow", { paint: "shadow", opacity: 0.1 }));
      out.push(shape(0, 0, "body", { stroke: "edge", sw: 0.4 }));
      if (design.weave === "rattan")
        for (const k of [0.82, 0.64, 0.46, 0.28]) {
          out.push(round ? circle("line", (w / 2) * k, "none", { stroke: "edge", sw: 0.45, opacity: 0.75 }) : oval ? { role: "line", el: "ellipse", cx: 0, cy: 0, rx: r2((w / 2) * k), ry: r2((l / 2) * k), paint: "none", stroke: "edge", sw: 0.45, opacity: 0.75 } : { role: "line", el: "path", d: roundRectD(w * k, l * k, 6), paint: "none", stroke: "edge", sw: 0.45, opacity: 0.75 });
        }
      if (design.weave === "leather") out.push(round ? circle("line", w / 2 - 5, "none", { stroke: "edge", sw: 0.35, dash: "2 1.5" }) : { role: "line", el: "path", d: roundRectD(w - 10, l - 10, 5), paint: "none", stroke: "edge", sw: 0.35, dash: "2 1.5" });
      return out;
    }
  }
}

/** An arc of radius r from `a0` to `a1` degrees (0 = +x, clockwise on the page) — a highlight. */
function arcD(r: number, a0: number, a1: number): string {
  const rr = Math.max(0, fin(r));
  const p = (a: number) => ({ x: r2(Math.cos((a * Math.PI) / 180) * rr), y: r2(Math.sin((a * Math.PI) / 180) * rr) });
  const s = p(a0);
  const e = p(a1);
  return `M${s.x} ${s.y}A${r2(rr)} ${r2(rr)} 0 0 1 ${e.x} ${e.y}`;
}

/** The colour a piece is drawn in when neither its shade nor its row gives one. */
export function glyphColour(design: PieceDesign | null, colour: string | undefined): string {
  if (colour && /^#[0-9a-fA-F]{6}$/.test(colour)) return colour;
  switch (design?.kind) {
    case "napkin":
      return "#f6f3ee";
    case "menu":
      return "#fbfaf6";
    case "placemat":
      return design.weave === "rattan" ? "#c8a97a" : design.weave === "leather" ? "#7a5a44" : "#efe9df";
    default:
      return "#f7f5f0";
  }
}

/** Is the piece drawn the same whichever way it is turned (and so drawn unturned, its light and
 *  shadow falling the same way at every place)? */
export function glyphTurns(design: PieceDesign | null): boolean {
  if (!design) return true;
  if (design.kind === "plate") return design.shape === "square" || design.pattern === "image";
  if (design.kind === "glass") return false;
  if (design.kind === "placemat") return design.form !== "round";
  return true;
}
