// A lamp's construction beyond its turned body (2026-11-25, the supplier gaps round 4 — spec §6): Sami's
// lamps are box shades and hexagons, fringed and trimmed and pleated, floor lamps with an arc or three
// heads, wall lamps, totems of stacked globes, bare bulbs on a stand. One field, `MapAppearance.lamp`,
// the ChandelierSpec pattern: ABSENT = the lamp it always was, to the digit; `lampPatch` stores only
// what differs. The 3D builds it (lib/scene/items.ts lampBody); the plan keeps the shade seen from
// above.
import type { MapAppearance } from "./types";
import type { Grain } from "./finish";

export type LampArms = "tree" | "side" | "arc";

/** Bespoke 3D architectural forms for lamps, wall sconces, and chandeliers/pendants whose silhouette
 *  cannot be expressed by a single revolved lathe. Absent = standard recipe. */
export type LampForm =
  // Floor & table lamps (lamps.ts)
  | "double-empire"
  | "gooseneck-globes"
  | "fortuny-tripod"
  | "palm-tree"
  | "antler-sconce"
  | "antler-floor"
  | "mannequin-leg"
  | "bulb-wall"
  | "wire-pyramid"
  | "industrial-tower"
  | "laser-scrolls"
  | "double-rod-bridge"
  | "stacked-discs"
  | "oval-cylinder"
  | "double-drum"
  | "hanging-arm"
  | "ebony-block"
  | "side-diamond"
  | "shepherd-twin"
  | "standing-chandelier"
  | "street-post"
  | "vianna-totem"
  | "glass-rods-base"
  | "open-cone-rings"
  | "crystal-column"
  | "table-birdcage"
  | "moroccan-stand"
  | "branching-tripod"
  | "feather-drum"
  | "crystal-drum-lamp"
  | "garden-bollard"
  | "rope-arc"
  | "tiered-rings-lamp"
  | "square-wood-lamp"
  | "wire-cage-lamp"
  | "pillar-column"
  | "turkish-mosaic"
  | "brasserie-table"
  | "antique-mirror"
  | "mirror-sphere-floor"
  // Wall sconces (lamps.ts)
  | "wall-frame"
  | "wall-waterfall"
  | "wall-swarovski-lattice"
  | "wall-jewelled"
  | "wall-coach"
  | "wall-candelabra"
  | "wall-half-rods"
  | "wall-moroccan"
  | "wall-globe-stem"
  | "wall-linestra"
  | "wall-coolie"
  // Chandeliers & pendants (overhead.ts)
  | "barrel-vault"
  | "bamboo-canoe"
  | "rect-fabric-box"
  | "wood-birdcage"
  | "lotus-petals"
  | "thai-scoop"
  | "cricket-whisk"
  | "jungle-cages"
  | "tube-forest"
  | "fan-guard"
  | "carpentry-frame"
  | "sea-lamp"
  | "chateau-lantern"
  | "armillary-ball"
  | "scroll-leaf-cage"
  | "viking-tray"
  | "opal-swags"
  | "moroccan-cluster"
  | "bamboo-crown"
  | "bakara-cage"
  | "antler-chandelier"
  | "floating-candle"
  | "victorian-lantern"
  | "fairy-curtain"
  | "crystal-mini-pendant"
  | "flower-ceiling-chand"
  | "festoon-string"
  | "molecule-branch"
  | "architect-spider"
  | "lens-hoop"
  | "orbit-bulbs"
  | "tiffany-ring"
  | "bamboo-crescent"
  | "bamboo-field"
  | "sleeper-beam"
  | "edison-wheel"
  | "clam-shell"
  | "starburst-discs"
  | "snail-veneer"
  | "gem-cage"
  | "moroccan-pierced"
  | "opal-cascada"
  | "brasserie-globe"
  | "disco-ball"
  | "crystal-studded-ball"
  | "dior-strap-drum"
  | "boho-shade"
  | "velora-petals"
  | "pearl-empire-bell"
  | "renaissance-basket"
  /** A candelabrum, not a lamp: פמוט ריקו (lib/scene/rico.ts), read by the candlestick recipe. */
  | "rico-candelabrum"
  /** The armed pieces measured off their photographs (lib/scene/crystal-arms.ts): two chandeliers, two candlesticks. */
  | "maria-theresa"
  | "iron-gold"
  | "crystal-candelabrum"
  | "east-candlestick"
  | "crystal-candle-ball"
  | "led-tree"
  | "beaded-bell"
  | "prism-cascade"
  | "bamboo-specialty"
  | "woven-shade" | "cloth-shade" | "arm-chandelier" | "traced"
  | "tassel-hoop"
  | "macrame-tiers"
  | "wood-bead-isla"
  | "melted-glass"
  | "totem-rod"
  | "glass-chimney"
  | "glass-bell-tassel"
  | "trio-cluster"
  | "wisteria-hoop";

export interface LampBand {
  /** Fraction 0..1 of shade height where band starts. */
  z: number;
  /** Fraction 0..1 of shade height for band height. */
  h: number;
  colour: string;
  /** The band's own cloth, drawn in the room only (lib/scene/types.ts ScenePattern): "linen" a woven
   *  linen / burlap with its slubs and flecks, "floral" a small flower print on the band's colour (Sami
   *  034 כריסטופר, Ravid SRV1 2026-12-27: "the correct material & pattern"). Absent = the plain band. */
  pattern?: LampBandPattern;
}

export type LampBandPattern = "linen" | "floral";
export const LAMP_BAND_PATTERNS: readonly LampBandPattern[] = ["linen", "floral"];

/** A shade's own cloth, drawn in the room only (lib/scene/types.ts ClothPrintPattern — wave 1,
 *  2026-12-28): "linen" a woven linen (Sami 067 קובייה קאנטרי: "the texture should be בד"), "crinkle"
 *  fine vertical crinkle pleats (Sami 003 בייבי מסה), "velvet" a crushed velvet's pile (Sami 068 CABARET
 *  אדום, wave 2). Absent = the plain shade. */
export type LampCloth = "linen" | "crinkle" | "velvet";
export const LAMP_CLOTHS: readonly LampCloth[] = ["linen", "crinkle", "velvet"];

export interface LampPlinth {
  shape: "round" | "square" | "hex" | "claw";
  colour?: string;
  hMm?: number;
  wFrac?: number;
}

export interface LampSpec {
  /** 4, 6 or 8: the shade (and a turned base) is that polygon, flat-faced; absent = round. */
  sides?: number;
  /** Strands round the shade's lower rim, `lengthMm` long, in their own colour (else the trim's,
   *  else the shade's). */
  fringe?: { lengthMm: number; colour?: string };
  /** Second fringe layer (double/triple-tier boho shades). */
  fringe2?: { lengthMm: number; colour?: string };
  /** A band of colour at the shade's top and bottom rims (#rrggbb). */
  trim?: string;
  /** The shade pleated (a plissé shade). */
  pleats?: boolean;
  /** Custom pleat depth in mm (for deep accordion / knife pleats). */
  pleatDepth?: number;
  /** 2–12 heads, each a smaller copy of the shade on its own arm. */
  heads?: number;
  /** How the heads are carried: round the stem (tree), one arm out to the side, or an arc over. */
  arms?: LampArms;
  /** "wall": a wall lamp — a backplate at its back (−y), its arm out, hung `mountMm` above the floor. */
  mount?: "wall";
  mountMm?: number;
  /** 2–6 shades (or globes) stacked up the stem — a totem. */
  stack?: number;
  /** No shade: the bulb on its socket IS the lamp. */
  bare?: boolean;
  /** "tripod": three leaning legs from the shade's foot to the floor in place of the stem and foot
   *  (the hard pass of 2026-11-26 — Sami's tripod floor lamps). Absent = the stem on its foot. */
  base?: "tripod";
  /** Bespoke 3D architectural form for specialty fixtures. */
  form?: LampForm;
  /** Sub-variant tag for parameterized forms. */
  variant?: string;
  /** Horizontal decorative bands around a shade. */
  bands?: LampBand[];
  /** Vertical piped ribs / panel seams along a shade. */
  ribs?: { count: number; colour?: string; widthMm?: number };
  /** Scalloped / pointed lower hem with optional piping & tassels. */
  scallop?: { count: number; depthMm?: number; colour?: string; tassels?: string };
  /** Top cylindrical fabric/fringed collar (Cabaret, Bella Vista). */
  collar?: { hFrac?: number; colour?: string; fringe?: boolean };
  /** Warm interior glow / lit bottom diffuser. */
  glow?: boolean;
  /** Base plinth / stepped foot / claw feet. */
  plinth?: LampPlinth;
  /** Visible neck rod / collar between base and shade. */
  neck?: { colour?: string; hFrac?: number };
  /** Amphora / urn side handles. */
  handles?: "loop" | "scroll" | "lug";
  /** Surface relief on a lamp base. */
  baseRelief?: "fluted" | "ribbed" | "hammered" | "cut" | "faceted" | "spiral";
  /** Specialized shade wall style. `smocked-pleats`: vertical pleats pinched into V's (the ברברה table lamp, wave 2 2026-12-28). */
  shadeKind?: "pleated" | "origami" | "feathers" | "smocked" | "smocked-pleats" | "mesh" | "cane" | "vertical-slats";
  /** Upgraded smooth tube S-scroll arms / crystal crown / empire perimeter candle arms. */
  armStyle?: "scroll" | "rococo" | "candle-ring" | "empire-arms";
  /** Open wire/bamboo cage construction style. */
  cageStyle?: "vertical" | "diamond" | "hex" | "flat-strap" | "mesh";
  /** Shoulder-to-shoulder dense prism/crystal/bead packing. */
  dense?: boolean;
  /** Suppress extra bottom finial tail on prism cascades. */
  noTail?: boolean;
  /** Glowing inner cylinder inside a wire cage. */
  innerShade?: { colour?: string; hFrac?: number; rFrac?: number };
  /** Secondary accent colour (lining, hardware, beads, jewels). */
  accentColour?: string;
  /** Solid closed diffuser disc at bottom of drum/accordion shade. */
  diffuser?: boolean;
  /** The shade's own cloth (LampCloth), on a pendant's shade; absent = the plain shade. */
  cloth?: LampCloth;
  /** A WOODEN base drawn as solid timber with its grain (Sami 158 BIANCA, wave 2b 2026-12-28 — Ravid:
   *  "the wood mark on the leg is missing"): the room only, read where the base is wood; absent = the
   *  base as it was. */
  baseGrain?: Grain;
}

export const LAMP_SIDES = [0, 4, 6, 8] as const;
export const LAMP_SIDES_LABEL: Record<number, string> = { 0: "עגול", 4: "מרובע", 6: "משושה", 8: "מתומן" };
export const LAMP_ARMS: LampArms[] = ["tree", "side", "arc"];
export const LAMP_ARMS_LABEL: Record<LampArms, string> = { tree: "סביב העמוד", side: "זרוע לצד", arc: "קשת" };
export const WALL_MOUNT_MM = 1600;
export const FRINGE_MM = 60;

const HEX = /^#[0-9a-fA-F]{6}$/;
const int = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : undefined);
const num = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined);
const hex = (v: unknown): string | undefined => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : undefined);

/** The row's lamp spec, cleaned; undefined when it says nothing. */
export function lampSpecOf(appearance: Pick<MapAppearance, "lamp"> | undefined): LampSpec | undefined {
  const raw = appearance?.lamp as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== "object") return undefined;
  const out: LampSpec = {};
  if (raw.sides === 4 || raw.sides === 6 || raw.sides === 8) out.sides = raw.sides;
  const f = raw.fringe as Record<string, unknown> | undefined;
  if (f && typeof f === "object") {
    const lengthMm = int(f.lengthMm, 10, 600) ?? FRINGE_MM;
    const fc = hex(f.colour);
    out.fringe = { lengthMm, ...(fc ? { colour: fc } : {}) };
  }
  const f2 = raw.fringe2 as Record<string, unknown> | undefined;
  if (f2 && typeof f2 === "object") {
    const lengthMm = int(f2.lengthMm, 10, 600) ?? FRINGE_MM;
    const fc = hex(f2.colour);
    out.fringe2 = { lengthMm, ...(fc ? { colour: fc } : {}) };
  }
  const tc = hex(raw.trim);
  if (tc) out.trim = tc;
  if (raw.pleats === true) out.pleats = true;
  const pd = num(raw.pleatDepth, 1, 30);
  if (pd !== undefined) out.pleatDepth = pd;
  const heads = int(raw.heads, 1, 20);
  if (heads && heads > 1) out.heads = heads;
  if (raw.arms === "side" || raw.arms === "arc") out.arms = raw.arms;
  if (raw.mount === "wall") {
    out.mount = "wall";
    const m = int(raw.mountMm, 300, 3000);
    if (m !== undefined && m !== WALL_MOUNT_MM) out.mountMm = m;
  }
  const stack = int(raw.stack, 1, 6);
  if (stack && stack > 1) out.stack = stack;
  if (raw.bare === true) out.bare = true;
  if (raw.base === "tripod") out.base = "tripod";
  if (typeof raw.form === "string" && raw.form.length > 0) out.form = raw.form as LampForm;
  if (typeof raw.variant === "string" && raw.variant.length > 0) out.variant = raw.variant;
  if (Array.isArray(raw.bands)) {
    const bands: LampBand[] = [];
    for (const b of raw.bands) {
      if (!b || typeof b !== "object") continue;
      const o = b as Record<string, unknown>;
      const z = num(o.z, 0, 1);
      const bh = num(o.h, 0.005, 1);
      const col = hex(o.colour);
      // A pattern only from the list (a row may arrive from the editor); anything else is dropped.
      const pat = LAMP_BAND_PATTERNS.find((p) => p === o.pattern);
      if (z !== undefined && bh !== undefined && col) bands.push({ z, h: bh, colour: col, ...(pat ? { pattern: pat } : {}) });
    }
    if (bands.length) out.bands = bands;
  }
  const ribs = raw.ribs as Record<string, unknown> | undefined;
  if (ribs && typeof ribs === "object") {
    const count = int(ribs.count, 3, 60);
    if (count) {
      const rc = hex(ribs.colour);
      const w = num(ribs.widthMm, 1, 20);
      out.ribs = { count, ...(rc ? { colour: rc } : {}), ...(w !== undefined ? { widthMm: w } : {}) };
    }
  }
  const sc = raw.scallop as Record<string, unknown> | undefined;
  if (sc && typeof sc === "object") {
    const count = int(sc.count, 4, 32);
    if (count) {
      const dm = num(sc.depthMm, 4, 120);
      const scc = hex(sc.colour);
      const tas = hex(sc.tassels);
      out.scallop = { count, ...(dm !== undefined ? { depthMm: dm } : {}), ...(scc ? { colour: scc } : {}), ...(tas ? { tassels: tas } : {}) };
    }
  }
  const col = raw.collar as Record<string, unknown> | undefined;
  if (col && typeof col === "object") {
    const hf = num(col.hFrac, 0.04, 0.45);
    const cc = hex(col.colour);
    out.collar = { ...(hf !== undefined ? { hFrac: hf } : {}), ...(cc ? { colour: cc } : {}), ...(col.fringe === true ? { fringe: true } : {}) };
  }
  if (raw.glow === true) out.glow = true;
  const pl = raw.plinth as Record<string, unknown> | undefined;
  if (pl && typeof pl === "object" && (pl.shape === "round" || pl.shape === "square" || pl.shape === "hex" || pl.shape === "claw")) {
    const pc = hex(pl.colour);
    const hm = num(pl.hMm, 5, 200);
    const wf = num(pl.wFrac, 0.15, 6);
    out.plinth = { shape: pl.shape, ...(pc ? { colour: pc } : {}), ...(hm !== undefined ? { hMm: hm } : {}), ...(wf !== undefined ? { wFrac: wf } : {}) };
  }
  const nk = raw.neck as Record<string, unknown> | undefined;
  if (nk && typeof nk === "object") {
    const nc = hex(nk.colour);
    const hf = num(nk.hFrac, 0.02, 0.35);
    out.neck = { ...(nc ? { colour: nc } : {}), ...(hf !== undefined ? { hFrac: hf } : {}) };
  }
  if (raw.handles === "loop" || raw.handles === "scroll" || raw.handles === "lug") out.handles = raw.handles;
  if (raw.baseRelief === "fluted" || raw.baseRelief === "ribbed" || raw.baseRelief === "hammered" || raw.baseRelief === "cut" || raw.baseRelief === "faceted" || raw.baseRelief === "spiral") out.baseRelief = raw.baseRelief;
  if (raw.shadeKind === "pleated" || raw.shadeKind === "origami" || raw.shadeKind === "feathers" || raw.shadeKind === "smocked" || raw.shadeKind === "smocked-pleats" || raw.shadeKind === "mesh" || raw.shadeKind === "cane" || raw.shadeKind === "vertical-slats") out.shadeKind = raw.shadeKind;
  if (raw.armStyle === "scroll" || raw.armStyle === "rococo" || raw.armStyle === "candle-ring" || raw.armStyle === "empire-arms") out.armStyle = raw.armStyle;
  if (raw.cageStyle === "vertical" || raw.cageStyle === "diamond" || raw.cageStyle === "hex" || raw.cageStyle === "flat-strap" || raw.cageStyle === "mesh") out.cageStyle = raw.cageStyle;
  if (raw.dense === true) out.dense = true;
  if (raw.noTail === true) out.noTail = true;
  const inn = raw.innerShade as Record<string, unknown> | undefined;
  if (inn && typeof inn === "object") {
    const ic = hex(inn.colour);
    const hf = num(inn.hFrac, 0.15, 0.95);
    const rf = num(inn.rFrac, 0.2, 0.95);
    out.innerShade = { ...(ic ? { colour: ic } : {}), ...(hf !== undefined ? { hFrac: hf } : {}), ...(rf !== undefined ? { rFrac: rf } : {}) };
  }
  const ac = hex(raw.accentColour);
  if (ac) out.accentColour = ac;
  if (raw.diffuser === true) out.diffuser = true;
  // A cloth only from the list (a row may arrive from the editor); anything else is dropped.
  const cloth = LAMP_CLOTHS.find((c) => c === raw.cloth);
  if (cloth) out.cloth = cloth;
  if (raw.baseGrain === "limed" || raw.baseGrain === "brushed" || raw.baseGrain === "washed" || raw.baseGrain === "tortoise" || raw.baseGrain === "figured") out.baseGrain = raw.baseGrain;
  return Object.keys(out).length ? out : undefined;
}

/** The spec with `patch` applied; every default (round, no fringe, one head, tree arms, on a table,
 *  one shade, a shade) dropped. Empty = undefined. */
export function lampPatch(current: LampSpec | undefined, patch: Partial<LampSpec>): LampSpec | undefined {
  return lampSpecOf({ lamp: { ...(current ?? {}), ...patch } as MapAppearance["lamp"] });
}

/** Where a wall lamp hangs: its own mount height, else the default. */
export const mountOf = (spec: LampSpec | undefined): number => (spec?.mount === "wall" ? (spec.mountMm ?? WALL_MOUNT_MM) : 0);
