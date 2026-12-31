// A SKIN OF CUT CRYSTAL over a turned shape: what a basket, a studded ball and a prism chandelier are really
// made of. A see-through lathe in the same outline reads as one milky shell however it is shaded, because
// there is nothing in it for a lamp to break on (Alik's three examples, 2026-12-31).
// Long form: docs/decisions/scene-3d.md "Crystal is stones, never a shell".
//
// PURE. Run: npm run check:scene-gems
import type { ItemBuild } from "./collect";
import { hashOf } from "./part-forms";
import { barDrop, beadString, octagonBead, prismDrop, roundBead } from "./gems";
import type { PartKey } from "@/lib/catalog/part-registry";
import { type MaterialRef, tagged, vec3, type Part, type Vec3 } from "./types";

export interface Point2 {
  r: number;
  z: number;
}

/** A traced outline as the curve it was traced from: every traced point stays, and `per` steps go between two of
 *  them (Catmull-Rom, held between its neighbours so a belly never swells past what was traced). A corner that is
 *  meant to be sharp is two outlines. */
export function curved(profile: readonly Point2[], per = 6): Point2[] {
  if (profile.length < 3) return [...profile];
  const at = (i: number) => profile[Math.max(0, Math.min(profile.length - 1, i))];
  const out: Point2[] = [];
  const spline = (a: number, b: number, c: number, d: number, t: number) => {
    const v = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    return Math.min(Math.max(b, c), Math.max(Math.min(b, c), v));
  };
  for (let i = 0; i < profile.length - 1; i++)
    for (let k = 0; k < per; k++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      out.push({ r: spline(a.r, b.r, c.r, d.r, k / per), z: spline(a.z, b.z, c.z, d.z, k / per) });
    }
  out.push({ ...profile[profile.length - 1] });
  return out;
}

/** Walks an outline by its own length: where the point `s` along it is, and how it leans there. */
function walk(profile: readonly Point2[]): { length: number; at: (s: number) => Point2 & { leanDeg: number } } {
  const along = [0];
  for (let i = 1; i < profile.length; i++) along.push(along[i - 1] + Math.hypot(profile[i].r - profile[i - 1].r, profile[i].z - profile[i - 1].z));
  return {
    length: along[along.length - 1],
    at: (s) => {
      let i = 1;
      while (i < profile.length - 1 && along[i] < s) i++;
      const [a, b] = [profile[i - 1], profile[i]];
      const t = Math.min(1, Math.max(0, (s - along[i - 1]) / Math.max(1e-6, along[i] - along[i - 1])));
      return { r: a.r + (b.r - a.r) * t, z: a.z + (b.z - a.z) * t, leanDeg: (Math.atan2(a.r - b.r, Math.max(1e-6, Math.abs(b.z - a.z))) * 180) / Math.PI };
    },
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const onRing = (r: number, a: number, z: number): Vec3 => vec3(round2(r * Math.cos(a)), round2(r * Math.sin(a)), round2(z));

/** What a wire's key begins with, so a frame's finish finds it (./overhead.ts). */
export const WIRE_KEY = "wire:";

/** One wire down an outline, `count` times round it: one shape turned about the axis, never `count` of them. `swirlDeg`
 *  carries it that far round on its way (a basket's leaning strips, a rope cage). */
export function wires(b: ItemBuild, line: readonly Point2[], at: Vec3, how: { count: number; mm: number; material: MaterialRef; piece: PartKey; turn?: number; swirlDeg?: number }): void {
  const swirl = ((how.swirlDeg ?? 0) * Math.PI) / 180;
  const points = line.map((p, i) => onRing(p.r, (swirl * i) / Math.max(1, line.length - 1), p.z));
  const part = tagged(how.piece, { shape: "tube", points, r: how.mm, at: vec3(0, 0, 0), radialSegments: 4, smooth: false, material: how.material } as Part);
  const key = `${WIRE_KEY}${hashOf(JSON.stringify([points, how.mm, how.material, how.piece]))}`;
  for (let i = 0; i < how.count; i++)
    b.instanced.push({ key, parts: [part], material: how.material, tag: { type: "item" }, castShadow: false, fine: true, at: { at, rotationDeg: round2(((i + (how.turn ?? 0)) / how.count) * 360) } });
}

/** A wire hoop: four sides, not a torus's dozen. A basket has some fifty of them, a millimetre and a half thick. */
export const hoop = (r: number, mm: number, at: Vec3, material: MaterialRef): Part =>
  tagged("frame", { shape: "tube", points: Array.from({ length: 32 }, (_, i) => onRing(r, (i / 32) * 2 * Math.PI, 0)), r: mm, at, closed: true, smooth: false, radialSegments: 4, material } as Part);

export interface Studding {
  /** How many stones go round where it is widest. Halved where they would grow too small. */
  round: number;
  crystal: MaterialRef;
  /** The strings up and the hoops round, between the stones; absent = the stones alone. */
  wire?: MaterialRef;
  wireMm?: number;
  piece?: PartKey;
  /** A stone's width as a share of its window. */
  fill?: number;
  /** Stones smaller than this are not set: every second string stops there. */
  leastMm?: number;
}

/** A turned shape set all over with cut stones in a frame of strings and hoops: `profile` (mm) up from `at`. */
export function studded(b: ItemBuild, profile: readonly Point2[], at: Vec3, how: Studding): void {
  const path = walk(profile);
  const wide = Math.max(...profile.map((p) => p.r));
  const widest = (2 * Math.PI * wide) / how.round;
  const least = how.leastMm ?? widest * 0.55;
  const wireMm = how.wireMm ?? 1.6;
  const countAt = (r: number) => {
    let n = how.round;
    while (n > 8 && (2 * Math.PI * r) / n < least) n = Math.round(n / 2);
    return n;
  };
  const strings: { n: number; from: number; to: number }[] = [];
  const hoops: number[] = [0];
  let s = 0;
  while (s < path.length - least * 0.4) {
    const n = countAt(path.at(s + least / 2).r);
    const cell = Math.min(widest, Math.max(least, (2 * Math.PI * path.at(s + least / 2).r) / n));
    const p = path.at(Math.min(path.length, s + cell / 2));
    // Sizes go in two-millimetre steps, so a whole chandelier is a handful of shapes.
    const stone = Math.max(2, Math.round((cell * (how.fill ?? 0.92)) / 2 / 1) * 1);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 2 * Math.PI;
      const q = onRing(p.r, a, p.z);
      b.instanced.push(octagonBead(stone, { at: vec3(q.x + at.x, q.y + at.y, q.z + at.z), material: how.crystal, piece: how.piece ?? "crystal", leanDeg: p.leanDeg, twistDeg: 26, ...(at.x || at.y ? { outDeg: (a * 180) / Math.PI } : {}) }));
    }
    const last = strings[strings.length - 1];
    const to = Math.min(path.length, s + cell);
    if (last && last.n === n) last.to = to;
    else strings.push({ n, from: s, to });
    hoops.push(to);
    s = to;
  }
  if (!how.wire) return;
  for (const h of hoops) {
    const p = path.at(h);
    if (p.r > wireMm * 3) b.parts.push(hoop(p.r, wireMm, vec3(at.x, at.y, at.z + p.z), how.wire));
  }
  for (const { n, from, to } of strings) {
    const steps = Math.max(2, Math.ceil((to - from) / widest));
    wires(b, Array.from({ length: steps + 1 }, (_, k) => path.at(from + ((to - from) * k) / steps)), at, { count: n, mm: wireMm * 0.8, material: how.wire, piece: "frame" });
  }
}

/** Fine chains or strings of beads hung side by side along a turned outline: `count` of them round it, each its own
 *  line, so the gaps between them show the lamp behind. `beadMm` threads round beads that wide on every one. */
export function strands(b: ItemBuild, profile: readonly Point2[], at: Vec3, how: { count: number; mm: number; material: MaterialRef; beadMm?: number; piece?: PartKey; turn?: number }): void {
  const path = walk(profile);
  const piece = how.piece ?? "crystal";
  const steps = Math.min(16, Math.max(4, profile.length));
  wires(b, Array.from({ length: steps + 1 }, (_, k) => path.at((path.length * k) / steps)), at, { count: how.count, mm: how.mm, material: how.material, piece, turn: how.turn });
  if (!how.beadMm) return;
  for (let i = 0; i < how.count; i++) {
    const a = ((i + (how.turn ?? 0)) / how.count) * 2 * Math.PI;
    const n = Math.max(1, Math.floor(path.length / (how.beadMm * 1.06)));
    for (let k = 0; k < n; k++) {
      const p = path.at(((k + 0.5) / n) * path.length);
      const q = onRing(p.r, a, p.z);
      b.instanced.push(roundBead(how.beadMm / 2, { at: vec3(q.x + at.x, q.y + at.y, q.z + at.z), material: how.material, piece }));
    }
  }
}

export interface PrismTier {
  r: number;
  /** The hoop the prisms hang from. */
  z: number;
  lenMm: number;
}

/** Tiers of bell-cut prisms, each hung from its hoop over the one below: no tier shows the empty middle, since a
 *  second row hangs behind the gaps of the first. */
export function prismTiers(b: ItemBuild, tiers: readonly PrismTier[], widthMm: number, crystal: MaterialRef, hoopM: MaterialRef, hoopMm = 3): void {
  tiers.forEach((t, k) => {
    b.parts.push(hoop(t.r, hoopMm, vec3(0, 0, t.z), hoopM));
    const rows: [number, number][] = [[t.r, 0], ...(t.r > widthMm * 2.2 ? [[t.r - widthMm * 0.8, 0.5] as [number, number]] : [])];
    for (const [r, shift] of rows) {
      const n = Math.max(5, Math.round((2 * Math.PI * r) / (widthMm * 1.04)));
      for (let i = 0; i < n; i++) b.instanced.push(prismDrop(widthMm, t.lenMm, { at: onRing(r, ((i + shift + (k % 2) * 0.5) / n) * 2 * Math.PI, t.z - 2), material: crystal, piece: "crystal" }));
    }
  });
}

/** What hangs side by side round a hoop: glass bars, bell-cut prisms or strings of beads. */
export interface Curtain {
  r: number;
  z: number;
  lenMm: number;
  widthMm: number;
  hang: "bar" | "prism" | "beads";
  material: MaterialRef;
  /** How much longer and shorter its pieces run, as a share of `lenMm` (a ragged hem). */
  ragged?: number;
  /** A second row behind the gaps of the first. Default true. */
  backed?: boolean;
  piece?: PartKey;
}

/** A stone hung from a point, by its kind. */
const hung = (c: Pick<Curtain, "hang" | "widthMm" | "material" | "piece">, at: Vec3, len: number) => {
  const place = { at, material: c.material, piece: c.piece ?? ("crystal" as const) };
  return c.hang === "bar" ? barDrop(c.widthMm, len, place) : c.hang === "prism" ? prismDrop(c.widthMm, len, place) : beadString(c.widthMm, len, Math.max(2, Math.round(len / (c.widthMm * 1.15))), place);
};

/** Its length in five steps, so a ragged curtain is five shapes and not hundreds. */
const raggedLen = (c: Curtain, i: number) => c.lenMm * (1 + (c.ragged ?? 0) * (((i * 7) % 5) / 2 - 1));

/** A curtain of pieces round a hoop. */
export function curtain(b: ItemBuild, c: Curtain): void {
  const rows: [number, number][] = [[c.r, 0], ...(c.backed !== false && c.r > c.widthMm * 3 ? [[c.r - c.widthMm * 0.9, 0.5] as [number, number]] : [])];
  for (const [r, shift] of rows) {
    const n = Math.max(4, Math.round((2 * Math.PI * r) / (c.widthMm * 1.12)));
    for (let i = 0; i < n; i++) b.instanced.push(hung(c, onRing(r, ((i + shift) / n) * 2 * Math.PI, c.z), raggedLen(c, i + shift * 6)));
  }
}

/** …and along a line of points (a rectangle's edge, a winding ribbon), a piece at each. */
export function curtainAlong(b: ItemBuild, points: readonly Vec3[], c: Omit<Curtain, "r" | "z">): void {
  points.forEach((q, i) => b.instanced.push(hung(c, vec3(round2(q.x), round2(q.y), round2(q.z)), raggedLen({ ...c, r: 0, z: 0 }, i))));
}

/** A LEADED GLASS shade: the outline in panes, `round` of them round it and one row for every colour row, each
 *  pane its own lit glass, with the lead between them. `colours[row][k % length]` from the foot up. */
export function leaded(b: ItemBuild, profile: readonly Point2[], at: Vec3, round: number, colours: readonly (readonly string[])[], lead: MaterialRef, leadMm = 2): void {
  const path = walk(profile);
  const rowH = path.length / colours.length;
  colours.forEach((row, j) => {
    const s = [0, 0.5, 1].map((t) => path.at((j + t) * rowH));
    for (let i = 0; i < round; i++) {
      const rows = s.map((p) => [0, 0.5, 1].map((t) => onRing(p.r, ((i + t) / round) * 2 * Math.PI, p.z)));
      b.parts.push(tagged("globes", { shape: "sheet", rows, at, material: { colour: row[i % row.length], kind: "lit" } } as Part));
    }
    if (j > 0) b.parts.push(tagged("frame", { shape: "torus", r: s[0].r, tube: leadMm, at: vec3(at.x, at.y, at.z + s[0].z), segments: 40, material: lead } as Part));
  });
  const steps = colours.length * 2;
  wires(b, Array.from({ length: steps + 1 }, (_, k) => path.at((path.length * k) / steps)).map((p) => ({ r: p.r + leadMm * 0.3, z: p.z })), at, { count: round, mm: leadMm * 0.8, material: lead, piece: "frame" });
}
