// A MaterialRef → a three material, cached per (ref, mirrored) for the life of one viewer.
//
// A known texture is drawn PROCEDURALLY — a 256×256 canvas holding one repeat of the material at
// its real size (lib/scene/materials.ts TEXTURE_REPEAT_MM: a plank, a slab course, a board, a
// tile) tinted by the ref's colour, the same look as the plan's LaidPattern fills — so nothing is
// shipped or hosted. A designer's own picture is fetched through /api/files/<key> (`sameOriginUrl`,
// as the quote's PDF does — the bucket's public domain sends no CORS header). Both repeat in
// METRES, because every geometry's UVs are metres (scene-geometry.ts), so one material serves
// every body made of it; a stretched image repeats once and its body's UVs are normalised.
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  DoubleSide,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Texture as ThreeTexture,
  TextureLoader,
} from "three";
import { sameOriginUrl } from "@/lib/files/keys";
import { TEXTURE_TILE_MM, type Texture } from "@/lib/catalog/textures";
import { MM_PER_M } from "@/lib/scene/frame";
import { TEXTURE_REPEAT_MM } from "@/lib/scene/materials";
import type { MaterialRef, Weave } from "@/lib/scene/types";
import { polygonOffsetOf } from "./scene-rules";

const SIZE = 256;

/** What one canvas holds, in mm: the material's repeat — except paving, whose running bond needs
 *  TWO courses of 600×400 slabs before it repeats (a single course cannot be half-offset). */
function periodOf(texture: Texture): { w: number; h: number } {
  const r = TEXTURE_REPEAT_MM[texture];
  return texture === "paving" ? { w: r.w, h: r.h * 2 } : r;
}

/** `hex` moved `t` of the way toward `toward` — surface-fill.tsx's own mix, so a joint is darkened
 *  the way the plan darkens it. */
export function tint(hex: string, toward: string, t: number): string {
  const p = (h: string) => (/^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : null);
  const a = p(hex);
  const b = p(toward);
  if (!a || !b) return hex;
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** A deterministic random for the speckle and grain, seeded by the texture's name so the same
 *  material draws the same twice (mulberry32). */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- the patterns ---------------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;

/** Draw in mm: the canvas is `w` × `h` mm of material. */
function mmSpace(ctx: Ctx, w: number, h: number): void {
  ctx.setTransform(SIZE / w, 0, 0, SIZE / h, 0, 0);
}

function speckle(ctx: Ctx, base: string, w: number, h: number, rnd: () => number, count: number, rMm: number, spread: number): void {
  for (let i = 0; i < count; i++) {
    const t = (rnd() - 0.5) * 2 * spread;
    ctx.fillStyle = tint(base, t < 0 ? "#000000" : "#ffffff", Math.abs(t));
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * h, rMm * (0.6 + rnd() * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPattern(ctx: Ctx, texture: Texture, base: string): void {
  const { w, h } = periodOf(texture);
  const rnd = seeded(texture);
  mmSpace(ctx, w, h);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  switch (texture) {
    case "wood": {
      // One plank 180 across, 1.8 m along: a dark seam on one side and at the end, faint grain lines.
      ctx.fillStyle = tint(base, "#000000", 0.35);
      ctx.fillRect(0, 0, 3, h);
      ctx.fillRect(0, 0, w, 3);
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const x = 12 + rnd() * (w - 24);
        const t = (rnd() - 0.5) * 0.16;
        ctx.strokeStyle = tint(base, t < 0 ? "#000000" : "#ffffff", Math.abs(t));
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + (rnd() - 0.5) * 20, h * 0.33, x + (rnd() - 0.5) * 20, h * 0.66, x + (rnd() - 0.5) * 12, h);
        ctx.stroke();
      }
      break;
    }
    case "paving": {
      // Two courses of 600×400 slabs, the second half a slab over: a running bond, 8 mm joints.
      ctx.fillStyle = tint(base, "#000000", 0.4);
      ctx.fillRect(0, 0, w, h);
      const slab = (x: number, y: number, t: number) => {
        ctx.fillStyle = tint(base, t < 0 ? "#000000" : "#ffffff", Math.abs(t));
        ctx.fillRect(x + 4, y + 4, 592, 392);
      };
      slab(0, 0, 0.04);
      slab(-300, 400, -0.05);
      slab(300, 400, 0.06);
      break;
    }
    case "deck": {
      // A 140 board with a 10 gap, 2.4 m long with an end joint.
      ctx.fillStyle = tint(base, "#000000", 0.6);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = base;
      ctx.fillRect(0, 3, 140, h - 6);
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        const x = 10 + rnd() * 120;
        ctx.strokeStyle = tint(base, "#000000", 0.08 + rnd() * 0.06);
        ctx.beginPath();
        ctx.moveTo(x, 3);
        ctx.lineTo(x + (rnd() - 0.5) * 10, h - 3);
        ctx.stroke();
      }
      break;
    }
    case "tile": {
      // One 1.2 m tile, the joint and the tile's own shade both drawn TOWARD white, as on the plan.
      ctx.fillStyle = tint(base, "#ffffff", 0.17);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tint(base, "#ffffff", 0.05);
      ctx.fillRect(10, 10, w - 20, h - 20);
      break;
    }
    case "grass": {
      for (let i = 0; i < 24; i++) {
        const t = (rnd() - 0.5) * 0.1;
        ctx.fillStyle = tint(base, t < 0 ? "#000000" : "#ffffff", Math.abs(t));
        ctx.fillRect(0, (i * h) / 24, w, h / 24 + 1);
      }
      speckle(ctx, base, w, h, rnd, 500, 14, 0.14);
      break;
    }
    case "water": {
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 6;
      for (let row = 0; row < 3; row++) {
        const y = 60 + row * 150;
        const x0 = -120 + row * 90;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        for (let k = 0; k < 4; k++) ctx.quadraticCurveTo(x0 + k * 160 + 80, y - 40, x0 + (k + 1) * 160, y);
        ctx.stroke();
      }
      break;
    }
    case "marble": {
      ctx.lineCap = "round";
      for (let i = 0; i < 5; i++) {
        const x0 = rnd() * w;
        const y0 = rnd() * h;
        const x3 = rnd() * w;
        const y3 = rnd() * h;
        const c1x = rnd() * w;
        const c1y = rnd() * h;
        const c2x = rnd() * w;
        const c2y = rnd() * h;
        for (const [width, alpha] of [[40, 0.08], [16, 0.14], [5, 0.3]] as const) {
          ctx.strokeStyle = `rgba(0,0,0,${alpha})`;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x3, y3);
          ctx.stroke();
        }
      }
      break;
    }
    case "gravel":
      speckle(ctx, base, w, h, rnd, 700, 9, 0.22);
      break;
    case "sand":
      speckle(ctx, base, w, h, rnd, 900, 5, 0.1);
      break;
    case "soil":
      speckle(ctx, base, w, h, rnd, 700, 8, 0.18);
      break;
    case "plain":
      break;
  }
}

function patternTexture(texture: Texture, base: string): CanvasTexture | null {
  if (texture === "plain" || typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawPattern(ctx, texture, base);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  const { w, h } = periodOf(texture);
  t.repeat.set(MM_PER_M / w, MM_PER_M / h);
  t.anisotropy = 4;
  return t;
}

/** One repeat of each WEAVE, mm (a fabric's or a basket's own pattern — types.ts MaterialRef.weave). */
const WEAVE_MM: Record<Weave, { w: number; h: number }> = { stripes: { w: 90, h: 90 }, cane: { w: 24, h: 24 }, chevron: { w: 60, h: 40 }, boucle: { w: 24, h: 24 }, basket: { w: 32, h: 32 } };

/** A weave drawn once per colour pair: stripes, the cane's octagon mesh, a chevron, bouclé's loops, a
 *  basket's over-under — over its base colour, in `second` (else a darker cut). */
function weaveTexture(weave: Weave, base: string, second?: string): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const { w, h } = WEAVE_MM[weave];
  const dark = second ?? tint(base, "#000000", 0.35);
  const light = tint(base, "#ffffff", 0.25);
  mmSpace(ctx, w, h);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const rnd = seeded(weave);
  switch (weave) {
    case "stripes":
      // Wide even stripes across the seat.
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, w / 2, h);
      break;
    case "cane": {
      // The octagonal mesh of woven cane: a dark ground with the open holes, light strands round them.
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = base;
      ctx.lineWidth = 2.2;
      for (const [a, b, c, d] of [[0, 0, w, h], [w, 0, 0, h], [w / 2, 0, w / 2, h], [0, h / 2, w, h / 2]]) {
        ctx.beginPath();
        ctx.moveTo(a, b);
        ctx.lineTo(c, d);
        ctx.stroke();
      }
      break;
    }
    case "chevron": {
      // V's of two colours, one inside the next.
      ctx.fillStyle = dark;
      for (const y0 of [-h, 0, h]) {
        ctx.beginPath();
        ctx.moveTo(0, y0 + h * 0.25);
        ctx.lineTo(w / 2, y0 + h * 0.75);
        ctx.lineTo(w, y0 + h * 0.25);
        ctx.lineTo(w, y0 + h * 0.75);
        ctx.lineTo(w / 2, y0 + h * 1.25);
        ctx.lineTo(0, y0 + h * 0.75);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "boucle":
      // Small loops of yarn, lighter and darker than the cloth.
      for (let i = 0; i < 60; i++) {
        ctx.strokeStyle = i % 2 ? light : tint(base, "#000000", 0.18);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(rnd() * w, rnd() * h, 1.2 + rnd() * 1.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    case "basket": {
      // Over and under: each half-cell a band of strands running one way, then the other.
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          const x0 = (i * w) / 2;
          const y0 = (j * h) / 2;
          const across = (i + j) % 2 === 0;
          for (let k = 0; k < 4; k++) {
            ctx.fillStyle = k % 2 ? light : tint(base, "#000000", 0.2);
            if (across) ctx.fillRect(x0, y0 + (k * h) / 8, w / 2, h / 16);
            else ctx.fillRect(x0 + (k * w) / 8, y0, w / 16, h / 2);
          }
          ctx.strokeStyle = dark;
          ctx.lineWidth = 0.6;
          ctx.strokeRect(x0, y0, w / 2, h / 2);
        }
      break;
    }
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(MM_PER_M / w, MM_PER_M / h);
  t.anisotropy = 4;
  return t;
}

/** A plan colour as a living leaf: the plan's planting fills are pastel on purpose (a drawing on
 *  white paper); under evening light in 3D they read as sage felt. More saturated, darker. */
export function leafColour(hex: string): string {
  const c = new Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(0.85, hsl.s * 1.35 + 0.05), hsl.l * 0.78);
  return `#${c.getHexString()}`;
}

/** Foliage seen close: LEAF_TILE_MM of small leaf-shaped dabs in lighter and darker tints of the
 *  leaf colour, over a darker ground — the gaps between leaves. Drawn once per colour; used as the
 *  colour map and, for depth, as the bump map. */
const LEAF_TILE_MM = 450;
function leafTexture(base: string): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const rnd = seeded(`leaf:${base}`);
  ctx.fillStyle = tint(base, "#000000", 0.35);
  ctx.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 1500; i++) {
    const t = (rnd() - 0.45) * 0.55;
    ctx.fillStyle = tint(base, t < 0 ? "#000000" : "#ffffff", Math.abs(t));
    const x = rnd() * SIZE;
    const y = rnd() * SIZE;
    const L = 5 + rnd() * 7;
    const a = rnd() * Math.PI;
    // Drawn a canvas-width either side too, so the tile repeats without a seam.
    for (const dx of [-SIZE, 0, SIZE])
      for (const dy of [-SIZE, 0, SIZE]) {
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, L, L * 0.42, a, 0, Math.PI * 2);
        ctx.fill();
      }
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(MM_PER_M / LEAF_TILE_MM, MM_PER_M / LEAF_TILE_MM);
  t.anisotropy = 4;
  return t;
}

/** A crown's leaf cards (Part "leaves"): a 2×2 atlas of LEAF CLUSTERS on a transparent ground —
 *  twigs from a cell's foot fanning out, a few dozen pointed leaves along them in lighter and
 *  darker tints of the leaf colour, the gaps between them clear so the sky shows through a crown.
 *  Each cell keeps clear of its edges so a mip level never bleeds one cluster into the next. Drawn
 *  once per colour; cut out by the material's alphaTest. */
const LEAF_ATLAS = 512;
function leafCardTexture(base: string): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = LEAF_ATLAS;
  canvas.height = LEAF_ATLAS;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const cell = LEAF_ATLAS / 2;
  const rnd = seeded(`leaves:${base}`);
  const leaf = (x: number, y: number, len: number, angle: number, fill: string) => {
    const w = len * 0.42;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w, len * 0.45, 0, len);
    ctx.quadraticCurveTo(-w, len * 0.45, 0, 0);
    ctx.fill();
    // The midrib, faint.
    ctx.strokeStyle = tint(fill, "#000000", 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, len * 0.08);
    ctx.lineTo(0, len * 0.9);
    ctx.stroke();
    ctx.restore();
  };
  for (let c = 0; c < 4; c++) {
    const ox = (c % 2) * cell;
    const oy = Math.floor(c / 2) * cell;
    const pad = cell * 0.1;
    const foot = { x: ox + cell / 2, y: oy + cell - pad };
    const twigs = 4 + Math.floor(rnd() * 3);
    for (let t = 0; t < twigs; t++) {
      // A twig fanning up and out from the foot, its leaves along it, the biggest near its tip.
      const a = -Math.PI / 2 + (t / (twigs - 1) - 0.5) * 2.3 + (rnd() - 0.5) * 0.25;
      const reach = (cell / 2 - pad) * (0.75 + rnd() * 0.35);
      const tip = { x: foot.x + Math.cos(a) * reach, y: foot.y + Math.sin(a) * reach * 1.45 };
      ctx.strokeStyle = tint(base, "#3b2a1a", 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(foot.x, foot.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      const n = 7 + Math.floor(rnd() * 4);
      for (let i = 0; i < n; i++) {
        const k = 0.2 + (0.8 * (i + 1)) / n;
        const x = foot.x + (tip.x - foot.x) * k;
        const y = foot.y + (tip.y - foot.y) * k;
        const side = i % 2 ? 1 : -1;
        const along = Math.atan2(tip.y - foot.y, tip.x - foot.x) - Math.PI / 2;
        // Mostly the leaf's own green and darker; a few catch the light.
        const shadeT = (rnd() - 0.62) * 0.48;
        const fill = tint(base, shadeT < 0 ? "#000000" : "#ffffff", Math.abs(shadeT));
        const len = cell * (0.1 + 0.07 * k + rnd() * 0.05);
        leaf(x, y, len, along + side * (0.55 + rnd() * 0.5), fill);
      }
    }
    // A fuller head of leaves at the cluster's crown, so a card is mostly leaf.
    for (let i = 0; i < 18; i++) {
      const r = (cell / 2 - pad * 1.6) * Math.sqrt(rnd());
      const a = rnd() * Math.PI * 2;
      const x = ox + cell / 2 + Math.cos(a) * r;
      const y = oy + cell * 0.42 + Math.sin(a) * r * 0.8;
      const shadeT = (rnd() - 0.62) * 0.48;
      leaf(x, y, cell * (0.11 + rnd() * 0.06), rnd() * Math.PI * 2, tint(base, shadeT < 0 ? "#000000" : "#ffffff", Math.abs(shadeT)));
    }
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = ClampToEdgeWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

/** The additive glow behind an emitter: a soft radial falloff, white (the sprite tints it). */
function haloTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// --- the materials --------------------------------------------------------------------------------

/** How rough each floor and furniture material is: the plan's materials, given a finish. A hall's
 *  tiles are polished (they mirror the chandeliers), marble is honed, timber oiled, a lawn not at all. */
const FINISH: Partial<Record<NonNullable<MaterialRef["texture"]>, { roughness: number; metalness?: number; env?: number }>> = {
  // Polished, but reflecting the studio environment only faintly: its bright ceiling panel mirrored
  // in the tile as a white pool at grazing angles (headless, 2026-10-23); the room's own lights and
  // the sheen of the grid are what a polished hall floor shows.
  tile: { roughness: 0.27, env: 0.3 },
  marble: { roughness: 0.22, env: 0.6 },
  wood: { roughness: 0.55 },
  deck: { roughness: 0.7 },
  paving: { roughness: 0.85 },
  grass: { roughness: 1 },
  gravel: { roughness: 1 },
  sand: { roughness: 1 },
  soil: { roughness: 1 },
};

function baseMaterial(ref: MaterialRef): MeshStandardMaterial {
  const colour = new Color(ref.colour);
  // Fabric is physical: a sheen at grazing angles is what makes a cloth read as cloth and not as
  // painted plastic — the one place the extra shader cost is worth it on every device.
  const mat: MeshStandardMaterial =
    ref.kind === "fabric"
      ? // A sheen in the cloth's own colour, half strength: a full white sheen takes its energy out of
        // the base colour, and a white napkin read grey (seen headless, 2026-10-23).
        new MeshPhysicalMaterial({ color: colour, roughness: 0.82, metalness: 0, sheen: 0.5, sheenRoughness: 0.7, sheenColor: colour.clone() })
      : new MeshStandardMaterial({ color: colour, roughness: 0.75, metalness: 0 });
  if (ref.twoSided) mat.side = DoubleSide;
  switch (ref.kind) {
    case "matte":
    case "fabric":
      break;
    case "gloss":
      mat.roughness = 0.22;
      mat.metalness = 0.04;
      mat.envMapIntensity = 1.2;
      break;
    case "metal":
      mat.metalness = 0.92;
      mat.roughness = 0.24;
      mat.envMapIntensity = 1.4;
      break;
    case "glass":
      mat.transparent = true;
      mat.opacity = ref.opacity ?? 0.35;
      mat.depthWrite = false;
      mat.roughness = 0.04;
      mat.envMapIntensity = 1.8;
      break;
    case "crystal":
      // Cut glass: flat-shaded so every facet catches the room on its own (a six-segment sphere is
      // an octagon bead), mirror-smooth, a little metallic so the environment shows in it like a
      // prism's, and lit from within a touch — a crystal in a lit hall is never darker than the air.
      mat.transparent = true;
      mat.opacity = ref.opacity ?? 0.78;
      mat.depthWrite = false;
      mat.flatShading = true;
      mat.roughness = 0.02;
      // A crystal VESSEL (opacity under 0.6 — lib/scene/items.ts VESSEL_CRYSTAL) is seen through:
      // less metal and less glow, or a cut-glass vase read as opaque white plastic (the hard pass of
      // 2026-11-26); a bead keeps the mirror-bright metal that makes it sparkle.
      const vessel = (ref.opacity ?? 0.78) < 0.6;
      mat.metalness = vessel ? 0.15 : 0.45;
      mat.envMapIntensity = vessel ? 2 : 3;
      mat.emissive = colour.clone();
      mat.emissiveIntensity = vessel ? 0.05 : 0.18;
      break;
    case "water":
      mat.roughness = 0.08;
      mat.metalness = 0.1;
      mat.envMapIntensity = 1.4;
      mat.emissive = new Color(tint(ref.colour, "#000000", 0.5));
      mat.emissiveIntensity = 0.12;
      break;
    case "foliage":
      mat.roughness = 0.85;
      mat.side = DoubleSide;
      // Every foliage geometry carries its shading (scene-geometry.ts withColour).
      mat.vertexColors = true;
      break;
    case "petal":
      // A petal is a thin sheet seen from both faces, its heart darker than its rim by the
      // geometry's own vertex colours (lib/scene/flowers.ts bloomMesh). Standard, not physical: a
      // sheen would cost a shader of its own on every cold cache for something seen at arm's length.
      mat.roughness = 0.62;
      mat.side = DoubleSide;
      mat.vertexColors = true;
      break;
    case "leaves":
      // Cut out of the leaf atlas: no sorting, no blending; coverage smooths the cut edges.
      mat.roughness = 0.8;
      mat.side = DoubleSide;
      mat.vertexColors = true;
      mat.alphaTest = 0.5;
      mat.alphaToCoverage = true;
      break;
    case "emissive":
      mat.emissive = colour.clone();
      mat.emissiveIntensity = 2.2;
      mat.roughness = 0.6;
      mat.toneMapped = false;
      break;
    case "glow":
      // An LED strip's or a screen's face (lib/scene/led.ts): its own light, brightened by the MOOD
      // (MaterialCache.setGlow — a uniform, never a recompile, never a point light).
      mat.emissive = colour.clone();
      mat.emissiveIntensity = 1;
      mat.roughness = 0.5;
      mat.toneMapped = false;
      break;
  }
  const finish = ref.texture ? FINISH[ref.texture] : undefined;
  if (finish && ref.kind !== "water") {
    mat.roughness = finish.roughness;
    if (finish.metalness !== undefined) mat.metalness = finish.metalness;
    if (finish.env !== undefined) mat.envMapIntensity = finish.env;
  }
  if (ref.kind !== "glass" && ref.kind !== "crystal" && ref.opacity !== undefined && ref.opacity < 1) {
    mat.transparent = true;
    mat.opacity = ref.opacity;
  }
  return mat;
}

/** Materials and textures of one mounted viewer. `onLoad` fires when a designer's picture
 *  finishes loading, so a demand-rendered canvas can draw the frame that shows it. */
export class MaterialCache {
  private materials = new Map<string, MeshStandardMaterial>();
  private textures = new Map<string, ThreeTexture>();
  private halo: CanvasTexture | null | undefined;
  private loader: TextureLoader | null = null;

  constructor(private readonly onLoad?: () => void) {}

  private imageTexture(ref: MaterialRef): ThreeTexture | null {
    const image = ref.image;
    if (!image?.url) return null;
    const key = `img:${image.url}:${image.fit}:${image.tileMm ?? ""}`;
    const hit = this.textures.get(key);
    if (hit) return hit;
    this.loader ??= new TextureLoader();
    const onLoad = this.onLoad;
    const t = this.loader.load(sameOriginUrl(image.url), () => onLoad?.());
    t.colorSpace = SRGBColorSpace;
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    if (image.fit === "tile") {
      const per = MM_PER_M / (image.tileMm ?? TEXTURE_TILE_MM);
      t.repeat.set(per, per);
    } else {
      t.repeat.set(1, 1);
    }
    t.anisotropy = 4;
    this.textures.set(key, t);
    return t;
  }

  private textureFor(ref: MaterialRef): ThreeTexture | null {
    const fromImage = this.imageTexture(ref);
    if (fromImage) return fromImage;
    if (ref.kind === "leaves") {
      const key = `leaves:${ref.colour}`;
      const hit = this.textures.get(key);
      if (hit) return hit;
      const t = leafCardTexture(leafColour(ref.colour));
      if (t) this.textures.set(key, t);
      return t;
    }
    if (ref.kind === "foliage" && !ref.texture) {
      const key = `leaf:${ref.colour}`;
      const hit = this.textures.get(key);
      if (hit) return hit;
      const t = leafTexture(leafColour(ref.colour));
      if (t) this.textures.set(key, t);
      return t;
    }
    if (ref.weave) {
      const key = `weave:${ref.weave}:${ref.colour}:${ref.weaveColour ?? ""}`;
      const hit = this.textures.get(key);
      if (hit) return hit;
      const t = weaveTexture(ref.weave, ref.colour, ref.weaveColour);
      if (t) this.textures.set(key, t);
      return t;
    }
    if (!ref.texture) return null;
    const key = `tex:${ref.texture}:${ref.colour}`;
    const hit = this.textures.get(key);
    if (hit) return hit;
    const t = patternTexture(ref.texture, ref.colour);
    if (t) this.textures.set(key, t);
    return t;
  }

  /** The material for `ref`. A mirrored instance (negative scale) shows its back faces, so it is
   *  drawn two-sided; a foliage material always is. `floorRank` (scene-rules.ts floorRank, 0 =
   *  not a ranked floor) gives a coplanar floor its polygon offset — the ground pushed back, a
   *  surface laid on the floor pulled in — and is part of the key, because the same paving in the
   *  same tint may be the ground under one venue and a zone's floor in the next. */
  get(ref: MaterialRef, mirrored: boolean, floorRank = 0): MeshStandardMaterial {
    const key = JSON.stringify(ref) + (mirrored ? "|m" : "") + (floorRank ? `|f${floorRank}` : "");
    const hit = this.materials.get(key);
    if (hit) return hit;
    const mat = baseMaterial(ref);
    if (ref.kind === "glow") {
      mat.emissiveIntensity = this.glow;
      this.glows.add(mat);
    }
    const map = this.textureFor(ref);
    if (map) {
      mat.map = map;
      // The pattern is already tinted; a picture is the designer's as it is.
      mat.color.set("#ffffff");
      // Leaves have depth: the same dabs, as bumps.
      if (ref.kind === "foliage" && !ref.texture) {
        mat.bumpMap = map;
        mat.bumpScale = 1.6;
      }
    }
    if (mirrored) mat.side = DoubleSide;
    if (floorRank) {
      const offset = polygonOffsetOf(floorRank);
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = offset;
      mat.polygonOffsetUnits = offset;
    }
    this.materials.set(key, mat);
    return mat;
  }

  /** How strongly every `glow` face shines (scene-rules.ts GLOW_BY_MOOD), and the faces that do. */
  private glow = 1;
  private readonly glows = new Set<MeshStandardMaterial>();

  /** Set the glow of every LED face — a uniform written in place, so a mood switch recompiles
   *  nothing. True when anything changed (the caller invalidates the frame). */
  setGlow(level: number): boolean {
    if (level === this.glow) return false;
    this.glow = level;
    for (const m of this.glows) m.emissiveIntensity = level;
    return this.glows.size > 0;
  }

  /** The emitters' halo, drawn once. */
  haloMap(): CanvasTexture | null {
    if (this.halo === undefined) this.halo = haloTexture();
    return this.halo;
  }

  dispose(): void {
    for (const m of this.materials.values()) m.dispose();
    this.materials.clear();
    this.glows.clear();
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    this.halo?.dispose();
    this.halo = undefined;
  }
}
