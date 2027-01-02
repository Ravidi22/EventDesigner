// A FIRE TROUGH OF CANDLES, as in Alik's photograph (2027-01-02): a low box of white painted boards down
// the middle of a long table, heaped with river stones — white, cream, grey and sand, no two alike — and a
// close row of votives in clear glasses sunk among them, lighting the stones round each. Where everything
// lies is lib/catalog/fire.ts `fireLayout`, the plan's too.
//
// A trough is hundreds of stones, and a hall has a trough on every table: the stones are STONE_FORMS ×
// their colours, each one geometry shared by the whole room, `fine` so that far ones are drawn simpler.
//
// Pure. Run: npm run check:items
import { CUP, STONE_FORMS, TROUGH_BOARD_MM, TROUGH_PAINT, fireDefaults, fireLayout, type FireSpec } from "@/lib/catalog/fire";
import type { ItemBuild } from "./collect";
import { ENVELOPE, emissiveMaterial, glassMaterial } from "./materials";
import { type MaterialRef, type NodeTag, type Part, type Vec3, transform, vec3 } from "./types";

/** What shows between the stones is the heap's own dark: near black, or the candlelight turns it gold. */
const BED = "#060505";
/** Wax with its flame in it, lit from within as a shade is (`lit`: by the mood, so it is pale by day) and
 *  hottest at its melted top. Never `emissive`: that is not tone-mapped, so one wax is orange by day and,
 *  a hand's breadth under its own real light, lemon by night. */
const WAX: MaterialRef = { kind: "lit", colour: "#ffe0c6" };
const HOT_WAX = "#ffc878";
/** The same heat all over it: reaching far past its one height. */
const POOL: MaterialRef = { kind: "lit", colour: "#ffdcb4", hot: { colour: "#ffd694", zMm: 50, mm: 400 } };
/** What each candle glows with: peach through its wax and glass, where a bare flame (ENVELOPE.flame) is yellow. */
const GLOW = { colour: "#ffa868", strength: 0.5, radiusMm: 60 };
/** The real light they give the stones and the table: one for every three, held over the row and faint, or the
 *  white stones at its foot burn flat. So weak an emitter draws no glow of its own in the air. */
const LIGHT = { colour: "#ffcf9c", strength: 0.045, radiusMm: 60, upMm: 110, every: 3 };
const GLASS: MaterialRef = { ...glassMaterial(), glass: "clear-wall", thin: true };

const wave = (v: number) => Math.sin(v * 127.1) * 43758.5453 - Math.floor(Math.sin(v * 127.1) * 43758.5453);

const RINGS = 9;
const SIDES = 14;

/** A river stone, its underside at 0: a ball pulled out of true by broad swells of its own, then worn flat
 *  in a few places, as tumbling wears one — an egg is what no river stone is. */
function stone(form: number, size: number): Part {
  const f = STONE_FORMS[form];
  const own = (k: number) => wave(form * 13 + k);
  const swell = [0.12, 0.09, 0.06, 0.035].map((amp, k) => ({ amp: amp * (0.6 + 0.8 * own(k)), round: k + 1, at: own(k + 40) * Math.PI * 2, lean: (own(k + 80) - 0.5) * 2.6 }));
  const worn = Array.from({ length: 7 }, (_, k) => {
    const [a, z] = [((k + own(k + 120) * 0.8) / 7) * Math.PI * 2 * 2, own(k + 160) * 1.5 - 0.6];
    const l = Math.hypot(1, z);
    return { x: Math.cos(a) / l, y: Math.sin(a) / l, z: z / l, at: 0.72 + 0.16 * own(k + 200) };
  });
  const rows: Vec3[][] = Array.from({ length: RINGS }, (_, j) => {
    const up = -Math.PI / 2 + 0.003 + ((Math.PI - 0.006) * j) / (RINGS - 1);
    return Array.from({ length: SIDES }, (_, i) => {
      const a = (i / SIDES) * Math.PI * 2;
      const [out, z] = [Math.cos(up), Math.sin(up)];
      const k = 1 + swell.reduce((sum, s) => sum + s.amp * Math.cos(s.round * a + s.at + s.lean * z), 0) * out;
      const p = { x: Math.cos(a) * out * k, y: Math.sin(a) * out * k, z };
      for (const w of worn) {
        const over = p.x * w.x + p.y * w.y + p.z * w.z - w.at;
        if (over > 0) for (const c of ["x", "y", "z"] as const) p[c] -= w[c] * over * 0.8;
      }
      return vec3(p.x * f.a * size, p.y * f.b * size, (1 + p.z) * f.c * size);
    });
  });
  return { shape: "sheet", closed: true, rows, at: vec3(0, 0, 0), piece: "frame" };
}

/** A votive in its glass, its foot at 0: a thick-footed straight glass, the wax low in it and lit through
 *  from above by its own flame. */
function votive(r: number): Part[] {
  const k = r / CUP.r;
  const h = CUP.h * k;
  const wax = h * 0.64;
  return [
    { shape: "lathe", profile: [{ r: 0, z: 0 }, { r: r * 0.94, z: 0 }, { r, z: 4 * k }, { r, z: h - 1 }, { r: r - 1 * k, z: h }, { r: r - 2.2 * k, z: h - 1 }, { r: r - 2.2 * k, z: 6 * k }, { r: 0, z: 6 * k }], at: vec3(0, 0, 0), segments: 24, material: GLASS, piece: "guards", notShell: true },
    { shape: "lathe", profile: [{ r: 0, z: 7 * k }, { r: r - 3 * k, z: 7 * k }, { r: r - 3 * k, z: wax }, { r: r * 0.5, z: wax - 1.5 * k }, { r: 0, z: wax - 2.5 * k }], at: vec3(0, 0, 0), segments: 20, material: { ...WAX, hot: { colour: HOT_WAX, zMm: Math.round(wax), mm: Math.round(30 * k) } }, piece: "candles" },
    // Its melted top, lit by the flame over it.
    { shape: "cylinder", rTop: r - 4 * k, rBottom: r - 4 * k, h: 1, at: vec3(0, 0, wax - 0.5), segments: 20, material: POOL, piece: "candles" },
    { shape: "cylinder", rTop: 0.8 * k, rBottom: 0.8 * k, h: 7 * k, at: vec3(0, 0, wax - 2.5 * k), segments: 5, material: { colour: "#3a2a1c", kind: "matte" }, piece: "candles" },
    { shape: "lathe", profile: [{ r: 0, z: 0 }, { r: 3 * k, z: 3 * k }, { r: 3.8 * k, z: 7 * k }, { r: 2.4 * k, z: 14 * k }, { r: 0, z: 23 * k }], at: vec3(0, 0, wax + 2 * k), segments: 10, material: emissiveMaterial(ENVELOPE.bulb), piece: "candles" },
  ];
}

/** The trough `L` along x and `D` across, its boards in the row's `material`, or painted in its own colour
 *  (white when it has none). */
export function candleTroughBody(L: number, D: number, spec: FireSpec | undefined, material: MaterialRef | undefined, colour: string | undefined, tag: NodeTag): ItemBuild {
  const lay = fireLayout(L, D, false, spec);
  const H = lay.bodyH;
  const t = TROUGH_BOARD_MM;
  const board = (w: number, d: number, x: number, y: number): Part => ({ shape: "box", w, d, h: H, at: vec3(x, y, 0), bevelMm: 1.5 });
  const b: ItemBuild = {
    material: material ?? { colour: colour ?? TROUGH_PAINT, kind: "matte" },
    parts: [
      ...[-1, 1].map((s) => board(L - 2 * t, t, 0, s * (D / 2 - t / 2))),
      // The end boards close it, over the long ones' ends.
      ...[-1, 1].map((s) => board(t, D, s * (L / 2 - t / 2), 0)),
      { shape: "box", w: L - 2 * t, d: D - 2 * t, h: Math.max(8, H * 0.15), at: vec3(0, 0, 0), material: { colour: BED, kind: "matte" }, piece: "frame" },
    ],
    instanced: [],
    emitters: [],
  };
  const size = Math.max(8, spec?.stoneSizeMm ?? fireDefaults("candles").stoneSizeMm);
  for (const s of lay.stones) {
    const form = s.form ?? 0;
    const tone = s.colour ?? lay.colour;
    b.instanced.push({ key: `river-stone:${form}:${size}:${tone}`, parts: [stone(form, size)], material: { colour: tone, kind: "matte", pattern: { kind: "velvet" } }, tag, castShadow: false, fine: true, at: { ...transform(vec3(s.x, s.y, s.z ?? 0), s.deg ?? 0), tiltDeg: s.tiltDeg ?? 0 } });
  }
  const cup = votive(lay.cupR);
  const k = lay.cupR / CUP.r;
  lay.cups.forEach((c, i) => {
    b.instanced.push({ key: `votive:${Math.round(lay.cupR * 10)}`, parts: cup, material: GLASS, tag, castShadow: false, fine: true, at: transform(vec3(c.x, 0, c.z), 0) });
    const flame = c.z + CUP.h * k * 0.8;
    b.emitters.push({ at: vec3(c.x, 0, flame), radiusMm: GLOW.radiusMm * k, colour: GLOW.colour, strength: GLOW.strength, glowOnly: true });
    if (i % LIGHT.every === Math.min(1, lay.cups.length - 1)) b.emitters.push({ at: vec3(c.x, 0, flame + LIGHT.upMm), radiusMm: LIGHT.radiusMm, colour: LIGHT.colour, strength: LIGHT.strength });
  });
  return b;
}
