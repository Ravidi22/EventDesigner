// The flower library's batch-2 plant models (spec 2026-12-15-flower-library §5 step 5; the list is
// docs/superpowers/specs/2026-12-15-flower-library/plants.md): bells, spikes, a drape, balls, clouds,
// the remaining head forms, three orchids, a plume and three twigs — each plant as בוקי sells it,
// judged against its photograph on the batch's board. Built with ./plant-kit.ts into the same meshes
// as batch 1 (./plant-mesh.ts merges these registries into its own):
//
//   HEADS_2   a flower's head (about its centre, opening up +z) — what an automatic arrangement lays;
//   SPRIGS_2  a plume's or a twig's sprig (from the origin along +x) — laid where a green goes;
//   STEMS_2   the whole cut stem standing up +z — a stem product and every placed stem;
//   ACCENTS_2 the colour of the part of a plant that is never the arrangement's shade: a disc, the
//             anthers, a spadix, berries, a fruit.
//
// Where בוקי's photograph shows something other than the plant's textbook picture, the photograph
// wins (DECIDE 2's 1:1): "הביסקוס" is roselle — fleshy red calyces, not an open flower; "גרין בל" is a
// wispy spray of tiny green seed discs; "בודהה פינגרס" is the fingered citron. Pure numbers, seeded.
import { type BloomMesh, emptyMesh, petalInto, ring } from "./petals";
import {
  add,
  across,
  along,
  arc,
  ballInto,
  beadInto,
  bud,
  budAt,
  domeInto,
  GOLDEN,
  type HeadBuilder,
  headAt,
  type LeafFn,
  leafInto,
  type LeafShape,
  mul,
  P,
  placeInto,
  resample,
  singleHead,
  spray,
  type SprigBuilder,
  type StemBuilder,
  type StemMesh,
  sub,
  tubeInto,
  tubeVarInto,
  unit,
  type V3,
  Z,
} from "./plant-kit";

const X: V3 = [1, 0, 0];
const UP = Math.PI / 2;

// --- small parts -------------------------------------------------------------------------------------

/** Stamens round the heart: filaments (in the petals' colour, pale) from `z0` out at `open` from the
 *  axis, curving up, each tipped with an anther in the accent. */
function stamens(m: BloomMesh, a: BloomMesh, rnd: () => number, o: { n: number; z0: number; len: number; open: number; curl?: number; thick: number; anther: number; phase?: number }): void {
  for (let i = 0; i < o.n; i++) {
    const az = (o.phase ?? 0.3) + (i * 2 * Math.PI) / o.n + (rnd() - 0.5) * 0.3;
    const dir: V3 = [Math.sin(o.open) * Math.cos(az), Math.sin(o.open) * Math.sin(az), Math.cos(o.open)];
    const path = arc([0, 0, o.z0], dir, Z, o.len * (0.92 + 0.16 * rnd()), 0, -(o.curl ?? 0.35), 4);
    tubeInto(m, path, o.thick, o.thick * 0.75, 0.95, 4);
    beadInto(a, path[path.length - 1], o.anther, 0.95, 0.55);
  }
}

/** A pistil: a style straight up the middle and its stigma, in the petals' colour. */
function pistil(m: BloomMesh, z0: number, len: number, thick: number): void {
  tubeInto(m, [[0, 0, z0], [0, 0.02 * len, z0 + len * 0.5], [0, 0.05 * len, z0 + len]], thick, thick * 0.8, 0.9, 4);
  beadInto(m, [0, 0.05 * len, z0 + len], thick * 2.2, 0.85, 0.7);
}

/** Leaves set alternately up a stem from t0 to t1, `len` × `wid` mm, standing `rise` up for 1 out. */
const alternate =
  (n: number, len: number, wid: number, o: { t0?: number; t1?: number; shape?: LeafShape; rise?: number; droop?: number; fold?: number; shrink?: number } = {}): LeafFn =>
  (green, path, _len, rnd) => {
    const t0 = o.t0 ?? 0.15;
    const t1 = o.t1 ?? 0.8;
    for (let k = 0; k < n; k++) {
      const t = t0 + (t1 - t0) * (k / Math.max(1, n - 1));
      const { p } = along(path, t);
      const az = k * GOLDEN + rnd() * 0.3;
      const size = len * (0.85 + 0.3 * rnd()) * (1 - (o.shrink ?? 0.3) * t);
      leafInto(green, p, unit([Math.cos(az), Math.sin(az), o.rise ?? 1]), Z, size, (wid * size) / len, { shape: o.shape ?? "lance", fold: o.fold ?? 0.3, droop: o.droop ?? 0.5, dark: 0.45, light: 0.8 });
    }
  };

/** Leaves in opposite pairs at `n` nodes, each pair a quarter turn on the last. */
const opposite =
  (n: number, len: number, wid: number, o: { t0?: number; t1?: number; shape?: LeafShape; rise?: number; droop?: number; shrink?: number } = {}): LeafFn =>
  (green, path, _len, rnd) => {
    const t0 = o.t0 ?? 0.2;
    const t1 = o.t1 ?? 0.8;
    for (let k = 0; k < n; k++) {
      const t = t0 + (t1 - t0) * (k / Math.max(1, n - 1));
      const { p } = along(path, t);
      const size = len * (0.9 + 0.2 * rnd()) * (1 - (o.shrink ?? 0.25) * t);
      for (const sd of [0, Math.PI]) {
        const az = (k % 2 ? UP : 0) + sd + (rnd() - 0.5) * 0.2;
        leafInto(green, p, unit([Math.cos(az), Math.sin(az), o.rise ?? 0.8]), Z, size, (wid * size) / len, { shape: o.shape ?? "lance", fold: 0.3, droop: o.droop ?? 0.45, dark: 0.45, light: 0.8 });
      }
    }
  };

/** Strap leaves clasping the foot of a stem and standing up beside it (a tulip's, a gladiolus's). */
const basal =
  (n: number, len: number, wid: number, o: { lean?: number; droop?: number } = {}): LeafFn =>
  (green, path, _len, rnd) => {
    for (let k = 0; k < n; k++) {
      const { p } = along(path, 0.04 + 0.12 * k);
      const az = k * 2.6 + rnd() * 0.4;
      const lean = o.lean ?? 0.3;
      leafInto(green, p, unit([Math.cos(az) * lean, Math.sin(az) * lean, 1]), Z, len * (1 - 0.18 * k), wid, { shape: "lance", fold: 0.5, droop: o.droop ?? 0.5, dark: 0.42, light: 0.78 });
    }
  };

/** Several leaf rules on one stem. */
const both =
  (...fns: LeafFn[]): LeafFn =>
  (green, path, len, rnd) => {
    for (const f of fns) f(green, path, len, rnd);
  };

/** A finely cut leaf (chamomile's, an anemone's ruff): a midrib with needle lobes off it. */
function cutLeaf(m: BloomMesh, p: V3, dir: V3, size: number, rnd: () => number): void {
  const rib = arc(p, dir, Z, size, 0.15, 0.5, 4);
  tubeInto(m, rib, size * 0.02, size * 0.01, 0.5, 3);
  const [s0] = across(unit(dir), Z);
  for (let k = 0; k < 6; k++) {
    const { p: q, d } = along(rib, 0.2 + 0.13 * k);
    for (const sd of [1, -1]) {
      leafInto(m, q, unit(add(mul(d, 0.6), mul(s0, sd))), Z, size * 0.32 * (1 - 0.1 * k) * (0.8 + 0.4 * rnd()), size * 0.06, { shape: "needle", fold: 0.1, droop: 0.3, dark: 0.45, light: 0.78, rows: 3 });
    }
  }
}

const cutLeaves =
  (n: number, size: number, t0 = 0.15, t1 = 0.8): LeafFn =>
  (green, path, _len, rnd) => {
    for (let k = 0; k < n; k++) {
      const { p } = along(path, t0 + (t1 - t0) * (k / Math.max(1, n - 1)));
      const az = k * GOLDEN;
      cutLeaf(green, p, unit([Math.cos(az), Math.sin(az), 0.9]), size * (0.85 + 0.3 * rnd()), rnd);
    }
  };

// --- heads: trumpets and bells ----------------------------------------------------------------------

/** An oriental lily (שושן אוריינטלי): six broad tepals flung open into a star, their tips rolled back,
 *  a ridge down each; six long stamens with rust anthers and a pistil standing out of the heart. */
const lily: HeadBuilder = (m, rnd, a) => {
  ring(m, 3, 0, rnd, P({ base: 0.05, len: 1, wid: 0.3, open: 0.95, curl: 0.9, cup: 0.3, twist: 0.08, rows: 8, cols: 7, point: 0.6, wave: 0.05, dark: 0.72, light: 1 }));
  ring(m, 3, Math.PI / 3, rnd, P({ base: 0.05, z0: 0.02, len: 0.98, wid: 0.4, open: 0.9, curl: 0.85, cup: 0.25, rows: 8, cols: 7, point: 0.45, wave: 0.12, waves: 4, dark: 0.7, light: 1 }));
  stamens(m, a, rnd, { n: 6, z0: 0.06, len: 0.75, open: 0.45, curl: 0.25, thick: 0.014, anther: 0.065 });
  pistil(m, 0.06, 0.78, 0.016);
};

/** An Asiatic lily (ליליות): a wide upturned bowl, its tepals barely recurved, shorter stamens. */
const asiaticLily: HeadBuilder = (m, rnd, a) => {
  ring(m, 3, 0, rnd, P({ base: 0.06, len: 1, wid: 0.34, open: 0.95, curl: 0.45, cup: 0.35, rows: 7, cols: 7, point: 0.4, dark: 0.72, light: 1 }));
  ring(m, 3, Math.PI / 3, rnd, P({ base: 0.06, z0: 0.02, len: 0.96, wid: 0.4, open: 0.88, curl: 0.4, cup: 0.35, rows: 7, cols: 7, point: 0.3, dark: 0.7, light: 1 }));
  stamens(m, a, rnd, { n: 6, z0: 0.06, len: 0.55, open: 0.35, curl: 0.2, thick: 0.012, anther: 0.04 });
  pistil(m, 0.06, 0.6, 0.015);
};

/** An alstroemeria floret (אלסטרומריה): a flared funnel of three broad outer tepals and three narrow
 *  inner ones, the inner flecked dark; stamens curving up out of it. */
const alstroemeria: HeadBuilder = (m, rnd, a) => {
  ring(m, 3, 0, rnd, P({ base: 0.04, len: 0.95, wid: 0.38, open: 0.7, curl: 0.6, cup: 0.45, point: 0.15, rows: 6, cols: 5, dark: 0.72, light: 1 }));
  const inner = { base: 0.03, z0: 0.01, len: 0.85, wid: 0.2, open: 0.55, curl: 0.5, cup: 0.5, point: 0.5, rows: 6, cols: 5, dark: 0.5, light: 0.98 };
  ring(m, 3, Math.PI / 3, rnd, P(inner));
  // The flecks: dark streaks up the inner tepals' middle, on their inner face.
  for (let i = 0; i < 3; i++) {
    const az = Math.PI / 3 + (i * 2 * Math.PI) / 3;
    const ex = Math.cos(az);
    const ey = Math.sin(az);
    for (let k = 0; k < 6; k++) {
      const s = 0.14 + 0.06 * k;
      const ang = inner.open + inner.curl * (s / inner.len) ** 2;
      const lat = (rnd() - 0.5) * 0.07;
      const p: V3 = [inner.base * ex + s * Math.sin(ang) * ex - lat * ey - 0.012 * Math.cos(ang) * ex, inner.base * ey + s * Math.sin(ang) * ey + lat * ex - 0.012 * Math.cos(ang) * ey, inner.z0 + s * Math.cos(ang) + 0.012 * Math.sin(ang)];
      beadInto(a, p, 0.013, 0.9, 0.6);
    }
  }
  stamens(m, a, rnd, { n: 6, z0: 0.03, len: 0.62, open: 0.32, curl: 0.4, thick: 0.01, anther: 0.03 });
};

/** A freesia floret (פרזיה): a narrow tube flaring to six rounded lobes. */
const freesia: HeadBuilder = (m, rnd) => {
  ring(m, 3, 0, rnd, P({ base: 0.02, len: 1, wid: 0.3, open: 0.16, curl: 1.9, cup: 0.5, rows: 7, cols: 5, dark: 0.66, light: 1 }));
  ring(m, 3, Math.PI / 3, rnd, P({ base: 0.02, z0: 0.02, len: 0.94, wid: 0.3, open: 0.14, curl: 1.8, cup: 0.5, rows: 7, cols: 5, dark: 0.64, light: 0.98 }));
};

/** Roselle (הביסקוס, as בוקי sells it): the fleshy calyx — five thick pointed sepals closed into a
 *  plump cup on a fleshy base, a ruff of thin bracteoles under it. */
const roselle: HeadBuilder = (m, rnd) => {
  ballInto(m, [0, 0, 0.12], 0.17, 0.55);
  ring(m, 5, 0, rnd, P({ base: 0.1, z0: 0.02, len: 1, wid: 0.34, open: 0.16, curl: -0.22, cup: 1.05, point: 0.9, rows: 7, cols: 5, twist: 0.1, dark: 0.55, light: 0.95 }));
  ring(m, 9, 0.2, rnd, P({ base: 0.14, z0: 0, len: 0.42, wid: 0.05, open: 1.1, curl: 0.35, cup: 0.2, point: 1, rows: 3, cols: 3, dark: 0.5, light: 0.8 }));
};

// --- heads: rays ------------------------------------------------------------------------------------

/** A gerbera (גרברה): two rows of long narrow rays held flat, a short fringe of florets inside them
 *  and a low dark eye. */
const gerbera: HeadBuilder = (m, rnd, a) => {
  ring(m, 24, 0, rnd, P({ base: 0.3, len: 0.7, wid: 0.075, open: 1.48, curl: 0.12, cup: 0.25, rows: 5, cols: 3, point: 0.15, dark: 0.8, light: 1 }));
  ring(m, 22, 0.13, rnd, P({ base: 0.28, z0: 0.01, len: 0.6, wid: 0.07, open: 1.36, curl: 0.1, cup: 0.3, rows: 5, cols: 3, dark: 0.75, light: 0.97 }));
  ring(m, 26, 0.05, rnd, P({ base: 0.24, z0: 0.02, len: 0.12, wid: 0.03, open: 0.9, cup: 0.2, rows: 2, cols: 3, dark: 0.7, light: 0.85 }));
  domeInto(a, 0, 0.26, 0.07, 1, 3);
};

/** A sunflower (חמנייה): pointed rays round a broad dark disc, their tips wavering. */
const sunflower: HeadBuilder = (m, rnd, a) => {
  ring(m, 18, 0, rnd, P({ base: 0.4, len: 0.6, wid: 0.18, open: 1.42, curl: 0.25, cup: 0.3, twist: 0.25, point: 0.6, rows: 5, cols: 5, dark: 0.85, light: 1 }));
  ring(m, 16, 0.17, rnd, P({ base: 0.38, z0: -0.01, len: 0.55, wid: 0.17, open: 1.3, curl: 0.35, cup: 0.3, twist: -0.2, point: 0.6, rows: 5, cols: 5, dark: 0.8, light: 0.97 }));
  domeInto(a, 0, 0.42, 0.08, 1, 5);
};

/** Chamomile (בבונג): a small daisy, white rays turned back off a tall yellow dome. */
const chamomile: HeadBuilder = (m, rnd, a) => {
  ring(m, 16, 0, rnd, P({ base: 0.2, len: 0.55, wid: 0.11, open: 1.62, curl: 0.55, cup: 0.2, rows: 4, cols: 3, dark: 0.85, light: 1 }));
  domeInto(a, -0.02, 0.21, 0.22, 1, 0);
};

/** A China aster (אסטר): three rows of narrow rays, the inner ones standing up round a small disc. */
const aster: HeadBuilder = (m, rnd, a) => {
  ring(m, 22, 0, rnd, P({ base: 0.18, len: 0.78, wid: 0.07, open: 1.42, curl: 0.15, cup: 0.4, rows: 4, cols: 3, dark: 0.78, light: 1 }));
  ring(m, 20, 0.15, rnd, P({ base: 0.16, z0: 0.02, len: 0.62, wid: 0.07, open: 1.12, curl: 0.15, cup: 0.45, rows: 4, cols: 3, dark: 0.74, light: 0.98 }));
  ring(m, 16, 0.07, rnd, P({ base: 0.14, z0: 0.04, len: 0.42, wid: 0.07, open: 0.75, curl: -0.1, cup: 0.5, rows: 4, cols: 3, dark: 0.7, light: 0.95 }));
  domeInto(a, 0.03, 0.15, 0.08, 1, 0);
};

/** An anemone (אנמונה): six broad rounded petals in a shallow bowl round a black knob and a ring of
 *  black stamens. */
const anemone: HeadBuilder = (m, rnd, a) => {
  ring(m, 6, 0, rnd, P({ base: 0.12, len: 0.85, wid: 0.48, open: 1.2, curl: 0.15, cup: 0.3, rows: 6, cols: 7, wave: 0.05, dark: 0.72, light: 1 }));
  domeInto(a, 0.1, 0.2, 0.14, 0.9, 0);
  for (let i = 0; i < 40; i++) {
    const az = i * GOLDEN;
    const rr = 0.27 + 0.09 * rnd();
    const p0: V3 = [0.18 * Math.cos(az), 0.18 * Math.sin(az), 0.12];
    const p1: V3 = [rr * Math.cos(az), rr * Math.sin(az), 0.2 + 0.05 * rnd()];
    tubeInto(a, [p0, p1], 0.007, 0.006, 0.8, 3);
    beadInto(a, p1, 0.018, 0.8);
  }
};

// --- heads: full and ruffled -------------------------------------------------------------------------

/** A decorative dahlia (דליה): seven rings of broad pointed petals, flat at its rim, rising and closing
 *  to a tight heart. */
const dahlia: HeadBuilder = (m, rnd) => {
  const counts = [14, 13, 13, 12, 11, 10, 8];
  counts.forEach((n, k) => {
    ring(m, n, k * GOLDEN, rnd, P({ base: Math.max(0.02, 0.12 - 0.014 * k), z0: -0.1 + 0.06 * k, len: 0.9 - 0.09 * k, wid: 0.3 - 0.016 * k, open: 1.5 - 0.22 * k, curl: 0.25 - 0.1 * k, cup: 0.6 + 0.08 * k, point: 0.3, rows: 5, cols: 5, dark: 0.62 + 0.03 * k, light: 1 }));
  });
  ring(m, 6, 0.3, rnd, P({ base: 0.01, z0: 0.3, len: 0.15, wid: 0.08, open: 0.1, cup: 1, rows: 3, cols: 3, dark: 0.55, light: 0.8 }));
};

/** A decorative chrysanthemum (חרצית): rings of broad spooned rays, the outer ones lying back, the
 *  rest curled in over the heart: a ball, never a burr. */
const chrysanthemum: HeadBuilder = (m, rnd) => {
  for (let k = 0; k < 8; k++) {
    ring(m, 15 - k, k * GOLDEN, rnd, P({ base: Math.max(0.02, 0.1 - 0.01 * k), z0: -0.05 + 0.045 * k, len: 0.75 - 0.05 * k, wid: 0.19 - 0.006 * k, open: 1.5 - 0.19 * k, curl: -0.5 - 0.1 * k, cup: 0.75, rows: 4, cols: 3, dark: 0.62 + 0.03 * k, light: 1 }));
  }
};

/** A carnation (ציפורן): five rings of broad fan petals, fringed at their edge, rising to a ruffled
 *  crown. */
const carnation: HeadBuilder = (m, rnd) => {
  [6, 6, 6, 5, 5].forEach((n, k) => {
    ring(m, n, k * GOLDEN, rnd, P({ base: 0.12 - 0.02 * k, z0: 0.06 * k, len: 0.75 - 0.08 * k, wid: 0.5, open: 1.25 - 0.22 * k, curl: 0.25, cup: 0.3, wave: 0.38, waves: 8, rows: 6, cols: 9, dark: 0.6 + 0.04 * k, light: 1 }));
  });
};

/** A ranunculus (נורית): rings on rings of small cupped petals folded in over each other, tightening
 *  to a dark green eye. */
const ranunculus: HeadBuilder = (m, rnd) => {
  for (let k = 0; k < 12; k++) {
    ring(m, 7 + (k % 3), k * GOLDEN, rnd, P({ base: Math.max(0.02, 0.1 - 0.008 * k), z0: -0.2 + 0.035 * k, len: 0.5 - 0.028 * k, wid: 0.32 - 0.016 * k, open: 1.3 - 0.1 * k, curl: -0.75, cup: 1.25, rows: 4, cols: 5, dark: 0.6 + 0.02 * k, light: 0.97 }));
  }
  ballInto(m, [0, 0, 0.2], 0.06, 0.3);
};

/** A tulip (צבעוני): six tepals closed into an egg of a cup, the inner three a little shorter. */
const tulip: HeadBuilder = (m, rnd) => {
  ring(m, 3, 0, rnd, P({ base: 0.06, len: 1, wid: 0.42, open: 0.22, curl: -0.18, cup: 0.95, rows: 8, cols: 7, point: 0.12, dark: 0.6, light: 1 }));
  ring(m, 3, Math.PI / 3, rnd, P({ base: 0.04, z0: 0.01, len: 0.96, wid: 0.44, open: 0.14, curl: -0.12, cup: 1.0, rows: 8, cols: 7, point: 0.1, dark: 0.58, light: 0.98 }));
};

/** A tweedia floret (טווידה): a flat five-pointed star with a small upright crown in its heart. */
const tweedia: HeadBuilder = (m, rnd) => {
  ring(m, 5, 0, rnd, P({ base: 0.06, len: 0.85, wid: 0.3, open: 1.3, curl: 0.25, cup: 0.15, point: 0.6, rows: 5, cols: 5, dark: 0.8, light: 1 }));
  ring(m, 5, 0.6, rnd, P({ base: 0.03, z0: 0.02, len: 0.28, wid: 0.12, open: 0.35, cup: 0.8, rows: 3, cols: 3, dark: 0.85, light: 1 }));
};

// --- heads: bracts and spathes ----------------------------------------------------------------------

/** A curcuma (קורקומה): a cone of cupped bracts, small and tight below, opening at its top into a crown
 *  of broad pointed ones. */
const curcuma: HeadBuilder = (m, rnd) => {
  const N = 24;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const coma = t > 0.6;
    const s = coma ? (t - 0.6) / 0.4 : 0;
    petalInto(m, {
      az: i * GOLDEN + (rnd() - 0.5) * 0.2,
      ...P({ base: 0.12 + 0.05 * t, z0: 1.0 * t, len: coma ? 0.5 + 0.25 * s : 0.3, wid: coma ? 0.3 : 0.22, open: coma ? 0.6 + 0.25 * s : 0.18, curl: coma ? 0.3 : -0.05, cup: 1.0, point: 0.3, rows: 5, cols: 5, dark: coma ? 0.7 : 0.45, light: coma ? 1 : 0.62 }),
    });
  }
};

/** Safari Sunset (לויקדנדרון): a cup of narrow pointed leaf-bracts closed round a cone. */
const leucadendron: HeadBuilder = (m, rnd) => {
  ballInto(m, [0, 0, 0.22], 0.14, 0.5, 1.4);
  ring(m, 9, 0, rnd, P({ base: 0.06, z0: -0.1, len: 1, wid: 0.26, open: 0.45, curl: 0.15, cup: 0.7, point: 0.5, rows: 5, cols: 3, dark: 0.55, light: 0.95 }));
  ring(m, 8, 0.35, rnd, P({ base: 0.05, z0: 0, len: 0.85, wid: 0.26, open: 0.25, curl: 0.05, cup: 0.8, point: 0.5, rows: 5, cols: 3, dark: 0.6, light: 1 }));
  ring(m, 7, 0.7, rnd, P({ base: 0.04, z0: 0.08, len: 0.6, wid: 0.15, open: 0.18, curl: -0.1, cup: 0.7, point: 0.9, rows: 4, cols: 3, dark: 0.62, light: 1 }));
};

/** An anthurium (אנטוריום): a flat glossy heart, puckered, its tip turned down a little; the spadix
 *  (the accent) rising from the notch and leaning over it. Opening up +z. */
const anthurium: HeadBuilder = (m, _rnd, a) => {
  // The classic heart (its notch at −y, its point at +y), shifted so its middle is on the axis.
  const heart = (th: number): [number, number] => [Math.sin(th) ** 3, -(13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th)) / 16 - 0.36];
  const c: [number, number] = [0, -0.5];
  const R = 8;
  const A = 28;
  const start = m.positions.length / 3;
  m.positions.push(c[0], c[1], 0);
  m.colours.push(0.78, 0.78, 0.78);
  for (let i = 1; i <= R; i++) {
    const t = i / R;
    for (let j = 0; j < A; j++) {
      const th = (j / A) * Math.PI * 2;
      const h = heart(th);
      const x = c[0] + t * (h[0] - c[0]);
      const y = c[1] + t * (h[1] - c[1]);
      const z = 0.05 * t - 0.2 * Math.max(0, y) ** 2 + 0.02 * Math.sin(6 * th) * t;
      m.positions.push(x, y, z);
      const s = 0.8 + 0.2 * t;
      m.colours.push(s, s, s);
    }
  }
  for (let j = 0; j < A; j++) m.indices.push(start, start + 1 + j, start + 1 + ((j + 1) % A));
  for (let i = 1; i < R; i++) {
    for (let j = 0; j < A; j++) {
      const p = start + 1 + (i - 1) * A + j;
      const q = start + 1 + (i - 1) * A + ((j + 1) % A);
      m.indices.push(p, p + A, q, q, p + A, q + A);
    }
  }
  tubeVarInto(a, arc([c[0], c[1], 0.01], unit([0, 0.45, 1]), [0, 1, 0], 0.62, 0, 0.35, 6), (t) => 0.055 * (1 - 0.55 * t), 0.95, 6);
};

// --- heads: orchids (flat, their top +y, as phalaenopsis) ---------------------------------------------

interface OrchidFace {
  sepal: [len: number, wid: number];
  petal: [len: number, wid: number];
  /** How far the petals rise above the across line, radians. */
  petalUp: number;
  lip: [len: number, wid: number];
  lipCurl: number;
  point: number;
  /** The lip in the accent (a cymbidium's red lip). */
  lipAccent?: boolean;
  /** A tessellated face (a vanda's): its colours chequered this strongly. */
  chequer?: number;
}

function orchidFace(m: BloomMesh, a: BloomMesh, o: OrchidFace): void {
  const start = m.positions.length / 3;
  const sep = (az: number) => petalInto(m, { az, ...P({ base: 0.05, len: o.sepal[0], wid: o.sepal[1], open: 1.45, curl: 0.08, cup: 0.25, point: o.point, dark: 0.82, light: 1 }) });
  sep(UP);
  sep(UP + 2.3);
  sep(UP - 2.3);
  for (const s of [1, -1]) petalInto(m, { az: (s > 0 ? 0 : Math.PI) + s * o.petalUp, ...P({ base: 0.05, z0: 0.01, len: o.petal[0], wid: o.petal[1], open: 1.38, curl: 0.12, cup: 0.18, point: o.point * 0.6, dark: 0.84, light: 1 }) });
  const end = m.positions.length / 3;
  petalInto(o.lipAccent ? a : m, { az: -UP, ...P({ base: 0.03, z0: 0.04, len: o.lip[0], wid: o.lip[1], open: 1.0, curl: o.lipCurl, cup: 1.0, rows: 5, dark: 0.55, light: 0.85 }) });
  petalInto(m, { az: UP, ...P({ base: 0, z0: 0.02, len: 0.16, wid: 0.06, open: 0.5, cup: 1, rows: 3, cols: 3, dark: 0.75, light: 0.9 }) });
  if (o.chequer) {
    for (let i = start; i < end; i++) {
      const x = m.positions[i * 3];
      const y = m.positions[i * 3 + 1];
      const k = 1 - o.chequer * (0.5 + 0.5 * Math.sin(x * 38) * Math.sin(y * 38));
      for (let c = 0; c < 3; c++) m.colours[i * 3 + c] *= k;
    }
  }
}

const DENDROBIUM: OrchidFace = { sepal: [0.62, 0.17], petal: [0.62, 0.3], petalUp: 0.3, lip: [0.42, 0.2], lipCurl: 0.9, point: 0.5 };
const VANDA: OrchidFace = { sepal: [0.6, 0.36], petal: [0.58, 0.34], petalUp: 0.25, lip: [0.24, 0.1], lipCurl: 0.6, point: 0.1, chequer: 0.28 };
const CYMBIDIUM: OrchidFace = { sepal: [0.66, 0.2], petal: [0.6, 0.18], petalUp: 0.45, lip: [0.42, 0.26], lipCurl: 1.1, point: 0.4, lipAccent: true };

const orchid =
  (face: OrchidFace): HeadBuilder =>
  (m, _rnd, a) =>
    orchidFace(m, a, face);

// --- spikes ------------------------------------------------------------------------------------------

type FloretFn = (rnd: () => number) => BloomMesh;

const snapFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  for (const s of [0.4, -0.4]) petalInto(f, { az: UP + s, ...P({ base: 0.05, len: 0.8, wid: 0.4, open: 0.6, curl: 0.35, cup: 0.8, rows: 4, cols: 5, dark: 0.7, light: 1 }) });
  for (const s of [-0.75, 0, 0.75]) petalInto(f, { az: -UP + s + (rnd() - 0.5) * 0.1, ...P({ base: 0.05, len: 0.7, wid: 0.32, open: 0.9, curl: -0.25, cup: 0.9, rows: 4, cols: 5, dark: 0.7, light: 1 }) });
  return f;
};

const gladFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  ring(f, 3, UP, rnd, P({ base: 0.04, len: 1, wid: 0.38, open: 0.62, curl: 0.7, cup: 0.35, wave: 0.15, rows: 6, cols: 5, dark: 0.7, light: 1 }));
  ring(f, 3, UP + Math.PI / 3, rnd, P({ base: 0.04, z0: 0.01, len: 0.9, wid: 0.36, open: 0.55, curl: 0.6, cup: 0.4, wave: 0.15, rows: 6, cols: 5, dark: 0.66, light: 0.98 }));
  return f;
};

const delphFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  ring(f, 5, 0, rnd, P({ base: 0.05, len: 0.9, wid: 0.4, open: 1.25, curl: 0.2, cup: 0.3, point: 0.25, rows: 4, cols: 5, dark: 0.78, light: 1 }));
  ring(f, 4, 0.4, rnd, P({ base: 0.02, z0: 0.02, len: 0.3, wid: 0.18, open: 0.5, cup: 0.9, rows: 2, cols: 3, dark: 0.45, light: 0.6 }));
  return f;
};

const stockFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  ring(f, 4, 0, rnd, P({ base: 0.04, len: 0.8, wid: 0.5, open: 1.1, curl: 0.3, cup: 0.4, wave: 0.3, waves: 3, rows: 4, cols: 5, dark: 0.72, light: 1 }));
  ring(f, 4, Math.PI / 4, rnd, P({ base: 0.02, z0: 0.02, len: 0.6, wid: 0.45, open: 0.6, curl: 0.2, cup: 0.6, wave: 0.3, waves: 3, rows: 4, cols: 5, dark: 0.68, light: 0.98 }));
  return f;
};

/** A seed disc of "גרין בל": a tiny flat round pod. */
const discFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  ring(f, 6, rnd() * 2, rnd, P({ base: 0, len: 1, wid: 0.55, open: 1.5, cup: 0.15, rows: 2, cols: 3, dark: 0.8, light: 1 }));
  return f;
};

interface SpikeO {
  floret: FloretFn;
  /** Florets along it, and their size (mm, foot → tip). */
  n: number;
  size: [number, number];
  /** How far a floret sits off the rachis, a share of its size; how much it looks up (0 straight out). */
  out: number;
  lift: number;
  /** All facing one way (+y), alternately left and right — a gladiolus. */
  oneSided?: boolean;
  /** Closed buds at its tip, `budLen` long. */
  buds?: number;
  budLen?: number;
}

/** Florets up `path` from t0 to t1, into `heads`. */
function spikeAlong(heads: BloomMesh, path: V3[], o: SpikeO, rnd: () => number, t0 = 0, t1 = 1): void {
  for (let i = 0; i < o.n; i++) {
    const s = i / Math.max(1, o.n - 1);
    const t = t0 + (t1 - t0) * s;
    const { p, d } = along(path, t);
    const [u, v] = across(d, Math.abs(d[2]) > 0.95 ? X : Z);
    const az = o.oneSided ? UP + (i % 2 ? 0.55 : -0.55) : i * GOLDEN + rnd() * 0.3;
    const radial = unit(add(mul(u, Math.cos(az)), mul(v, Math.sin(az))));
    const look = unit(add(mul(radial, 1 - o.lift), mul(d, o.lift)));
    const size = (o.size[0] + (o.size[1] - o.size[0]) * s) * (0.9 + 0.2 * rnd());
    placeInto(heads, o.floret(rnd), add(p, mul(radial, size * o.out)), look, o.oneSided ? 0 : rnd() * 6, size);
  }
  const buds = o.buds ?? 0;
  for (let k = 0; k < buds; k++) {
    const { p, d } = along(path, Math.min(1, t1 + (1 - t1) * ((k + 1) / (buds + 1))));
    budAt(heads, p, unit(add(d, [0.15 * Math.cos(k * 2.4), 0.15 * Math.sin(k * 2.4), 0])), (o.budLen ?? 15) * (1 - 0.15 * k), rnd, 0.35);
  }
}

/** A fuzzy spike (veronica, a chenille plume): a tube whose radius tapers and bumps — florets too small
 *  and too many to draw, seen as its lumps. */
function fuzzAlong(heads: BloomMesh, path: V3[], r: number, rnd: () => number, o: { bumps?: number; taper?: number; shade?: number } = {}): void {
  const ph = rnd() * 6;
  const bumps = o.bumps ?? 40;
  const lump = (t: number) => 0.72 + 0.28 * Math.abs(Math.sin(t * bumps + ph)) + 0.1 * Math.sin(t * bumps * 2.7 + ph * 2);
  tubeVarInto(heads, resample(path, Math.round(bumps * 1.6) + 2), (t) => r * (1 - (o.taper ?? 0.85) * t ** 1.4) * lump(t), o.shade ?? 0.9, bumps > 20 ? 6 : 5);
}

interface SpikeStem {
  spike: SpikeO | { fuzz: number; bumps?: number };
  /** The spike's share of the stem, from its top down. */
  frac: number;
  stemR: number;
  leaves: LeafFn;
  /** A bend over the spike's tip (radians) — a veronica's nod. */
  nod?: number;
}

/** A spike stem: a straight stem leafy below, its top `frac` the spike. */
const spikeStem =
  (o: SpikeStem): StemBuilder =>
  (len, rnd) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const below = len * (1 - o.frac);
    const stalk = arc([0, 0, 0], Z, X, below, 0, 0, 10, (t) => [len * 0.01 * Math.sin(Math.PI * t), 0, 0]);
    const spike = arc(stalk[stalk.length - 1], unit(sub(stalk[stalk.length - 1], stalk[stalk.length - 2])), X, len * o.frac * 0.94, 0, o.nod ?? 0, 12);
    tubeInto(st.green, [...stalk, ...spike.slice(1)], o.stemR, o.stemR * 0.35, 0.55, 6);
    if ("fuzz" in o.spike) fuzzAlong(st.heads, spike, o.spike.fuzz, rnd, { bumps: o.spike.bumps });
    else spikeAlong(st.heads, spike, o.spike, rnd, 0, o.spike.buds ? 0.85 : 1);
    o.leaves(st.green, stalk, len, rnd);
    return st;
  };

/** A spike's top as a head: the part of its spike about twice as tall as it is wide (a head is laid by
 *  its widest ring — a whole delphinium spike on a dome would stand a hand above every rose). */
const spikeHead =
  (o: SpikeStem): HeadBuilder =>
  (m, rnd) => {
    const wide = "fuzz" in o.spike ? o.spike.fuzz * 2 : 2 * o.spike.size[0] * (o.spike.out + 0.55);
    const H = Math.min(600 * o.frac, wide * 1.9);
    const share = H / (600 * o.frac);
    const path = arc([0, 0, 0], Z, X, H, 0, 0, 10);
    if ("fuzz" in o.spike) {
      fuzzAlong(m, path, o.spike.fuzz, rnd, { bumps: (o.spike.bumps ?? 40) * share });
      return;
    }
    const sp = o.spike;
    const n = Math.max(8, Math.round(sp.n * share * 1.8));
    tubeInto(m, path, 1.2, 0.6, 0.6, 4);
    spikeAlong(m, path, { ...sp, n, size: [sp.size[1] + (sp.size[0] - sp.size[1]) * share, sp.size[1]] }, rnd, 0, sp.buds ? 0.85 : 1);
  };

const SNAPDRAGON: SpikeStem = { spike: { floret: snapFloret, n: 20, size: [26, 14], out: 0.35, lift: 0.25, buds: 4, budLen: 10 }, frac: 0.42, stemR: 4, leaves: alternate(10, 60, 12, { t0: 0.2, t1: 0.95 }) };
const GLADIOLUS: SpikeStem = { spike: { floret: gladFloret, n: 9, size: [48, 30], out: 0.25, lift: 0.3, oneSided: true, buds: 5, budLen: 32 }, frac: 0.5, stemR: 5, leaves: basal(3, 420, 30, { lean: 0.12, droop: 0.15 }) };
const VERONICA: SpikeStem = { spike: { fuzz: 9, bumps: 55 }, frac: 0.28, stemR: 2.6, leaves: opposite(6, 75, 14, { t0: 0.25, t1: 0.95, rise: 0.9 }), nod: 0.45 };
const DELPHINIUM: SpikeStem = { spike: { floret: delphFloret, n: 16, size: [32, 18], out: 0.4, lift: 0.15, buds: 5, budLen: 12 }, frac: 0.45, stemR: 4.5, leaves: cutLeaves(4, 90, 0.2, 0.85) };
/** A delphinium belladonna (דלפיניום בלדונה), the florist's BLOSSOM BRANCH: a thin wiry stem, arched, with
 *  side twigs, and on them single open florets with air between and small buds to the tips. */
const belladonnaFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  ring(f, 5, rnd() * 6, rnd, P({ base: 0.03, len: 0.95, wid: 0.62, open: 0.95, curl: 0.25, cup: 0.45, rows: 3, cols: 3, dark: 0.74, light: 1 }));
  return f;
};
function belladonnaInto(heads: BloomMesh, green: BloomMesh, path: V3[], len: number, rnd: () => number): void {
  const TWIGS = 9;
  const side = (at: V3, dir: V3, L: number, florets: number) => {
    const twig = arc(at, dir, Z, L, 0.25, 0.35, 5);
    tubeInto(green, twig, 1.1, 0.6, 0.72, 3);
    for (let i = 0; i < florets; i++) {
      const { p, d } = along(twig, florets === 1 ? 1 : 0.35 + (0.65 * i) / (florets - 1));
      const az = rnd() * 6.28;
      const look = unit(add(d, [Math.cos(az) * 0.9, Math.sin(az) * 0.9, 0.1]));
      placeInto(heads, belladonnaFloret(rnd), add(p, mul(look, 5)), look, 0, 15 * (0.8 + 0.45 * rnd()));
    }
    budAt(heads, twig[twig.length - 1], unit(sub(twig[twig.length - 1], twig[twig.length - 2])), 9, rnd, 0.4);
  };
  for (let k = 0; k < TWIGS; k++) {
    const t = 0.08 + (0.84 * k) / TWIGS;
    const { p, d } = along(path, t);
    const [u, v] = across(d, Math.abs(d[2]) > 0.95 ? X : Z);
    const az = k * GOLDEN + rnd() * 0.5;
    side(p, unit(add(add(mul(u, Math.cos(az)), mul(v, Math.sin(az))), mul(d, 0.9))), len * (0.15 * (1 - 0.6 * t)) * (0.8 + 0.4 * rnd()), k < 6 ? 3 : 2);
  }
  for (const t of [0.93, 0.97, 1]) budAt(heads, along(path, t).p, along(path, t).d, 9, rnd, 0.4);
}
const belladonnaHead: HeadBuilder = (m, rnd) => belladonnaInto(m, m, arc([0, 0, 0], Z, X, 130, 0, 0.2, 8), 420, rnd);
const belladonnaStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const stem = arc([0, 0, 0], Z, X, len * 0.97, 0, 0.3, 14);
  tubeInto(st.green, stem, 2.4, 1, 0.62, 4);
  belladonnaInto(st.heads, st.green, stem.slice(4), len, rnd);
  return st;
};
const STOCK: SpikeStem = { spike: { floret: stockFloret, n: 22, size: [24, 14], out: 0.3, lift: 0.35, buds: 4, budLen: 9 }, frac: 0.35, stemR: 5, leaves: alternate(12, 80, 18, { t0: 0.2, t1: 0.98, rise: 1.4, droop: 0.4 }) };

// --- plumes and chenille -----------------------------------------------------------------------------

/** An astilbe's plume (אסטילבה): a tapering panicle of feathery branchlets, the lower ones longest. */
function astilbePlume(heads: BloomMesh, path: V3[], H: number, rnd: () => number): void {
  fuzzAlong(heads, path, H * 0.05, rnd, { bumps: 30, taper: 0.7 });
  const n = 15;
  for (let k = 0; k < n; k++) {
    const t = 0.05 + 0.85 * (k / n);
    const { p, d } = along(path, t);
    const az = k * GOLDEN;
    const [u, v] = across(d, Math.abs(d[2]) > 0.95 ? X : Z);
    const out = unit(add(add(mul(u, Math.cos(az)), mul(v, Math.sin(az))), mul(d, 0.7)));
    const L = H * (0.26 * (1 - t) + 0.06);
    fuzzAlong(heads, arc(p, out, Z, L, 0, -0.2, 5), H * 0.042, rnd, { bumps: 10, taper: 0.5 });
  }
}

const astilbeHead: HeadBuilder = (m, rnd) => astilbePlume(m, arc([0, 0, 0], Z, X, 1, 0, 0, 8), 1, rnd);

const astilbeStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const stalk = arc([0, 0, 0], Z, X, len * 0.62, 0, 0, 8);
  const plume = arc(stalk[stalk.length - 1], Z, X, len * 0.36, 0, 0.15, 8);
  tubeInto(st.green, [...stalk, ...plume.slice(1)], 2.6, 1, 0.5, 5);
  astilbePlume(st.heads, plume, len * 0.36, rnd);
  cutLeaves(2, 80, 0.3, 0.6)(st.green, stalk, len, rnd);
  return st;
};

/** Upright amaranthus (אמרנטוס זקוף): a thick chenille plume with shorter ones branching off it. */
function chenilleBunch(heads: BloomMesh, from: V3, H: number, rnd: () => number): void {
  fuzzAlong(heads, arc(from, Z, X, H, 0, 0.25, 14), H * 0.07, rnd, { bumps: 34, taper: 0.75 });
  for (let k = 0; k < 4; k++) {
    const az = k * GOLDEN + 0.4;
    const at = add(from, [0, 0, H * (0.05 + 0.12 * k)]);
    fuzzAlong(heads, arc(at, unit([Math.cos(az) * 0.8, Math.sin(az) * 0.8, 1]), Z, H * (0.55 - 0.08 * k), 0, 0.4, 10), H * 0.05, rnd, { bumps: 24, taper: 0.8 });
  }
}

const amaranthusUprightHead: HeadBuilder = (m, rnd) => chenilleBunch(m, [0, 0, 0], 1, rnd);

const amaranthusUprightStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const stalk = arc([0, 0, 0], Z, X, len * 0.6, 0, 0, 8);
  tubeInto(st.green, stalk, 5.5, 4, 0.5, 6);
  chenilleBunch(st.heads, stalk[stalk.length - 1], len * 0.4, rnd);
  alternate(5, 150, 80, { shape: "ovate", t0: 0.35, t1: 0.95, rise: 0.6, droop: 0.7 })(st.green, stalk, len, rnd);
  return st;
};

/** A tufted tail down `path`, `rad(t)` thick: a thin cord, and all over it little pointed tufts standing out and
 *  down, each its own shade. (A smooth skin read as seaweed, knots round a core as a string of beads.) */
function fuzzInto(m: BloomMesh, path: V3[], rad: (t: number) => number, tufts: number, rnd: () => number): void {
  tubeVarInto(m, path.filter((_, i) => i % 4 === 0 || i === path.length - 1), (t) => rad(t) * 0.75, 0.82, 4);
  for (let i = 0; i < tufts; i++) {
    const t = (i + rnd()) / tufts;
    const k = Math.min(path.length - 2, Math.floor(t * (path.length - 1)));
    const c = path[k];
    const d = unit(add(path[k + 1], mul(c, -1)));
    const [u, v] = across(d, Math.abs(d[2]) > 0.95 ? [1, 0, 0] : Z);
    const a = i * GOLDEN;
    const r = rad(t);
    const out = add(mul(u, Math.cos(a)), mul(v, Math.sin(a)));
    const side = add(mul(u, -Math.sin(a)), mul(v, Math.cos(a)));
    const at = add(c, add(mul(out, r * 0.35), mul(add(path[k + 1], mul(c, -1)), rnd())));
    const tip = add(at, add(mul(out, r * (0.9 + 0.5 * rnd())), mul(d, r * (0.2 + 0.8 * rnd()))));
    const from = m.positions.length / 3;
    const s = 0.84 + 0.14 * rnd();
    m.positions.push(...add(at, mul(side, r * 0.8)), ...add(at, mul(side, -r * 0.8)), ...tip);
    m.colours.push(s * 0.8, s * 0.8, s * 0.77, s * 0.8, s * 0.8, s * 0.77, s, s, s * 0.95);
    m.indices.push(from, from + 1, from + 2);
  }
}

/** Trailing amaranthus (אמרנטוס נשפך): chenille tassels spilling out over the top and hanging down. */
function tasselsInto(heads: BloomMesh, from: V3, L: number, n: number, rnd: () => number, k = 1): void {
  for (let i = 0; i < n; i++) {
    const az = i * GOLDEN + rnd() * 0.4;
    // Out over the rim a little, then straight down, swaying.
    const reach = L * (0.3 + 0.7 * rnd());
    const out = arc(from, unit([Math.cos(az), Math.sin(az), 0.5]), Z, reach * (0.05 + 0.1 * rnd()), 0.2, 2.0, 5);
    const o = out[out.length - 1];
    const sway = rnd() * 6;
    const down = Array.from({ length: 18 }, (_, j): V3 => {
      const t = (j + 1) / 18;
      return [o[0] + Math.cos(az) * reach * 0.06 * t + Math.sin(t * 5 + sway) * reach * 0.045 * t, o[1] + Math.sin(az) * reach * 0.06 * t + Math.cos(t * 4 + sway * 2) * reach * 0.04 * t, o[2] - reach * 0.82 * t];
    });
    // Chenille: one soft tail, its skin all little tufts, thick and thin along the way, thinning to its tip.
    fuzzInto(heads, resample([...out, ...down], 34), (t) => L * 0.017 * k * (1 - 0.72 * t * t) * (0.84 + 0.16 * Math.sin(t * 19 + i * 2)), Math.round(135 * (reach / L)), rnd);
  }
}

const amaranthusHead: HeadBuilder = (m, rnd) => {
  tasselsInto(m, [0, 0, 0.3], 1, 9, rnd, 1.15);
};

const amaranthusStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const stalk = arc([0, 0, 0], Z, X, len * 0.82, 0, 0, 10, (t) => [len * 0.02 * Math.sin(Math.PI * t), 0, 0]);
  tubeInto(st.green, stalk, 5, 3.5, 0.5, 6);
  tasselsInto(st.heads, stalk[stalk.length - 1], len * 0.55, 6, rnd);
  alternate(4, 140, 75, { shape: "ovate", t0: 0.45, t1: 0.95, rise: 0.6, droop: 0.7 })(st.green, stalk, len, rnd);
  return st;
};

// --- balls -------------------------------------------------------------------------------------------

/** A cluster: `n` florets of size `size` (share of its radius 1) on a dome `dome(ρ)`, looking up and out
 *  by `tilt`. */
function clusterInto(m: BloomMesh, rnd: () => number, o: { n: number; floret: FloretFn; size: number; dome: (rho: number) => number; tilt: number }): void {
  for (let i = 0; i < o.n; i++) {
    const rho = Math.sqrt((i + 0.5) / o.n) * (1 - o.size * 0.5);
    const th = i * GOLDEN;
    const p: V3 = [rho * Math.cos(th), rho * Math.sin(th), o.dome(rho)];
    placeInto(m, o.floret(rnd), p, unit([p[0] * o.tilt, p[1] * o.tilt, 1]), rnd() * 6, o.size * (0.88 + 0.24 * rnd()));
  }
}

const sweetWilliamFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  ring(f, 5, 0, rnd, P({ base: 0.04, len: 0.8, wid: 0.42, open: 1.4, curl: 0.1, cup: 0.15, wave: 0.35, waves: 6, rows: 4, cols: 5, dark: 0.8, light: 1 }));
  ring(f, 5, 0.3, rnd, P({ base: 0.03, z0: 0.02, len: 0.3, wid: 0.3, open: 1.35, rows: 2, cols: 3, dark: 0.4, light: 0.55 }));
  return f;
};

const bouvardiaFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  ring(f, 4, 0, rnd, P({ base: 0.01, len: 0.6, wid: 0.16, open: 0.05, cup: 1.0, rows: 3, cols: 3, dark: 0.7, light: 0.9 }));
  ring(f, 4, Math.PI / 4, rnd, P({ base: 0.09, z0: 0.55, len: 0.45, wid: 0.3, open: 1.45, curl: 0.1, cup: 0.2, point: 0.4, rows: 3, cols: 5, dark: 0.85, light: 1 }));
  return f;
};

const phloxFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  ring(f, 5, 0, rnd, P({ base: 0.05, len: 0.7, wid: 0.42, open: 1.45, curl: -0.05, cup: 0.2, rows: 3, cols: 5, dark: 0.78, light: 1 }));
  return f;
};

/** A milkweed floret (אסקלפיאס): five petals swept straight back, five hoods standing up over them. */
const asclepiasFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  ring(f, 5, 0, rnd, P({ base: 0.05, len: 0.5, wid: 0.2, open: 2.6, curl: 0.2, cup: 0.4, rows: 3, cols: 3, dark: 0.72, light: 0.95 }));
  ring(f, 5, 0.6, rnd, P({ base: 0.06, z0: 0.02, len: 0.35, wid: 0.12, open: 0.35, cup: 1, rows: 3, cols: 3, dark: 0.85, light: 1 }));
  return f;
};

/** Sweet William (ציפורן ברבטוס): a flat-topped head of fringed florets, each with a darker eye. */
const sweetWilliam: HeadBuilder = (m, rnd) => clusterInto(m, rnd, { n: 22, floret: sweetWilliamFloret, size: 0.22, dome: (r) => 0.15 * (1 - r * r), tilt: 0.4 });

/** Bouvardia (בוורדיה): a rounded cluster of slender tubes, each opening to a four-pointed star. */
const bouvardia: HeadBuilder = (m, rnd) => clusterInto(m, rnd, { n: 22, floret: bouvardiaFloret, size: 0.34, dome: (r) => 0.35 * (1 - r * r), tilt: 0.8 });

/** Phlox (פלוקס): a domed panicle of flat five-petalled florets, a few buds at its crown. */
const phlox: HeadBuilder = (m, rnd) => {
  clusterInto(m, rnd, { n: 30, floret: phloxFloret, size: 0.22, dome: (r) => 0.45 * Math.pow(Math.max(0, 1 - r * r), 0.8), tilt: 1.0 });
  for (let k = 0; k < 5; k++) placeInto(m, bud(rnd, 5, 0.3), [0.08 * Math.cos(k * 2.4), 0.08 * Math.sin(k * 2.4), 0.48], unit([0.2 * Math.cos(k * 2.4), 0.2 * Math.sin(k * 2.4), 1]), 0, 0.14);
};

/** One milkweed umbel: florets on fine stalks radiating from a point into a rounded head. */
const asclepias: HeadBuilder = (m, rnd) => {
  const n = 18;
  const cap = Math.cos((70 * Math.PI) / 180);
  for (let i = 0; i < n; i++) {
    const h = 1 - (1 - cap) * ((i + 0.5) / n);
    const th = Math.acos(h);
    const ph = i * GOLDEN;
    const nrm: V3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
    const p = mul(nrm, 0.85);
    tubeInto(m, [[0, 0, -0.1], p], 0.012, 0.01, 0.6, 3);
    placeInto(m, asclepiasFloret(rnd), p, nrm, rnd() * 6, 0.32);
  }
};

// --- clouds ------------------------------------------------------------------------------------------

const tinyFloret: FloretFn = (rnd) => {
  const f = emptyMesh();
  ring(f, 5, rnd() * 2, rnd, P({ base: 0.01, len: 0.06, wid: 0.04, open: 1.2, cup: 0.3, rows: 2, cols: 3, dark: 0.8, light: 1 }));
  return f;
};

/** Limonium (לימוניום, "עדעד"): a dense puff of tiny papery florets, radius 0.5, over a few dim ones in
 *  its depth, so it reads as a clump and not as florets in the air. */
function limoniumCloud(m: BloomMesh, rnd: () => number, count = 70): void {
  for (let i = 0; i < Math.round(count / 6); i++) {
    const a = i * GOLDEN;
    const c = 1 - (i + 0.5) / (count / 6);
    const s = Math.sqrt(1 - c * c) * 0.27;
    beadInto(m, [s * Math.cos(a), s * Math.sin(a), 0.2 * c], 0.13, 0.62, 0.8);
  }
  // Even over a low dome (a golden spiral), each floret nudged off its spot.
  for (let i = 0; i < count; i++) {
    const c = 1 - ((i + 0.5) / count) * 1.25;
    const s = Math.sqrt(Math.max(0, 1 - c * c));
    const a = i * GOLDEN + rnd() * 0.5;
    const k = 0.36 + 0.1 * rnd();
    const p: V3 = [k * s * Math.cos(a), k * s * Math.sin(a), k * 0.8 * c];
    placeInto(m, tinyFloret(rnd), p, unit(add(p, [0, 0, 0.12])), rnd() * 6, 1.35 + 0.5 * rnd());
  }
}

/** Goldenrod (סולידגו): arching side sprays strung along their upper side with tiny florets, into a
 *  pyramid of a plume. */
function solidagoPlume(heads: BloomMesh, green: BloomMesh, path: V3[], H: number, rnd: () => number, beads = 12): void {
  const n = 7;
  for (let k = 0; k < n; k++) {
    const t = 0.1 + 0.85 * (k / n);
    const { p, d } = along(path, t);
    const az = k * GOLDEN + rnd() * 0.3;
    const [u, v] = across(d, Math.abs(d[2]) > 0.95 ? X : Z);
    const out = unit(add(add(mul(u, Math.cos(az)), mul(v, Math.sin(az))), mul(d, 0.5)));
    const L = H * (0.55 * (1 - t) + 0.15);
    const br = arc(p, out, Z, L, 0.2, 1.1, 6);
    tubeInto(green, br, H * 0.006, H * 0.003, 0.55, 3);
    for (let i = 0; i < beads; i++) {
      const q = along(br, 0.2 + 0.8 * (i / beads)).p;
      beadInto(heads, add(q, [0, 0, H * 0.018]), H * 0.03 * (1 - 0.35 * (i / beads)), 0.95);
    }
  }
}

const solidagoHead: HeadBuilder = (m, rnd) => {
  const path = arc([0, 0, 0], Z, X, 1, 0, 0, 6);
  tubeInto(m, path, 0.01, 0.005, 0.6, 3);
  solidagoPlume(m, m, path, 1, rnd);
};

const solidagoStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const stalk = arc([0, 0, 0], Z, X, len * 0.6, 0, 0, 8);
  const top = arc(stalk[stalk.length - 1], Z, X, len * 0.38, 0, 0.25, 8);
  tubeInto(st.green, [...stalk, ...top.slice(1)], 3, 1.2, 0.5, 5);
  solidagoPlume(st.heads, st.green, top, len * 0.38, rnd, 16);
  alternate(12, 70, 12, { t0: 0.2, t1: 1, rise: 1.4, droop: 0.35 })(st.green, stalk, len, rnd);
  return st;
};

/** A wiry stem forking again and again into clusters (limonium, as gypsophila is built). */
const cloudStem =
  (cluster: (m: BloomMesh, rnd: () => number) => void, o: { trunk: number; depth: number; scale: number; minMm: number; winged?: boolean }): StemBuilder =>
  (len, rnd) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const trunkPath = arc([0, 0, 0], Z, X, len * o.trunk, 0, 0, 6);
    tubeInto(st.green, trunkPath, o.winged ? 3.2 : 2.4, 2, 0.55, o.winged ? 3 : 5);
    const branch = (p: V3, d: V3, L: number, depth: number) => {
      const path = arc(p, d, Z, L, 0, 0.1, 3);
      tubeInto(st.green, path, Math.max(0.6, 1.8 - depth * 0.35), Math.max(0.5, 1.5 - depth * 0.35), 0.6, o.winged ? 3 : 4);
      const end = along(path, 1);
      if (depth >= o.depth) {
        const c = emptyMesh();
        cluster(c, rnd);
        placeInto(st.heads, c, end.p, end.d, rnd() * 6, Math.max(o.minMm, len * o.scale));
        return;
      }
      const [a, b] = across(end.d, Z);
      for (let k = 0; k < 3; k++) {
        const az = (k / 3) * Math.PI * 2 + rnd() * 1.2;
        const spread = 0.36 + 0.2 * rnd();
        branch(end.p, unit(add(end.d, add(mul(a, Math.cos(az) * spread), mul(b, Math.sin(az) * spread)))), L * (0.62 + 0.15 * rnd()), depth + 1);
      }
    };
    branch(trunkPath[trunkPath.length - 1], Z, len * (1 - o.trunk) * 0.42, 0);
    return st;
  };

/** "גרין בל" as בוקי sells it: a wiry tip strung with a raceme of tiny flat round seed pods. */
function discRaceme(heads: BloomMesh, green: BloomMesh, p: V3, d: V3, L: number, rnd: () => number): void {
  const path = arc(p, d, Z, L, 0, 0.15, 5);
  tubeInto(green, path, 0.6, 0.4, 0.6, 3);
  const n = Math.max(6, Math.round(L / 5));
  for (let i = 0; i < n; i++) {
    const { p: q, d: dd } = along(path, 0.15 + 0.85 * (i / n));
    const az = i * GOLDEN;
    const [u, v] = across(dd, Z);
    const out = unit(add(add(mul(u, Math.cos(az)), mul(v, Math.sin(az))), mul(dd, 0.6)));
    const at = add(q, mul(out, 2.5));
    tubeInto(green, [q, at], 0.3, 0.3, 0.6, 3);
    placeInto(heads, discFloret(rnd), at, unit(add(out, mul(Z, 0.3))), 0, 2.6 * (1 - 0.35 * (i / n)) * (0.85 + 0.3 * rnd()));
  }
}

const greenBellHead: HeadBuilder = (m, rnd) => {
  for (let k = 0; k < 7; k++) {
    const az = k * GOLDEN;
    const lean = k === 0 ? 0 : 0.55;
    discRaceme(m, m, [0, 0, 0], unit([Math.cos(az) * lean, Math.sin(az) * lean, 1]), 70 * (k === 0 ? 1 : 0.8), rnd);
  }
};

const greenBellStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const trunk = arc([0, 0, 0], Z, X, len * 0.45, 0, 0, 6);
  tubeInto(st.green, trunk, 2, 1.4, 0.55, 4);
  const from = trunk[trunk.length - 1];
  const n = 9;
  for (let k = 0; k < n; k++) {
    const az = k * GOLDEN;
    const lean = 0.25 + 0.35 * (k / n);
    const at = add(from, [0, 0, -len * 0.18 * (k / n)]);
    const reach = len * (0.42 - 0.1 * (k / n));
    const bp = arc(at, unit([Math.cos(az) * lean, Math.sin(az) * lean, 1]), Z, reach * 0.45, 0, 0.1, 3);
    tubeInto(st.green, bp, 0.9, 0.7, 0.6, 3);
    discRaceme(st.heads, st.green, bp[bp.length - 1], along(bp, 1).d, reach * 0.55, rnd);
  }
  alternate(4, 40, 6, { t0: 0.3, t1: 0.9, rise: 1.2, droop: 0.3 })(st.green, trunk, len, rnd);
  return st;
};

// --- bells, orchids and the rest of the stems --------------------------------------------------------

/** A lily's stem (bells): narrow leaves all the way up, flowers and long buds on stalks from its top,
 *  looking `up` (0 out — an oriental's — to 1 up, an Asiatic's). */
const bellsStem =
  (build: HeadBuilder, o: { flowers: number; buds: number; r: number; up: number; budLen: number }): StemBuilder =>
  (len, rnd, seed) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    // Never so low that the flowers on it reach under the foot: cut short (the room builds nothing under
    // 120 mm), a lily's face-out flowers hung from −30 mm, inside the foam or the vase (PR #71 review).
    // It binds only on a short stem — at any ordinary length the formula is far above it.
    const top = Math.max(o.r * 1.3, len - o.r * (0.9 + o.up * 0.6) - len * 0.06);
    const path = arc([0, 0, 0], Z, X, top, 0, 0, 12, (t) => [len * 0.012 * Math.sin(Math.PI * t), 0, 0]);
    tubeInto(st.green, path, 4.5, 3.6, 0.55, 6);
    alternate(Math.round(len / 45), 95, 22, { t0: 0.1, t1: 0.88, rise: 1.6, droop: 0.55, shrink: 0.35 })(st.green, path, len, rnd);
    const n = o.flowers + o.buds;
    for (let i = 0; i < n; i++) {
      const isBud = i >= o.flowers;
      const at = along(path, isBud ? 0.98 : 0.84 + 0.14 * (i / Math.max(1, o.flowers))).p;
      const az = i * GOLDEN + 0.3;
      const out = isBud ? 0.35 : 1.1 - o.up * 0.6;
      const dir = unit([Math.cos(az) * out, Math.sin(az) * out, 1]);
      const ped = arc(at, dir, Z, len * (isBud ? 0.05 : 0.07), 0, isBud ? -0.1 : 0.15, 4);
      tubeInto(st.green, ped, 1.8, 1.5, 0.55, 4);
      const end = along(ped, 1);
      if (isBud) budAt(st.heads, end.p, end.d, o.budLen * (0.85 + 0.3 * rnd()), rnd, 0.3);
      else {
        const look = unit(add(mul(end.d, 0.4), [Math.cos(az) * (1 - o.up), Math.sin(az) * (1 - o.up), 0.25 + o.up]));
        headAt(st, build, add(end.p, mul(look, o.r * 0.45)), look, o.r, seed + i, rnd() * 6);
      }
    }
    return st;
  };

/** A freesia stem: up, then bent level at its top into a one-sided row of florets looking up, opening
 *  from the bend and closing to buds at the tip; sword leaves at its foot. */
const freesiaStem: StemBuilder = (len, rnd, seed) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const rise = arc([0, 0, 0], Z, X, len * 0.82, 0, 0, 10);
  const row = arc(rise[rise.length - 1], Z, X, len * 0.2, 0, -1.45, 8);
  tubeInto(st.green, [...rise, ...row.slice(1)], 2.6, 1.4, 0.55, 5);
  for (let i = 0; i < 8; i++) {
    const { p } = along(row, 0.18 + 0.1 * i);
    if (i < 4) headAt(st, freesia, add(p, [0, 0, 22 - 3 * i]), unit([0.35, 0, 1]), 32 - 3 * i, seed + i, rnd() * 6);
    else budAt(st.heads, p, unit([0.5, 0, 1]), 16 - 2 * (i - 4), rnd, 0.32);
  }
  basal(2, 220, 14, { lean: 0.15, droop: 0.4 })(st.green, rise, len, rnd);
  return st;
};

/** Roselle's stem: its calyces set alternately up its upper half on short stalks, looking up and out;
 *  a few leaves under them. */
const roselleStem: StemBuilder = (len, rnd, seed) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const path = arc([0, 0, 0], Z, X, len * 0.95, 0, 0, 12, (t) => [len * 0.015 * Math.sin(Math.PI * t), 0, 0]);
  tubeInto(st.green, path, 4.5, 2.2, 0.5, 6);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const { p } = along(path, 0.45 + 0.5 * (i / (n - 1)));
    const az = i * 2.2;
    const dir = unit([Math.cos(az) * 0.55, Math.sin(az) * 0.55, 1]);
    const end = add(p, mul(dir, 10));
    tubeInto(st.green, [p, end], 2, 1.8, 0.5, 4);
    const r = 20 * (1 - 0.25 * (i / n));
    headAt(st, roselle, add(end, mul(dir, r * 0.9)), dir, r, seed + i, rnd() * 6);
  }
  alternate(4, 90, 55, { shape: "ovate", t0: 0.15, t1: 0.42, rise: 0.8, droop: 0.6 })(st.green, path, len, rnd);
  return st;
};

/** Safari Sunset's stem: woody, parting into three leafy branches, each crowded with narrow leaves up
 *  to a small head; the leaves near the heads take the flower's colour. */
const leucadendronStem: StemBuilder = (len, rnd, seed) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const trunk = arc([0, 0, 0], Z, X, len * 0.5, 0, 0, 8);
  tubeInto(st.green, trunk, 4, 3, 0.4, 6);
  const leafy = (path: V3[], n: number) => {
    for (let k = 0; k < n; k++) {
      const t = 0.1 + 0.88 * (k / n);
      const { p, d } = along(path, t);
      const az = k * GOLDEN;
      const [u, v] = across(d, Z);
      const out = unit(add(add(mul(u, Math.cos(az) * 0.5), mul(v, Math.sin(az) * 0.5)), d));
      leafInto(t > 0.6 ? st.heads : st.green, p, out, Z, 42 * (1 - 0.3 * t), 6, { shape: "lance", fold: 0.4, droop: 0.15, dark: 0.5, light: 0.85, rows: 4 });
    }
  };
  leafy(trunk, 10);
  for (let b = 0; b < 3; b++) {
    const az = b * 2.1 + 0.4;
    const lean = b === 0 ? 0.1 : 0.4;
    const br = arc(trunk[trunk.length - 1], unit([Math.cos(az) * lean, Math.sin(az) * lean, 1]), Z, len * (b === 0 ? 0.44 : 0.36), 0, 0, 8);
    tubeInto(st.green, br, 2.6, 1.6, 0.42, 5);
    leafy(br, 18);
    const end = along(br, 1);
    headAt(st, leucadendron, add(end.p, mul(end.d, 14)), end.d, 18, seed + b, rnd() * 6);
  }
  return st;
};

/** An orchid spray — a dendrobium's cane gently arching with flowers both sides, a vanda's straight
 *  stem crowded with big flowers at its top, a cymbidium's arching spike. All face +y (the room's
 *  front), their top up. */
const orchidSpray =
  (build: HeadBuilder, o: { n: number; r: number; from: number; to: number; arch: number; buds: number; stalk: number; stemR: number }): StemBuilder =>
  (len, rnd, seed) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const rise = arc([0, 0, 0], Z, X, len * 0.5, 0, 0, 6);
    const arch = arc(rise[rise.length - 1], Z, [0, 1, 0], len * 0.5, 0, o.arch, 12);
    const path = [...rise, ...arch.slice(1)];
    tubeInto(st.green, path, o.stemR, o.stemR * 0.6, 0.5, 6);
    for (let i = 0; i < o.n; i++) {
      const { p } = along(path, o.from + (o.to - o.from) * (i / Math.max(1, o.n - 1)));
      const face = unit([i % 2 ? 0.55 : -0.55, 1, -0.1]);
      const r = o.r * (1 - 0.15 * (i / o.n)) * (0.92 + 0.16 * rnd());
      const stalkEnd = add(p, add(mul(face, o.stalk), [0, 0, -o.stalk * 0.3]));
      tubeInto(st.green, [p, stalkEnd], 1.3, 1.1, 0.55, 4);
      headAt(st, build, add(stalkEnd, mul(face, 4)), face, r, seed + i, Math.PI + (rnd() - 0.5) * 0.3);
    }
    for (let k = 0; k < o.buds; k++) {
      const { p, d } = along(path, Math.min(0.995, o.to + 0.03 * (k + 1)));
      budAt(st.heads, p, unit(add(d, [0, 0.4, 0])), o.r * 0.45 * (1 - 0.2 * k), rnd, 0.45);
    }
    return st;
  };

// --- the plume and the twigs (sprigs: from the origin along +x) ---------------------------------------

/** Pampas (פמפס): a bare stiff stalk to a long feathery plume of fine strands. */
const pampasSprig: SprigBuilder = (m, o, dir, up, len, rnd) => {
  const steps = 14;
  const path = arc(o, dir, up, len, 0.05, 0.25, steps);
  const from = Math.round(0.45 * steps);
  tubeInto(m, path.slice(0, from + 1), Math.max(1.8, len * 0.006), Math.max(1.4, len * 0.005), 0.55, 5);
  const plume = path.slice(from);
  const L = len * (1 - from / steps);
  tubeVarInto(m, plume, (t) => L * 0.028 * Math.sin(Math.PI * (0.15 + 0.85 * t)) ** 0.7, 0.85, 6);
  // A soft open feather, not a spindle: the wisps splay out from the rachis (seen on the board).
  const N = Math.round(Math.min(950, L * 1.8));
  for (let i = 0; i < N; i++) {
    const t = rnd();
    const { p, d } = along(plume, t);
    const [u, v] = across(d, up);
    const az = rnd() * Math.PI * 2;
    const sdir = unit(add(mul(d, 0.45), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
    const sl = L * 0.2 * Math.sin(Math.PI * (0.1 + 0.9 * t)) ** 0.8 * (0.55 + 0.6 * rnd());
    const w = mul(d, 2.4);
    const tip = add(p, mul(sdir, sl));
    const start = m.positions.length / 3;
    m.positions.push(...sub(p, w), ...add(p, w), ...tip);
    const sh = 0.7 + 0.15 * rnd();
    m.colours.push(sh, sh, sh, sh, sh, sh, 1, 1, 1);
    m.indices.push(start, start + 1, start + 2);
  }
};

/** Beautyberry (קליקרפה): a bare woody twig, its nodes ringed with tight clusters of small berries
 *  (the accent), a side twig off it. */
const callicarpaSprig: SprigBuilder = (m, o, dir, up, len, _rnd, a) => {
  const path = arc(o, dir, up, len, 0.2, 0.45, 10);
  tubeInto(m, path, Math.max(1.6, len * 0.006), 1, 0.4, 5);
  const clusters = (p0: V3[], n: number, size: number) => {
    for (let k = 0; k < n; k++) {
      const { p } = along(p0, 0.2 + 0.78 * (k / Math.max(1, n - 1)));
      const r = size * (1 - 0.25 * (k / n));
      for (let i = 0; i < 13; i++) {
        const th = Math.acos(1 - 2 * ((i + 0.5) / 13));
        const ph = i * GOLDEN;
        beadInto(a, add(p, [r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph), r * 0.85 * Math.cos(th)]), Math.max(2.4, size * 0.42), 0.95);
      }
    }
  };
  const n = Math.max(3, Math.round(len / 70));
  clusters(path, n, Math.min(15, len * 0.045));
  const side = along(path, 0.45);
  const [s0] = across(side.d, up);
  const twig = arc(side.p, unit(add(side.d, mul(s0, 0.8))), up, len * 0.35, 0.3, 0.3, 5);
  tubeInto(m, twig, 1.1, 0.7, 0.4, 4);
  clusters(twig, Math.max(2, Math.round(n / 2)), Math.min(12, len * 0.036));
};

/** A pomegranate twig (רימון): a woody twig with narrow glossy leaves, its fruit (the accent) hanging
 *  from its end, crowned with its calyx. */
const pomegranateSprig: SprigBuilder = (m, o, dir, up, len, rnd, a) => {
  const path = arc(o, dir, up, len * 0.85, 0.25, 0.5, 8);
  tubeInto(m, path, Math.max(2, len * 0.008), 1.4, 0.4, 5);
  for (let k = 0; k < 7; k++) {
    const { p, d } = along(path, 0.2 + 0.11 * k);
    const az = k * GOLDEN;
    const [u, v] = across(d, up);
    const out = unit(add(mul(d, 0.6), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
    const size = Math.min(65, len * 0.14) * (0.85 + 0.3 * rnd());
    leafInto(m, p, out, up, size, size * 0.26, { shape: "lance", fold: 0.25, droop: 0.4, dark: 0.45, light: 0.85 });
  }
  const end = along(path, 1);
  const R = Math.min(42, len * 0.12);
  // The fruit HANGS: down is the world's −z, the same in the sprig (laid with `up` +z) and on the upright
  // stem, where `up` is +x and "below `up`" hung it off the twig's side (PR #71 review).
  const down: V3 = [0, 0, -1];
  const c = add(end.p, mul(down, R * 0.9));
  ballInto(a, c, R, 0.9, 0.92);
  const crownAt = add(c, mul(down, R * 0.95));
  const [u, v] = across(down, X);
  for (let i = 0; i < 6; i++) {
    const az = (i / 6) * Math.PI * 2;
    leafInto(a, crownAt, unit(add(down, add(mul(u, Math.cos(az) * 0.5), mul(v, Math.sin(az) * 0.5)))), Z, R * 0.32, R * 0.14, { shape: "needle", fold: 0.3, droop: -0.4, dark: 0.6, light: 0.8, rows: 3 });
  }
};

/** A fingered citron (בודהה פינגרס): a short woody stalk, two leaves, and the fruit (the accent) — a
 *  knuckle splitting into a dozen fat fingers that curl up and out. */
const buddhaSprig: SprigBuilder = (m, o, dir, up, len, rnd, a) => {
  const R = Math.min(55, len * 0.25);
  const path = arc(o, dir, up, Math.max(20, len - R * 1.4), 0.15, 0.2, 6);
  tubeInto(m, path, Math.max(2, len * 0.008), 1.6, 0.4, 5);
  for (const sd of [1, -1]) {
    const { p, d } = along(path, 0.7);
    const [s0] = across(d, up);
    leafInto(m, p, unit(add(d, mul(s0, sd * 1.2))), up, R * 1.3, R * 0.6, { shape: "ovate", fold: 0.2, droop: 0.4, dark: 0.45, light: 0.85 });
  }
  const end = along(path, 1);
  const c = add(end.p, mul(end.d, R * 0.35));
  ballInto(a, c, R * 0.38, 0.85, 0.9);
  const [u, v] = across(end.d, up);
  for (let i = 0; i < 13; i++) {
    const az = i * GOLDEN;
    const out = unit(add(mul(end.d, 0.55 + 0.4 * rnd()), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
    const finger = arc(add(c, mul(out, R * 0.2)), out, end.d, R * (1 + 0.7 * rnd()), 0, -(0.6 + 0.8 * rnd()), 7);
    tubeVarInto(a, finger, (t) => R * 0.16 * (1 - 0.55 * t) * (t > 0.92 ? 0.6 : 1), 0.92, 6);
  }
};

/** A sprig grown up as a whole stem, side shoots off it, its accent kept. */
const uprightSprig =
  (sprig: SprigBuilder, sides = 0): StemBuilder =>
  (len, rnd) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const accent = emptyMesh();
    sprig(st.green, [0, 0, 0], Z, X, len, rnd, accent);
    for (let k = 0; k < sides; k++) {
      const az = k * GOLDEN + 0.5;
      sprig(st.green, [0, 0, len * (0.4 + 0.15 * k)], unit([Math.cos(az), Math.sin(az), 1.5]), Z, len * (0.5 - 0.1 * k), rnd, accent);
    }
    if (accent.positions.length) st.accent = accent;
    return st;
  };

// --- the registries ----------------------------------------------------------------------------------

export const HEADS_2: Readonly<Record<string, HeadBuilder>> = {
  lily,
  "asiatic-lily": asiaticLily,
  alstroemeria,
  freesia,
  hibiscus: roselle,
  gerbera,
  sunflower,
  chamomile,
  aster,
  anemone,
  dahlia,
  chrysanthemum,
  carnation,
  ranunculus,
  tulip,
  tweedia,
  curcuma,
  leucadendron,
  anthurium,
  dendrobium: orchid(DENDROBIUM),
  vanda: orchid(VANDA),
  cymbidium: orchid(CYMBIDIUM),
  snapdragon: spikeHead(SNAPDRAGON),
  gladiolus: spikeHead(GLADIOLUS),
  veronica: spikeHead(VERONICA),
  delphinium: spikeHead(DELPHINIUM),
  "delphinium-belladonna": belladonnaHead,
  stock: spikeHead(STOCK),
  astilbe: astilbeHead,
  "bells-of-ireland": greenBellHead,
  "amaranthus-upright": amaranthusUprightHead,
  amaranthus: amaranthusHead,
  "sweet-william": sweetWilliam,
  bouvardia,
  phlox,
  asclepias,
  limonium: (m, rnd) => limoniumCloud(m, rnd),
  solidago: solidagoHead,
};

export const SPRIGS_2: Readonly<Record<string, SprigBuilder>> = {
  pampas: pampasSprig,
  callicarpa: callicarpaSprig,
  pomegranate: pomegranateSprig,
  "buddha-fingers": buddhaSprig,
};

export const ACCENTS_2: Readonly<Record<string, string>> = {
  lily: "#9a4a1e",
  "asiatic-lily": "#8a4422",
  alstroemeria: "#4a1c24",
  gerbera: "#4a4320",
  sunflower: "#3a2614",
  chamomile: "#e8b923",
  aster: "#e3b12c",
  anemone: "#1e1b26",
  anthurium: "#efe3a0",
  cymbidium: "#b8455a",
  callicarpa: "#8e4fb0",
  pomegranate: "#5e1c26",
  "buddha-fingers": "#b4c84a",
};

export const STEMS_2: Readonly<Record<string, StemBuilder>> = {
  lily: bellsStem(lily, { flowers: 3, buds: 2, r: 85, up: 0.15, budLen: 95 }),
  "asiatic-lily": bellsStem(asiaticLily, { flowers: 4, buds: 3, r: 62, up: 0.8, budLen: 60 }),
  alstroemeria: spray(alstroemeria, { r: 26, heads: 5, buds: 3, leaf: both(alternate(10, 70, 16, { t0: 0.15, t1: 0.95, rise: 1.2 }), alternate(5, 60, 14, { t0: 0.99, t1: 1, rise: 0.4 })), budLen: 30, slim: 0.3, fork: 0.72, calyx: 0, out: [0.5, 0.4] }),
  freesia: freesiaStem,
  hibiscus: roselleStem,
  gerbera: singleHead(gerbera, { r: 52, nod: 0.12, stemR: 3.6, leaves: "none", calyx: 16 }),
  sunflower: singleHead(sunflower, { r: 80, nod: 0.45, stemR: 7, leaves: alternate(4, 150, 115, { shape: "ovate", t0: 0.35, t1: 0.85, rise: 0.6, droop: 0.65 }), calyx: 30 }),
  chamomile: spray(chamomile, { r: 14, heads: 16, buds: 5, leaf: cutLeaves(6, 60, 0.15, 0.9), budLen: 8, slim: 0.6, fork: 0.55, calyx: 0.3, out: [0.35, 0.5], stemR: 2.4 }),
  aster: spray(aster, { r: 28, heads: 5, buds: 2, leaf: alternate(8, 70, 14, { t0: 0.15, t1: 0.95 }), budLen: 18, slim: 0.5, fork: 0.6, calyx: 0.3 }),
  anemone: singleHead(anemone, { r: 36, nod: 0.12, stemR: 3, leaves: cutLeaves(3, 55, 0.78, 0.8) }),
  dahlia: singleHead(dahlia, { r: 58, nod: 0.18, stemR: 4.8, leaves: opposite(2, 85, 40, { shape: "ovate", t0: 0.45, t1: 0.65 }), calyx: 14 }),
  chrysanthemum: singleHead(chrysanthemum, { r: 44, nod: 0.1, stemR: 3.8, leaves: alternate(7, 70, 40, { shape: "ovate", t0: 0.2, t1: 0.85, rise: 0.9 }), calyx: 12 }),
  carnation: singleHead(carnation, { r: 36, nod: 0.08, stemR: 2.8, leaves: opposite(4, 80, 8, { t0: 0.2, t1: 0.75, rise: 1.3, droop: 0.6 }), calyx: 12, tube: 26 }),
  ranunculus: singleHead(ranunculus, { r: 32, nod: 0.22, stemR: 3, leaves: cutLeaves(2, 60, 0.45, 0.7) }),
  tulip: singleHead(tulip, { r: 28, nod: 0.05, stemR: 4, leaves: basal(2, 230, 48, { lean: 0.35, droop: 0.6 }) }),
  tweedia: spray(tweedia, { r: 14, heads: 7, buds: 4, leaf: opposite(5, 55, 28, { shape: "ovate", t0: 0.25, t1: 0.95 }), budLen: 14, slim: 0.35, fork: 0.7, calyx: 0.4 }),
  curcuma: singleHead(curcuma, { r: 42, nod: 0, stemR: 4.5, leaves: "none" }),
  leucadendron: leucadendronStem,
  anthurium: singleHead(anthurium, { r: 58, nod: 0.95, stemR: 3, leaves: "none" }),
  dendrobium: orchidSpray(orchid(DENDROBIUM), { n: 9, r: 32, from: 0.4, to: 0.9, arch: -0.9, buds: 3, stalk: 14, stemR: 3 }),
  vanda: orchidSpray(orchid(VANDA), { n: 8, r: 50, from: 0.72, to: 0.93, arch: -0.15, buds: 2, stalk: 18, stemR: 4.5 }),
  cymbidium: orchidSpray(orchid(CYMBIDIUM), { n: 10, r: 42, from: 0.5, to: 0.9, arch: -0.9, buds: 2, stalk: 16, stemR: 4 }),
  snapdragon: spikeStem(SNAPDRAGON),
  gladiolus: spikeStem(GLADIOLUS),
  veronica: spikeStem(VERONICA),
  delphinium: spikeStem(DELPHINIUM),
  "delphinium-belladonna": belladonnaStem,
  stock: spikeStem(STOCK),
  astilbe: astilbeStem,
  "bells-of-ireland": greenBellStem,
  "amaranthus-upright": amaranthusUprightStem,
  amaranthus: amaranthusStem,
  "sweet-william": singleHead(sweetWilliam, { r: 42, nod: 0.05, stemR: 3, leaves: opposite(5, 65, 10, { t0: 0.2, t1: 0.85, rise: 1 }) }),
  bouvardia: singleHead(bouvardia, { r: 38, nod: 0.08, stemR: 2.8, leaves: opposite(4, 50, 20, { shape: "ovate", t0: 0.3, t1: 0.9 }) }),
  phlox: singleHead(phlox, { r: 48, nod: 0.06, stemR: 3.4, leaves: opposite(6, 70, 20, { t0: 0.15, t1: 0.9, rise: 0.9 }) }),
  asclepias: spray(asclepias, { r: 30, heads: 4, buds: 0, leaf: alternate(12, 80, 12, { t0: 0.1, t1: 0.95, rise: 1.2 }), budLen: 10, slim: 0.4, fork: 0.78, calyx: 0, out: [0.4, 0.4] }),
  limonium: cloudStem((m, rnd) => limoniumCloud(m, rnd, 26), { trunk: 0.4, depth: 2, scale: 0.075, minMm: 48, winged: true }),
  solidago: solidagoStem,
  pampas: uprightSprig(pampasSprig),
  callicarpa: uprightSprig(callicarpaSprig, 2),
  pomegranate: uprightSprig(pomegranateSprig),
  "buddha-fingers": uprightSprig(buddhaSprig),
};
