// THE PAINTER of a crafted surface (lib/catalog/finish.ts CraftPattern; its shapes are arithmetic in
// lib/scene/craft.ts): a weave's strands, the motif cut through a sheet, a leaded lamp's panes, a vase's painted
// branches, a cloth's knife pleats. Each is drawn twice in the same strokes — in its colour, and as a height map in
// grey — so a strand that goes over another also stands over it in the light.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
import { maskDetail, maskLight } from "./craft-mask";
import { scrollField } from "./craft-scroll";
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import type { ChasedStyle, CraftPattern, QuiltStyle } from "@/lib/catalog/finish";
import { craftRepeat, isOpenWeave, openworkHoles, puffAt, QUILT_TALL, seededBy, vines, vitragePanes, type Hole } from "@/lib/scene/craft";
import { patternColour, tint } from "@/lib/scene/pattern";

const MM_PER_M = 1000;

/** What a crafted surface is drawn with. */
export interface CraftTextures {
  map: CanvasTexture;
  /** Grey, read linear: how far each stroke stands out. */
  height?: CanvasTexture;
  bump: number;
  /** What shines by itself: the light in a sheet's holes, a leaded lamp's glass. */
  glow?: CanvasTexture;
  /** Which way its surface faces, in place of `height`. */
  normal?: CanvasTexture;
  /** Its clear texels are openings. */
  cut: boolean;
}

/** Canvas side, px: a motif the size of a hand needs more than a weave of a few strands. */
const SIDE: Record<CraftPattern["kind"], number> = { weave: 512, openwork: 1024, vitrage: 1024, vines: 1024, worn: 1024, pleats: 512, chased: 1024, grain: 512, marbled: 512, plume: 384, quilted: 1024, brushed: 512 };

interface Pen {
  c: CanvasRenderingContext2D;
  h: CanvasRenderingContext2D;
  /** The repeat, mm. */
  w: number;
  d: number;
}

const grey = (v: number) => `rgb(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)})`;

/** One round strand lying from one point to another: lit along its crown, dark at its edges, dipping at both ends
 *  when it goes under (`dive`, a share of its length). */
function strand(pen: Pen, x0: number, y0: number, x1: number, y1: number, wide: number, tone: string, high: number, dive = 0): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const turn = Math.atan2(y1 - y0, x1 - x0);
  for (const [ctx, ends] of [[pen.c, [tint(tone, "#1c0c02", 0.45), tone, tint(tone, "#ffffff", 0.2), tone, tint(tone, "#1c0c02", 0.5)]], [pen.h, [0.15, 0.75, 1, 0.75, 0.15].map((v) => grey(v * high))]] as const) {
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(turn);
    const across = ctx.createLinearGradient(0, -wide / 2, 0, wide / 2);
    ends.forEach((col, i) => across.addColorStop([0, 0.22, 0.42, 0.72, 1][i], col));
    ctx.fillStyle = across;
    ctx.beginPath();
    ctx.roundRect(0, -wide / 2, len, wide, dive ? Math.min(wide * 0.45, len * 0.4) : 0);
    ctx.fill();
    if (dive) {
      const down = ctx.createLinearGradient(0, 0, len, 0);
      const k = ctx === pen.c ? 0.5 : 0.75;
      down.addColorStop(0, `rgba(0,0,0,${k})`);
      down.addColorStop(dive, "rgba(0,0,0,0)");
      down.addColorStop(1 - dive, "rgba(0,0,0,0)");
      down.addColorStop(1, `rgba(0,0,0,${k})`);
      ctx.fillStyle = down;
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Drawn again a repeat to each side, so a stroke that leaves by one seam comes in by the other. */
function tiled(pen: Pen, draw: () => void): void {
  for (const dx of [-pen.w, 0, pen.w])
    for (const dy of [-pen.d, 0, pen.d]) {
      for (const ctx of [pen.c, pen.h]) {
        ctx.save();
        ctx.translate(dx, dy);
      }
      draw();
      for (const ctx of [pen.c, pen.h]) ctx.restore();
    }
}

function drawWeave(pen: Pen, p: Extract<CraftPattern, { kind: "weave" }>, base: string): void {
  const s = p.sizeMm;
  const { w, d } = pen;
  const second = p.colour ? patternColour(p.colour, base) : tint(base, "#2a1204", 0.3);
  const rnd = seededBy(7);
  const tone = (from = base) => {
    const t = (rnd() - 0.5) * 0.28;
    return t > 0 ? tint(from, "#ffffff", t * 0.8) : tint(from, "#000000", -t);
  };
  const cell = (n: number, m: number) => Array.from({ length: n * m }, () => tone());
  if (!isOpenWeave(p.style)) {
    pen.c.fillStyle = tint(second, "#1c0c02", p.style === "rope" || p.style === "braid" ? 0.3 : 0.5);
    pen.c.fillRect(0, 0, w, d);
  }
  switch (p.style) {
    case "wicker": {
      // Thin reeds laid row on row, each over one stake and under the next: lozenges in courses.
      const stakes = 4;
      const pitch = w / stakes;
      const rows = Math.round(d / s);
      const tones = cell(rows, stakes);
      tiled(pen, () => {
        for (let i = 0; i < stakes; i++) strand(pen, (i + 0.5) * pitch, 0, (i + 0.5) * pitch, d, s * 1.1, second, 0.55);
        for (let r = 0; r < rows; r++) {
          const y = (r + 0.5) * s;
          for (let i = 0; i < stakes; i++) if ((i + r) % 2 === 0) strand(pen, (i - 0.32) * pitch, y, (i + 1.32) * pitch, y, s * 1.02, tones[r * stakes + i], 1, 0.3);
        }
      });
      return;
    }
    case "open": {
      const tones = cell(2, 4);
      tiled(pen, () => {
        for (let i = 0; i < 2; i++) strand(pen, (i + 0.5) * s * 2, 0, (i + 0.5) * s * 2, d, s * 0.52, tones[i], 0.7);
        for (let r = 0; r < 2; r++)
          for (let i = 0; i < 2; i++) {
            const y = (r + 0.5) * s * 2;
            if ((i + r) % 2) strand(pen, i * s * 2, y, (i + 1) * s * 2, y, s * 0.42, tint(tones[4 + r], "#000000", 0.25), 0.4);
            else strand(pen, (i - 0.1) * s * 2, y, (i + 1.1) * s * 2, y, s * 0.42, tones[4 + r], 1);
          }
        for (let r = 0; r < 2; r++) for (let i = 0; i < 2; i++) if ((i + r) % 2) strand(pen, (i + 0.5) * s * 2, (r + 0.2) * s * 2, (i + 0.5) * s * 2, (r + 0.8) * s * 2, s * 0.52, tones[i], 1);
      });
      return;
    }
    case "hex": {
      // Three ways of flat strips, a six-sided window between them (kagome).
      const row = s * Math.sqrt(3);
      const wide = s * 0.3;
      const tones = cell(2, 3);
      tiled(pen, () => {
        for (let k = 0; k < 2; k++) {
          strand(pen, k * 2 * s - s, -row, k * 2 * s + s, row, wide, tones[k], 0.6);
          strand(pen, k * 2 * s + s, -row, k * 2 * s - s, row, wide, tones[2 + k], 0.8);
          strand(pen, k * 2 * s, 0, k * 2 * s + 2 * s, 2 * row, wide, tones[k], 0.6);
        }
        strand(pen, s * 1, 0, -s, 2 * row, wide, tones[3], 0.8);
        for (let r = 0; r < 2; r++) {
          strand(pen, 0, r * row, w, r * row, wide, tones[4 + r], 1);
        }
      });
      return;
    }
    case "herringbone": {
      const col = s * 6;
      const steps = Math.round(d / s);
      const tones = cell(steps, 2);
      const rise = col * 0.62;
      for (let k = 0; k < 2; k++) {
        for (const ctx of [pen.c, pen.h]) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(k * col, 0, col, d);
          ctx.clip();
        }
        for (let i = -8; i < steps + 8; i++) {
          const y = i * s;
          const t = tones[(((i % steps) + steps) % steps) * 2 + k];
          strand(pen, k * col - s * 0.3, k ? y + rise : y, (k + 1) * col + s * 0.3, k ? y : y + rise, s * 0.82, k ? tint(t, "#000000", 0.12) : t, 1, 0.14);
        }
        for (const ctx of [pen.c, pen.h]) ctx.restore();
      }
      return;
    }
    case "brick": {
      // Short thick twigs in courses, a lit slit where two of them meet.
      const rows = 6;
      const tones = cell(rows, 3);
      tiled(pen, () => {
        for (let r = 0; r < rows; r++) {
          const y = (r + 0.5) * s;
          for (let i = 0; i < 3; i++) {
            const x = (i + (r % 2) * 0.5) * s * 4;
            strand(pen, x + s * 0.24, y, x + s * 3.76, y, s * 1.04, tones[r * 3 + i], 1, 0.12);
          }
        }
      });
      return;
    }
    case "rope":
    case "braid": {
      // Cords laid in rows, each twisted; a braid's rows twist against each other.
      const rows = 6;
      const tones = cell(rows, 8);
      tiled(pen, () => {
        for (let r = 0; r < rows; r++) {
          const against = p.style === "braid" && r % 2 === 1;
          for (let i = 0; i < 8; i++) {
            const [a, b] = against ? [i * s + s * 1.1, i * s - s * 0.1] : [i * s - s * 0.1, i * s + s * 1.1];
            strand(pen, a, r * s + s * 0.06, b, r * s + s * 0.94, s * 0.6, tones[r * 8 + i], 1, 0.3);
          }
        }
      });
    }
  }
}

/** A hole's outline, its middle at the pen's origin. */
function holePath(ctx: CanvasRenderingContext2D, h: Hole): void {
  ctx.beginPath();
  switch (h.kind) {
    case "leaf":
      ctx.moveTo(-h.rx, 0);
      ctx.quadraticCurveTo(-h.rx * 0.1, -h.ry * 2, h.rx, 0);
      ctx.quadraticCurveTo(-h.rx * 0.1, h.ry * 2, -h.rx, 0);
      break;
    case "star":
      for (let i = 0; i < 10; i++) {
        const [a, r] = [(i / 10) * Math.PI * 2, i % 2 ? h.rx * 0.42 : h.rx];
        ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
      }
      break;
    case "moon":
      ctx.arc(0, 0, h.rx, 0.75, Math.PI * 2 - 0.75);
      ctx.arc(h.rx * 0.42, 0, h.rx * 0.76, Math.PI * 2 - 1.15, 1.15, true);
      break;
    default:
      ctx.ellipse(0, 0, h.rx, h.ry, 0, 0, Math.PI * 2);
  }
  ctx.closePath();
}

/** Every hole of a motif, drawn round its seams too. `grow` widens it (its bright edge). */
function eachHole(ctx: CanvasRenderingContext2D, holes: readonly Hole[], side: number, paint: () => void, grow = 1): void {
  for (const h of holes)
    for (const dx of [-1, 0, 1])
      for (const dy of [-1, 0, 1]) {
        const [x, y] = [h.x + dx, h.y + dy];
        const m = Math.max(h.rx, h.ry) * 2;
        if (x < -m || x > 1 + m || y < -m || y > 1 + m) continue;
        ctx.save();
        ctx.scale(side, side);
        ctx.translate(x, y);
        ctx.rotate(h.turn);
        ctx.scale(grow, grow);
        holePath(ctx, h);
        ctx.restore();
        paint();
      }
}

function drawVines(pen: Pen, p: Extract<CraftPattern, { kind: "vines" }>, base: string): void {
  const colour = patternColour(p.colour, base);
  const s = pen.w;
  pen.c.fillStyle = base;
  pen.c.fillRect(0, 0, s, s);
  tiled(pen, () => {
    const c = pen.c;
    c.strokeStyle = colour;
    c.fillStyle = colour;
    c.lineCap = "round";
    if (p.full) drawPorcelain(c, s, colour, base);
    else for (const v of vines()) {
      for (let i = 1; i < v.stem.length; i++) {
        c.lineWidth = s * (0.014 - 0.009 * (i / v.stem.length));
        c.beginPath();
        c.moveTo(v.stem[i - 1][0] * s, v.stem[i - 1][1] * s);
        c.lineTo(v.stem[i][0] * s, v.stem[i][1] * s);
        c.stroke();
      }
      for (const l of v.leaves) {
        c.save();
        c.translate(l.x * s, l.y * s);
        c.rotate(l.turn);
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(l.len * 0.35 * s, -l.w * 1.5 * s, l.len * s, -l.w * 0.2 * s);
        c.quadraticCurveTo(l.len * 0.55 * s, l.w * 1.3 * s, 0, 0);
        c.fill();
        c.restore();
      }
      for (const b of v.blossoms)
        for (let k = 0; k < 5; k++) {
          const a = b.turn + (k / 5) * Math.PI * 2;
          c.beginPath();
          c.ellipse((b.x + Math.cos(a) * b.r * 0.8) * s, (b.y + Math.sin(a) * b.r * 0.8) * s, b.r * 0.62 * s, b.r * 0.4 * s, a, 0, Math.PI * 2);
          c.fill();
        }
    }
  });
}

/** Every bit of the surface painted, as blue-and-white porcelain is: big round flowers in rings of petals, scrolls and
 *  small leaves filling between them. */
function drawPorcelain(c: CanvasRenderingContext2D, s: number, colour: string, base: string): void {
  const rnd = seededBy(45501);
  const soft = tint(colour, base, 0.55);
  const flowers = [[0.24, 0.24, 0.17], [0.74, 0.3, 0.13], [0.5, 0.7, 0.19], [0.02, 0.72, 0.13]] as const;
  // The ground between them: curls and leaves.
  for (let i = 0; i < 420; i++) {
    const [x, y] = [rnd(), rnd()];
    if (flowers.some(([fx, fy, r]) => Math.hypot(Math.min(Math.abs(x - fx), 1 - Math.abs(x - fx)), Math.min(Math.abs(y - fy), 1 - Math.abs(y - fy))) < r + 0.012)) continue;
    const turn = rnd() * Math.PI * 2;
    c.fillStyle = i % 3 ? colour : soft;
    c.strokeStyle = colour;
    c.beginPath();
    if (i % 4 === 0) {
      c.lineWidth = s * 0.008;
      c.arc(x * s, y * s, s * 0.022, turn, turn + 4.4);
      c.stroke();
    } else {
      c.ellipse(x * s, y * s, s * 0.024, s * 0.011, turn, 0, Math.PI * 2);
      c.fill();
    }
  }
  for (const [x, y, r] of flowers) {
    for (const [k, n, w, tone] of [[0.82, 14, 0.2, colour], [0.52, 9, 0.17, soft], [0.28, 6, 0.12, colour]] as const)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        c.fillStyle = tone;
        c.beginPath();
        c.ellipse((x + Math.cos(a) * r * k) * s, (y + Math.sin(a) * r * k) * s, r * w * 1.05 * s, r * w * 0.68 * s, a, 0, Math.PI * 2);
        c.fill();
      }
    c.strokeStyle = colour;
    c.lineWidth = s * 0.006;
    for (const k of [1.02, 0.66]) {
      c.beginPath();
      c.arc(x * s, y * s, r * k * s, 0, Math.PI * 2);
      c.stroke();
    }
    c.fillStyle = colour;
    c.beginPath();
    c.arc(x * s, y * s, r * 0.1 * s, 0, Math.PI * 2);
    c.fill();
  }
}

/** A glaze rubbed through: islands of what is under it, each a crowd of small ragged patches, and pits all over. */
function drawWorn(pen: Pen, p: Extract<CraftPattern, { kind: "worn" }>, base: string): void {
  const under = patternColour(p.colour, base);
  const s = pen.w;
  const rnd = seededBy(45477);
  pen.c.fillStyle = base;
  pen.c.fillRect(0, 0, s, s);
  pen.h.fillStyle = grey(0.8);
  pen.h.fillRect(0, 0, s, s);
  const marks: { x: number; y: number; rx: number; ry: number; turn: number; tone: string; deep: number; alpha: number }[] = [];
  const mark = (x: number, y: number, r: number, tone: string, deep: number, alpha: number) => marks.push({ x, y, rx: r, ry: r * (0.35 + rnd() * 0.5), turn: rnd() * Math.PI, tone, deep, alpha });
  // Broad stains first, thin as a wash; then crowds of small ragged flecks, thick at the heart of each and thinning
  // out; then pits everywhere.
  // Glazes that ran together (raku): each a few broad stains with ragged edges, one over the other.
  for (const tone of p.colours ?? [])
    for (let i = 0; i < 4; i++) {
      const [cx, cy, wide] = [rnd(), rnd(), 0.1 + rnd() * 0.16];
      for (let j = 0; j < 260; j++) {
        const [a, d] = [rnd() * Math.PI * 2, Math.sqrt(rnd()) * wide * (0.75 + 0.45 * Math.sin(j * 0.7 + i))];
        mark(cx + Math.cos(a) * d * 1.3, cy + Math.sin(a) * d, 0.012 + rnd() * 0.045, tint(tone, rnd() < 0.5 ? "#000000" : "#ffffff", rnd() * 0.16), 0.55 + rnd() * 0.35, 0.1 + rnd() * 0.16);
      }
    }
  for (let i = 0; i < 34; i++) mark(rnd(), rnd(), 0.05 + rnd() * 0.14, i % 3 ? under : tint(base, "#ffffff", 0.35), 0.76, 0.13);
  for (let i = 0; i < 26; i++) {
    const [cx, cy, wide, lean] = [rnd(), rnd(), 0.05 + rnd() * 0.13, rnd() * Math.PI];
    for (let j = 0; j < 80; j++) {
      const [a, d] = [rnd() * Math.PI * 2, rnd() * wide];
      const [u, v] = [Math.cos(a) * d * 1.7, Math.sin(a) * d * 0.7];
      mark(cx + u * Math.cos(lean) - v * Math.sin(lean), cy + u * Math.sin(lean) + v * Math.cos(lean), 0.002 + rnd() ** 2 * 0.013, tint(under, j % 3 ? "#000000" : base, rnd() * 0.4), 0.35, 0.35 + rnd() * 0.45);
    }
  }
  for (let i = 0; i < 1100; i++) mark(rnd(), rnd(), 0.0012 + rnd() ** 3 * 0.006, tint(under, "#000000", rnd() * 0.4), 0.2, 0.3 + rnd() * 0.5);
  tiled(pen, () => {
    for (const m of marks)
      for (const [ctx, fill, alpha] of [[pen.c, m.tone, m.alpha], [pen.h, grey(m.deep), m.alpha]] as const) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(m.x * s, m.y * s, m.rx * s, m.ry * s, m.turn, 0, Math.PI * 2);
        ctx.fill();
      }
  });
  pen.c.globalAlpha = 1;
  pen.h.globalAlpha = 1;
}

/** Gathered cloth: folds each of its own width, round on their crowns, a deep one now and then. */
function drawGathers(pen: Pen, base: string): void {
  const rnd = seededBy(16915);
  const widths = Array.from({ length: 8 }, () => 0.5 + rnd() ** 1.5 * 1.5);
  const all = widths.reduce((a, b) => a + b, 0);
  let x = 0;
  for (const k of widths) {
    const w = (k / all) * pen.w;
    const deep = 0.16 + rnd() * 0.26;
    const at = 0.45 + rnd() * 0.25;
    for (const [ctx, stops] of [
      [pen.c, [[0, tint(base, "#3a1c08", deep)], [0.12, tint(base, "#3a1c08", deep * 0.45)], [at, tint(base, "#ffffff", 0.12)], [0.9, tint(base, "#3a1c08", 0.05)], [1, tint(base, "#3a1c08", deep * 0.8)]]],
      [pen.h, [[0, grey(0.1)], [at, grey(0.95)], [1, grey(0.15)]]],
    ] as const) {
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      for (const [q, col] of stops) g.addColorStop(q, col);
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, w + 0.05, pen.d);
    }
    x += w;
  }
}

/** What years leave on cast stone, as light and dark over its own colour: a grain everywhere, a few stains, small pits. */
function weathering(n: number, pitted: number): Float32Array {
  const rnd = seededBy(5077), out = new Float32Array(n * n);
  for (let k = 0; k < out.length; k++) out[k] = (rnd() - 0.5) * 0.09;
  for (let i = 0; i < 1500 * pitted + 26; i++) {
    const stain = i < 26;
    const [cx, cy, r, deep] = [rnd() * n, rnd() * n, n * (stain ? 0.03 + rnd() * 0.09 : 0.0012 + rnd() * 0.0028), stain ? (rnd() - 0.62) * 0.12 : -0.18 - rnd() * 0.3];
    for (let j = Math.floor(cy - r); j <= cy + r; j++)
      for (let k = Math.floor(cx - r); k <= cx + r; k++) {
        const q = 1 - ((k - cx) ** 2 + (j - cy) ** 2) / (r * r);
        if (q > 0) out[((j + n) % n) * n + ((k + n) % n)] += deep * q;
      }
  }
  return out;
}

/** A carving painted from its field of heights (./craft-mask.ts, ./craft-scroll.ts) in the stone's own colour: its
 *  shadows warm, never grey. `ground`: how much darker the stone lies behind what stands out of it. */
function drawField(pen: Pen, base: string, carve: (n: number) => Float32Array, deep: number, ground = 0, pitted = 0.5): void {
  const { width: W, height: H } = pen.c.canvas;
  const n = Math.min(W, 1024);
  const field = carve(n), light = maskLight(field, n, deep);
  const age = weathering(n, pitted);
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [mid, dark, high] = [base, tint(base, "#3a2210", 0.62), tint(base, "#fffaf0", 0.55)].map(rgb);
  const [colour, height] = [pen.c.createImageData(W, H), pen.h.createImageData(W, H)];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = Math.floor((y * n) / H) * n + Math.floor((x * n) / W), o = (y * W + x) * 4;
      const t = light[k] - ground * Math.max(0, 1 - field[k] / 0.3) + age[k];
      for (let q = 0; q < 3; q++) {
        colour.data[o + q] = t < 0.5 ? mid[q] + (dark[q] - mid[q]) * Math.min(1, 1 - t * 2) : mid[q] + (high[q] - mid[q]) * (t * 2 - 1);
        height.data[o + q] = Math.min(255, field[k] * 255);
      }
      colour.data[o + 3] = height.data[o + 3] = 255;
    }
  pen.c.putImageData(colour, 0, 0);
  pen.h.putImageData(height, 0, 0);
}

const PLAIN = { n: 1, fine: new Float32Array(1), open: new Float32Array(1) };
/** Cast garden stone, weathered; `carved`: with faces on it. The mesh already holds their shape (./scene-geometry.ts), so the surface adds only what is
 *  finer, as the way it faces; its colour is the stone's own, a little darker where it is closed in and paler where hands
 *  and weather have worn it, with soft stains, fine pores and a few dark specks. No light is painted. */
function drawCast(pen: Pen, base: string, carved = false): void {
  const { width: W, height: H } = pen.c.canvas, { n, fine, open } = carved ? maskDetail() : PLAIN, cm = pen.w / 10 / W;
  const [colour, relief] = [pen.c.createImageData(W, H), pen.h.createImageData(W, H)];
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [mid, earth, pale] = [base, tint(base, "#5a3a22", 0.55), tint(base, "#fffaf2", 0.5)].map(rgb);
  const [broad, patch, mottle, grain, pore] = [clothNoise(4, 11), clothNoise(11, 19), clothNoise(37, 23), clothNoise(310, 37), clothNoise(190, 41)];
  const read = (f: Float32Array, x: number, y: number) => {
    if (!carved) return 0;
    const [px, py] = [(((x % W) + W) % W) * (n / W), Math.min(n - 1.001, Math.max(0, y * (n / H)))], [i, j] = [Math.floor(px), Math.floor(py)], [u, v] = [px - i, py - j], i1 = (i + 1) % n;
    return (f[j * n + i] * (1 - u) + f[j * n + i1] * u) * (1 - v) + (f[(j + 1) * n + i] * (1 - u) + f[(j + 1) * n + i1] * u) * v;
  };
  const rough = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [u, v] = [x / W, y / H], hole = Math.max(0, pore(u, v) * 0.7 + mottle(v, u) * 0.3 - 0.45);
      rough[y * W + x] = grain(u, v) * 0.0035 - hole * 0.055;
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = y * W + x, o = k * 4, [u, v] = [x / W, y / H];
      const own = (a: number, b: number) => rough[Math.min(H - 1, Math.max(0, b)) * W + ((a + W) % W)] + read(fine, a, b);
      const [sx, sy] = [(own(x + 1, y) - own(x - 1, y)) / (2 * cm), (own(x, y + 1) - own(x, y - 1)) / (2 * cm)], l = Math.hypot(sx, sy, 1);
      relief.data[o] = 127.5 - (127.5 * sx) / l;
      relief.data[o + 1] = 127.5 + (127.5 * sy) / l;
      relief.data[o + 2] = 127.5 + 127.5 / l;
      const shut = read(open, x, y), stain = Math.max(0, broad(u, v) * 0.5 + patch(u, v) * 0.35 + mottle(u, v) * 0.3 - 0.04);
      const dark = Math.min(0.62, Math.max(0, -shut) * 0.24 + stain * 0.46 + Math.max(0, -rough[k] - 0.006) * 9), light = Math.min(0.5, Math.max(0, shut) * 0.3 + Math.max(0, -patch(v, u)) * 0.22);
      for (let q = 0; q < 3; q++) colour.data[o + q] = (mid[q] + (earth[q] - mid[q]) * dark + (pale[q] - mid[q]) * light * (1 - dark)) * (1 + grain(u, v) * 0.035);
      colour.data[o + 3] = relief.data[o + 3] = 255;
    }
  pen.c.putImageData(colour, 0, 0);
  pen.h.putImageData(relief, 0, 0);
}

/** Worked in relief. */
function drawChased(pen: Pen, style: ChasedStyle, base: string, polished = false): void {
  const s = pen.w;
  const { c, h } = pen;
  const rnd = seededBy(35079);
  if (style === "hammered") {
    // Dents laid one over another: each hollow in the middle, its lip thrown up where it meets the next.
    c.fillStyle = base;
    c.fillRect(0, 0, s, s);
    h.fillStyle = grey(0.7);
    h.fillRect(0, 0, s, s);
    const dents = Array.from({ length: 260 }, () => ({ x: rnd() * s, y: rnd() * s, r: s * (0.045 + rnd() * 0.05) }));
    tiled(pen, () => {
      for (const d of dents)
        for (const [ctx, stops] of [[h, [[0, "rgba(40,40,40,0.75)"], [0.55, "rgba(90,90,90,0.5)"], [0.85, "rgba(190,190,190,0.28)"], [1, "rgba(200,200,200,0)"]]], [c, [[0, "rgba(0,0,0,0.16)"], [1, "rgba(0,0,0,0)"]]]] as const) {
          const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
          for (const [q, col] of stops) g.addColorStop(q, col);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fill();
        }
    });
    return;
  }
  if (style === "rough") {
    c.fillStyle = base;
    c.fillRect(0, 0, s, s);
    h.fillStyle = grey(0.5);
    h.fillRect(0, 0, s, s);
    const chips = Array.from({ length: 1500 }, (_, i) => ({ x: rnd() * s, y: rnd() * s, r: s * (i < 160 ? 0.05 + rnd() * 0.09 : 0.004 + rnd() * 0.02), turn: rnd() * Math.PI, up: rnd() }));
    tiled(pen, () => {
      for (const d of chips)
        for (const [ctx, tone] of [[h, grey(d.up)], [c, tint(base, d.up > 0.5 ? "#ffffff" : "#000000", Math.abs(d.up - 0.5) * 0.3)]] as const) {
          ctx.globalAlpha = 0.3;
          ctx.fillStyle = tone;
          ctx.beginPath();
          ctx.ellipse(d.x, d.y, d.r, d.r * 0.55, d.turn, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
    });
    return;
  }
  if (style === "pitted") {
    // A pale stone: soft clouds of its own colour, a fine grain, and holes of every size, dark to the bottom.
    c.fillStyle = base;
    c.fillRect(0, 0, s, s);
    h.fillStyle = grey(0.85);
    h.fillRect(0, 0, s, s);
    const clouds = Array.from({ length: 46 }, () => ({ x: rnd() * s, y: rnd() * s, r: s * (0.06 + rnd() * 0.16), up: rnd() }));
    const pits = Array.from({ length: 2600 }, (_, i) => ({ x: rnd() * s, y: rnd() * s, r: s * (i < 330 ? 0.005 + rnd() * 0.0075 : 0.0016 + rnd() * 0.0034), turn: rnd() * Math.PI, deep: 0.45 + rnd() * 0.5 }));
    const grains = Array.from({ length: 9000 }, () => ({ x: rnd() * s, y: rnd() * s, r: s * (0.0015 + rnd() * 0.0045), up: rnd(), turn: rnd() * Math.PI }));
    for (const d of grains)
      for (const [ctx, tone] of [[h, grey(0.55 + d.up * 0.45)], [c, d.up > 0.5 ? `rgba(255,250,240,${0.05 + 0.16 * (d.up - 0.5)})` : `rgba(60,42,28,${0.06 + 0.26 * (0.5 - d.up)})`]] as const) {
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r, d.r * 0.7, d.turn, 0, Math.PI * 2);
        ctx.fill();
      }
    tiled(pen, () => {
      for (const d of clouds) {
        const g = c.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
        const tone = d.up > 0.5 ? "255,250,240" : "70,48,30";
        g.addColorStop(0, `rgba(${tone},${0.03 + 0.06 * Math.abs(d.up - 0.5)})`);
        g.addColorStop(1, `rgba(${tone},0)`);
        c.fillStyle = g;
        c.fillRect(d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
      }
      for (const d of pits)
        for (const [ctx, tone, k] of [[h, grey(0.85 - d.deep * 0.8), 1.25], [c, tint(base, "#2a1a10", d.deep), 1]] as const) {
          ctx.fillStyle = tone;
          ctx.beginPath();
          ctx.ellipse(d.x, d.y, d.r * k, d.r * 0.62 * k, d.turn, 0, Math.PI * 2);
          ctx.fill();
        }
    });
    return;
  }
  if (style === "acanthus") {
    drawField(pen, base, scrollField, 0.06, 0.05, 2);
    return;
  }
  if (style === "cast") {
    drawCast(pen, base);
    return;
  }
  if (style === "masks") {
    drawCast(pen, base, true);
    return;
  }
  // Scrolls: the ground sunk and dark with age; on it curls that throw leaves, each raised round like a cast one.
  const ground = tint(base, "#1c1006", polished ? 0.2 : 0.5);
  c.fillStyle = ground;
  c.fillRect(0, 0, s, s);
  h.fillStyle = grey(0.08);
  h.fillRect(0, 0, s, s);
  const LAYERS = 5;
  /** A stroke along `points`, `wide` at its root and thinner at its end, raised round. */
  const raised = (points: [number, number][], wide: number, high = 1) => {
    for (let k = 0; k < LAYERS; k++) {
      const t = k / (LAYERS - 1);
      for (const [ctx, tone] of [[c, tint(tint(base, "#0c0602", (polished ? 0.16 : 0.5) * (1 - t)), "#ffffff", 0.3 * t * t)], [h, grey((0.2 + 0.8 * Math.sqrt(t)) * high)]] as const) {
        ctx.strokeStyle = tone;
        ctx.lineCap = "round";
        for (let i = 1; i < points.length; i++) {
          ctx.lineWidth = Math.max(0.2, wide * s * (1 - (0.7 * i) / points.length) * (1 - t * 0.82));
          ctx.beginPath();
          ctx.moveTo(points[i - 1][0] * s, points[i - 1][1] * s);
          ctx.lineTo(points[i][0] * s, points[i][1] * s);
          ctx.stroke();
        }
      }
    }
  };
  const leaf = (x: number, y: number, a: number, len: number) => raised(Array.from({ length: 7 }, (_, i) => [x + Math.cos(a + i * 0.12) * len * (i / 6), y + Math.sin(a + i * 0.12) * len * (i / 6)] as [number, number]), len * 0.5);
  tiled(pen, () => {
    for (const [cx, cy, hand] of [[0.27, 0.27, 1], [0.77, 0.77, -1], [0.77, 0.25, -1], [0.27, 0.75, 1]] as const) {
      const curl: [number, number][] = Array.from({ length: 30 }, (_, i) => {
        const t = i / 29;
        const a = (hand > 0 ? 0.5 : 2.6) + hand * t * 8.6;
        const r = 0.215 * (1 - t) ** 0.8 + 0.02;
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      });
      for (let i = 1; i < 20; i += 3) {
        const [x, y] = curl[i];
        const out = Math.atan2(y - cy, x - cx);
        leaf(x, y, out + hand * 0.9, 0.115 * (1 - i / 34));
      }
      raised(curl, 0.062);
      raised([[cx, cy], [cx + 0.004, cy]], 0.07);
    }
    for (const [x, y] of [[0.02, 0.5], [0.52, 0], [0.52, 0.5], [0.02, 0]] as const) for (let i = 0; i < 5; i++) leaf(x, y, (i * Math.PI * 2) / 5 + 0.3, 0.085);
  });
}

/** One turned piece of wood: growth rings as level lines of a slow landscape, drawn out along the piece and running
 *  round its knots; fine fibres over them. Painted texel by texel. */
function drawGrain(pen: Pen, base: string, across = false): void {
  const ctx = pen.c;
  const [W, H] = [ctx.canvas.width, ctx.canvas.height];
  const img = ctx.createImageData(W, H);
  const rnd = seededBy(45499);
  const lattice = (nx: number, ny: number) => {
    const v = Array.from({ length: nx * ny }, () => rnd());
    const ease = (t: number) => t * t * (3 - 2 * t);
    return (u: number, w: number) => {
      const [x, y] = [u * nx, w * ny];
      const [i, j] = [Math.floor(x), Math.floor(y)];
      const [f, g] = [ease(x - i), ease(y - j)];
      const at = (a: number, b: number) => v[(((b % ny) + ny) % ny) * nx + (((a % nx) + nx) % nx)];
      return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
    };
  };
  const slow = lattice(4, 2);
  const ripple = lattice(9, 5);
  const fibre = lattice(170, 7);
  const pore = lattice(256, 24);
  const knots = [[0.22, 0.3, 0.028], [0.68, 0.72, 0.034], [0.5, 0.12, 0.016]] as const;
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [light, mid, dark, heart] = [tint(base, "#fff0d4", 0.3), base, tint(base, "#5a2a0c", 0.3), tint(base, "#2a1206", 0.55)].map(rgb);
  const near = (d: number) => d - Math.round(d);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [u, v] = across ? [y / H, x / W] : [x / W, y / H];
      let land = slow(u, v) * 8 + ripple(u, v) * 0.9;
      let knot = 0;
      for (const [ku, kv, r] of knots) {
        const d = Math.hypot(near(u - ku) / r, (near(v - kv) * 1.6) / (r * 1.5));
        land += 5 * Math.exp(-d / 2.4);
        knot = Math.max(knot, Math.min(1, Math.max(0, 1.35 - d)));
      }
      const ring = land - Math.floor(land);
      // A ring darkens slowly through its summer and ends at once.
      const late = ring < 0.9 ? ring ** 2.4 : (1 - ring) * 10 * 0.78;
      const f = fibre(u, v) - 0.5;
      const t = Math.min(1, Math.max(0, late * 0.62 + f * 0.34 + (pore(u, v) > 0.86 ? 0.14 : 0)));
      const o = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) {
        const a = t < 0.35 ? light[k] + (mid[k] - light[k]) * (t / 0.35) : mid[k] + (dark[k] - mid[k]) * ((t - 0.35) / 0.65);
        img.data[o + k] = a + (heart[k] - a) * knot * 0.9;
      }
      img.data[o + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
}

function drawPleats(pen: Pen, base: string): void {
  // Knife pleats: each rises slowly to its fold and drops at once into the next one's shade.
  const n = 8;
  const w = pen.w / n;
  const rnd = seededBy(11);
  for (let i = 0; i < n; i++) {
    const t = (rnd() - 0.5) * 0.1;
    for (const [ctx, stops] of [
      [pen.c, [[0, tint(base, "#3a1c08", 0.3)], [0.14, tint(base, "#3a1c08", 0.14)], [0.5, tint(base, t > 0 ? "#ffffff" : "#3a1c08", Math.abs(t))], [0.86, tint(base, "#ffffff", 0.16)], [1, tint(base, "#3a1c08", 0.1)]]],
      [pen.h, [[0, grey(0.1)], [0.9, grey(1)], [1, grey(0.7)]]],
    ] as const) {
      const g = ctx.createLinearGradient(i * w, 0, (i + 1) * w, 0);
      for (const [at, col] of stops) g.addColorStop(at, col);
      ctx.fillStyle = g;
      ctx.fillRect(i * w, 0, w + 0.05, pen.d);
    }
  }
}

/** Smooth noise that comes round to itself over `n` cells. */
function ringNoise(seed: number, n: number): (x: number, y: number) => number {
  const rnd = seededBy(seed);
  const at = Array.from({ length: n * n }, () => rnd());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const [fx, fy] = [x * n, y * n];
    const [i, j] = [Math.floor(fx), Math.floor(fy)];
    const [u, v] = [s(fx - i), s(fy - j)];
    const g = (a: number, b: number) => at[(((b % n) + n) % n) * n + (((a % n) + n) % n)];
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
  };
}

/** Ribbons of room and lamp running through mirrored glass: a field bent twice by another, read as bands. */
function drawMarbled(pen: Pen, glow: CanvasRenderingContext2D, p: Extract<CraftPattern, { kind: "marbled" }>, base: string): void {
  const [W, H] = [pen.c.canvas.width, pen.c.canvas.height];
  const [low, mid, fine] = [ringNoise(3, 3), ringNoise(8, 4), ringNoise(21, 7)];
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [deep, film, pale, lamp] = [tint(base, "#080504", 0.93), tint(base, "#2a1c12", 0.34), tint(base, "#ffffff", 0.55), p.hot ?? "#ffb964"].map(rgb);
  const [c, g] = [pen.c.createImageData(W, H), glow.createImageData(W, H)];
  const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [u, v] = [x / W, y / H];
      const [a, e] = [low(u, v) - 0.5, mid(v + 0.3, u + 0.1) - 0.5];
      const q = mid(u + a * 0.55, v + e * 0.5);
      const field = low(u + e * 0.5 + q * 0.25, v + a * 0.6) + 0.22 * fine(u + q * 0.2, v + a * 0.3);
      const band = 0.5 + 0.5 * Math.sin(field * 27 + q * 5);
      const wide = low(v + q * 0.15, u + 0.4);
      const o = (y * W + x) * 4;
      const [shade, bright, hot] = [ease(0.1, 0.62, band), ease(0.84, 0.97, band), ease(0.4, 0.62, wide) * ease(0.35, 0.95, band)];
      for (let k = 0; k < 3; k++) {
        c.data[o + k] = (deep[k] + (film[k] - deep[k]) * shade) * (1 - bright) + pale[k] * bright;
        g.data[o + k] = lamp[k] * (hot + 0.1 * shade) + 120 * bright * hot;
      }
      c.data[o + 3] = g.data[o + 3] = 255;
    }
  pen.c.putImageData(c, 0, 0);
  glow.putImageData(g, 0, 0);
}

/** One down feather, its root at the bottom of the repeat: fine barbs that wave, part and run to points, a few strays
 *  outside them. It stands on the repeat's seam, where a sheet laid on its own measure has its middle. */
function drawPlume(pen: Pen, base: string): void {
  const { c, w, d } = pen;
  const rnd = seededBy(15766);
  c.lineCap = "round";
  // The clear between the barbs is the barbs' own white, or every edge is drawn round in black.
  c.globalAlpha = 0.012;
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, w, d);
  c.globalAlpha = 0.5;
  const barbs: { p: [number, number][]; wide: number; tone: string }[] = [];
  // The locks a feather parts in: every barb leans to its lock's tip.
  const locks = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    const s = i % 2 ? 1 : -1;
    return { from: 0.04 + t * 0.6, x: s * w * 0.46 * (1 - t) ** 0.55 * (0.7 + rnd() * 0.3), y: d * (0.66 - t * 0.62 + (rnd() - 0.5) * 0.08) };
  });
  for (const lock of locks)
    for (let i = 0; i < 34; i++) {
      const y0 = d * (1 - lock.from - (rnd() - 0.2) * 0.12);
      const loose = rnd() ** 2;
      const [ex, ey] = [lock.x + (rnd() - 0.5) * w * (0.08 + 0.42 * loose), lock.y + (rnd() - 0.5) * d * (0.05 + 0.1 * loose) + rnd() * d * 0.07];
      const wave = (rnd() - 0.5) * w * 0.12;
      barbs.push({ p: [[0, y0], [lock.x * 0.35 + wave, y0 + (ey - y0) * 0.55], [lock.x * 0.85 - wave, y0 + (ey - y0) * 0.6], [ex, ey]], wide: w * (0.003 + rnd() * 0.0065), tone: tint(base, rnd() < 0.45 ? "#ffffff" : "#8f7c66", rnd() * 0.62) });
    }
  for (const dx of [0, w])
    for (const b of barbs) {
      const [p0, p1, p2, p3] = b.p;
      c.strokeStyle = b.tone;
      c.lineWidth = b.wide;
      c.beginPath();
      c.moveTo(dx + p0[0], p0[1]);
      c.bezierCurveTo(dx + p1[0], p1[1], dx + p2[0], p2[1], dx + p3[0], p3[1]);
      c.stroke();
    }
  c.globalAlpha = 1;
}

function drawVitrage(pen: Pen, glow: CanvasRenderingContext2D, p: Extract<CraftPattern, { kind: "vitrage" }>): void {
  const { w, d } = pen;
  const rnd = seededBy(15631);
  const panes = vitragePanes(p.tiles);
  const tones = panes.map((pane) => {
    const t = (rnd() - 0.5) * 0.3;
    return tint(p.colours[pane.colour] ?? "#ffffff", t > 0 ? "#ffffff" : "#7a4a10", Math.abs(t));
  });
  for (const ctx of [pen.c, glow])
    for (const dx of [-w, 0, w])
      panes.forEach((pane, i) => {
        ctx.save();
        ctx.translate(dx, 0);
        ctx.beginPath();
        for (const [x, y] of pane.points) ctx.lineTo(x * w, y * d);
        ctx.closePath();
        // Under the room's own light the glass is deep; what is bright in it is the bulb's.
        ctx.fillStyle = ctx === glow ? tones[i] : tint(tones[i], "#5a3208", 0.34);
        ctx.fill();
        ctx.lineWidth = w * (p.tiles ? 0.026 : 0.017);
        ctx.strokeStyle = ctx === glow ? "#000000" : "#2a2420";
        ctx.stroke();
        ctx.restore();
      });
}

/** Smooth noise on a lattice of `n` × `n`, closed at its seams; −1 to 1. */
function clothNoise(n: number, seed: number): (x: number, y: number) => number {
  const rnd = seededBy(seed);
  const at = Float32Array.from({ length: n * n }, () => rnd() * 2 - 1);
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const [gx, gy] = [(((x % 1) + 1) % 1) * n, (((y % 1) + 1) % 1) * n];
    const [i, j] = [Math.floor(gx) % n, Math.floor(gy) % n];
    const [u, v] = [ease(gx - Math.floor(gx)), ease(gy - Math.floor(gy))];
    const [i1, j1] = [(i + 1) % n, (j + 1) % n];
    return (at[j * n + i] * (1 - u) + at[j * n + i1] * u) * (1 - v) + (at[j1 * n + i] * (1 - u) + at[j1 * n + i1] * u) * v;
  };
}

/** How deep a seam sinks, a share of the puff's width, and the steepest its cloth stands. */
const SEAM_DEEP = 0.1;
const SEAM_STEEP = 1.1;
/** Upholstery, point by point: the padding between its seams as the way its cloth faces (a normal map, so a puff is as
 *  round from across a hall as from beside it — a bump's strength grows with the distance), the seams' shadow and the pile in the
 *  colour. `puffs`: how many across and down the repeat; none = the cloth alone. */
function drawUpholstery(pen: Pen, base: string, brushed: boolean, quilt?: { style: QuiltStyle; across: number; down: number }): void {
  const facing = (x: number, y: number): [number, number] => {
    if (!quilt) return [0, 0];
    const e = 1 / 400;
    const at = (u: number, v: number) => puffAt(quilt.style, u, v);
    const [u, v] = [x * quilt.across, y * quilt.down];
    const tall = pen.d / quilt.down / (pen.w / quilt.across);
    const [su, sv] = [(SEAM_DEEP * (at(u + e, v) - at(u - e, v))) / (2 * e), (SEAM_DEEP * (at(u, v + e) - at(u, v - e))) / (2 * e * tall)];
    const steep = Math.max(1, Math.hypot(su, sv) / SEAM_STEEP);
    return [-su / steep, sv / steep];
  };
  const { width: W, height: H } = pen.c.canvas;
  const [colour, relief] = [pen.c.createImageData(W, H), pen.h.createImageData(W, H)];
  const rgb = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16));
  const [clouds, patches, bend, veins, fine, nap] = [clothNoise(5, 11), clothNoise(17, 19), clothNoise(24, 23), clothNoise(34, 37), clothNoise(78, 41), clothNoise(170, 53)];
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const [x, y] = [i / W, j / H];
      let tone = 1;
      if (brushed) {
        // The pile pushed every way: clouds, and pale veins where it parts.
        const [bx, by] = [x + bend(x, y) * 0.022, y + bend(y, x) * 0.022];
        const vein = (1 - Math.abs(veins(bx, by))) ** 6 * 0.5 + (1 - Math.abs(fine(bx, by))) ** 4 * 0.5;
        // Veins show where the pile is worn, and hardly where it is whole.
        const worn = 0.55 + patches(x, y) * 0.45;
        tone = 0.84 + clouds(x, y) * 0.09 + patches(y, x) * 0.07 + vein * worn * 0.5 + nap(x, y) * 0.06;
      }
      const puff = quilt ? puffAt(quilt.style, x * quilt.across, y * quilt.down) : 1;
      // A seam is a dark line with a soft shadow beside it.
      if (quilt) tone *= 1 - 0.42 * Math.exp(-((puff / 0.3) ** 2)) - 0.14 * (1 - puff);
      const k = (j * W + i) * 4;
      const [nx, ny] = facing(x, y);
      const l = Math.hypot(nx, ny, 1);
      const way = [nx / l, ny / l, 1 / l];
      for (let c = 0; c < 3; c++) {
        colour.data[k + c] = Math.min(255, rgb[c] * tone);
        relief.data[k + c] = Math.round(127.5 + 127.5 * way[c]);
      }
      colour.data[k + 3] = relief.data[k + 3] = 255;
    }
  pen.c.putImageData(colour, 0, 0);
  pen.h.putImageData(relief, 0, 0);
}

/** The textures a crafted surface wears; null with no canvas to draw on. */
export function craftTextures(p: CraftPattern, base: string, anisotropy: number): CraftTextures | null {
  if (typeof document === "undefined") return null;
  const { wMm: w, hMm: d } = craftRepeat(p);
  if (!(w > 0 && d > 0)) return null;
  const masks = p.kind === "chased" && p.style === "masks";
  const side = masks ? 2048 : SIDE[p.kind];
  const pxH = Math.max(64, Math.min(masks ? 2048 : 1024, 2 ** Math.round(Math.log2((side * d) / w))));
  const sheet = () => {
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = pxH;
    const ctx = canvas.getContext("2d");
    ctx?.setTransform(side / w, 0, 0, pxH / d, 0, 0);
    return ctx;
  };
  const [c, h] = [sheet(), sheet()];
  if (!c || !h) return null;
  h.fillStyle = "#000000";
  h.fillRect(0, 0, w, d);
  const pen: Pen = { c, h, w, d };
  const finish = (ctx: CanvasRenderingContext2D, colour: boolean) => {
    const t = new CanvasTexture(ctx.canvas);
    if (colour) t.colorSpace = SRGBColorSpace;
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.repeat.set(MM_PER_M / w, MM_PER_M / d);
    t.anisotropy = anisotropy;
    return t;
  };
  switch (p.kind) {
    case "weave":
      drawWeave(pen, p, base);
      return { map: finish(c, true), height: finish(h, false), bump: 1.4, cut: isOpenWeave(p.style) };
    case "openwork": {
      const holes = openworkHoles(p.motif);
      c.fillStyle = base;
      c.fillRect(0, 0, w, d);
      // The burr round each hole catches the light, then the hole itself is cleared.
      eachHole(c, holes, w, () => {
        c.fillStyle = tint(base, "#ffffff", 0.3);
        c.fill();
      }, 1.22);
      c.globalCompositeOperation = "destination-out";
      eachHole(c, holes, w, () => c.fill());
      c.globalCompositeOperation = "source-over";
      if (!p.glow) return { map: finish(c, true), bump: 0, cut: true };
      const g = sheet();
      if (!g) return null;
      g.fillStyle = "#000000";
      g.fillRect(0, 0, w, d);
      g.fillStyle = p.glow;
      eachHole(g, holes, w, () => g.fill(), 1.3);
      return { map: finish(c, true), bump: 0, cut: true, glow: finish(g, true) };
    }
    case "vitrage": {
      const g = sheet();
      if (!g) return null;
      drawVitrage(pen, g, p);
      return { map: finish(c, true), bump: 0, cut: false, glow: finish(g, true) };
    }
    case "marbled": {
      const g = sheet();
      if (!g) return null;
      drawMarbled(pen, g, p, base);
      return { map: finish(c, true), bump: 0, cut: false, glow: finish(g, true) };
    }
    case "plume":
      drawPlume(pen, base);
      return { map: finish(c, true), bump: 0, cut: true };
    case "vines":
      drawVines(pen, p, base);
      return { map: finish(c, true), bump: 0, cut: false };
    case "worn":
      drawWorn(pen, p, base);
      return { map: finish(c, true), height: finish(h, false), bump: 1.6, cut: false };
    case "chased":
      drawChased(pen, p.style, base, p.polished);
      if (masks || p.style === "cast") return { map: finish(c, true), normal: finish(h, false), bump: 0, cut: false };
      return { map: finish(c, true), height: finish(h, false), bump: p.style === "scrolls" ? 3 : p.style === "hammered" ? 1.5 : p.style === "pitted" ? 1.4 : 2.6, cut: false };
    case "grain":
      drawGrain(pen, base, p.across);
      return { map: finish(c, true), bump: 0, cut: false };
    case "quilted":
      drawUpholstery(pen, base, !!p.brushed, { style: p.style, across: Math.round(w / p.sizeMm), down: Math.round(d / (p.sizeMm * QUILT_TALL[p.style])) });
      return { map: finish(c, true), normal: finish(h, false), bump: 0, cut: false };
    case "brushed":
      drawUpholstery(pen, base, true);
      return { map: finish(c, true), bump: 0, cut: false };
    case "pleats":
      if (p.soft) drawGathers(pen, base);
      else drawPleats(pen, base);
      return { map: finish(c, true), height: finish(h, false), bump: 2.2, cut: false };
  }
}
