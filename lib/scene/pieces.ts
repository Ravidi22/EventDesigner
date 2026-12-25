// THE PARTS A ROOM BUILT — what the item editor's tree lists (every part a recipe named and the
// one-item scene drew) and the look each was drawn in (its row's swatch), and who a click in the
// viewer names: the part (`Part.piece`, lib/catalog/part-registry.ts) and the body it belongs to.
// The picking itself is the viewer's (components/scene/drawn-bodies.ts pieceOfHit). And which parts
// can take a shape: a turned part's stacks (`turnableParts`), an arm's runs (`rodParts`), the cut parts
// it built (`cutParts`), its shells as built (`shellParts`).
//
// Pure. Run: npm run check:scene-pieces
import { formOf, ridesOf, type PartKey } from "@/lib/catalog/part-registry";
import { cleanRodPath, ROD_MAX_POINTS, shellFieldsOf, shellKeyOfPiece, shellKindOf, type RodPath, type ShellField, type ShellPleats, type ShellSides } from "@/lib/catalog/part-forms";
import { chordFrame } from "@/lib/catalog/rod-path";
import { SYMBOL_BY_CATEGORY } from "@/lib/catalog/symbols";
import type { Point } from "@/lib/design-document/types";
import { instancePoint, solidsOf, type Solid } from "@/lib/build-sheet/solids";
import { viewOf } from "@/lib/build-sheet/project";
import { stackOutline, turnedStacks } from "./part-forms";
import { cutFrames, STOOL_KEY } from "./cut-forms";
import { applyTransform } from "./frame";
import { riddenBy, rodRuns, type RodRun } from "./rod-forms";
import { copyOutline, endRadii, oldRadius, shellCopies } from "./shell-copies";
import { shellKeysOf } from "./shell-forms";
import { asLathe, wallAsBuilt } from "./shell-wall";
import type { RevolvePoint } from "@/lib/catalog/types";
import { vec3, type BodyNode, type MaterialRef, type Part, type Scene, type Vec3 } from "./types";

/** What a click in the viewer landed on: a part, and the body that owns it (`ownerOf`) — a composite's
 *  arrangement has a seat on every chair. */
export type PieceHit = { piece: PartKey; owner: string };

/** Who a body's picks name: the document or venue thing its tag names, else the body itself. */
export const ownerOf = (body: BodyNode): string => body.tag.id ?? body.id;

/** The bodies the viewer draws: those placed at least once. */
const drawn = (scene: Scene): BodyNode[] => scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.instances.length > 0);

/** Every part a recipe named in `scene`, once each. */
export function builtPieces(scene: Scene): Set<PartKey> {
  const out = new Set<PartKey>();
  for (const b of drawn(scene)) for (const p of b.parts) if (p.piece !== undefined) out.add(p.piece);
  return out;
}

/** Each built part's look: the material of the FIRST part tagged with it — its own, else its body's. */
export function pieceLooks(scene: Scene): Map<PartKey, MaterialRef> {
  const out = new Map<PartKey, MaterialRef>();
  for (const b of drawn(scene)) for (const p of b.parts) if (p.piece !== undefined && !out.has(p.piece)) out.set(p.piece, p.material ?? b.material);
  return out;
}

/** Who owns each built part: the owner (`ownerOf`) of the FIRST body tagged with it. In a one-item
 *  scene these are the item's bodies — an untagged builder body is owned by its builder id, which
 *  encodes the shade, so the editor reads it off each build rather than naming the item itself. */
export function pieceOwners(scene: Scene): Map<PartKey, string> {
  const out = new Map<PartKey, string>();
  for (const b of drawn(scene)) for (const p of b.parts) if (p.piece !== undefined && !out.has(p.piece)) out.set(p.piece, ownerOf(b));
  return out;
}

/** A turned part's envelope in the build, in mm: its widest radius, its height and where its bottom
 *  stands — the FIRST stack's (./part-forms.ts `turnedStacks`): part mode's proportions and the
 *  read-only מידות under the "צורה" card. */
export type PartEnvelope = {
  r: number;
  h: number;
  z0: number;
  /** What r 1 of the part's form is in mm — its own stack's radius, also once it was reshaped. */
  unitR: number;
  /** Its axis in the body's frame: parts on one axis are each other's neighbours in part mode. */
  x: number;
  y: number;
  /** Its side outline as built, as a form's fractions (./part-forms.ts stackOutline) — what part mode
   *  and "משלכם" start from when the part has no form of its own. */
  outline: RevolvePoint[];
  /** How many stacks of the part the room built, every placement of its body counted — every one takes
   *  the part's form and size ("כל N העותקים משתנים יחד" under its מידות). */
  copies: number;
};

/** Which built parts can take a turned form (spec 2026-12-08 §3, Plan 1 Task 4): those with at least
 *  one axis-standing stack in a drawn body — loose and instanced alike — and each one's first
 *  envelope. What the stack rule refuses (a tilted rod, a chain of balls) is not turnable. */
export function turnableParts(scene: Scene): { turnable: Set<PartKey>; envelopes: Map<PartKey, PartEnvelope> } {
  const turnable = new Set<PartKey>();
  const envelopes = new Map<PartKey, PartEnvelope>();
  for (const b of drawn(scene))
    for (const s of turnedStacks(b.parts)) {
      // A vessel's outside IS its body (plan 2026-12-16 part shapes 7, G12): read off the vessel as built —
      // its clean line and its widest (Part.vesselAsBuilt) — never off the lathe's closed bottom and lip.
      const vessel = s.indices.map((i) => b.parts[i]).find((p) => p.vesselAsBuilt)?.vesselAsBuilt;
      const piece = vessel ? "body" : s.piece;
      turnable.add(piece);
      const e = envelopes.get(piece);
      if (e) e.copies += b.instances.length;
      else envelopes.set(piece, { r: s.r, h: s.z1 - s.z0, z0: s.z0, unitR: vessel ? vessel.r : s.unitR, x: s.x, y: s.y, outline: vessel ? vessel.outline : stackOutline(b.parts, s), copies: b.instances.length });
    }
  return { turnable, envelopes };
}

/** An arm as the editor reads it (plan 2026-12-10-part-shapes-2-rods Task 5): the rod card's
 *  placeholders and מידות, and what rod part mode draws. Every length is in the build's mm, in the
 *  ARM frame of the part's LONGEST run as built (ruling R13 — a stub tier never sets what the card
 *  shows; the first of equals) — x out along its bearing from its start, z up. */
export type RodView = {
  /** The LONGEST run's chord as built (the first on a tie), in its arm frame (mm): reach along its bearing and rise. */
  len: number;
  rise: number;
  /** Its line as built, in chord fractions — what "משלכם" starts from with no preset. */
  builtPath: RodPath;
  /** Built diameter (mm) and section — the thickness fields' placeholders. */
  thickMm: number;
  section: "round" | "square";
  /** The current end in the arm frame (mm) — the מידות; it differs from (len, rise) once drawn. */
  end: { x: number; z: number };
  /** Where that run starts, in mm above the item's own base (z 0 = the floor it stands on, or a hung
   *  piece's underside — the body's frame, never the hang height): part mode's "N ס״מ מלמטה". */
  startZ: number;
  /** The part it starts from (the turned stack nearest its start on the plan whose span holds it), and what is at its
   *  end: the parts that ride it (PartDef.rides), and the parts TIED to this very run at its end (Part.tie f = 1 — a
   *  lamp's head, plan 2026-12-16 part shapes 7, G7), a slot read as its part. */
  from?: PartKey;
  ends: PartKey[];
  /** What is at its end is only a HEAD tied to it, nothing that rides it: the drawing marks the end with a ring,
   *  never a candlestick's cup and candle. */
  heads?: true;
  /** Every copy from above, for the ×N inset. */
  copies: { bearingDeg: number; reach: number }[];
};

/** Within this of each other (mm), two heights or two plan distances are one. */
const HOLD_MM = 0.5;
/** A built line is read back without the points that lie within this of it (chord lengths). */
const SIMPLE = 0.01;
const RAD = Math.PI / 180;
const STRAIGHT: RodPath = { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], curves: [null] };

/** Every picture a catalog row is drawn as. */
const KINDS = [...new Set(Object.values(SYMBOL_BY_CATEGORY))];
const riding = new Map<PartKey, PartKey | undefined>();
/** The part whose ends `piece` sits on (PartDef.rides). A scene does not say what it is a picture of,
 *  and a part key means one thing in every picture that names it — a candle rides the arms of a
 *  candlestick and of a chandelier alike — so every picture is asked, once per key. */
function ridesAny(piece: PartKey): PartKey | undefined {
  if (!riding.has(piece)) riding.set(piece, KINDS.map((k) => ridesOf(k, piece)).find((r) => r !== undefined));
  return riding.get(piece);
}

const cutting = new Map<PartKey, boolean>();
/** Whether `piece` is a CUT part in any picture that names it (PartDef.form) — asked of every picture,
 *  once per key, as `ridesAny` is. */
function cutAny(piece: PartKey): boolean {
  if (!cutting.has(piece)) cutting.set(piece, KINDS.some((k) => formOf(k, piece) === "cut"));
  return cutting.get(piece)!;
}
/** A tier's stones (`tier:<k>.stones`, lib/catalog/part-registry.ts): the crystal's, on that tier. */
const TIER_STONES = /^tier:[^.]+\.stones$/;

/** Which built parts are CUT parts (plan 2026-12-11-part-shapes-4-cut Task 6): those a drawn body has
 *  any part tagged with, whose kind is cut — a chandelier's crystal, a candlestick's drops, a chair's
 *  seat and back — and every tier's stones, which are the crystal's: a build that hangs stones only on
 *  its tiers has its crystal too (the tier's stones show the crystal's card, plan C2). What the strand
 *  or the outline does with each is the editor's to ask (`takesStrand`, `takesOutline`). `stonesTrimmed`:
 *  a stone the item's budget cut (Part.stone.trimmed) was built. */
export function cutParts(scene: Scene): { cuts: Set<PartKey>; stonesTrimmed: boolean } {
  const cuts = new Set<PartKey>();
  for (const piece of builtPieces(scene)) {
    if (TIER_STONES.test(piece)) cuts.add(piece).add("crystal");
    else if (cutAny(piece)) cuts.add(piece);
  }
  // Whether the item's strands were laid shorter to keep within STONES_MAX (ruling F-a): the strand card's note.
  const stonesTrimmed = drawn(scene).some((b) => b.parts.some((p) => p.stone?.trimmed === true));
  return { cuts, stonesTrimmed };
}

/** A chair's seat, back or back fill as its cut card and part mode see it (plan 2026-12-11-part-shapes-4-cut
 *  Task 8, ruling P4): the frame its form's fractions are of — its envelope AS BUILT (./cut-forms.ts
 *  cutFrames), in mm — and the rest of the item seen the same way, drawn faint round it. */
export type CutView = {
  /** How the part is drawn: a back and a back fill front-on, a seat from above (its front at the bottom). */
  view: "front" | "top";
  /** Across (plan x), along (a back: up; a seat: front to back) and its thickness, as built, mm. */
  w: number;
  h: number;
  t: number;
  /** Its outline as built is round (one upright cylinder, one disc facing the front): ruling T5-c. */
  round: boolean;
  /** Every other solid of the item in the same view, as polygons in mm: x from the envelope's start (plan
   *  −x), y UP from its bottom (a seat: from its front edge). The part's own fills, and a seat's cushion
   *  (which takes the seat's outline), are not others. */
  others: Point[][];
};

/** What part mode leaves out of a part's neighbours: its own, and what follows it. */
const NOT_OTHERS: Record<PartKey, readonly PartKey[]> = { back: ["back", "backPanel"], backPanel: ["backPanel"], seat: ["seat", "cushion"] };

/** Each cut-outline part's view off one settled build, drawn once per part on first asking — null where
 *  the build has no such part a cut could reshape (a stool is left as built: ./cut-forms.ts cutPass). */
export function cutViewsOf(scene: Scene): (piece: PartKey) => CutView | null {
  const made = new Map<PartKey, CutView | null>();
  let solids: Solid[] | null = null;
  const view = (piece: PartKey): CutView | null => {
    const skip = NOT_OTHERS[piece];
    if (!skip) return null;
    for (const b of drawn(scene)) {
      if (b.id.startsWith(`i:${STOOL_KEY}`)) continue;
      const f = cutFrames(b.parts).get(piece);
      if (!f) continue;
      // The envelope where the body's first placement stands — the frame the solids are in.
      const corners = [0, 1].flatMap((i) => [0, 1].flatMap((j) => [0, 1].map((k) => instancePoint(b.instances[0], vec3(i ? f.max.x : f.min.x, j ? f.max.y : f.min.y, k ? f.max.z : f.min.z)))));
      const lo = vec3(Math.min(...corners.map((c) => c.x)), Math.min(...corners.map((c) => c.y)), Math.min(...corners.map((c) => c.z)));
      const hi = vec3(Math.max(...corners.map((c) => c.x)), Math.max(...corners.map((c) => c.y)), Math.max(...corners.map((c) => c.z)));
      const top = piece === "seat";
      solids ??= solidsOf(scene);
      const sils = viewOf(top ? "top" : "front", solids.filter((s) => s.piece === undefined || !skip.includes(s.piece)));
      // The view's screen frame (lib/build-sheet/project.ts): front x = plan x, y = −z; top x = plan x, y = plan y.
      const bottom = top ? hi.y : -lo.z;
      const others = sils.flatMap((s) => s.polys.map((poly) => poly.map((p) => ({ x: p.x - lo.x, y: bottom - p.y }))));
      return { view: top ? "top" : "front", w: hi.x - lo.x, h: top ? hi.y - lo.y : hi.z - lo.z, t: top ? hi.z - lo.z : hi.y - lo.y, round: f.round, others };
    }
    return null;
  };
  return (piece) => {
    if (!made.has(piece)) made.set(piece, view(piece));
    return made.get(piece) ?? null;
  };
}

/** A point of a run in its arm frame (mm): out along its bearing from its start, and up. */
function armOf(run: RodRun, q: Vec3): { x: number; z: number } {
  return { x: (q.x - run.a.x) * Math.cos(run.bearingDeg * RAD) + (q.y - run.a.y) * Math.sin(run.bearingDeg * RAD), z: q.z - run.a.z };
}

/** How far `q` is from the segment a–b. */
function offSegment(q: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const l2 = vx * vx + vy * vy;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((q.x - a.x) * vx + (q.y - a.y) * vy) / l2)) : 0;
  return Math.hypot(q.x - (a.x + vx * t), q.y - (a.y + vy * t));
}

/** A polyline with the points that lie within SIMPLE of it dropped (Douglas–Peucker) — a string of
 *  beads reads back as the few points of its bend — and, if still too many to store, ROD_MAX_POINTS of
 *  them evenly spaced, its first and last kept. */
function simplified(points: readonly Point[]): Point[] {
  const last = points.length - 1;
  if (last < 2) return [...points];
  const keep = points.map((_, i) => i === 0 || i === last);
  const spans: [number, number][] = [[0, last]];
  while (spans.length) {
    const [i, j] = spans.pop()!;
    let far = -1;
    let worst = SIMPLE;
    for (let k = i + 1; k < j; k++) {
      const d = offSegment(points[k], points[i], points[j]);
      if (d > worst) {
        worst = d;
        far = k;
      }
    }
    if (far < 0) continue;
    keep[far] = true;
    spans.push([i, far], [far, j]);
  }
  const kept = points.filter((_, i) => keep[i]);
  if (kept.length <= ROD_MAX_POINTS) return kept;
  return Array.from({ length: ROD_MAX_POINTS }, (_, k) => kept[Math.round((k * (kept.length - 1)) / (ROD_MAX_POINTS - 1))]);
}

/** A run's line as built, in its chord frame (straight edges) — clean, so a store keeps it as it is. */
function builtPathOf(run: RodRun, len: number, rise: number): RodPath {
  const frame = chordFrame(len, rise);
  // The run's points are the primitives' own `at` objects: read here, never written.
  const points = simplified(run.path.map((q) => frame.toChord(armOf(run, q))));
  return cleanRodPath(points, points.slice(1).map(() => null)) ?? STRAIGHT;
}

/** The part a run starts from (ruling R3): of the turned stacks of its own body — not its own part's,
 *  nor a part that rides it — those whose height holds its start, the nearest on the plan; a tie (a
 *  ring's neck inside its stem) to the one whose middle is nearest the start's height. */
function fromOf(parts: readonly Part[], run: RodRun): PartKey | undefined {
  let best: { piece: PartKey; d: number; mid: number } | undefined;
  for (const s of turnedStacks(parts)) {
    if (s.piece === run.piece || ridesAny(s.piece) === run.piece) continue;
    if (run.a.z < s.z0 - HOLD_MM || run.a.z > s.z1 + HOLD_MM) continue;
    const d = Math.hypot(s.x - run.a.x, s.y - run.a.y);
    const mid = Math.abs((s.z0 + s.z1) / 2 - run.a.z);
    if (!best || d < best.d - HOLD_MM || (Math.abs(d - best.d) <= HOLD_MM && mid < best.mid)) best = { piece: s.piece, d, mid };
  }
  return best?.piece;
}

/**
 * Which built parts are arms the editor can reshape (spec 2026-12-08 §3, Plan 2): those with a named
 * run of some length (`Part.run`, ./rod-forms.ts rodRuns) in a drawn body — and each one's view of
 * its LONGEST run (ruling R13): its chord, line, thickness and section AS BUILT (on a build the rod
 * pass already reshaped, from `asBuilt` — never the moved end, review focus 4) and its end as it
 * stands now; the part it starts from; what rides that end (PartDef.rides, matched as the pass
 * matches them — ./rod-forms.ts riddenBy, at the ends as they stand now, where the pass moved its
 * riders) or is tied to it there (a lamp's head); and every run of the part in every placement of
 * its body, from above.
 */
export function rodParts(scene: Scene): { rods: Set<PartKey>; runs: Map<PartKey, RodView> } {
  const copies = new Map<PartKey, RodView["copies"]>();
  // Per part, the run its view describes (ruling R13): the longest chord as built, the first on a tie.
  const longest = new Map<PartKey, { run: RodRun; body: BodyNode; mates: RodRun[]; chord: number }>();
  for (const b of drawn(scene)) {
    const own = rodRuns(b.parts).filter((r) => Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y, r.b.z - r.a.z) > 1e-6);
    for (const run of own) {
      const chord = Math.hypot(run.b.x - run.a.x, run.b.y - run.a.y, run.b.z - run.a.z);
      const best = longest.get(run.piece);
      if (!best || chord > best.chord + 1e-6) longest.set(run.piece, { run, body: b, mates: own, chord });
      const dir = vec3(Math.cos(run.bearingDeg * RAD), Math.sin(run.bearingDeg * RAD), 0);
      const reach = armOf(run, run.end).x;
      const list = copies.get(run.piece) ?? [];
      copies.set(run.piece, list);
      for (const t of b.instances) {
        const o = applyTransform(t, run.a);
        const d = applyTransform(t, vec3(run.a.x + dir.x, run.a.y + dir.y, run.a.z));
        list.push({ bearingDeg: Math.atan2(d.y - o.y, d.x - o.x) / RAD, reach: reach * (t.scale ?? 1) });
      }
    }
  }
  const runs = new Map<PartKey, RodView>();
  for (const [key, { run, body, mates }] of longest) {
    const { x: len, z: rise } = armOf(run, run.b);
    const from = fromOf(body.parts, run);
    // Its riders: the parts that ride this part whose nearest end, of its body's runs as they stand now, is this run's.
    const now = mates.map((r) => ({ key: r.piece, b: r.end, end: r.end }));
    const mine = now[mates.indexOf(run)];
    const ends = new Set<PartKey>();
    for (const p of body.parts) if (p.piece !== undefined && p.run === undefined && ridesAny(p.piece) === key && riddenBy(p.at, now, key) === mine) ends.add(p.piece);
    const riders = ends.size;
    // …and the head tied to this run at its end, the arm's own hangers aside (a slot is its part: shade.outside → shade).
    for (const p of body.parts) {
      if (p.piece === undefined || !p.tie || p.tie.piece !== key || p.tie.runs !== run.run || p.tie.f < 1 - 1e-9) continue;
      const part = p.piece.split(".")[0];
      if (part !== key) ends.add(part);
    }
    runs.set(key, {
      len,
      rise,
      builtPath: builtPathOf(run, len, rise),
      thickMm: Math.round(run.r * 2),
      section: run.section,
      end: armOf(run, run.end),
      startZ: run.a.z,
      ...(from === undefined ? {} : { from }),
      ends: [...ends],
      ...(riders === 0 && ends.size > 0 ? { heads: true as const } : {}),
      copies: copies.get(key) ?? [],
    });
  }
  return { rods: new Set(runs.keys()), runs };
}

/** A shell part as its card and part mode read it (plan 2026-12-15-part-shapes-5-shells Task 6): the
 *  build's own — so what a form leaves unset shows grey as it is built (W2). Its outline, sides, pleats,
 *  ends and wall are the copy AS BUILT even while a form redraws it (Part.shellAsBuilt — the "לפי הציור"
 *  tile); its frame, ⌀s and unit are the build's now. Its first copy (the first with a wall where any has
 *  one) stands for all. */
export interface ShellView {
  /** How many copies the build has of it (every body's, × its placements). */
  copies: number;
  /** Whether a copy has a wall (a lathe, an upright cylinder, a sphere, a box) — else it is pieces. */
  wall: boolean;
  /** The copy's frame in its body, mm: its axis, its bottom and top, its widest. */
  x: number;
  y: number;
  z0: number;
  z1: number;
  r: number;
  /** The radius r 1 of its form stands for, mm (Part.shellR — its widest as built while a form reshapes
   *  it), so part mode draws the form at a scale the drawing itself does not move. */
  unitR: number;
  /** Its radius at the bottom and the top, mm (W12, endRadii). */
  bottomR: number;
  topR: number;
  /** Its outline as built, in fractions: r of its widest, z of its height, bottom to top. */
  outline: RevolvePoint[];
  /** Its wall as built (W11) — round, no pleats, both ends open, no thickness where it has none. */
  sides: ShellSides;
  pleats: ShellPleats;
  topOpen: boolean;
  bottomOpen: boolean;
  wallMm: number;
  /** What the card offers on THIS build (W8): every field of its kind where a copy has a wall; a copy
   *  of pieces only its outline (sides, pleats, ends and a wall have nothing to build on) — but a
   *  skirt's pleats, which rebuild it as a cloth. */
  offered: readonly ShellField[];
}

/** Every shell part the scene built, as its card reads it. */
export function shellParts(scene: Scene): Map<PartKey, ShellView> {
  const out = new Map<PartKey, ShellView>();
  const pieces = builtPieces(scene);
  const keys = new Set<PartKey>();
  for (const piece of pieces) {
    const k = shellKeyOfPiece(piece);
    if (k) keys.add(k);
  }
  for (const key of keys) {
    const kind = shellKindOf(key)!;
    const ck = shellKeysOf(kind, key);
    if (!ck) continue;
    let copies = 0;
    let first: { parts: readonly Part[]; c: ReturnType<typeof shellCopies>[number] } | null = null;
    for (const b of drawn(scene)) {
      const cs = shellCopies(b.parts, ck);
      copies += cs.length * b.instances.length;
      const pick = cs.find((c) => c.wall !== null) ?? cs[0];
      if (pick && (!first || (first.c.wall === null && pick.wall !== null))) first = { parts: b.parts, c: pick };
    }
    if (!first) continue;
    const { parts, c } = first;
    const h = Math.max(1e-6, c.z1 - c.z0);
    const R0 = oldRadius(parts, c, ck.own);
    const ends = endRadii((t) => R0(c.z0 + t * h));
    const asL = c.wall !== null ? asLathe(parts[c.wall]) : null;
    const was = asL ? wallAsBuilt(asL) : null;
    const fields = shellFieldsOf(kind, key);
    const offered = was ? fields : fields.filter((f) => f === "outline" || (key === "skirt" && f === "pleats"));
    // The copy AS BUILT where the shell pass redrew it (Part.shellAsBuilt — PR #55 review: read off the
    // redrawn build, "לפי הציור" showed the picked tile and the grey values the form's own).
    const built = c.indices.map((i) => parts[i].shellAsBuilt).find((f) => !!f);
    out.set(key, {
      copies,
      wall: !!was,
      x: c.x,
      y: c.y,
      z0: c.z0,
      z1: c.z1,
      r: c.r,
      unitR: Math.max(0, ...c.indices.map((i) => parts[i].shellR ?? 0)) || c.r,
      bottomR: ends.bottom,
      topR: ends.top,
      outline: built ? built.outline.map((q) => ({ ...q })) : copyOutline(parts, c, ck.own),
      sides: built ? built.sides : (was?.sides ?? 0),
      pleats: built ? built.pleats : (was?.pleats ?? "none"),
      topOpen: built ? built.topOpen : (was?.topOpen ?? true),
      bottomOpen: built ? built.bottomOpen : (was?.bottomOpen ?? true),
      wallMm: built ? built.wallMm : (was?.wallMm ?? 0),
      offered,
    });
  }
  return out;
}

/** One level of a part as the build laid it (סידור, plan 2026-12-16 part shapes 6 Task 7) — what the
 *  סידור card shows grey where a level typed nothing: its arms (a ring's or a band's strands), where they
 *  end (mm above the item's bottom, and out from its axis — the mean over them), the bearing its first
 *  one ends at, and its runs. */
export interface LevelView {
  id: string;
  /** Absent on a crystal's ring or band: its strands are the style's, not read off the build. */
  count?: number;
  z: number;
  r: number;
  turnDeg: number;
  runs: string[];
}

/** A run's level: `${id}:${i}` is level id's (a chandelier's tiers; any arranged arm); a candlestick's
 *  legacy runs — `i` its one ring, `o<i>` / `i<i>` a tiered piece's outer and inner rings — levels 0, 0, 1. */
function levelOfRun(run: string): string | null {
  const c = run.indexOf(":");
  if (c > 0) return run.slice(0, c);
  if (/^\d+$/.test(run) || /^o\d+$/.test(run)) return "0";
  if (/^i\d+$/.test(run)) return "1";
  return null;
}

/**
 * The levels part `key` is laid in, as built, bottom first: an arm's (a chandelier's tiers, a
 * candlestick's rings or fans) from its runs' names (`levelOfRun`); a crystal's on an empire or a prism
 * cascade from its tiers' pieces (`tier:<id>`, `tier:<id>.stones`), with no count — `style`, the
 * chandelier's, says where such a tier stands (below). Empty when the build lays none.
 */
export function levelViews(scene: Scene, key: PartKey, style?: string): LevelView[] {
  const groups = new Map<string, { ends: Vec3[]; roots: Vec3[]; runs: string[]; first?: Vec3; firstI: number }>();
  const add = (id: string) => {
    let g = groups.get(id);
    if (!g) groups.set(id, (g = { ends: [], roots: [], runs: [], firstI: Infinity }));
    return g;
  };
  for (const b of drawn(scene)) {
    for (const run of rodRuns(b.parts)) {
      if (run.piece !== key) continue;
      const id = levelOfRun(run.run);
      if (id === null) continue;
      const g = add(id);
      g.ends.push(run.end);
      g.roots.push(run.a);
      g.runs.push(run.run);
      const i = Number(run.run.slice(run.run.search(/\d+$/)));
      if (Number.isFinite(i) && i < g.firstI) {
        g.firstI = i;
        g.first = run.end;
      }
    }
  }
  if (!groups.size && key === "crystal") {
    // A tier's height is where its level's typed height puts it (arrangedTiers' `z`): an empire's RING
    // (`tier:<id>`, on the axis — its lowest part, the top tier's band sitting over it), a prism band's
    // FOOT (its rods' lowest, the ring crowning the band) — never the stones' mean, which a strand hung
    // longer or shorter would move with the ring standing still. Its ⌀ is its outermost stone's (the
    // stones hang on the ring, swags and fringes falling inward).
    const rings = new Map<string, Vec3[]>();
    const stones = new Map<string, Vec3[]>();
    for (const b of drawn(scene))
      for (const p of b.parts) {
        const m = /^tier:(\d+)(\.stones)?$/.exec(p.piece ?? "");
        if (!m) continue;
        const into = m[2] ? stones : rings;
        into.set(m[1], [...(into.get(m[1]) ?? []), p.at]);
      }
    const ids = [...new Set([...rings.keys(), ...stones.keys()])];
    // Its strands hang in swags and fringes, never plumb: their number is the style's, not read here.
    return ids
      .map((id): LevelView => {
        const at = (style === "prisms" ? stones.get(id) : rings.get(id)) ?? rings.get(id) ?? stones.get(id) ?? [];
        const hung = stones.get(id) ?? at;
        return { id, z: at.length ? Math.min(...at.map((e) => e.z)) : 0, r: hung.reduce((m, e) => Math.max(m, Math.hypot(e.x, e.y)), 0), turnDeg: 0, runs: [] };
      })
      .sort((a, b) => a.z - b.z);
  }
  return [...groups].map(([id, g]) => levelViewOf(id, g.ends, g.roots, g.runs, g.runs.length, g.first ?? g.ends[0])).sort((a, b) => a.z - b.z);
}

/** A level read off its runs: its height where its arms LEAVE the stem (`roots` — what a typed height
 *  places; an arm's rise and its form move its end, never its root), its ⌀ and turn where they END. */
function levelViewOf(id: string, ends: Vec3[], roots: Vec3[], runs: string[], count: number | undefined, first: Vec3 | undefined): LevelView {
  const n = Math.max(1, ends.length);
  return {
    id,
    ...(count === undefined ? {} : { count }),
    z: roots.reduce((s, e) => s + e.z, 0) / Math.max(1, roots.length),
    r: ends.reduce((s, e) => s + Math.hypot(e.x, e.y), 0) / n,
    turnDeg: first ? Math.atan2(first.y, first.x) / RAD : 0,
    runs: runs.sort(),
  };
}
