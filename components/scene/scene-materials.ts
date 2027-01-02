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
  AddEquation,
  BackSide,
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  CustomBlending, NormalBlending,
  DataTexture,
  DoubleSide,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
  RepeatWrapping,
  RGBADepthPacking,
  SRGBColorSpace,
  Texture as ThreeTexture,
  TextureLoader,
  Vector3,
  Vector4,
  ZeroFactor,
} from "three";
import { pictureMayBeClear, sameOriginUrl } from "@/lib/files/keys";
import { LONG_SIDE } from "@/lib/files/shrink-rules";
import { TEXTURE_TILE_MM, type TextureImage } from "@/lib/catalog/textures";
import { MM_PER_M } from "@/lib/scene/frame";
import { TEXTURE_REPEAT_MM } from "@/lib/scene/materials";
import { isCraft, type CraftPattern } from "@/lib/catalog/finish";
import { craftTextures, type CraftTextures } from "./craft-patterns";
import { CORD_MM, FRINGE_STRAND_MM, LATTICE_BAR_MM, LINEN_THREAD_MM, TWILL_PERIOD, darkerOf, patternAngle, patternColour, patternRepeat, stripeBands, tint, twillOver, weaveSecond, type PatternIn } from "@/lib/scene/pattern";
import type { BodyNode, ClothWash, MaterialRef, Mood, SceneTexture } from "@/lib/scene/types";
import type { RoomLight } from "./room-light";
import { BOUNCE_BY_MOOD, LIT_BY_MOOD, MAX_SURFACE_RANK, polygonOffsetOf, shadowShare, SHINE_ROUGHNESS, shineApplies, type SurfaceDetail, WASH_BY_MOOD } from "./scene-rules";
import { glassMaterialOf, glassOrderOf, insideWritesDepth, sheetGlass } from "./glass-materials";
import { CUT_BY_MOOD, LAMPLIT_METAL, cutCrystal, cutLevel, cutVessel, isCutVessel, lampMetal, VESSEL_BY_MOOD, vesselLevel } from "./cut-crystal";
import { GRAIN_ROUGHNESS, grainTexture } from "./timber-grain";

/** A contact shadow's polygon offset: in front of the highest-ranked floor surface. */
const CONTACT_OFFSET = polygonOffsetOf(MAX_SURFACE_RANK + 2);

/** A cut-out's threshold: a texel under half covered is not drawn, the rest is drawn opaque — the leaf
 *  cards' and a picture with clear pixels' (MaterialRef.imageAlpha). Alpha to coverage smooths the cut
 *  under MSAA (every renderer here is antialiased). */
const CUT_ALPHA = 0.5;

/** A CUT-OUT (the leaf cards, a print over a rug): a texel under half covered is not drawn, the rest is
 *  drawn opaque (`CUT_ALPHA`), the cut smoothed by alpha to coverage — and its ALPHA laid over what is
 *  under it. Coverage keeps the smoothed alpha in the pixel, and the live canvas is see-through (fiber's
 *  `alpha: true`), so a cut edge under 1 showed the PAGE behind the canvas: a light, dotted rim round a
 *  print on a white page, green on a green one (QA on PR #101, EVE-169). So the colour REPLACES what is
 *  under it, as an opaque thing's does, and the alpha is a + under × (1 − a): 1 over anything drawn and
 *  over the live viewer's clear, which is opaque (scene-viewer.tsx `setClearAlpha` — the sky is drawn
 *  last, so a leaf against it lies over the clear); its own over a see-through clear (the shape
 *  editor's side views, ortho-underlay.tsx), as before. Blending is not in
 *  three's program key (`opaque` is off under coverage already): nothing new compiles, and the cut-out
 *  stays in the OPAQUE pass, never sorted against glass. */
function cutOut(mat: MeshStandardMaterial): void {
  mat.alphaTest = CUT_ALPHA;
  mat.alphaToCoverage = true;
  mat.blending = CustomBlending;
  mat.blendEquation = AddEquation;
  mat.blendSrc = OneFactor;
  mat.blendDst = ZeroFactor;
  mat.blendEquationAlpha = AddEquation;
  mat.blendSrcAlpha = OneFactor;
  mat.blendDstAlpha = OneMinusSrcAlphaFactor;
}

/** A pierced sheet's GLOW (PiercedPattern.glow): black, its holes in the glow's colour, at the cut
 *  map's own repeat. It is the sheet's emissive map. Close up, the holes are cut out and its light is
 *  never drawn, because the core behind them shows. From far off the mip levels average the holes
 *  into a warm speck over the metal: the lit lantern the photograph shows from across the room. */
function piercedGlowTexture(p: Extract<PatternIn, { kind: "pierced" }>, glow: string): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const { wMm: w, hMm: h } = patternRepeat(p);
  if (!(w > 0 && h > 0)) return null;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  mmSpace(ctx, w, h);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = glow;
  for (const [hx, hy] of [[w / 2, h / 2], [0, 0], [w, 0], [0, h], [w, h]]) {
    ctx.beginPath();
    ctx.arc(hx, hy, p.holeMm / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(MM_PER_M / w, MM_PER_M / h);
  return t;
}

/** How bright a pierced sheet's glow (`piercedGlowTexture`) burns. The mip levels average it in linear
 *  light: at 1.6 (Sami 34988, W1c) a lantern seen across the room glowed flat cream all over and hid
 *  its metal and motifs. At 0.8 over holes a fifth of the sheet, it is a warm sheen over the dark bronze. */
const PIERCED_GLOW = 0.8;
/** …and a leaded lamp's glass, its bulb on. */
const VITRAGE_GLOW = 0.42;
/** …and the lamp in the ribbons of mirrored glass. */
const MARBLED_GLOW = 2.3;

/** A surface SEEN THROUGH — woven in CANE or PIERCED metal (MaterialRef.pattern kind "cane",
 *  "pierced"): drawn with clear holes and cut out. */
function isSeenThrough(ref: MaterialRef): boolean {
  return ref.pattern?.kind === "cane" || ref.pattern?.kind === "pierced";
}

// The mix moved to lib/scene/pattern.ts, beside the pattern colours it darkens (ruling R13).
export { tint };

const SIZE = 256;

/** The cloth prints' canvases, px across × along (fabricTexture): a repeat of 10–16 cm needs more than
 *  256 px for its threads, its fibres and its fine pleats to stand up close (wave 1, 2026-12-28); every
 *  other pattern keeps SIZE. */
const CLOTH_CANVAS: Partial<Record<PatternIn["kind"], { w: number; h: number }>> = {
  linen: { w: 1024, h: 1024 },
  boucle: { w: 512, h: 512 },
  floral: { w: 1024, h: 1024 },
  crinkle: { w: 1024, h: 256 },
  velvet: { w: 1024, h: 1024 },
};

/** `#rrggbb` at alpha `a`, as a canvas colour. */
function rgbaOf(hex: string, a: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** What one canvas holds, in mm: the material's repeat — except paving, whose running bond needs
 *  TWO courses of 600×400 slabs before it repeats (a single course cannot be half-offset). */
function periodOf(texture: SceneTexture): { w: number; h: number } {
  const r = TEXTURE_REPEAT_MM[texture];
  return texture === "paving" ? { w: r.w, h: r.h * 2 } : r;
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

function drawPattern(ctx: Ctx, texture: SceneTexture, base: string): void {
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

function patternTexture(texture: SceneTexture, base: string, anisotropy: number): CanvasTexture | null {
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
  // A floor is seen at grazing angles across a whole hall: the GPU's full anisotropy keeps its joints
  // sharp to the far wall (EVE-111; it was 4, and the tiles blurred into a smear halfway down).
  t.anisotropy = anisotropy;
  return t;
}

/** One repeat of a surface detail (scene-rules.ts SurfaceDetail), in mm, and how hard it bumps. */
export const DETAIL: Record<SurfaceDetail, { tileMm: number; bump: number }> = {
  plaster: { tileMm: 700, bump: 0.6 },
  weave: { tileMm: 220, bump: 0.3 },
  pile: { tileMm: 900, bump: 1.2 },
};

/** The middle value of the maps that tint what wears them. */
const DETAIL_MEAN: Partial<Record<SurfaceDetail, number>> = { weave: 0.88, pile: 0.86 };

/** A surface detail's map: grey values (not a colour — read linear), tileable, drawn once. PLASTER is
 *  a soft mottle of large faint blots under a fine stipple, light (0.75–1) so as a roughness map it
 *  only takes the edge off the material's own roughness; WEAVE is threads across and along, each a
 *  little uneven in weight and wander, light where a thread rides over. */
function detailTexture(kind: SurfaceDetail, anisotropy: number): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const rnd = seeded(`detail:${kind}`);
  // Every mark drawn a canvas-width either side too, so the tile repeats without a seam.
  const wrapped = (draw: (dx: number, dy: number) => void) => {
    for (const dx of [-SIZE, 0, SIZE]) for (const dy of [-SIZE, 0, SIZE]) draw(dx, dy);
  };
  const grey = (v: number, a = 1) => {
    const c = Math.round(Math.max(0, Math.min(1, v)) * 255);
    return `rgba(${c},${c},${c},${a})`;
  };
  if (kind === "plaster") {
    ctx.fillStyle = grey(0.88);
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * SIZE;
      const y = rnd() * SIZE;
      const r = 18 + rnd() * 46;
      const v = 0.78 + rnd() * 0.2;
      wrapped((dx, dy) => {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, grey(v, 0.35));
        g.addColorStop(1, grey(v, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      });
    }
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = grey(0.74 + rnd() * 0.26, 0.55);
      const x = rnd() * SIZE;
      const y = rnd() * SIZE;
      const r = 0.6 + rnd() * 1.1;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === "pile") {
    // CUT PILE: the nap first, brushed light and dark in soft patches a hand across, then every tuft.
    ctx.fillStyle = grey(0.86);
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 60; i++) {
      const [x, y, r] = [rnd() * SIZE, rnd() * SIZE, SIZE * (0.06 + rnd() * 0.14)];
      const v = rnd() < 0.5 ? 0.97 : 0.74;
      wrapped((dx, dy) => {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, grey(v, 0.3));
        g.addColorStop(1, grey(v, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      });
    }
    const step = SIZE / 128;
    for (let i = 0; i < 128; i++)
      for (let j = 0; j < 128; j++) {
        ctx.fillStyle = grey(rnd() < 0.5 ? 1 : 0.62, 0.1 + rnd() * 0.22);
        ctx.fillRect((i + rnd() * 0.5) * step, (j + rnd() * 0.5) * step, step * 0.7, step * 0.7);
      }
  } else {
    // LINEN: threads 4 mm apart (as fine as the map holds), no two of one weight, and here and there a
    // slub, a thicker stretch of one thread, running down the cloth or across it.
    const n = 64;
    const step = SIZE / n;
    ctx.fillStyle = grey(0.78);
    ctx.fillRect(0, 0, SIZE, SIZE);
    const weights = Array.from({ length: n * 2 }, () => 0.84 + rnd() * 0.11);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const over = (i + j) % 2 === 0;
        ctx.fillStyle = grey(weights[over ? i : n + j] + (rnd() - 0.5) * 0.08);
        if (over) ctx.fillRect(i * step, j * step, step * 0.8, step);
        else ctx.fillRect(i * step, j * step, step, step * 0.8);
      }
    for (let i = 0; i < 90; i++) {
      const down = rnd() < 0.62;
      const [x, y] = [Math.floor(rnd() * n) * step, Math.floor(rnd() * n) * step];
      const long = SIZE * (0.08 + rnd() * 0.3);
      ctx.fillStyle = grey(rnd() < 0.6 ? 1 : 0.66, 0.24);
      wrapped((dx, dy) => ctx.fillRect(x + dx, y + dy, down ? step : long, down ? long : step));
    }
  }
  const t = new CanvasTexture(canvas);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  const per = MM_PER_M / DETAIL[kind].tileMm;
  t.repeat.set(per, per);
  // A floor needs all of it; a cloth hangs facing the room.
  t.anisotropy = kind === "weave" ? Math.min(2, anisotropy) : anisotropy;
  return t;
}

/**
 * A surface's PATTERN (MaterialRef.pattern) drawn once per (pattern, colour): one repeat at its real
 * size (lib/scene/pattern.ts patternRepeat) on the canvas, repeated MM_PER_M / repeat per metre and
 * turned by its direction (patternAngle) — stripes of any colours and widths, checks, a chevron,
 * dots, the cane's octagon mesh, bouclé's loops, a basket's over-under, a lattice's diagonal bars. Every colour is resolved
 * against `base`, the surface's own (a word never reaches the canvas). The weaves are drawn exactly
 * as the room always drew them, at today's sizes. A fabric photo is not drawn here — it is loaded
 * (MaterialCache.photoPattern).
 */
function fabricTexture(p: PatternIn, base: string): CanvasTexture | null {
  if (p.kind === "image" || p.kind === "fringe" || isCraft(p) || typeof document === "undefined") return null;
  const { wMm: w, hMm: h } = patternRepeat(p);
  if (!(w > 0 && h > 0)) return null;
  const px = CLOTH_CANVAS[p.kind] ?? (p.kind === "basket" && p.fine ? { w: 512, h: 512 } : { w: SIZE, h: SIZE });
  const canvas = document.createElement("canvas");
  canvas.width = px.w;
  canvas.height = px.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const light = tint(base, "#ffffff", 0.25);
  ctx.setTransform(px.w / w, 0, 0, px.h / h, 0, 0);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  switch (p.kind) {
    case "stripes":
      // Bands across the repeat, each its own width and colour: lines along v, which runs along the
      // part — up a turned part's side, front to back on a horizontal face, along a lying rod.
      for (const b of stripeBands(p, base)) {
        ctx.fillStyle = b.colour;
        ctx.fillRect(b.fromMm, 0, b.toMm - b.fromMm, h);
      }
      break;
    case "checks": {
      // Two squares each way, the second colour on the diagonal.
      const [a, b] = p.colours.map((c) => patternColour(c, base));
      const s = w / 2;
      ctx.fillStyle = a;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = b;
      ctx.fillRect(s, 0, s, s);
      ctx.fillRect(0, s, s, s);
      break;
    }
    case "chevron": {
      // V's of two colours, one inside the next: the ground in the first, the V in the second.
      const [a, b] = p.colours.map((c) => patternColour(c, base));
      ctx.fillStyle = a;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = b;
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
    case "dots": {
      // A dot in the middle of each repeat, on the ground colour.
      const [ground, dot] = p.colours.map((c) => patternColour(c, base));
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = dot;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, p.dotMm / 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "cane": {
      // The six-way mesh of Viennese cane, SEEN THROUGH, strand by strand as it is woven (2027-01-02, off a
      // 2560 px photograph): a PAIR of strands up and a pair across every 12 mm, and over them one flat
      // strand on each diagonal, half a pitch off the crossings — so every hole comes out an octagon by
      // itself. Each strand is round: a lit middle, a dark edge where the next goes under it; the small
      // triangles at the crossings stay filled with the dark of the gap. The holes are cleared and cut out
      // (`cutOut`, `isSeenThrough`); they are under a third of the repeat, so where a mip level averages
      // them away the cane reads solid, never gone (alphaTest 0.5).
      const second = weaveSecond(p, base);
      ctx.fillStyle = second;
      ctx.fillRect(0, 0, w, h);
      const pitch = w / 2;
      // (The strands are as thick as their mesh is wide.)
      const mmOf = pitch / 12;
      const strand = (x0: number, y0: number, x1: number, y1: number, mm: number) => {
        for (const [colour, share] of [[tint(second, "#000000", 0.25), 1.25], [tint(second, base, 0.5), 1], [base, 0.72], [light, 0.3]] as const) {
          ctx.strokeStyle = colour;
          ctx.lineWidth = mm * mmOf * share;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
      };
      for (const k of [0, 1, 2]) for (const off of [-1.15, 1.15]) strand(k * pitch + off * mmOf, 0, k * pitch + off * mmOf, h, 1.5);
      for (const k of [0, 1, 2]) for (const off of [-1.15, 1.15]) strand(0, k * pitch + off * mmOf, w, k * pitch + off * mmOf, 1.5);
      for (const k of [-3, -1, 1, 3, 5]) {
        const c = (k * pitch) / 2;
        strand(c - w, -w, c + 2 * w, 2 * w, 1.7);
        strand(c + w, -w, c - 2 * w, 2 * w, 1.7);
      }
      ctx.globalCompositeOperation = "destination-out";
      const [flat, slant] = [3.95 * mmOf, 3.5 * mmOf];
      const k = slant * Math.SQRT2 - flat;
      for (const cx of [pitch / 2, (3 * pitch) / 2])
        for (const cy of [pitch / 2, (3 * pitch) / 2]) {
          ctx.beginPath();
          for (const [dx, dy] of [[flat, k], [k, flat], [-k, flat], [-flat, k], [-flat, -k], [-k, -flat], [k, -flat], [flat, -k]]) ctx.lineTo(cx + dx, cy + dy);
          ctx.closePath();
          ctx.fill();
        }
      ctx.globalCompositeOperation = "source-over";
      break;
    }
    case "pierced": {
      // Pierced metal (Sami 34988): the sheet in the surface's colour, a round hole in the middle of
      // the repeat and a quarter of one at each corner (rows staggered by half a pitch), each CLEARED
      // to nothing and cut out (`cutOut`, `isSeenThrough`): what is behind shows through the holes.
      // The holes stay under half the repeat, so where a mip level averages them away the sheet reads
      // solid, never gone (alphaTest 0.5, smoothed by alpha to coverage).
      ctx.globalCompositeOperation = "destination-out";
      for (const [hx, hy] of [[w / 2, h / 2], [0, 0], [w, 0], [0, h], [w, h]]) {
        ctx.beginPath();
        ctx.arc(hx, hy, p.holeMm / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      break;
    }
    case "lattice": {
      // שבכה (a cut part's opening, plan 2026-12-11 part shapes 4): diagonal bars LATTICE_BAR_MM wide
      // crossing on the repeat's diamond, in the pattern's colour (else the surface's) over a darker
      // ground. Each diagonal is drawn a repeat either side too, so the bars run on across the seams.
      const bar = p.colour ? patternColour(p.colour, base) : base;
      ctx.fillStyle = darkerOf(bar);
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = bar;
      ctx.lineWidth = LATTICE_BAR_MM;
      for (const dx of [-w, 0, w])
        for (const dy of [-h, 0, h])
          for (const [a, b, c, d] of [[0, 0, w, h], [w, 0, 0, h]]) {
            ctx.beginPath();
            ctx.moveTo(a + dx, b + dy);
            ctx.lineTo(c + dx, d + dy);
            ctx.stroke();
          }
      break;
    }
    case "boucle": {
      // A deep pile of curled yarn (Kiss 1841 close up, 2027-01-02): thousands of short curls, each lit on
      // its back and in shadow under it — never rings, which read from two metres as grey flakes. The
      // shadows are in the pattern's own colour when it names one.
      const rnd = seeded(p.kind);
      const dark = p.colour ? patternColour(p.colour, base) : tint(base, "#7a5430", 0.34);
      ctx.lineCap = "round";
      for (let i = 0; i < 1300; i++) {
        const [x, y, r] = [rnd() * w, rnd() * h, 1.5 + rnd() * 1.9];
        const turn = rnd() * Math.PI * 2;
        const curl = 1.6 + rnd() * 1.6;
        // Drawn again past each edge it crosses, so the cloth runs on across its repeats.
        for (const dx of x < 3 ? [0, w] : x > w - 3 ? [0, -w] : [0])
          for (const dy of y < 3 ? [0, h] : y > h - 3 ? [0, -h] : [0]) {
            for (const [c, a, lw, o] of [[dark, 0.55, 1.7, 0.9], [i % 3 ? base : light, 0.9, 1.5, 0]] as const) {
              ctx.strokeStyle = rgbaOf(c, a);
              ctx.lineWidth = lw;
              ctx.beginPath();
              ctx.arc(x + dx + o * 0.6, y + dy + o, r, turn, turn + curl);
              ctx.stroke();
            }
          }
      }
      break;
    }
    case "linen": {
      // A shade's or a band's linen or burlap (types.ts ClothPrintPattern; wave 1 2026-12-28 — Sami 034's
      // bands, 067's cubes, 251's LOREN): soft lighter and darker clouds a few centimetres across first, so
      // the cloth reads as woven linen from across the room and not as a smooth sheet; then the plain weave
      // over it, LINEN_THREAD_MM a thread, each thread a little lighter or darker, the dark gaps between,
      // slubs along the threads, and short dark and light fibres caught in it (the flecks of burlap). Every
      // mark is drawn a repeat either side too, so the cloth runs on across the seams. A FINE linen (a lamp
      // band's burlap — Sami 034, third try: "the pattern is more light"; measured on the photo, a speckled
      // cloth with no grid to be seen): its weave half as strong and thinner, and its texture specks a few
      // millimetres across and twice the flecks. Every other linen draws exactly as before.
      const rnd = seeded(p.kind);
      const fine = p.kind === "linen" && p.fine === true;
      const around = (draw: (dx: number, dy: number) => void) => {
        for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) draw(dx, dy);
      };
      const even = p.kind === "linen" && p.even === true;
      for (let i = 0; i < (even ? 0 : 46); i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const r = 8 + rnd() * 26;
        const c = rnd() < 0.5 ? tint(base, "#000000", 0.06 + rnd() * 0.1) : tint(base, "#ffffff", 0.08 + rnd() * 0.14);
        around((dx, dy) => {
          const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          g.addColorStop(0, rgbaOf(c, 0.8));
          g.addColorStop(1, rgbaOf(c, 0));
          ctx.fillStyle = g;
          ctx.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
        });
      }
      const n = Math.round(w / LINEN_THREAD_MM);
      const pitch = w / n;
      const shade = () => rgbaOf(rnd() < 0.5 ? tint(base, "#000000", 0.05 + rnd() * 0.12) : tint(base, "#ffffff", 0.08 + rnd() * 0.18), even ? 0.17 : fine ? 0.3 : 0.55);
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = shade();
        ctx.fillRect(i * pitch + pitch * 0.12, 0, pitch * 0.76, h);
      }
      for (let j = 0; j < n; j++) {
        ctx.fillStyle = shade();
        for (let i = 0; i < n; i++) if ((i + j) % 2 === 0) ctx.fillRect(i * pitch, j * pitch + pitch * 0.12, pitch, pitch * 0.76);
      }
      ctx.strokeStyle = rgbaOf(tint(base, "#000000", 0.3), fine ? 0.22 : 0.55);
      ctx.lineWidth = pitch * (fine ? 0.1 : 0.16);
      for (let i = 0; i <= n; i++) {
        ctx.beginPath();
        ctx.moveTo(i * pitch, 0);
        ctx.lineTo(i * pitch, h);
        ctx.moveTo(0, i * pitch);
        ctx.lineTo(w, i * pitch);
        ctx.stroke();
      }
      for (let k = 0; k < 80; k++) {
        const along = rnd() < 0.5;
        const len = pitch * (2 + rnd() * 5);
        const at = Math.floor(rnd() * n) * pitch;
        const from = rnd() * h;
        ctx.fillStyle = rgbaOf(rnd() < 0.55 ? tint(base, "#ffffff", 0.2 + rnd() * 0.12) : tint(base, "#000000", 0.14 + rnd() * 0.1), 0.45);
        around((dx, dy) => (along ? ctx.fillRect(at + pitch * 0.15 + dx, from + dy, pitch * 0.7, len) : ctx.fillRect(from + dx, at + pitch * 0.15 + dy, len, pitch * 0.7)));
      }
      if (fine && !even) {
        for (let k = 0; k < 520; k++) {
          const x = rnd() * w;
          const y = rnd() * h;
          const r = 0.8 + rnd() * 2.4;
          const c = rnd() < 0.55 ? tint(base, "#000000", 0.08 + rnd() * 0.12) : tint(base, "#ffffff", 0.1 + rnd() * 0.16);
          ctx.fillStyle = rgbaOf(c, 0.55);
          around((dx, dy) => {
            ctx.beginPath();
            ctx.ellipse(x + dx, y + dy, r, r * (0.5 + rnd() * 0.5), rnd() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      }
      ctx.lineCap = "round";
      for (let k = 0; k < (even ? 24 : fine ? 300 : 150); k++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const a = (rnd() < 0.7 ? Math.round(rnd()) * Math.PI * 0.5 : 0) + (rnd() - 0.5) * 0.9;
        const len = 0.8 + rnd() * 3.2;
        const dark = rnd() < 0.72;
        ctx.strokeStyle = dark ? tint(base, "#2a1c10", 0.5 + rnd() * 0.3) : tint(base, "#ffffff", 0.45);
        ctx.lineWidth = 0.25 + rnd() * 0.35;
        around((dx, dy) => {
          ctx.beginPath();
          ctx.moveTo(x + dx, y + dy);
          ctx.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len);
          ctx.stroke();
        });
      }
      break;
    }
    case "floral": {
      // A lamp band's printed damask (types.ts ClothPrintPattern; wave 1 2026-12-28 — the dark band of
      // Sami 034, whose photo shows a dense, worn print of flower clusters and leaves a few centimetres
      // across, muted grey-lilac on a near-black navy — never a regular lattice of small bright flowers):
      // leaf sprays first, then rosettes of two or three rings of petals over them, then a scatter of the
      // ground's colour over the motifs and of the motif's over the ground, so the print reads worn.
      // Third try (2026-12-28, "the pattern is more light"; measured on the photo the band is the navy
      // with a faint print — mean L≈47, spread ≈15 — where ours was L≈96, spread ≈32): the motifs
      // nearer the ground, smaller, thinner and fewer, so the navy carries the band and the print is lace.
      const rnd = seeded(p.kind);
      const flower = p.colour ? patternColour(p.colour, base) : tint(base, "#a6a0b8", 0.3);
      const leaf = tint(flower, base, 0.42);
      const deep = tint(flower, base, 0.62);
      // The motifs drawn for a 16 cm repeat, scaled to this one (flowers 3–8 cm across, as the photo's).
      const sc = w / 160;
      const around = (draw: (dx: number, dy: number) => void) => {
        for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) draw(dx, dy);
      };
      for (let i = 0; i < 22; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const turn = rnd() * Math.PI * 2;
        const len = (12 + rnd() * 14) * sc;
        const leaves = 4 + Math.floor(rnd() * 3);
        const bend = (rnd() - 0.5) * 0.8;
        around((dx, dy) => {
          ctx.strokeStyle = leaf;
          ctx.lineWidth = 0.6 * sc;
          ctx.beginPath();
          ctx.moveTo(x + dx, y + dy);
          ctx.quadraticCurveTo(x + dx + Math.cos(turn + bend) * len * 0.5, y + dy + Math.sin(turn + bend) * len * 0.5, x + dx + Math.cos(turn) * len, y + dy + Math.sin(turn) * len);
          ctx.stroke();
          ctx.fillStyle = leaf;
          for (let k = 1; k <= leaves; k++) {
            const t = k / (leaves + 0.5);
            const lx = x + dx + Math.cos(turn + bend * (1 - t)) * len * t;
            const ly = y + dy + Math.sin(turn + bend * (1 - t)) * len * t;
            const side = k % 2 ? 1 : -1;
            ctx.beginPath();
            ctx.ellipse(lx + Math.cos(turn + side * 1.2) * 1.8 * sc, ly + Math.sin(turn + side * 1.2) * 1.8 * sc, 2.8 * sc, 1.0 * sc, turn + side * 0.8, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }
      for (let i = 0; i < 16; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const r = (4.5 + rnd() * 6) * sc;
        const turn = rnd() * Math.PI;
        const petals = 6 + Math.floor(rnd() * 3);
        around((dx, dy) => {
          const cx = x + dx;
          const cy = y + dy;
          for (const [ring, k, c] of [[1, petals, flower], [0.62, petals - 1, tint(flower, "#ffffff", 0.06)], [0.32, 5, deep]] as const) {
            ctx.fillStyle = c;
            for (let j = 0; j < k; j++) {
              const a = turn + (j / k) * Math.PI * 2 + ring;
              ctx.beginPath();
              ctx.ellipse(cx + Math.cos(a) * r * ring * 0.58, cy + Math.sin(a) * r * ring * 0.58, r * ring * 0.42, r * ring * 0.24, a, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        });
      }
      for (let k = 0; k < 900; k++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const s = (0.4 + rnd() * 1.1) * sc;
        ctx.fillStyle = rgbaOf(rnd() < 0.62 ? base : deep, 0.55 + rnd() * 0.35);
        around((dx, dy) => ctx.fillRect(x + dx, y + dy, s, s * (0.6 + rnd() * 0.8)));
      }
      break;
    }
    case "crinkle": {
      // A crinkle-pleated shade (types.ts ClothPrintPattern; wave 1 2026-12-28 — Sami 003 בייבי מסה, whose
      // light part is a fine crinkled silk): fine pleats standing up the shade, each a lit crest or a
      // shadowed trough a millimetre or two wide, and every 8–20 mm a deeper fold — a dark line with a lit
      // edge beside it. The lines run along v, up the shade.
      const rnd = seeded(p.kind);
      // Under them, streaks a few millimetres wide where the pleats crowd or part, lighter and darker —
      // what still reads as pleating from across a room, where the fine lines average away.
      for (let x = 0; x < w; ) {
        const bw = 3 + rnd() * 7;
        const t = 0.04 + rnd() * 0.1;
        ctx.fillStyle = rnd() < 0.45 ? tint(base, "#ffffff", t) : tint(base, "#000000", t);
        ctx.fillRect(x, 0, Math.min(bw, w - x), h);
        x += bw;
      }
      for (let x = 0; x < w; ) {
        const step = 0.7 + rnd() * 1.1;
        const t = 0.05 + rnd() * 0.16;
        ctx.fillStyle = rgbaOf(rnd() < 0.5 ? "#ffffff" : "#000000", t * 0.8);
        ctx.fillRect(x, 0, step * (0.35 + rnd() * 0.45), h);
        x += step;
      }
      for (let f = rnd() * 8; f < w - 1.5; f += 8 + rnd() * 12) {
        const fw = 0.8 + rnd() * 0.7;
        ctx.fillStyle = tint(base, "#000000", 0.28 + rnd() * 0.14);
        ctx.fillRect(f, 0, fw, h);
        ctx.fillStyle = tint(base, "#ffffff", 0.3);
        ctx.fillRect(f + fw + 0.2, 0, 0.6, h);
      }
      break;
    }
    case "velvet": {
      // A crushed velvet (types.ts ClothPrintPattern; wave 2 2026-12-28 — Sami 068 CABARET אדום, Ravid: "the
      // texture" — a velvet): where the pile lies one way it catches the light and where it lies the other
      // it swallows it, so the cloth is soft lighter and deeper blotches 2–7 cm across — what still reads
      // as velvet from across a room — and over it all the pile's fine speckle. (Phase 2 shots: thin pressed
      // streaks read as scratches across the panels, and pale blotches washed the red pink — gone, the
      // light blotches kept faint and the deep ones carrying the cloth.) Every mark is drawn a repeat either side too, so it runs on across seams.
      const rnd = seeded(p.kind);
      const around = (draw: (dx: number, dy: number) => void) => {
        for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) draw(dx, dy);
      };
      const blot = (x: number, y: number, rx: number, ry: number, turn: number, c: string, a: number) =>
        around((dx, dy) => {
          ctx.save();
          ctx.translate(x + dx, y + dy);
          ctx.rotate(turn);
          ctx.scale(1, ry / rx);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
          g.addColorStop(0, rgbaOf(c, a));
          g.addColorStop(0.55, rgbaOf(c, a * 0.6));
          g.addColorStop(1, rgbaOf(c, 0));
          ctx.fillStyle = g;
          ctx.fillRect(-rx, -rx, 2 * rx, 2 * rx);
          ctx.restore();
        });
      for (let i = 0; i < 30; i++) {
        const r0 = 22 + rnd() * 48;
        const deep = rnd() < 0.5;
        blot(rnd() * w, rnd() * h, r0, r0 * (0.6 + rnd() * 0.4), rnd() * Math.PI, deep ? tint(base, "#000000", 0.22 + rnd() * 0.16) : tint(base, "#ffffff", 0.05 + rnd() * 0.07), deep ? 0.7 : 0.55);
      }
      for (let k = 0; k < 5200; k++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const sz = 0.4 + rnd() * 0.7;
        ctx.fillStyle = rgbaOf(rnd() < 0.5 ? tint(base, "#000000", 0.3) : tint(base, "#ffffff", 0.22), 0.35 + rnd() * 0.3);
        ctx.fillRect(x, y, sz, sz);
      }
      break;
    }
    case "cord": {
      // Each cord round — dark where it meets the next, lit down its middle — and its twist: short strokes
      // across it on a slant, a dark one in every lay.
      const d = p.mm;
      const rnd = seeded(p.kind);
      for (let i = 0; i < 6; i++) {
        const x = i * d;
        const own = tint(p.deep ? tint(base, "#5a3410", 0.2) : base, rnd() < 0.5 ? "#000000" : "#ffffff", rnd() * 0.09);
        const g = ctx.createLinearGradient(x, 0, x + d, 0);
        for (const [at, c] of [[0, tint(own, "#4a2408", 0.66)], [0.14, tint(own, "#7a3c10", 0.24)], [0.45, tint(own, "#ffffff", 0.18)], [0.8, tint(own, "#7a3c10", 0.12)], [1, tint(own, "#4a2408", 0.66)]] as const) g.addColorStop(at, c);
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, d, h);
        const lay = h / 8;
        ctx.lineWidth = d * 0.13;
        for (let k = -1; k < 9; k++) {
          const y = (k + (i % 2) * 0.4) * lay;
          ctx.strokeStyle = rgbaOf(tint(own, "#4a2408", 0.6), 0.5);
          ctx.beginPath();
          ctx.moveTo(x + d * 0.08, y + lay * 0.95);
          ctx.quadraticCurveTo(x + d * 0.5, y + lay * 0.55, x + d * 0.92, y);
          ctx.stroke();
        }
      }
      break;
    }
    case "basket": {
      if (p.fine) {
        // Split rattan, flat strips two over and two under: every strip its own tone, a bright back and dark
        // ends where it dives under the next, a pit at each corner, and here and there a dark fleck.
        const rnd = seeded("fine-basket");
        const s = w / 16;
        const tones = Array.from({ length: 32 }, () => tint(base, rnd() < 0.5 ? "#3a1804" : "#fff2d8", rnd() * 0.16));
        ctx.fillStyle = tint(base, "#2a1204", 0.62);
        ctx.fillRect(0, 0, w, h);
        const strip = (x: number, y: number, along: boolean, tone: string) => {
          const [l, t] = [2 * s, s * 0.95];
          const g = along ? ctx.createLinearGradient(x, 0, x + l, 0) : ctx.createLinearGradient(0, y, 0, y + l);
          const own = tint(tone, rnd() < 0.5 ? "#3a1804" : "#ffffff", rnd() * 0.07);
          for (const [at, c] of [[0, tint(own, "#3a1804", 0.3)], [0.2, own], [0.5, tint(own, "#ffffff", 0.12)], [0.8, own], [1, tint(own, "#3a1804", 0.3)]] as const) g.addColorStop(at, c);
          ctx.fillStyle = g;
          const e = s * 0.05;
          if (along) ctx.fillRect(x + e, y + (s - t) / 2, l - 2 * e, t);
          else ctx.fillRect(x + (s - t) / 2, y + e, t, l - 2 * e);
        };
        for (let j = 0; j < 16; j++)
          for (let k = 0; k < 4; k++) {
            const x = ((k * 4 + j) % 16) * s;
            for (const dx of [0, -w]) strip(x + dx, j * s, true, tones[j]);
          }
        for (let i = 0; i < 16; i++)
          for (let k = 0; k < 4; k++) {
            const y = ((k * 4 + i + 1) % 16) * s;
            for (const dy of [0, -h]) strip(i * s, y + dy, false, tones[16 + i]);
          }
        ctx.fillStyle = tint(base, "#1c0a02", 0.8);
        for (let k = 0; k < 46; k++) ctx.fillRect(rnd() * w, rnd() * h, 0.4 + rnd() * 1.6, 0.3 + rnd() * 0.5);
        break;
      }
      // Over and under: each half-cell a band of strands running one way, then the other.
      const dark = weaveSecond(p, base);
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
  // A material does not know which part it lies on, and needs not: every part's v runs along it
  // (scene-geometry.ts), so the direction words read the same everywhere (patternAngle).
  t.rotation = (patternAngle(p) * Math.PI) / 180;
  t.anisotropy = 4;
  return t;
}

/** A fringe's canvases, px across × along (fringeTextures): 5 px a millimetre across the strands. */
const FRINGE_CANVAS = { w: 512, h: 1024 } as const;

/**
 * A FRINGE (lib/scene/types.ts FringePattern; wave 1 2026-12-28 — Sami 377/376 CALMA and 053, Ravid:
 * "make real fringe — many fine hanging strands"): its colour map and its ALPHA map, one repeat
 * FRINGE_REPEAT_MM across and the ribbon's own length along, its hem at the bottom (v 0). Strands
 * FRINGE_STRAND_MM apart, each nearly that wide (wave 1d: a full curtain), so only hairline gaps open
 * between them — and only now and then do the strands part, a narrow sliver of nothing; a bulb behind
 * it (FringePattern.glowAtMm) shows as a warm glow through it, not as a clear view; each strand its own
 * tone — lighter or darker than the cloth — over clumps that swing lighter and darker every few
 * centimetres (the streaks a real fringe shows from across a room), a lit crest down one side;
 * and each ENDS at its own length: the hem wanders in clumps over about a tenth of the length (2–6 cm),
 * a few strands shorter still, every tip narrowed — enough to read ragged from across a room. The
 * colour lies on a barely darker cut of the cloth, so a sheer fringe's colour does not darken where
 * its strands average out; the alpha map — white strands on black — is its coverage (MaterialCache.get:
 * sheer, cut out with no threshold), so the colour never averages with a clear texel's black. Seeded by the length, so two colours of one fringe hang alike. Clamped
 * along v: the hem is never wrapped onto the top.
 */
function fringeTextures(p: Extract<PatternIn, { kind: "fringe" }>, base: string, anisotropy: number): { map: CanvasTexture; alpha: CanvasTexture } | null {
  if (typeof document === "undefined") return null;
  const { wMm: w, hMm: h } = patternRepeat(p);
  if (!(w > 0 && h > 0)) return null;
  const canvasOf = () => {
    const canvas = document.createElement("canvas");
    canvas.width = FRINGE_CANVAS.w;
    canvas.height = FRINGE_CANVAS.h;
    const ctx = canvas.getContext("2d");
    ctx?.setTransform(FRINGE_CANVAS.w / w, 0, 0, FRINGE_CANVAS.h / h, 0, 0);
    return { canvas, ctx };
  };
  const c = canvasOf();
  const a = canvasOf();
  if (!c.ctx || !a.ctx) return null;
  const col = c.ctx;
  const alp = a.ctx;
  const rnd = seeded(`fringe:${Math.round(h)}`);
  col.fillStyle = tint(base, "#000000", 0.08);
  col.fillRect(0, 0, w, h);
  alp.fillStyle = "#000000";
  alp.fillRect(0, 0, w, h);
  const TAU = Math.PI * 2;
  // Waves across the repeat, whole cycles each so they close at its seam: −1…1.
  const waves = (ks: number[]) => {
    const ph = ks.map(() => rnd() * TAU);
    return (x: number) => ks.reduce((s, k, i) => s + Math.sin((x / w) * TAU * k + ph[i]), 0) / ks.length;
  };
  if (p.cords) drawCords(col, alp, w, h, base, rnd, waves([3, 7, 11]));
  const clump = waves([1, 3, 5, 8, 13]);
  const hem = waves([1, 2, 4, 7, 11]);
  // Where the strands part: most of them left out over a few millimetres here and there.
  const parting = waves([2, 5, 9, 14]);
  // The hem's wander, by the fringe's length (about a tenth of it, 20–60 mm): in clumps a few
  // centimetres wide, so it still reads ragged from across a room, where the strands themselves mip away.
  const wander = Math.min(60, Math.max(20, h * 0.1));
  const n = p.cords ? 0 : Math.round(w / FRINGE_STRAND_MM);
  const pitch = w / n;
  const TIP_MM = 4;
  for (let i = 0; i < n; i++) {
    const x = i * pitch + (rnd() - 0.5) * pitch * 0.3;
    const sw = pitch * (0.9 + rnd() * 0.1);
    if (parting(x) > 0.8 && rnd() < 0.45) continue;
    const t = clump(x) * 0.22 + (rnd() - 0.5) * 0.24;
    const tone = t >= 0 ? tint(base, "#ffffff", t) : tint(base, "#000000", -t * 0.9);
    const end = 2 + (hem(x) + 1) * 0.5 * wander + rnd() * 16 + (rnd() < 0.12 ? rnd() * wander * 0.8 : 0);
    const body = Math.max(0, h - end - TIP_MM);
    for (const dx of x < sw ? [0, w] : x > w - sw * 2 ? [0, -w] : [0]) {
      const x0 = x + dx;
      col.fillStyle = tone;
      col.fillRect(x0, 0, sw, body);
      col.fillRect(x0 + sw * 0.2, body, sw * 0.6, TIP_MM);
      col.fillStyle = tint(tone, "#ffffff", 0.2);
      col.fillRect(x0 + sw * 0.15, 0, sw * 0.3, body);
      // The ends in their own colour (FringePattern.tip): the last `mm` of the strand, above its tip.
      if (p.tip) {
        const tipTone = t >= 0 ? tint(p.tip.colour, "#ffffff", t * 0.6) : tint(p.tip.colour, "#000000", -t * 0.6);
        const from = Math.max(0, body - p.tip.mm);
        col.fillStyle = tipTone;
        col.fillRect(x0, from, sw, body - from);
        col.fillRect(x0 + sw * 0.2, body, sw * 0.6, TIP_MM);
      }
      alp.fillStyle = "#ffffff";
      alp.fillRect(x0, 0, sw, body);
      alp.fillRect(x0 + sw * 0.2, body, sw * 0.6, TIP_MM);
    }
  }
  const finish = (canvas: HTMLCanvasElement, colour: boolean): CanvasTexture => {
    const t = new CanvasTexture(canvas);
    if (colour) t.colorSpace = SRGBColorSpace;
    t.wrapS = RepeatWrapping;
    t.wrapT = ClampToEdgeWrapping;
    t.repeat.set(MM_PER_M / w, MM_PER_M / h);
    t.anisotropy = anisotropy;
    return t;
  };
  // The bulb behind it: the strands warmer and brighter round its height, fading over a third of the
  // length either way — with a lit shade's falloff toward its silhouette, a glow where the bulb hangs.
  if (p.glowAtMm !== undefined && p.glowAtMm > 0) {
    const g = col.createLinearGradient(0, 0, 0, h);
    const at = Math.min(1, p.glowAtMm / h);
    const spread = 0.34;
    for (const s of [-1, -0.5, 0, 0.5, 1]) {
      const y = at + s * spread;
      if (y < 0 || y > 1) continue;
      g.addColorStop(y, `rgba(255, 240, 214, ${(0.55 * Math.exp(-4 * s * s)).toFixed(3)})`);
    }
    col.fillStyle = g;
    col.fillRect(0, 0, w, h);
  }
  return { map: finish(c.canvas, true), alpha: finish(a.canvas, false) };
}

/** A tablecloth's fringe (FringePattern.cords): twisted cords side by side, hanging nearly straight and
 *  leaning together here and there, each end its own length. A cord is its lit round and the slant of its
 *  lay, a dark line between every two turns. */
function drawCords(col: CanvasRenderingContext2D, alp: CanvasRenderingContext2D, w: number, h: number, base: string, rnd: () => number, lean: (x: number) => number): void {
  const n = Math.round(w / CORD_MM);
  const pitch = w / n;
  const turn = CORD_MM * 0.75;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * pitch + (rnd() - 0.5) * 1.2;
    const r = pitch * (0.42 + rnd() * 0.06);
    const sway = lean(x) * Math.min(11, h * 0.11) + (rnd() - 0.5) * 5;
    const end = h - 1 - rnd() * h * 0.12 - (rnd() < 0.15 ? h * 0.2 * rnd() : 0);
    const tone = (rnd() - 0.5) * 0.16;
    const shade = (t: number) => (t + tone >= 0 ? tint(base, "#ffffff", Math.min(1, t + tone)) : tint(base, "#000000", Math.min(1, -(t + tone))));
    const at = (y: number) => x + sway * (y / h) ** 2;
    const phase = rnd() * turn;
    for (const dx of x < pitch * 3 ? [0, w] : x > w - pitch * 3 ? [0, -w] : [0]) {
      const body = (ctx: CanvasRenderingContext2D, lw: number, style: string, off = 0) => {
        ctx.strokeStyle = style;
        ctx.lineWidth = lw;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x + dx + off, -4);
        for (let y = 0; y <= end - r; y += h / 12) ctx.lineTo(at(y) + dx + off, y);
        ctx.lineTo(at(end - r) + dx + off, end - r);
        ctx.stroke();
      };
      body(alp, r * 2, "#ffffff");
      body(col, r * 2, shade(-0.34));
      body(col, r * 1.3, shade(0.02), -r * 0.15);
      for (let y = -phase; y < end - r * 0.6; y += turn) {
        const cx = at(Math.max(0, y)) + dx;
        col.lineCap = "round";
        col.strokeStyle = shade(-0.55);
        col.lineWidth = 0.9;
        col.beginPath();
        col.moveTo(cx - r, y + turn * 0.55);
        col.lineTo(cx + r, y - turn * 0.35);
        col.stroke();
        col.strokeStyle = shade(0.5);
        col.lineWidth = 1.3;
        col.beginPath();
        col.moveTo(cx - r * 0.55, y + turn * 0.82);
        col.lineTo(cx + r * 0.35, y + turn * 0.42);
        col.stroke();
      }
    }
  }
}

/** A twill's canvas, px across × along: one repeat is a whole span wide (half a metre on a seat) and
 *  TWILL_PERIOD rows deep, so it is drawn wide and short — about 4 px a mm across and 6 along, enough
 *  for a strand's rounding up close (v7). */
const TWILL_CANVAS = { w: 2048, h: 256 } as const;
/** How hard a twill's strands stand up (MeshStandardMaterial.bumpScale over its height map). */
export const TWILL_BUMP = 1.2;

/**
 * A bistro TWILL (lib/scene/types.ts TwillPattern; Ravid's RV1 on Kiss 003): the colour map
 * (`height` false — the strands in their two colours over the dark of the gaps) or its height map
 * (`height` true — grey, read linear, for the bump: the floats highest, the warps lower, the gaps at
 * the bottom). The same layout for both: in each row the light strand's FLOATS — a run of the cells
 * `twillOver` says it rides over, a rounded bar across them, darkened where it dives under at each end
 * — and on every other cell the dark warp standing along v, rounded across, a thin gap above and below
 * so each reads as a stitch. Drawn a period beyond every edge so the repeat closes without a seam; the
 * span's mirror lines fall on cell edges (twillSpan). Mipmapped, at the GPU's anisotropy, so the fine
 * rows grey out evenly far off instead of crawling.
 */
function twillTexture(p: Extract<PatternIn, { kind: "twill" }>, base: string, height: boolean, anisotropy: number): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const { wMm: w, hMm: h } = patternRepeat(p);
  const u = p.unitMm;
  const R = p.rowMm;
  if (!(w > 0 && h > 0 && u > 0 && R > 0)) return null;
  const canvas = document.createElement("canvas");
  canvas.width = TWILL_CANVAS.w;
  canvas.height = TWILL_CANVAS.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(TWILL_CANVAS.w / w, 0, 0, TWILL_CANVAS.h / h, 0, 0);
  const [warpHex, weftHex] = p.colours.map((c) => patternColour(c, base));
  const grey = (v: number) => {
    const c = Math.round(Math.max(0, Math.min(1, v)) * 255);
    return `rgb(${c},${c},${c})`;
  };
  // Each strand's colours edge → crown: in colour, its own darkened toward the edges and lifted at the
  // crown (the satin sheen of a rounded plastic strand); in height, low edges and a high crown.
  const warpTone = height ? { edge: grey(0.12), mid: grey(0.5), crown: grey(0.6) } : { edge: tint(warpHex, "#000000", 0.6), mid: warpHex, crown: tint(warpHex, "#ffffff", 0.2) };
  const weftTone = height ? { edge: grey(0.35), mid: grey(0.9), crown: grey(1) } : { edge: tint(weftHex, "#000000", 0.3), mid: weftHex, crown: tint(weftHex, "#ffffff", 0.6) };
  ctx.fillStyle = height ? grey(0) : tint(warpHex, "#000000", 0.7);
  ctx.fillRect(0, 0, w, h);
  const cells = Math.round(w / u);
  const rows = TWILL_PERIOD;
  const bar = (x0: number, y0: number, x1: number, y1: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x0, y0, x1 - x0, y1 - y0, r);
    ctx.fill();
  };
  for (let row = -1; row <= rows; row++) {
    const y0 = row * R;
    // The warps first: the floats lie over them.
    for (let cell = -TWILL_PERIOD; cell < cells + TWILL_PERIOD; cell++) {
      if (twillOver(cell, row, cells)) continue;
      const x0 = cell * u + u * 0.08;
      const x1 = (cell + 1) * u - u * 0.08;
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, warpTone.edge);
      g.addColorStop(0.38, warpTone.crown);
      g.addColorStop(0.62, warpTone.mid);
      g.addColorStop(1, warpTone.edge);
      ctx.fillStyle = g;
      bar(x0, y0 + R * 0.04, x1, y0 + R * 0.96, Math.min((x1 - x0) / 2, R * 0.3));
    }
    // The floats: each run of over-cells one bar.
    for (let cell = -TWILL_PERIOD; cell < cells + TWILL_PERIOD; ) {
      if (!twillOver(cell, row, cells)) {
        cell++;
        continue;
      }
      let end = cell;
      while (end + 1 < cells + TWILL_PERIOD && twillOver(end + 1, row, cells)) end++;
      // A float swells over the warps it rides and a little past them, nearly the row's full depth.
      const x0 = cell * u - u * 0.12;
      const x1 = (end + 1) * u + u * 0.12;
      const t0 = y0 + R * 0.05;
      const t1 = y0 + R * 0.95;
      const g = ctx.createLinearGradient(0, t0, 0, t1);
      g.addColorStop(0, weftTone.edge);
      g.addColorStop(0.3, weftTone.crown);
      g.addColorStop(0.55, weftTone.mid);
      g.addColorStop(1, weftTone.edge);
      ctx.fillStyle = g;
      bar(x0, t0, x1, t1, R * 0.42);
      // Where it dives under a warp at each end, it falls into shadow (and, in height, low) — inside
      // the bar only.
      ctx.save();
      ctx.clip();
      const dive = Math.min(u * 0.55, (x1 - x0) / 3);
      const shade = height ? "rgba(0,0,0,0.5)" : "rgba(0,0,0,0.3)";
      for (const [a, b] of [[x0, x0 + dive], [x1, x1 - dive]]) {
        const s = ctx.createLinearGradient(a, 0, b, 0);
        s.addColorStop(0, shade);
        s.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = s;
        ctx.fillRect(Math.min(a, b), t0, Math.abs(b - a), t1 - t0);
      }
      ctx.restore();
      cell = end + 1;
    }
  }
  const t = new CanvasTexture(canvas);
  if (!height) t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(MM_PER_M / w, MM_PER_M / h);
  t.anisotropy = anisotropy;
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

/** The picture a flower area's heads wear (lib/scene/area-heads.ts, MaterialKind "florets"), in tints of one
 *  colour: a 2×2 atlas of two single florets of four round sepals on a clear ground, a patch of many over
 *  the shade between them, and a rose from above, its petals overlapping round a tight heart. Drawn once
 *  per colour; cut out by the material's alphaTest. */
function floretAtlas(base: string): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = LEAF_ATLAS;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const cell = LEAF_ATLAS / 2;
  const rnd = seeded(`florets:${base}`);
  // The shade between them is their own colour in the dark, a little green from the leaves behind.
  const shade = tint(tint(base, "#000000", 0.42), "#8a7a55", 0.22);
  const pale = tint(base, "#ffffff", 0.22);
  const dab = (x: number, y: number, rx: number, ry: number, a: number, fill: string | CanvasGradient) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    ctx.fill();
  };
  /** One floret `R` from its eye to its tips. */
  const floret = (x: number, y: number, R: number, a: number, body: string) => {
    for (const p of [0, 2, 1, 3]) {
      const b = a + (p * Math.PI) / 2 + (rnd() - 0.5) * 0.16;
      const [px, py] = [x + Math.cos(b) * R * 0.52, y + Math.sin(b) * R * 0.52];
      // The next one's shade on it, then the sepal: deeper toward the eye, light at its rim.
      dab(px, py, R * 0.5, R * 0.5, b, tint(body, shade, 0.6));
      const g = ctx.createRadialGradient(x, y, R * 0.05, x, y, R);
      g.addColorStop(0, tint(body, shade, 0.6));
      g.addColorStop(0.4, tint(body, shade, 0.14));
      g.addColorStop(1, tint(body, pale, 0.7));
      dab(px, py, R * 0.465, R * 0.455, b, g);
    }
    dab(x, y, R * 0.09, R * 0.09, 0, tint(base, "#e9e2b0", 0.55));
  };
  for (const c of [0, 1]) floret(cell * (c + 0.5), cell / 2, cell * 0.485, c * 0.6 + 0.3, c ? tint(base, pale, 0.35) : base);
  // The patch.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, cell, cell, cell);
  ctx.clip();
  ctx.fillStyle = tint(base, shade, 0.85);
  ctx.fillRect(0, cell, cell, cell);
  const N = 8;
  for (let i = 0; i < N * N * 2; i++) {
    const over = i >= N * N;
    const [gx, gy] = [i % N, Math.floor(i / N) % N];
    const at = (g: number) => ((g + (over ? 0.5 : 0) + 0.25 + rnd() * 0.5) / N) * cell;
    floret(at(gx), cell + at(gy), (cell / N) * 0.56, rnd() * Math.PI, over ? tint(base, shade, rnd() * 0.3) : tint(base, shade, 0.5 + rnd() * 0.3));
  }
  ctx.restore();
  // The rose.
  ctx.save();
  ctx.beginPath();
  ctx.rect(cell, cell, cell, cell);
  ctx.clip();
  ctx.translate(cell * 1.5, cell * 1.5);
  ctx.fillStyle = tint(base, shade, 0.4);
  ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
  const R = cell * 0.47;
  ([[1.06, 6], [0.84, 5], [0.64, 5], [0.46, 4], [0.31, 3], [0.18, 3]] as const).forEach(([out, n], k) => {
    const turn = k * 0.9 + rnd() * 0.5;
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2;
      const d = out * R;
      // A petal is a broad scale: its outer edge an arc, its foot under the ring inside it.
      const [w, x, y] = [d * (0.5 + 1 / n) * 0.72, Math.cos(a) * d * 0.5, Math.sin(a) * d * 0.5];
      dab(x + Math.cos(a) * d * 0.03, y + Math.sin(a) * d * 0.03, d * 0.515, w * 1.04, a, tint(base, shade, 0.66));
      const g = ctx.createRadialGradient(0, 0, d * 0.42, 0, 0, d);
      g.addColorStop(0, tint(base, shade, 0.7));
      g.addColorStop(0.45, tint(base, shade, 0.28));
      g.addColorStop(0.84, tint(base, shade, 0.04));
      g.addColorStop(1, pale);
      dab(x, y, d * 0.49, w, a, g);
    }
  });
  dab(0, 0, R * 0.05, R * 0.03, 0.6, shade);
  ctx.restore();
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = ClampToEdgeWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

/** Petals hung overhead give back their colour (`MaterialRef.hung`), in the shade their vertices carry. */
const throughPetals: MeshStandardMaterial["onBeforeCompile"] = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;");
};

/** A flower's head (`MaterialRef.head`) lit as one round thing: each fragment's normal leans from its own petal's
 *  toward out of the head's middle, whichever face of the petal is seen. By the petal alone a rose was a dark cup in a bright
 *  rim, and a hydrangea torn paper. */
const HEAD_ROUND = 0.42;
const roundHead: MeshStandardMaterial["onBeforeCompile"] = (shader) => {
  shader.vertexShader = `varying vec3 vHead;\nvarying float vHeadUp;\nvarying vec2 vHeadOwn;\n${shader.vertexShader.replace(
    "#include <begin_vertex>",
    "#include <begin_vertex>\n  vec3 headOut = position + vec3( 0.0, 0.0001, 0.0 );\n  #ifdef USE_INSTANCING\n    headOut = mat3( instanceMatrix ) * headOut;\n    vHeadOwn = fract( sin( vec2( dot( instanceMatrix[3].xyz, vec3( 12.99, 78.23, 37.72 ) ), dot( instanceMatrix[3].xyz, vec3( 39.35, 11.14, 83.16 ) ) ) ) * 4375.85 );\n  #else\n    vHeadOwn = vec2( 0.5 );\n  #endif\n  vHead = normalMatrix * headOut;\n  vHeadUp = normalize( position + vec3( 0.0, 0.0001, 0.0 ) ).y;",
  )}`;
  // Its underside lies among the others, in their shade; and no two of a kind are one tone: some open paler, some deeper.
  const shaded = shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb *= mix( 0.5, 1.0, smoothstep( -0.7, 0.22, vHeadUp ) );\n  diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * mix( vec3( 1.0, 0.8, 0.84 ), vec3( 1.06, 1.1, 1.08 ), vHeadOwn.x ), 0.9 ) * mix( 0.9, 1.05, vHeadOwn.y );");
  // Light goes through a petal and comes back from the next: a flower is never as grey as paint in the same shade.
  const through = shaded.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= 1.5;\n  reflectedLight.directDiffuse *= 1.15;");
  shader.fragmentShader = `varying vec3 vHead;\nvarying float vHeadUp;\nvarying vec2 vHeadOwn;\n${through.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n  normal = normalize( mix( normal, normalize( vHead ), ${HEAD_ROUND.toFixed(2)} ) );`)}`;
};

/** Leaves and the mass under packed flowers (MaterialRef.under): a grey sheen there reads as a hole with a ball in it. */
function underFlowers(mat: MeshStandardMaterial): void {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      "#include <lights_fragment_end>\n  reflectedLight.directSpecular *= 0.0;\n  reflectedLight.indirectSpecular *= 0.0;\n  reflectedLight.directDiffuse *= 0.5;\n  reflectedLight.indirectDiffuse *= 0.5;",
    );
  };
  mat.customProgramCacheKey = () => `under|${key}`;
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

/** A contact shadow's falloff (lib/scene/contact.ts), stretched once over its plane (the plane's UVs
 *  are its own 0–1 — scene-geometry.ts bodyGeometry): black, its ALPHA full in the middle and falling
 *  to nothing at the edge along a superellipse (p = CONTACT_SHAPE_P), round enough under a round
 *  table, square enough to reach a long table's corners. */
export const CONTACT_SHAPE_P = 2.6;
const CONTACT_CORE = 0.3;
const CONTACT_TEX = 128;

/** The falloff at a point `u, v` ∈ −1…1 of the plane: 1 in the core, 0 at and past the edge. */
export function contactAlpha(u: number, v: number): number {
  const r = Math.pow(Math.pow(Math.abs(u), CONTACT_SHAPE_P) + Math.pow(Math.abs(v), CONTACT_SHAPE_P), 1 / CONTACT_SHAPE_P);
  if (r >= 1) return 0;
  const t = Math.max(0, (r - CONTACT_CORE) / (1 - CONTACT_CORE));
  const s = t * t * (3 - 2 * t);
  return Math.pow(1 - s, 1.6);
}

function contactTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = CONTACT_TEX;
  canvas.height = CONTACT_TEX;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(CONTACT_TEX, CONTACT_TEX);
  for (let y = 0; y < CONTACT_TEX; y++) {
    for (let x = 0; x < CONTACT_TEX; x++) {
      const a = contactAlpha(((x + 0.5) / CONTACT_TEX) * 2 - 1, ((y + 0.5) / CONTACT_TEX) * 2 - 1);
      img.data[(y * CONTACT_TEX + x) * 4 + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = ClampToEdgeWrapping;
  t.wrapT = ClampToEdgeWrapping;
  return t;
}

// --- the materials --------------------------------------------------------------------------------

/** How rough each floor and furniture material is: the plan's materials, given a finish. A hall's
 *  tiles are polished (they mirror the chandeliers), marble is honed, timber oiled, a lawn not at all. */
const FINISH: Partial<Record<NonNullable<MaterialRef["texture"]>, { roughness: number; metalness?: number; env?: number; polished?: true }>> = {
  // Polished, but reflecting the studio environment only faintly: its bright ceiling panel mirrored
  // in the tile as a white pool at grazing angles (headless, 2026-10-23); the room's own lights and
  // the sheen of the grid are what a polished hall floor shows. Faint was not enough: seen low along a dark
  // floor the panel is still ten times white. So what a `polished` surface mirrors is held under
  // SHEEN_CEILING (`calmSheen`, 2026-12-30).
  tile: { roughness: 0.27, env: 0.3, polished: true },
  marble: { roughness: 0.22, env: 0.6, polished: true },
  wood: { roughness: 0.55 },
  timber: { roughness: 0.6 },
  deck: { roughness: 0.7 },
  paving: { roughness: 0.85 },
  grass: { roughness: 1 },
  gravel: { roughness: 1 },
  sand: { roughness: 1 },
  soil: { roughness: 1 },
};

/** The most light a polished floor gives back from the environment, however bright what it mirrors. */
const SHEEN_CEILING = 0.4;
/** The mirrored light bent under SHEEN_CEILING: dim things as they were, a lamp panel a soft gleam. */
export const SHEEN_ANCHOR = "#include <lights_fragment_maps>";
const calmSheen: MeshStandardMaterial["onBeforeCompile"] = (shader) => {
  if (!shader.fragmentShader.includes(SHEEN_ANCHOR)) {
    if (process.env.NODE_ENV !== "production") console.warn(`scene-materials: the physical shader has no "${SHEEN_ANCHOR}" - a polished floor mirrors the lamps as a white pool`);
    return;
  }
  shader.fragmentShader = shader.fragmentShader.replace(SHEEN_ANCHOR, `${SHEEN_ANCHOR}\n#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )\n  radiance = radiance / ( 1.0 + radiance / ${SHEEN_CEILING.toFixed(2)} );\n#endif`);
};

/** The warmth of a bulb on the cloth it shines through: the glow is the cloth's colour times this —
 *  never mixed toward it, which turned a black shade brown. */
const LIT_WARMTH = new Color("#ffebde");

type LitLevel = { glow: number; albedo: number };
/** A lit shade at a mood's level: its glow, and its colour at the mood's albedo of its own. */
function litLevel(mat: MeshStandardMaterial, level: LitLevel): void {
  mat.emissiveIntensity = level.glow;
  (mat.userData.hotAt as Vector3 | undefined)?.setZ(level.glow);
  const base = mat.userData.base as Color | undefined;
  if (base) mat.color.copy(base).multiplyScalar(level.albedo);
}

/** A shade lit from within glows most where it faces the eye and least at its silhouette, as a lit
 *  cloth does — the falloff that keeps a drum round and a pleat a pleat (round 2a: a flat glow read
 *  as a white cut-out). One program for every `lit` material (customProgramCacheKey). */
export const LIT_FALLOFF_ANCHOR = "#include <emissivemap_fragment>";
/** `fragmentShader` with the falloff written after LIT_FALLOFF_ANCHOR; null when three no longer has
 *  the anchor (an upgrade moved it) — every lit shade would quietly go back to a flat cut-out. */
export function withLitFalloff(fragmentShader: string): string | null {
  if (!fragmentShader.includes(LIT_FALLOFF_ANCHOR)) return null;
  return fragmentShader.replace(
    LIT_FALLOFF_ANCHOR,
    `${LIT_FALLOFF_ANCHOR}\n  totalEmissiveRadiance *= mix(vec3(0.46, 0.33, 0.21), vec3(1.0), max(pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 1.5), smoothstep(0.85, 0.99, -dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)))));`,
  );
}
/** The up-lights' warm white. */
const WASH_COLOUR = "#ffe2c4";
/** The up-lights on a cloth (lib/scene/wash.ts): each lamp's pool narrow at the floor and wider and dimmer
 *  as it climbs, over the cloth's own colour, its folds kept by how they face the eye. One program for every
 *  washed cloth; where the lamps stand is its uniforms. Null when three has moved an anchor. */
export const WASH_VERTEX_ANCHOR = "#include <project_vertex>";
export function withWash(shader: { vertexShader: string; fragmentShader: string }): { vertexShader: string; fragmentShader: string } | null {
  if (!shader.vertexShader.includes(WASH_VERTEX_ANCHOR) || !shader.fragmentShader.includes(LIT_FALLOFF_ANCHOR)) return null;
  return {
    vertexShader: `varying vec3 vWashAt;\n${shader.vertexShader.replace(
      WASH_VERTEX_ANCHOR,
      `${WASH_VERTEX_ANCHOR}
  vec4 washAt = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    washAt = instanceMatrix * washAt;
  #endif
  vWashAt = (modelMatrix * washAt).xyz;`,
    )}`,
    fragmentShader: `varying vec3 vWashAt;\nuniform vec4 uWashLine;\nuniform float uWashEven;\nuniform float uWashPower;\n${shader.fragmentShader.replace(
      LIT_FALLOFF_ANCHOR,
      `${LIT_FALLOFF_ANCHOR}
  float washH = max(vWashAt.y, 0.0);
  float washD = mod(dot(vWashAt.xz, uWashLine.xy) - uWashLine.z + 0.5 * uWashLine.w, uWashLine.w) - 0.5 * uWashLine.w;
  float washR = 0.4 + 0.22 * washH;
  float washPool = 0.12 + exp(-washD * washD / (washR * washR)) / (1.0 + washH * washH / 12.0);
  float washFold = mix(0.3, 1.0, abs(dot(normalize(normal), normalize(vViewPosition))));
  // A pale cloth takes a smaller share: at a dark one's it would burn to white.
  float washGain = 5.0 / (1.0 + 5.0 * dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
  totalEmissiveRadiance *= (diffuseColor.rgb * washGain + 0.045) * washFold * washFold * (uWashEven > 0.0 ? uWashEven : washPool * uWashPower);`,
    )}`,
  };
}
function washOn(mat: MeshStandardMaterial, wash: ClothWash): void {
  const line = wash.kind === "line" ? new Vector4(wash.x, wash.y, wash.atMm / MM_PER_M, wash.everyMm / MM_PER_M) : new Vector4(1, 0, 0, 1);
  const even = wash.kind === "even" ? wash.share : 0;
  mat.emissive.set(WASH_COLOUR);
  const shaded = mat.onBeforeCompile === facedShade || mat.onBeforeCompile === facedGlow;
  mat.onBeforeCompile = (shader) => {
    if (shaded) facedShade(shader);
    const patched = withWash(shader);
    if (!patched) {
      if (process.env.NODE_ENV !== "production") console.warn("scene-materials: three moved an anchor of the up-lights - the curtains draw without them");
      // Unpatched, the emissive would light the whole cloth flat white.
      shader.uniforms.emissive = { value: new Color(0) };
      return;
    }
    Object.assign(shader, patched);
    shader.uniforms.uWashLine = { value: line };
    shader.uniforms.uWashEven = { value: even };
    shader.uniforms.uWashPower = { value: wash.kind === "line" ? (wash.power ?? 1) : 1 };
  };
  mat.customProgramCacheKey = () => (shaded ? "wash-shaded" : "wash");
}

function litFalloff(shader: { fragmentShader: string }): void {
  const patched = withLitFalloff(shader.fragmentShader);
  if (patched === null) {
    if (process.env.NODE_ENV !== "production") console.warn(`scene-materials: the physical shader has no "${LIT_FALLOFF_ANCHOR}" - lit shades draw without their falloff`);
    return;
  }
  shader.fragmentShader = patched;
}

/** Down has no face: light goes through a feather whichever way it lies, so it only dims a little as it turns. */
function downFalloff(mat: MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(LIT_FALLOFF_ANCHOR, `${LIT_FALLOFF_ANCHOR}\n  totalEmissiveRadiance *= 0.64 + 0.42 * abs( dot( normal, normalize( vViewPosition ) ) );`);
  };
  mat.customProgramCacheKey = () => "lit-down";
}

/** A lamp that is on fills its glass with light: brightest where one looks through the middle of it, clear at its rim. */
function bulbHeart(mat: MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      LIT_FALLOFF_ANCHOR,
      `${LIT_FALLOFF_ANCHOR}\n  float heart = pow( clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 3.0 );\n  totalEmissiveRadiance += vec3( 1.25, 0.66, 0.24 ) * heart;\n  diffuseColor.a = mix( diffuseColor.a, 0.72, heart );`,
    );
  };
  mat.customProgramCacheKey = () => "bulb-heart";
}

/** A hanging cloth is one sheet seen from both faces, and the hollow of one is the crest of the other: its
 *  points carry both shades (./scene-geometry.ts clothGeometry), red for its front, green for its back. */
const facedShade = (shader: { fragmentShader: string }): void => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", "diffuseColor.rgb *= gl_FrontFacing ? vColor.r : vColor.g;");
};
/** …and one overhead lets some light through (`MaterialRef.hung`), less of it in its hollows. */
const facedGlow = (shader: { fragmentShader: string }): void => {
  facedShade(shader);
  shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= gl_FrontFacing ? vColor.r : vColor.g;");
};

function emberEdge(shader: { fragmentShader: string }): void {
  shader.fragmentShader = shader.fragmentShader.replace(
    LIT_FALLOFF_ANCHOR,
    `${LIT_FALLOFF_ANCHOR}\n  totalEmissiveRadiance *= mix( vec3( 0.52, 0.27, 0.1 ), vec3( 1.0 ), pow( clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 1.3 ) );`,
  );
}

/** A lit shade with its bulb showing through (MaterialRef.hot): the falloff, and the cloth warmed round the
 *  bulb's height — a uniform, so every such shade is one program and one draw. */
const HOT_GAIN = 3.6;
/** A lamp through cloth is peach at its edge, not lemon: a little green out of it, a little blue in. */
const HOT_TINT = new Color(1, 0.9, 1.06);
function litHot(mat: MeshStandardMaterial, hot: NonNullable<MaterialRef["hot"]>, cloth: Color): void {
  const at = { value: new Vector3(hot.zMm / MM_PER_M, Math.max(1, hot.mm) / MM_PER_M, 0.4) };
  mat.userData.hotAt = at.value;
  const colour = { value: new Color(hot.colour).multiply(HOT_TINT).multiplyScalar(HOT_GAIN) };
  // The cloth's own weave shows in its glow: the map over the cloth's plain colour.
  const plain = { value: cloth.clone() };
  mat.onBeforeCompile = (shader) => {
    litFalloff(shader);
    shader.uniforms.litHotAt = at;
    shader.uniforms.litHotColour = colour;
    shader.uniforms.litPlain = plain;
    shader.vertexShader = `varying float vLitUp;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vLitUp = position.y;")}`;
    shader.fragmentShader = `varying float vLitUp;\nuniform vec3 litHotAt;\nuniform vec3 litHotColour;\nuniform vec3 litPlain;\n${shader.fragmentShader.replace(
      LIT_FALLOFF_ANCHOR,
      `${LIT_FALLOFF_ANCHOR}\n  float litUp = ( vLitUp - litHotAt.x ) / litHotAt.y;\n  vec3 litWeave = vec3( 1.0 );
  #ifdef USE_EMISSIVEMAP
    litWeave = min( emissiveColor.rgb / max( litPlain, vec3( 0.02 ) ), vec3( 1.5 ) );
  #endif
  totalEmissiveRadiance = mix( totalEmissiveRadiance, litHotColour * litWeave * litHotAt.z, exp( - litUp * litUp ) * pow( clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 4.0 ) );`,
    )}`;
  };
  mat.customProgramCacheKey = () => "lit-hot";
}

// Glass and crystal — physical glass, the sheet, a glass's draw order and the glass KINDS — are
// ./glass-materials.ts's (Track G round G0): this cache asks it first and builds no glass itself.

function baseMaterial(ref: MaterialRef, physical = false): MeshStandardMaterial {
  const colour = new Color(ref.colour);
  const glass = glassMaterialOf(ref, colour, physical);
  if (glass) return glass;
  // Fabric is physical: a sheen at grazing angles is what makes a cloth read as cloth and not as
  // painted plastic — the one place the extra shader cost is worth it on every device.
  const mat: MeshStandardMaterial =
    ref.kind === "fabric" && !ref.shaded
      ? // A sheen in the cloth's own colour, half strength: a full white sheen takes its energy out of
        // the base colour, and a white napkin read grey (seen headless, 2026-10-23).
        new MeshPhysicalMaterial({ color: colour, roughness: 0.82, metalness: 0, sheen: 0.5, sheenRoughness: 0.7, sheenColor: colour.clone() })
      : new MeshStandardMaterial({ color: colour, roughness: 0.75, metalness: 0 });
  if (ref.twoSided) mat.side = DoubleSide;
  // A hanging cloth's folds are dark in their hollows: its geometry says where.
  // It is the plain material, not the physical one: a hall's walls are hung with it, so it is most of the
  // picture, and a sheen glints white along the edge of every one of its folds.
  if (ref.shaded) {
    mat.vertexColors = true;
    mat.side = DoubleSide;
    mat.onBeforeCompile = ref.hung ? facedGlow : facedShade;
    mat.customProgramCacheKey = () => (ref.hung ? "faced-glow" : "faced-shade");
    if (ref.hung) mat.emissive = colour.clone();
    mat.roughness = 0.95;
  }
  // A surface finished inside and out (MaterialRef.side): the inner shell from its back faces only —
  // three turns their normals in — and the outside over it from its front only.
  if (ref.side === "back") mat.side = BackSide;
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
      // A film of metal on blown glass: the lamp inside glows out through it.
      if ((ref.opacity ?? 1) < 0.7) mat.depthWrite = false;
      // Relief turns half its faces to the dark between the lamps: struck metal is duller and takes more of them.
      if (ref.pattern?.kind === "chased") Object.assign(mat, { roughness: 0.3, metalness: 0.8, envMapIntensity: 2.3, userData: { lamps: 1.15 } });
      break;
    case "glass":
    case "crystal":
      // The translucent sheet (./glass-materials.ts sheetGlass).
      sheetGlass(mat, ref, colour);
      if (ref.kind === "glass" && ref.glass === "bulb") bulbHeart(mat);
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
    case "florets":
    case "blooms":
      // A petal is a thin sheet seen from both faces, its heart darker than its rim by the
      // geometry's own vertex colours (lib/scene/flowers.ts bloomMesh). Standard, not physical: a
      // sheen would cost a shader of its own on every cold cache for something seen at arm's length.
      mat.roughness = 0.62;
      mat.side = DoubleSide;
      mat.vertexColors = true;
      // A floret is a card cut out of its picture, as a leaf is.
      if (ref.kind === "florets") cutOut(mat);
      if (ref.hung) {
        mat.emissive = colour.clone();
        mat.onBeforeCompile = throughPetals;
        mat.customProgramCacheKey = () => "hung";
      } else if (ref.head) {
        mat.roughness = 0.78;
        mat.onBeforeCompile = roundHead;
        mat.customProgramCacheKey = () => "head";
      } else if (ref.under) underFlowers(mat);
      break;
    case "leaves":
      // Cut out of the leaf atlas: no sorting; coverage smooths the cut edges (`cutOut`).
      mat.roughness = 0.8;
      mat.side = DoubleSide;
      mat.vertexColors = true;
      cutOut(mat);
      if (ref.under) underFlowers(mat);
      break;
    case "emissive":
      mat.emissive = colour.clone();
      mat.emissiveIntensity = 2.2;
      mat.roughness = 0.6;
      mat.toneMapped = false;
      // A flame or a filament is white at its heart and amber at its edge, not one flat colour.
      mat.onBeforeCompile = emberEdge;
      mat.customProgramCacheKey = () => "ember";
      break;
    case "lit":
      // A shade lit from within (lib/scene/types.ts selfLit): opaque, in its own colour, its glow warmed a
      // touch and added by the MOOD, fading toward its silhouette (litFalloff) — tone-mapped, so a white
      // shade keeps its form and never clips flat. How much of the room it reflects is the mood's too
      // (scene-rules.ts LIT_BY_MOOD): both are set by MaterialCache.get and setLit.
      mat.roughness = 0.85;
      mat.emissive = colour.clone().multiply(LIT_WARMTH);
      mat.emissiveIntensity = 0.4;
      if (ref.pattern?.kind === "plume") downFalloff(mat);
      else mat.onBeforeCompile = litFalloff;
      mat.customProgramCacheKey = () => "lit";
      if (ref.hot) litHot(mat, ref.hot, colour);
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
    if (finish.polished) {
      mat.onBeforeCompile = calmSheen;
      mat.customProgramCacheKey = () => "polished";
    }
  }
  if (ref.grain && ref.texture === "timber") mat.roughness = GRAIN_ROUGHNESS[ref.grain];
  // The finish's shine (מט · סאטן · מבריק) over the kind's roughness and a texture's own finish —
  // only when it says one, and never on a kind that is its own finish (water, a lit surface, an LED's
  // face, cut crystal — ./scene-rules.ts shineApplies); absent = both as they were.
  if (ref.shine && shineApplies(ref.kind)) mat.roughness = SHINE_ROUGHNESS[ref.shine];
  // A satin METAL is gilt or silver PAINT, flakes in a lacquer, not a rough mirror: it keeps a body colour in
  // the shade and its highlights are narrow (2027-01-02, beside the photographs of the gilt chairs).
  if (ref.kind === "metal" && ref.shine === "satin") {
    mat.metalness = 0.68;
    mat.roughness = 0.36;
  }
  if (ref.kind !== "glass" && ref.kind !== "crystal" && ref.opacity !== undefined && ref.opacity < 1) {
    mat.transparent = true;
    mat.opacity = ref.opacity;
  }
  return mat;
}

/** A colour as a 1×1 map: what a fabric photo's material wears until the photo is in (and for good if
 *  it never comes). Its one texel is the colour's own sRGB bytes, decoded like the photo's, over a
 *  white material colour — so the part is exactly its colour, and the program is compiled WITH a map
 *  behind the frame gate (`USE_MAP`). Needs no document: a DataTexture is bytes. `alpha` 0 is a CLEAR
 *  texel: what a cut-out picture wears until it is in (MaterialCache.cutOutPicture). */
function swatchTexture(colour: string, alpha = 255): DataTexture {
  const hex = new Color(colour).getHex();
  const t = new DataTexture(new Uint8Array([(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, alpha]), 1, 1);
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Put a picture that has arrived on a material made for it (MaterialCache.wear — a fabric photo, a
 *  surface's picture, a print): it takes the 1×1 swatch's place as the map. Only `!!material.map` enters
 *  three's program key, so the program compiled behind the gate draws the picture as it is — no
 *  needsUpdate, no recompile, and one GPU copy of a photo however many colours wear it (a picture laid
 *  over a colour is one per colour). (Never the swatch's own `image` swapped for the photo:
 *  three uploads a DataTexture from its bytes, and a texture's storage keeps its first size.)
 *  Exported for the smoke check. */
export function wearPhoto(mat: MeshStandardMaterial, photo: ThreeTexture): void {
  mat.map = photo;
}

/** Fill every CLEAR texel's colour (alpha 0) from the covered texels round it, every alpha kept: how a
 *  print's picture is laid (MaterialCache.printPicture). A clear PNG stores its clear texels black (a
 *  canvas, which every upload is redrawn on, keeps no colour under alpha 0), and the GPU's filtering
 *  and mipmaps mix that black into the edge of a straight-alpha picture: a dark rim at the cut, worse
 *  at a distance and at grazing angles (PR #101's review). Pull-push: the cover is summed down a
 *  pyramid, weighted by alpha, and each clear texel takes the colour of the finest level with any cover
 *  over it. In place, RGBA bytes, rows in either order; a picture with no clear texel, or none covered,
 *  is left as it is. Exported for the smoke check. */
export function bleedClear(px: Uint8ClampedArray | Uint8Array, w: number, h: number): void {
  let clear = false;
  let covered = false;
  for (let i = 3; i < w * h * 4 && !(clear && covered); i += 4) {
    if (px[i] === 0) clear = true;
    else covered = true;
  }
  if (!clear || !covered) return;
  // Half size first, straight off the bytes: each cell the alpha-weighted colour of the four under it,
  // and their weight; then up to 1×1.
  let lw = Math.ceil(w / 2);
  let lh = Math.ceil(h / 2);
  let c = new Float32Array(lw * lh * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const a = px[s + 3] / 255;
      if (a === 0) continue;
      const d = ((y >> 1) * lw + (x >> 1)) * 4;
      c[d] += px[s] * a;
      c[d + 1] += px[s + 1] * a;
      c[d + 2] += px[s + 2] * a;
      c[d + 3] += a;
    }
  const levels = [{ w: lw, h: lh, c }];
  while (lw > 1 || lh > 1) {
    const nw = Math.ceil(lw / 2);
    const nh = Math.ceil(lh / 2);
    const up = new Float32Array(nw * nh * 4);
    for (let y = 0; y < lh; y++)
      for (let x = 0; x < lw; x++) {
        const s = (y * lw + x) * 4;
        const d = ((y >> 1) * nw + (x >> 1)) * 4;
        for (let k = 0; k < 4; k++) up[d + k] += c[s + k];
      }
    levels.push({ w: nw, h: nh, c: up });
    c = up;
    lw = nw;
    lh = nh;
  }
  // Back down: a cell with no cover takes its parent's colour (the top has some — `covered`).
  const pull = (cur: Float32Array, s: number, par: Float32Array, p: number) => {
    const k = 1 / par[p + 3];
    cur[s] = par[p] * k;
    cur[s + 1] = par[p + 1] * k;
    cur[s + 2] = par[p + 2] * k;
    cur[s + 3] = 1;
  };
  for (let l = levels.length - 2; l >= 0; l--) {
    const cur = levels[l];
    const par = levels[l + 1];
    for (let y = 0; y < cur.h; y++)
      for (let x = 0; x < cur.w; x++) {
        const s = (y * cur.w + x) * 4;
        if (cur.c[s + 3] === 0) pull(cur.c, s, par.c, ((y >> 1) * par.w + (x >> 1)) * 4);
      }
  }
  const half = levels[0];
  const rgb = new Float32Array(4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      if (px[s + 3] !== 0) continue;
      pull(rgb, 0, half.c, ((y >> 1) * half.w + (x >> 1)) * 4);
      px[s] = Math.round(rgb[0]);
      px[s + 1] = Math.round(rgb[1]);
      px[s + 2] = Math.round(rgb[2]);
    }
}

/** What a picture loads as: an image element, drawn on a canvas as it is. */
type Loaded = CanvasImageSource & { width: number; height: number };

/** The longest side a surface's picture is redrawn at over its colour (`overColour`), by how it is laid.
 *  One is made per colour the picture is worn in, its canvas kept beside its GPU copy and mipmaps: at
 *  an upload's 2400 px (LONG_SIDE.product) a square one came to ~54 MB (PR #114's review). A TILE at
 *  1024 is 4 MiB RGBA (+⅓ for mipmaps, + the canvas: ~9.3 MiB) and, repeating every 40 cm, 0.4 mm a
 *  texel. A STRETCHED picture is one copy over the whole shape, so at 1024 a 4 m rug was ~4 mm a
 *  texel — soft in a close export (EVE-180); at 2048 it is ~2 mm, for 16 MiB (+⅓ mipmaps, + the
 *  canvas: ~37 MiB square, ~26 MB at 3:2). What the scene stops wearing is swept (`sweepPictures`), so
 *  that is paid per picture and colour on show, never per colour tried. A print keeps the upload's size:
 *  its strokes are thin. */
export const SURFACE_LONG_SIDE = { tile: 1024, stretch: 2048 } as const;

/** The key a MADE picture of `ref` is kept under (MaterialCache.made): a print's bled picture, or a
 *  surface's picture over its colour, one per colour. Null for no designer picture and for a JPEG, which
 *  is worn as it is. ONE spelling for the maker and the sweep (MaterialCache.sweepPictures). */
const isMadeKey = (key: string): boolean => key.startsWith("over:") || key.startsWith("bled:");
function madeKeyOf(ref: MaterialRef): string | null {
  const image = ref.image?.url ? ref.image : null;
  if (!image || !pictureMayBeClear(image.url)) return null;
  const tile = tileOf(image) ?? "stretch";
  return ref.imageAlpha ? `bled:${image.url}:${tile}` : `over:${ref.colour}:${image.url}:${tile}`;
}

/** Every material ref a scene's bodies are drawn in — each body's own and each part's — for
 *  MaterialCache.sweepPictures. */
export function* refsOf(bodies: readonly BodyNode[]): Generator<MaterialRef> {
  for (const body of bodies) {
    yield body.material;
    for (const part of body.parts) if (part.material) yield part.material;
  }
}

/** Let a made picture go: its GPU copy (every renderer that uploaded it — the live viewer's, the
 *  export's), and a canvas's backing store, which lives as long as the element does. */
function freeTexture(t: ThreeTexture): void {
  t.dispose();
  const image = t.image as { getContext?: unknown; width: number; height: number } | null;
  if (image && typeof image.getContext === "function") {
    image.width = 0;
    image.height = 0;
  }
}

/** A 2D canvas at the size a loaded picture is redrawn at for the room: its own, never past `longSide`
 *  — at most an upload's longest side (lib/files/shrink-rules.ts LONG_SIDE, every upload is redrawn to
 *  it), so an older, larger file comes down to it. Null without a document or a size. */
function pictureCanvas(image: Loaded, longSide: number, read = false): CanvasRenderingContext2D | null {
  if (typeof document === "undefined" || !(image.width > 0 && image.height > 0)) return null;
  const k = Math.min(1, longSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * k));
  canvas.height = Math.max(1, Math.round(image.height * k));
  return canvas.getContext("2d", read ? { willReadFrequently: true } : undefined);
}

/** A SURFACE's picture laid over the surface's own colour (MaterialCache.surfacePicture): drawn on a
 *  canvas over a fill of the colour, as the plan draws it over the item's fill (components/surface-fill.tsx
 *  ItemSurface). Opaque, so neither a clear texel nor the black it stores reaches the GPU: no black
 *  square, and no dark rim where the picture meets its clear ground, at any distance (EVE-165). At most
 *  `longSide` (`SURFACE_LONG_SIDE` by how it is laid: one is made per COLOUR the picture is worn in). */
function overColour(image: Loaded, colour: string, longSide: number): ThreeTexture | null {
  const ctx = pictureCanvas(image, longSide);
  if (!ctx) return null;
  const { width: w, height: h } = ctx.canvas;
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(image, 0, 0, w, h);
  return new CanvasTexture(ctx.canvas);
}

/** A PRINT's picture with its clear texels' colour bled in from the logo (`bleedClear`), every alpha
 *  kept. Handed to the GPU as the bytes themselves (ImageData, uploaded unpremultiplied and flipped as a
 *  picture is): a canvas stores its colour premultiplied, and would lose a clear texel's again. */
function bledPicture(image: Loaded): ThreeTexture | null {
  const ctx = pictureCanvas(image, LONG_SIDE.product, true);
  if (!ctx) return null;
  const { width: w, height: h } = ctx.canvas;
  ctx.drawImage(image, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  bleedClear(data.data, w, h);
  const t = new ThreeTexture(data);
  // As TextureLoader's picture goes up (three's defaults, said here because the bleed depends on them):
  // the right way up, and the colour straight — premultiplied, a clear texel's colour is 0 again.
  t.flipY = true;
  t.premultiplyAlpha = false;
  t.needsUpdate = true;
  return t;
}

/** How a picture lies on its surfaces: sRGB, repeated every `tileMm` (absent = stretched once over its
 *  body's normalised UVs), turned `rotationDeg`. */
function laid(t: ThreeTexture, tileMm: number | undefined, rotationDeg: number): void {
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  const per = tileMm !== undefined ? MM_PER_M / tileMm : 1;
  t.repeat.set(per, per);
  if (rotationDeg) t.rotation = (rotationDeg * Math.PI) / 180;
  t.anisotropy = 4;
}

/** The repeat a designer's picture is laid at: its tile, or stretched. */
const tileOf = (image: TextureImage): number | undefined => (image.fit === "tile" ? (image.tileMm ?? TEXTURE_TILE_MM) : undefined);

/** A picture fetched once per (url, tile, turn), or MADE from one once it is in (MaterialCache.made):
 *  its texture, and whether it has arrived — a picture goes on a material only once it has. */
interface Picture {
  /** Null, for a made picture, until it is made. */
  texture: ThreeTexture | null;
  state: "loading" | "ready" | "failed";
  /** Materials to dress the moment it arrives. */
  waiting: Set<MeshStandardMaterial>;
  /** What to make of it the moment it arrives — or, with null, when it never will (`made`). */
  makes: Set<(image: Loaded | null) => void>;
  /** A made picture: takes its `make` back off its source, so a picture swept before its source is in
   *  draws nothing when it lands (MaterialCache.sweepPictures). */
  unhook?: () => void;
}

/** What MaterialCache loads a picture with: three's TextureLoader, or the smoke check's stand-in. */
export type PictureLoader = Pick<TextureLoader, "load">;

/** Materials and textures of one mounted viewer. `onLoad` fires when a designer's picture
 *  finishes loading, so a demand-rendered canvas can draw the frame that shows it. */
/** Where a see-through surface's share goes into three's depth shader: just before its alpha hash
 *  (`#include <alphahash_fragment>`), which the depth program runs but, packing RGBA for the shadow
 *  map, never feeds an opacity — its alpha is always 1. Null when the anchor is missing (a three
 *  upgrade moved it): the caller then leaves the shader as it is (a solid shadow) and says so. */
export const SHADOW_SHARE_ANCHOR = "#include <alphahash_fragment>";
export function withShadowShare(fragmentShader: string): string | null {
  if (!fragmentShader.includes(SHADOW_SHARE_ANCHOR)) return null;
  return fragmentShader
    .replace("void main() {", "uniform float shadowShare;\nvoid main() {")
    .replace(SHADOW_SHARE_ANCHOR, `diffuseColor.a = shadowShare;\n${SHADOW_SHARE_ANCHOR}`);
}

export class MaterialCache {
  private materials = new Map<string, MeshStandardMaterial>();
  private textures = new Map<string, ThreeTexture>();
  private pictures = new Map<string, Picture>();
  /** The materials wearing each made picture, by its key (`madeKeyOf`): what the sweep lets go with it. */
  private wearers = new Map<string, Set<string>>();
  private halo: CanvasTexture | null | undefined;

  /** `anisotropy`: the GPU's most (WebGLRenderer.capabilities.getMaxAnisotropy) — a floor's and a
   *  surface detail's filtering. 4 where no renderer is at hand (the smoke check).
   *  `physicalGlass`: a product's own room (the catalog's 3D dialog, the item editor, the build
   *  sheet's picture) draws see-through glass and crystal as PHYSICAL glass (glass-materials.ts isPhysicalGlass); an
   *  event's room keeps the cheaper translucent sheet — DECIDE 3b, 2026-12-19: the transmission pass
   *  took a 50-table hall's frame from 0.83 to 1.35 ms (+60%, RTX 3060), a slowdown 3a ruled out.
   *  `loader`: what pictures load through — three's TextureLoader; the smoke check hands its own. */
  constructor(
    private readonly onLoad?: () => void,
    private readonly anisotropy = 4,
    private readonly physicalGlass = false,
    private loader: PictureLoader | null = null,
    /** An event's own light (./room-light.ts), in the program of every lit material. */
    private readonly hall: RoomLight | null = null,
  ) {}

  /** A picture through /api/files, laid at `tileMm` and `rotationDeg` (`laid`) — one load per (url,
   *  tile, turn), shared. */
  private picture(url: string, tileMm: number | undefined, rotationDeg: number): Picture {
    const key = `img:${url}:${tileMm ?? "stretch"}:${rotationDeg}`;
    const hit = this.pictures.get(key);
    if (hit) return hit;
    this.loader ??= new TextureLoader();
    // The callbacks read `pic`, made just below: a load always ends after this call returns.
    const t = this.loader.load(
      sameOriginUrl(url),
      () => {
        pic.state = "ready";
        for (const m of pic.waiting) wearPhoto(m, t);
        pic.waiting.clear();
        // A make never throws (`made` catches its own): one picture that cannot be drawn fails alone.
        for (const make of pic.makes) make(t.image as Loaded);
        pic.makes.clear();
        this.onLoad?.();
      },
      undefined,
      // An unloadable picture leaves every material waiting for it on its swatch: its own colour.
      () => {
        pic.state = "failed";
        pic.waiting.clear();
        for (const make of pic.makes) make(null);
        pic.makes.clear();
      },
    );
    laid(t, tileMm, rotationDeg);
    const pic: Picture = { texture: t, state: "loading", waiting: new Set(), makes: new Set() };
    this.textures.set(key, t);
    this.pictures.set(key, pic);
    return pic;
  }

  /** A picture MADE from `source` once it is in — drawn by `draw` and laid as the source is — one per
   *  `key`, sharing the source's load (which itself is never uploaded unless something wears it as it
   *  is). Made at once when the source is already in; failed with it, when there is nothing to draw, or
   *  when the drawing throws (a canvas the device cannot give, a `getImageData` refused) — that picture
   *  alone: the source's other makes, and the redraw, still go. Let go by `sweepPictures`. */
  private made(key: string, source: Picture, tileMm: number | undefined, draw: (image: Loaded) => ThreeTexture | null): Picture {
    const hit = this.pictures.get(key);
    if (hit) return hit;
    const pic: Picture = { texture: null, state: "loading", waiting: new Set(), makes: new Set() };
    this.pictures.set(key, pic);
    const make = (image: Loaded | null) => {
      let t: ThreeTexture | null = null;
      try {
        t = image ? draw(image) : null;
      } catch (error) {
        if (process.env.NODE_ENV !== "production") console.warn(`scene-materials: could not draw ${key}`, error);
      }
      if (!t) {
        pic.state = "failed";
        pic.waiting.clear();
        return;
      }
      laid(t, tileMm, 0);
      this.textures.set(key, t);
      pic.texture = t;
      pic.state = "ready";
      for (const m of pic.waiting) wearPhoto(m, t);
      pic.waiting.clear();
    };
    if (source.state === "ready") make(source.texture?.image as Loaded);
    else if (source.state === "failed") make(null);
    else {
      source.makes.add(make);
      pic.unhook = () => source.makes.delete(make);
    }
    return pic;
  }

  /** What a SURFACE's picture is laid as: over the surface's colour (`overColour`) — one per (picture,
   *  colour) — or, a JPEG, which has no clear pixels, as it is. Null without a document (Node). */
  private surfaceOf(image: TextureImage, ref: MaterialRef): Picture | null {
    if (typeof document === "undefined") return null;
    const tile = tileOf(image);
    const source = this.picture(image.url, tile, 0);
    const key = madeKeyOf(ref);
    const longSide = tile === undefined ? SURFACE_LONG_SIDE.stretch : SURFACE_LONG_SIDE.tile;
    return key ? this.made(key, source, tile, (img) => overColour(img, ref.colour, longSide)) : source;
  }

  /** What a PRINT's picture is laid as: its clear texels' colour bled in (`bledPicture`), or, a JPEG,
   *  as it is. Null without a document (Node). */
  private printOf(image: TextureImage, ref: MaterialRef): Picture | null {
    if (typeof document === "undefined") return null;
    const tile = tileOf(image);
    const source = this.picture(image.url, tile, 0);
    const key = madeKeyOf(ref);
    return key ? this.made(key, source, tile, bledPicture) : source;
  }

  /** Dress `mat` in `pic` when it is in, else in `until()` while it loads — and for good if it never
   *  comes. The material is MADE with a map either way, so its program has one when the gate compiles it
   *  and the picture's arrival only swaps the map (`wearPhoto`): no recompile. `until` is asked only
   *  when it is worn, so a picture already in leaves no swatch behind. */
  private wear(mat: MeshStandardMaterial, pic: Picture | null, until: () => ThreeTexture): void {
    if (pic?.state === "ready" && pic.texture) {
      mat.map = pic.texture;
      return;
    }
    mat.map = until();
    if (pic?.state === "loading") pic.waiting.add(mat);
  }

  /** Let go of every MADE picture (a surface's over a colour, a print's bled) that no ref in `refs` —
   *  the scene now drawn — wears, with the materials made for it: its canvas, its GPU copy, its entries.
   *  A colour tried on a cloth and left made a picture of up to `SURFACE_LONG_SIDE.tile`² a time (a
   *  stretched one's `.stretch`²), and the studio's card and /scene are never unmounted (PR #114's
   *  review). Run after each build, as the
   *  geometry's sweep is (scene-nodes.tsx). The materials are DROPPED, not disposed: a disposed
   *  material lets its program go when it was the last to use it, and the next cloth in that look would
   *  compile it again on its first frame — the program stays, as every program here does. A source
   *  picture (`img:`) is kept: it is one per picture, as before, and the next colour is made from it.
   *  Returns how many pictures went. */
  sweepPictures(refs: Iterable<MaterialRef>): number {
    // Every made picture is made by `get`, which lists its wearer: none listed, none made — and the
    // scene's refs are never walked for a room without a designer's picture.
    if (this.wearers.size === 0) return 0;
    const live = new Set<string>();
    for (const ref of refs) {
      const key = madeKeyOf(ref);
      if (key) live.add(key);
    }
    let gone = 0;
    for (const [key, pic] of this.pictures) {
      if (!isMadeKey(key) || live.has(key)) continue;
      pic.unhook?.();
      pic.waiting.clear();
      pic.makes.clear();
      if (pic.texture) freeTexture(pic.texture);
      this.textures.delete(key);
      this.pictures.delete(key);
      gone++;
    }
    for (const [key, materials] of this.wearers) {
      if (live.has(key)) continue;
      for (const k of materials) {
        const m = this.materials.get(k);
        if (!m) continue;
        this.materials.delete(k);
        this.glows.delete(m);
        this.lits.delete(m);
        this.washes.delete(m);
      }
      this.wearers.delete(key);
    }
    return gone;
  }

  /** A designer's picture on a SURFACE (MaterialRef.image without imageAlpha — a catalog rug's or a
   *  tablecloth's own, a part's): laid OVER the surface's own colour, as the plan lays it over the item's
   *  fill, so a clear PNG's clear pixels (stored black) show the colour, never black (EVE-165). Never
   *  cut out: nothing is under a surface to show. Over white, in the colour's 1×1 swatch until the
   *  picture is in — the colour, never black, while it loads (a JPEG's too), and for good if it never
   *  comes. No document (Node), no load: the swatch stays. */
  private surfacePicture(image: TextureImage, ref: MaterialRef, mat: MeshStandardMaterial): void {
    mat.color.set("#ffffff");
    this.wear(mat, this.surfaceOf(image, ref), () => this.swatch(ref.colour));
  }

  /** A FABRIC PHOTO pattern (MaterialRef.pattern kind `image`): tiled at its real size, turned by its
   *  rotation. The material is MADE with a map, so its program has one when the gate compiles it: the
   *  photo when it is already in, else the colour's 1×1 swatch, which the photo replaces the moment it
   *  arrives (`wearPhoto`, no recompile) — and keeps for good if it never does. Over white either way:
   *  the part is its colour until then, never black (an empty map), never white. No document (Node),
   *  no load: the swatch stays. */
  private photoPattern(ref: MaterialRef, mat: MeshStandardMaterial): void {
    const p = ref.pattern;
    if (p?.kind !== "image" || !p.url) return;
    mat.color.set("#ffffff");
    this.wear(mat, typeof document === "undefined" ? null : this.picture(p.url, p.tileMm, p.rotationDeg), () => this.swatch(ref.colour));
  }

  /** A picture laid OVER what is under it (MaterialRef.imageAlpha — a rug's print), CUT OUT along its
   *  clear pixels as the leaf cards are (`cutOut`): drawn opaque where it is covered, not at all where
   *  it is clear, its alpha laid over the rug's so the page never shows at its edge (EVE-169). It stays
   *  in three's OPAQUE pass and writes its depth — never `transparent`, which sorted the film against
   *  glass and crystal (no depth write) by distance, so a vase on the rug sorted before it was painted
   *  over (PR #101's review). Its clear texels' colour is bled in from the logo (`printOf`), so no
   *  stored black darkens its edge. A CLEAR 1×1 swatch until the picture is in — the rug shows, never a
   *  black film, a JPEG's too — and for good if it never comes. No document (Node): the swatch stays. */
  private cutOutPicture(image: TextureImage, ref: MaterialRef, mat: MeshStandardMaterial): void {
    mat.color.set("#ffffff");
    cutOut(mat);
    this.wear(mat, this.printOf(image, ref), () => this.swatch("#000000", 0));
  }

  /** One 1×1 swatch per colour (`swatchTexture`; `alpha` 0 = a clear one), shared: it is never written
   *  to, only replaced. */
  private swatch(colour: string, alpha = 255): ThreeTexture {
    const key = `swatch:${colour}${alpha === 255 ? "" : `:${alpha}`}`;
    const hit = this.textures.get(key);
    if (hit) return hit;
    const t = swatchTexture(colour, alpha);
    this.textures.set(key, t);
    return t;
  }

  private textureFor(ref: MaterialRef): ThreeTexture | null {
    if (ref.kind === "leaves") {
      const key = `leaves:${ref.colour}`;
      const hit = this.textures.get(key);
      if (hit) return hit;
      const t = leafCardTexture(leafColour(ref.colour));
      if (t) this.textures.set(key, t);
      return t;
    }
    if (ref.kind === "florets" || ref.kind === "blooms") {
      const key = `florets:${ref.colour}`;
      const hit = this.textures.get(key);
      if (hit) return hit;
      const t = floretAtlas(ref.colour);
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
    if (ref.pattern) {
      // A pattern is the surface's own and wins over the plan's texture; a photo arrives later
      // (photoPattern), so it has no map yet.
      if (ref.pattern.kind === "image") return null;
      if (ref.pattern.kind === "fringe") return this.fringe(ref.pattern, ref.colour)?.map ?? null;
      if (isCraft(ref.pattern)) return this.craft(ref.pattern, ref.colour)?.map ?? null;
      const key = `pat:${JSON.stringify(ref.pattern)}:${ref.colour}`;
      const hit = this.textures.get(key);
      if (hit) return hit;
      const t = ref.pattern.kind === "twill" ? twillTexture(ref.pattern, ref.colour, false, this.anisotropy) : fabricTexture(ref.pattern, ref.colour);
      if (t) this.textures.set(key, t);
      return t;
    }
    if (!ref.texture) return null;
    // A timber's finish (MaterialRef.grain) is a canvas of its own (./timber-grain.ts).
    const grain = ref.texture === "timber" ? ref.grain : undefined;
    const key = `tex:${ref.texture}:${ref.colour}${grain ? `:${grain}` : ""}`;
    const hit = this.textures.get(key);
    if (hit) return hit;
    const t = ref.texture === "timber" ? grainTexture(grain ?? "plain", ref.colour, this.anisotropy) : patternTexture(ref.texture, ref.colour, this.anisotropy);
    if (t) this.textures.set(key, t);
    return t;
  }

  /** The material for `ref`. `mirrored` is a single mirrored copy (./scene-nodes.tsx — three turns it
   *  right side out itself, but it has always been drawn two-sided, and still is); an instanced set
   *  never asks for it, since a mirrored set's mesh is mirrored itself (./drawn-bodies.ts SET_MIRROR)
   *  and comes out right side out. A foliage material is always two-sided. `floorRank` (scene-rules.ts
   *  floorRank, 0 =
   *  not a ranked floor) gives a coplanar floor its polygon offset — the ground pushed back, a
   *  surface laid on the floor pulled in — and is part of the key, because the same paving in the
   *  same tint may be the ground under one venue and a zone's floor in the next. */
  /** What a body's mesh wears: `get`'s material, or for a contact shadow the one unlit contact sheet. */
  forBody(ref: MaterialRef, mirrored: boolean, floorRank = 0, detail: SurfaceDetail | null = null): MeshStandardMaterial | MeshBasicMaterial {
    if (ref.kind === "contact") return ref.floor ? this.floorContact() : ref.laid ? this.laidContact() : this.contactMaterial();
    if (isCutVessel(ref)) return this.vesselMaterial(ref);
    return ref.cut ? this.cutMaterial(ref.colour) : this.get(ref, mirrored, floorRank, detail);
  }

  /** Cut crystal (./cut-crystal.ts), one material per colour, all on one level. */
  private readonly cuts = new Map<string, MeshBasicMaterial>();
  private readonly cutAt = cutLevel("evening");
  private cutMaterial(colour: string): MeshBasicMaterial {
    let mat = this.cuts.get(colour);
    if (!mat) this.cuts.set(colour, (mat = cutCrystal(colour, this.cutAt)));
    return mat;
  }

  /** Pressed and cut vessels, seen through: one per colour and side. */
  private readonly vessels = new Map<string, MeshBasicMaterial>();
  private readonly vesselAt = vesselLevel("evening");
  private vesselMaterial(ref: MaterialRef): MeshBasicMaterial {
    const key = `${ref.colour}|${ref.twoSided ? 2 : 1}|${ref.thin ? 1 : 0}`;
    let mat = this.vessels.get(key);
    if (!mat) this.vessels.set(key, (mat = cutVessel(ref, this.vesselAt)));
    return mat;
  }

  /** The metals, and whether they reflect the hall of lamps (LAMPLIT_METAL) or the room's environment. */
  private readonly metals = new Set<MeshStandardMaterial>();
  private lamplit = false;
  /** The lamps in crystal and metal at `mood`; true when anything changed. */
  setLamps(mood: Mood): boolean {
    const { lamps, air } = CUT_BY_MOOD[mood];
    const lamplit = LAMPLIT_METAL[mood];
    if (this.cutAt.lamps.value === lamps && this.cutAt.air.value === air && this.vesselAt.shade.value === VESSEL_BY_MOOD[mood].shade && this.vesselAt.edge.value === VESSEL_BY_MOOD[mood].edge && this.lamplit === lamplit) return false;
    this.cutAt.lamps.value = lamps;
    this.cutAt.air.value = air;
    const vessel = VESSEL_BY_MOOD[mood];
    this.vesselAt.lamps.value = vessel.lamps * (this.hall && mood !== "day" ? 0.5 : 1); // a hall is darker than a product's room: full, a vase is a white blot
    this.vesselAt.edge.value = vessel.edge;
    this.vesselAt.shade.value = vessel.shade;
    this.lamplit = lamplit;
    for (const m of this.metals) lampMetal(m, lamplit);
    return true;
  }

  /** `detail`: a surface detail's relief (scene-rules.ts surfaceDetailOf) — its own material, so the
   *  same plain colour on a chair and on a wall are two (the wall's program has a bump map). */
  get(ref: MaterialRef, mirrored: boolean, floorRank = 0, detail: SurfaceDetail | null = null): MeshStandardMaterial {
    const key = JSON.stringify(ref) + (mirrored ? "|m" : "") + (floorRank ? `|f${floorRank}` : "") + (detail ? `|d${detail}` : "");
    const hit = this.materials.get(key);
    if (hit) return hit;
    const mat = baseMaterial(ref, this.physicalGlass);
    if (ref.kind === "metal") {
      if (this.lamplit) lampMetal(mat, true);
      this.metals.add(mat);
    }
    if (ref.kind === "glow") {
      mat.emissiveIntensity = this.glow;
      this.glows.add(mat);
    }
    if (ref.hung && !ref.wash) {
      mat.emissiveIntensity = this.bounce;
      this.bounces.add(mat);
    }
    if (ref.wash) {
      washOn(mat, ref.wash);
      mat.emissiveIntensity = this.wash;
      this.washes.add(mat);
    }
    // A designer's picture is never put on at once: a print is cut out over the rug (`cutOutPicture`),
    // a surface's own lies over its colour (`surfacePicture`).
    const image = ref.image?.url ? ref.image : null;
    const map = image ? null : this.textureFor(ref);
    if (image && ref.imageAlpha) this.cutOutPicture(image, ref, mat);
    else if (image) this.surfacePicture(image, ref, mat);
    else if (map) {
      mat.map = map;
      // The pattern is already tinted.
      mat.color.set("#ffffff");
      if (ref.hung) {
        mat.emissiveMap = map;
        mat.emissive.set("#ffffff");
      }
      // Leaves have depth: the same dabs, as bumps.
      if (ref.kind === "foliage" && !ref.texture) {
        mat.bumpMap = map;
        mat.bumpScale = 1.6;
      }
      // Cord and split rattan stand up where they are light and lie down where they are dark.
      if (ref.pattern?.kind === "cord" || ref.pattern?.kind === "boucle" || (ref.pattern?.kind === "basket" && ref.pattern.fine)) {
        mat.bumpMap = map;
        mat.bumpScale = ref.pattern.kind === "cord" ? 1.4 : ref.pattern.kind === "boucle" ? 4 : 0.7;
      }
      // A bistro twill's strands stand up off the gaps between them: its height map, as bumps.
      if (ref.pattern?.kind === "twill") {
        const relief = this.twillRelief(ref.pattern);
        if (relief) {
          mat.bumpMap = relief;
          mat.bumpScale = TWILL_BUMP;
        }
      }
    } else this.photoPattern(ref, mat);
    // Cane is SEEN THROUGH (round 10): its holes are clear texels, cut out. A cane panel is a thin
    // closed slab, so its front faces alone show ONE layer from either side; drawn two-sided, its
    // far face's holes lay over the near one's in a moiré (tuning, Kiss 020). A single sheet of
    // cane (a shade) says `twoSided` itself.
    if (map && isSeenThrough(ref)) cutOut(mat);
    // A fringe's gaps and ragged hem are its alpha map's black (fringeTextures), and a fringe is SHEER
    // (wave 1b 2026-12-28, Ravid: "more see-through + the bulb inside"): cut out with no threshold, so
    // its coverage IS its alpha — every strand up close, and from across the room, where the strands
    // average out, as see-through as its gaps are wide, never a solid drum.
    if (map && ref.pattern?.kind === "fringe") {
      const alpha = this.fringe(ref.pattern, ref.colour)?.alpha;
      if (alpha) {
        mat.alphaMap = alpha;
        cutOut(mat);
        mat.alphaTest = 0;
      }
    }
    // A crafted surface: its strands stand up, its openings are clear, what is lit in it shines.
    const craft = map && isCraft(ref.pattern) ? this.craft(ref.pattern, ref.colour) : null;
    if (craft) {
      if (craft.height) {
        mat.bumpMap = craft.height;
        mat.bumpScale = craft.bump;
      }
      if (craft.normal) mat.normalMap = craft.normal;
      if (craft.cut) cutOut(mat);
      // Down is finer than a pixel: it is laid over what is behind it, thinning out, with no edge of its own. White on
      // white, so the order it is laid in does not show.
      if (ref.pattern?.kind === "plume") Object.assign(mat, { alphaTest: 0.03, alphaToCoverage: false, blending: NormalBlending, transparent: true, depthWrite: false });
      if (craft.glow) {
        mat.emissive.set("#ffffff");
        mat.emissiveMap = craft.glow;
        mat.emissiveIntensity = ref.pattern?.kind === "vitrage" ? VITRAGE_GLOW : ref.pattern?.kind === "marbled" ? MARBLED_GLOW : PIERCED_GLOW;
      }
    }
    // Pierced metal's holes glow in the light behind them (PiercedPattern.glow).
    if (map && ref.pattern?.kind === "pierced" && ref.pattern.glow) {
      const key = `pierced-glow:${JSON.stringify(ref.pattern)}`;
      const glow = this.textures.get(key) ?? piercedGlowTexture(ref.pattern, ref.pattern.glow);
      if (glow) {
        this.textures.set(key, glow);
        mat.emissive.set("#ffffff");
        mat.emissiveMap = glow;
        mat.emissiveIntensity = PIERCED_GLOW;
      }
    }
    // A lit shade's colour as it now stands (white under a map) is what the mood's albedo scales.
    if (ref.kind === "lit") {
      mat.userData.base = mat.color.clone();
      litLevel(mat, this.lit);
      this.lits.add(mat);
      // A pleated cloth's folds show IN its glow, as a backlit pleat does (wave 1 2026-12-28 — Sami 003's
      // and 210's crinkle: under a flat glow they vanished), and so does a glowing fringe's every strand.
      // The map is already tinted, so the glow is the map times the bulb's warmth. Only these prints:
      // every other lit shade keeps its flat glow.
      if (map && ((ref.hot && ref.pattern?.kind !== "velvet") || ref.pattern?.kind === "pleats" || ref.pattern?.kind === "plume" || ref.pattern?.kind === "weave" || ref.pattern?.kind === "crinkle" || ref.pattern?.kind === "fringe" || ref.pattern?.kind === "vines" || ref.pattern?.kind === "stripes")) {
        mat.emissiveMap = map;
        mat.emissive = LIT_WARMTH.clone();
      }
    }
    if (detail) {
      const relief = this.detailMap(detail);
      if (relief) {
        // A cloth in folds has its relief already: its threads only tint it, for a third of the cost.
        if (!ref.shaded) {
          mat.bumpMap = relief;
          mat.bumpScale = DETAIL[detail].bump;
        }
        // Plaster's light values take the edge off the roughness in patches; a weave keeps its own.
        if (detail === "plaster") mat.roughnessMap = relief;
        // Threads are seen from across the room as well, where a bump has long gone flat: they tint the
        // cloth too, its own colour kept on the whole. A pattern or a picture is already its colour.
        if (DETAIL_MEAN[detail] && !mat.map && !ref.image) {
          mat.map = relief;
          mat.color.multiplyScalar(1 / DETAIL_MEAN[detail]);
        }
      }
    }
    // Never on a surface that says its side: an inside and an outside on one lathe would fight over
    // the same faces (a single mirrored copy is turned the right way round by three itself).
    if (mirrored && !ref.side) mat.side = DoubleSide;
    if (floorRank) {
      const offset = polygonOffsetOf(floorRank);
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = offset;
      mat.polygonOffsetUnits = offset;
    }
    this.hall?.light(mat);
    this.materials.set(key, mat);
    // Worn with a made picture: let go with it when the scene no longer has it (`sweepPictures`).
    const made = madeKeyOf(ref);
    if (made) {
      const wearers = this.wearers.get(made) ?? new Set<string>();
      wearers.add(key);
      this.wearers.set(made, wearers);
    }
    return mat;
  }

  /** A twill's height map (twillTexture, `height`), one per layout — colours do not move it. */
  private twillRelief(p: Extract<PatternIn, { kind: "twill" }>): ThreeTexture | null {
    const key = `twill-height:${p.rowMm}:${p.unitMm}:${p.spanMm}`;
    const hit = this.textures.get(key);
    if (hit) return hit;
    const t = twillTexture(p, "#000000", true, this.anisotropy);
    if (t) this.textures.set(key, t);
    return t;
  }

  /** A crafted surface's textures (./craft-patterns.ts), one set per (pattern, colour). */
  private readonly crafts = new Map<string, CraftTextures | null>();
  private craft(p: Extract<PatternIn, { kind: CraftPattern["kind"] }>, colour: string): CraftTextures | null {
    const key = `${JSON.stringify(p)}:${colour}`;
    const hit = this.crafts.get(key);
    if (hit !== undefined) return hit;
    const t = craftTextures(p as CraftPattern, colour, this.anisotropy);
    this.crafts.set(key, t);
    return t;
  }

  /** A fringe's colour and alpha maps (fringeTextures), one pair per (length, colour). */
  private readonly fringes = new Map<string, { map: CanvasTexture; alpha: CanvasTexture } | null>();
  private fringe(p: Extract<PatternIn, { kind: "fringe" }>, colour: string): { map: CanvasTexture; alpha: CanvasTexture } | null {
    const key = `${p.lengthMm}:${p.glowAtMm ?? ""}:${p.tip ? `${p.tip.mm}${p.tip.colour}` : ""}${p.cords ? ":cords" : ""}:${colour}`;
    if (this.fringes.has(key)) return this.fringes.get(key) ?? null;
    const t = fringeTextures(p, colour, this.anisotropy);
    this.fringes.set(key, t);
    return t;
  }

  /** One map per surface detail, shared by every material that wears it. */
  private detailMap(kind: SurfaceDetail): ThreeTexture | null {
    const key = `detail:${kind}`;
    const hit = this.textures.get(key);
    if (hit) return hit;
    const t = detailTexture(kind, this.anisotropy);
    if (t) this.textures.set(key, t);
    return t;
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

  /** How bright petals hung overhead are of themselves (scene-rules.ts BOUNCE_BY_MOOD), and those that are. */
  private bounce = BOUNCE_BY_MOOD.studio;
  private readonly bounces = new Set<MeshStandardMaterial>();
  /** Set it: a uniform, as `setGlow`. */
  setBounce(level: number): boolean {
    if (level === this.bounce) return false;
    this.bounce = level;
    for (const m of this.bounces) m.emissiveIntensity = level;
    return this.bounces.size > 0;
  }

  /** How strong the up-lights on the curtains are (scene-rules.ts WASH_BY_MOOD), and the cloths they light. */
  private wash = WASH_BY_MOOD.studio;
  private readonly washes = new Set<MeshStandardMaterial>();
  /** Set it: a uniform, as `setGlow`. */
  setWash(level: number): boolean {
    if (level === this.wash) return false;
    this.wash = level;
    for (const m of this.washes) m.emissiveIntensity = level;
    return this.washes.size > 0;
  }

  /** The draw order a mesh in `ref` takes among the room's glass, or undefined for its body's own: a
   *  PHYSICAL glass's inside wall (`side: "back"`, or a vessel's `….inside` piece) draws before its
   *  outside, since physical glass writes no depth and the last drawn wins — the near wall, as with depth. */
  glassOrder(ref: MaterialRef, piece?: string | null): number | undefined {
    return glassOrderOf(ref, this.physicalGlass, piece);
  }

  private insideTwins = new WeakMap<MeshStandardMaterial | MeshBasicMaterial, MeshStandardMaterial | MeshBasicMaterial>();
  /** `mat` as a physical-glass vessel's INSIDE piece draws it: a cached twin that writes depth
   *  (glass-materials.ts insideWritesDepth), freed with its source; any other mesh, `mat` itself. */
  insideGlass<M extends MeshStandardMaterial | MeshBasicMaterial>(mat: M, ref: MaterialRef, piece?: string | null): M {
    // A cut vessel adds its light over whatever is behind it: both walls show, in any order.
    if (isCutVessel(ref) || !insideWritesDepth(ref, this.physicalGlass, piece)) return mat;
    let twin = this.insideTwins.get(mat);
    if (!twin) {
      const made = mat.clone();
      made.depthWrite = true;
      mat.addEventListener("dispose", () => made.dispose());
      this.insideTwins.set(mat, made);
      twin = made;
    }
    return twin as M;
  }

  /** How every `lit` shade glows and reflects (scene-rules.ts LIT_BY_MOOD), and the shades that do. */
  private lit: LitLevel = LIT_BY_MOOD.studio;
  private readonly lits = new Set<MeshStandardMaterial>();

  /** Set the glow of every shade lit from within — a uniform, as `setGlow`. */
  setLit(level: LitLevel): boolean {
    if (level.glow === this.lit.glow && level.albedo === this.lit.albedo) return false;
    this.lit = level;
    for (const m of this.lits) litLevel(m, level);
    return this.lits.size > 0;
  }

  /** Every contact shadow in the room is ONE material (lib/scene/contact.ts): unlit — a black sheet
   *  needs no light, and a basic program compiles in a fraction of a standard one's time — its falloff
   *  in the map's alpha, how dark it is the mood's (`setContact`, a uniform). Pulled toward the camera
   *  past every ranked floor (scene-rules.ts MAX_SURFACE_RANK) so it lies over a rug or a lawn it
   *  is a hair above; it writes no depth and casts nothing. */
  private contact: MeshBasicMaterial | null = null;
  private contactLevel = 0.6;

  private contactMaterial(): MeshBasicMaterial {
    if (this.contact) return this.contact;
    const map = this.textures.get("contact") ?? contactTexture();
    if (map) this.textures.set("contact", map);
    const mat = new MeshBasicMaterial({ color: "#000000", transparent: true, depthWrite: false, opacity: this.contactLevel });
    // In Node (the smoke check) there is no canvas: an empty sheet rather than a black square.
    if (map) mat.map = map;
    else mat.opacity = 0;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = CONTACT_OFFSET;
    mat.polygonOffsetUnits = CONTACT_OFFSET;
    // A shadow is never a thing: picking (scene-camera.tsx, drawn-bodies.ts) looks through it.
    mat.userData.noPick = true;
    this.contact = mat;
    return mat;
  }

  /** The one under something LAID on a table (MaterialRef.laid): the same shadow, not pulled toward the
   *  camera, or it would show through the plate that throws it. */
  private laid: MeshBasicMaterial | null = null;
  private laidContact(): MeshBasicMaterial {
    if (this.laid) return this.laid;
    this.laid = this.contactMaterial().clone();
    this.laid.polygonOffset = false;
    return this.laid;
  }

  /** The one on the room's floor: in the OPAQUE pass (not `transparent`, blended all the same), where its
   *  mesh's CONTACT_ORDER puts it between the floors and what stands on them. */
  private floored: MeshBasicMaterial | null = null;
  private floorContact(): MeshBasicMaterial {
    if (this.floored) return this.floored;
    const mat = (this.floored = this.contactMaterial().clone());
    mat.transparent = false;
    mat.blending = CustomBlending;
    mat.blendEquation = AddEquation;
    mat.blendSrc = SrcAlphaFactor;
    mat.blendDst = OneMinusSrcAlphaFactor;
    // The canvas stays opaque under it (the note on `cutOut`).
    mat.blendSrcAlpha = ZeroFactor;
    mat.blendDstAlpha = OneFactor;
    return mat;
  }

  /** How dark every contact shadow is (scene-rules.ts CONTACT_BY_MOOD) — written in place, no
   *  recompile. True when it changed and there is a contact to show it. */
  setContact(level: number): boolean {
    if (level === this.contactLevel) return false;
    this.contactLevel = level;
    // No map = Node (the smoke check): the sheet stays pinned at opacity 0, so the level is only kept.
    for (const mat of [this.contact, this.laid, this.floored]) if (mat?.map) mat.opacity = level;
    return this.contact !== null;
  }

  /** The depth a SEE-THROUGH surface casts into the shadow map (scene-rules.ts `shadowShare`): three's
   *  own depth program with its alpha hash on and the share as its alpha, so that share of the
   *  surface's texels stop the light — a partial shadow the PCF filter softens, not a solid disc.
   *  One material per rounded share and ONE program for all of them (`customProgramCacheKey`; the
   *  share is a uniform). Undefined for a surface whose shadow is solid: three's own depth material. */
  private shadowDepths = new Map<number, MeshDepthMaterial>();

  shadowDepth(ref: MaterialRef): MeshDepthMaterial | undefined {
    const share = shadowShare(ref);
    if (share === null) return undefined;
    const hit = this.shadowDepths.get(share);
    if (hit) return hit;
    const mat = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, alphaHash: true });
    mat.userData.shadowShare = share;
    mat.onBeforeCompile = (shader) => {
      const patched = withShadowShare(shader.fragmentShader);
      if (patched === null) {
        if (process.env.NODE_ENV !== "production") console.warn(`scene-materials: the depth shader has no "${SHADOW_SHARE_ANCHOR}" - see-through glass casts a solid shadow`);
        return;
      }
      shader.uniforms.shadowShare = { value: share };
      shader.fragmentShader = patched;
    };
    mat.customProgramCacheKey = () => "see-through-depth";
    this.shadowDepths.set(share, mat);
    return mat;
  }

  /** The emitters' halo, drawn once. */
  haloMap(): CanvasTexture | null {
    if (this.halo === undefined) this.halo = haloTexture();
    return this.halo;
  }

  dispose(): void {
    for (const m of this.materials.values()) m.dispose();
    this.materials.clear();
    this.contact?.dispose();
    this.laid?.dispose();
    this.laid = null;
    this.contact = null;
    for (const m of this.cuts.values()) m.dispose();
    this.cuts.clear();
    for (const m of this.vessels.values()) m.dispose();
    this.vessels.clear();
    this.metals.clear();
    for (const m of this.shadowDepths.values()) m.dispose();
    this.shadowDepths.clear();
    // A picture still on its way dresses nothing after this, and makes nothing (no canvas, no bleed).
    for (const p of this.pictures.values()) {
      p.waiting.clear();
      p.makes.clear();
    }
    this.pictures.clear();
    this.wearers.clear();
    this.glows.clear();
    this.bounces.clear();
    this.washes.clear();
    this.lits.clear();
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    for (const f of this.fringes.values()) {
      f?.map.dispose();
      f?.alpha.dispose();
    }
    this.fringes.clear();
    for (const c of this.crafts.values()) for (const t of [c?.map, c?.height, c?.normal, c?.glow]) t?.dispose();
    this.crafts.clear();
    this.halo?.dispose();
    this.halo = undefined;
  }
}
