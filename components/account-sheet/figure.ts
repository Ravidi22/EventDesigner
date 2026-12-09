// The figure on the account screens' drawing sheet: one dressed round table, in the product's real
// centimetres, drawn through ONE camera. A plan, a side elevation and the standing object are the
// same solids seen from three elevations, so "the blueprint → the side view → the product → the
// details" is a camera path, never a swap between pictures.
//
// Pure and deterministic: `drawPose(pose)` is a function of the pose alone, so the server renders
// the first frame, the client takes over the same numbers, and a frame can be checked in a script
// (figure.check.ts). The drawing style is the Hairline one (@lucasmarkes/hairline, MIT): rounded
// solids, a silhouette and one crease each, plates filled with the ground colour and painted back
// to front, one bright line at a time.

/** Where the camera is. az in degrees; k = sin(elevation): 1 is a plan, 0 a side elevation, 0.5 the
 *  2:1 view. S is px per cm. The focus point (world cm) lands on the viewBox's centre. */
export interface Pose {
  az: number;
  k: number;
  S: number;
  fx: number;
  fy: number;
  fz: number;
  /** 0 = the blueprint (white lines on deep blue), 1 = the paper (ink on white). */
  ink: number;
  /** How far the plan's dimension (1.80 across) is shown, 0..1. */
  dimPlan: number;
  /** How far the side view's dimension (0.75 high) is shown, 0..1. */
  dimSide: number;
  /** The detail callouts, 0..1. */
  detail: number;
}

export const VIEW_W = 800;
export const VIEW_H = 560;
const CX = VIEW_W / 2;
const CY = VIEW_H / 2 + 8;

// --- The table, as the catalog has it (cm) ---
const TOP_R = 90; // a 1.80 round
const TOP_Z = 75;
const HEM_R = 97; // the cloth falls to the floor a little wider than the top
const SEATS = 10;
const SEAT_IN = HEM_R + 6; // a chair's inner edge, just clear of the cloth
const SEAT_DEPTH = 40;
const SEAT_HALF = 19;
const SEAT_Z0 = 44;
const SEAT_Z1 = 48;
const BACK_Z1 = 86;
const OUTER_R = SEAT_IN + SEAT_DEPTH; // the seats' outer edge: the whole setting's reach
const PLATE_RING = 70;
const PLATE_R = 13;
const CANDLE_RING = 36;
const CANDLE_H = 30;

export type Pt = [number, number];
type P3 = [number, number, number];

/** How a part is stroked: "sil" a silhouette, "cr" a crease, "hi" the one bright line, "fine" a thin
 *  line, "guide" a dashed guide on the floor. */
export type Stroke = "sil" | "cr" | "hi" | "fine" | "guide";

/** One drawn thing. */
export interface Part {
  id: string;
  d: string;
  cls: Stroke;
  /** Filled with the ground colour, so it hides what is behind it. */
  fill: boolean;
  /** Larger is nearer the eye; parts are painted in ascending order. */
  depth: number;
}

export interface Callout {
  id: string;
  label: string;
  /** The point on the drawing it names, and where its text sits, in viewBox px. */
  at: Pt;
  text: Pt;
  /** Which side of the leader's end the text sits on. */
  side: "left" | "right";
}

export interface Dimension {
  id: string;
  /** The dimension line, in viewBox px, and where its figure sits. */
  a: Pt;
  b: Pt;
  /** Where the extension lines start: the edges of what is measured. */
  fromA: Pt;
  fromB: Pt;
  figure: Pt;
  value: string;
  vertical: boolean;
  shown: number;
}

export interface Frame {
  parts: Part[];
  dims: Dimension[];
  callouts: Callout[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const rad = (d: number) => (d * Math.PI) / 180;

function camera(p: Pose) {
  const c = Math.cos(rad(p.az));
  const s = Math.sin(rad(p.az));
  const k = Math.min(1, Math.max(0, p.k));
  const zf = Math.sqrt(1 - k * k);
  const raw = (x: number, y: number, z: number): Pt => {
    const X = x * c - y * s;
    const Y = x * s + y * c;
    return [p.S * X, p.S * (Y * k - z * zf)];
  };
  const f = raw(p.fx, p.fy, p.fz);
  const P = (x: number, y: number, z: number): Pt => {
    const q = raw(x, y, z);
    return [CX + q[0] - f[0], CY + q[1] - f[1]];
  };
  // Nearness along the line of sight: the horizontal part toward the viewer, and height.
  const near = (x: number, y: number, z: number) => (x * s + y * c) * zf + z * k;
  // Whether an outward normal (nx, ny) on an upright surface faces the viewer.
  const facing = (nx: number, ny: number) => nx * s + ny * c > 0;
  return { P, near, facing, k };
}

type Cam = ReturnType<typeof camera>;

const poly = (pts: Pt[]) => (pts.length ? "M" + pts.map((q) => `${r2(q[0])} ${r2(q[1])}`).join("L") + "Z" : "");
const open = (pts: Pt[]) => (pts.length > 1 ? "M" + pts.map((q) => `${r2(q[0])} ${r2(q[1])}`).join("L") : "");

/** Convex hull of screen points (monotone chain). */
function hull(points: Pt[]): Pt[] {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const q of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Pt[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const q = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** A circle of radius r round (cx, cy) in the plane z, projected. */
function circle(cam: Cam, cx: number, cy: number, z: number, r: number, n = 48): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    out.push(cam.P(cx + r * Math.cos(t), cy + r * Math.sin(t), z));
  }
  return out;
}

/** A rounded rectangle in a chair's own frame (u outward, v along the rim), as world xy points. */
function chairRing(theta: number, u0: number, u1: number, v0: number, v1: number, r: number): Pt[] {
  const cu = Math.cos(theta);
  const su = Math.sin(theta);
  const at = (u: number, v: number): Pt => [u * cu - v * su, u * su + v * cu];
  const rr = Math.min(r, (u1 - u0) / 2, (v1 - v0) / 2);
  const corners: [number, number, number][] = [
    [u1 - rr, v1 - rr, 0],
    [u0 + rr, v1 - rr, 90],
    [u0 + rr, v0 + rr, 180],
    [u1 - rr, v0 + rr, 270],
  ];
  const out: Pt[] = [];
  for (const [cu0, cv0, a0] of corners) {
    for (let i = 0; i <= 4; i++) {
      const a = rad(a0 + (i / 4) * 90);
      out.push(at(cu0 + rr * Math.cos(a), cv0 + rr * Math.sin(a)));
    }
  }
  return out;
}

/** A solid standing from z0 to z1 on a footprint: its silhouette, and the crease of its top face. */
function prism(cam: Cam, ring: Pt[], z0: number, z1: number) {
  const bottom = ring.map(([x, y]) => cam.P(x, y, z0));
  const top = ring.map(([x, y]) => cam.P(x, y, z1));
  return { sil: poly(hull(bottom.concat(top))), top: poly(top) };
}

const seatAngle = (i: number) => (i / SEATS) * Math.PI * 2 + Math.PI / SEATS;
const candleAngle = (i: number) => (i / 4) * Math.PI * 2 + Math.PI / 4;

// The flowers: a low dome of blooms, each a sphere, so it reads the same from every side.
const BLOOMS: [number, number, number, number][] = [
  [0, 0, 92, 8],
  [-12, 4, 88, 6.5],
  [12, -3, 88, 6.5],
  [3, 13, 87, 6],
  [-4, -13, 87, 6],
  [-19, -8, 83, 5],
  [19, 9, 83, 5],
  [-9, 19, 82, 4.5],
  [10, -19, 82, 4.5],
  [-21, 12, 80, 4],
  [22, -10, 80, 4],
];

export function drawPose(pose: Pose): Frame {
  const cam = camera(pose);
  const { P, near } = cam;
  const parts: Part[] = [];

  // The floor: the table's place as the plan draws it, a dashed circle round the seats.
  parts.push({ id: "floor", d: poly(circle(cam, 0, 0, 0, OUTER_R + 18, 72)), cls: "guide", fill: false, depth: -1e6 });

  // The cloth: a frustum from the hem on the floor to the top's edge. Its silhouette is the hull of
  // the two rings; the top's edge is the one crease; a few folds fall on the side that faces us.
  const hem = circle(cam, 0, 0, 0, HEM_R, 72);
  const topEdge = circle(cam, 0, 0, TOP_Z, TOP_R, 72);
  const clothDepth = near(0, 0, TOP_Z / 2);
  parts.push({ id: "cloth", d: poly(hull(hem.concat(topEdge))), cls: "sil", fill: true, depth: clothDepth });
  parts.push({ id: "cloth-top", d: poly(topEdge), cls: "cr", fill: false, depth: clothDepth + 0.01 });
  const folds: string[] = [];
  if (cam.k < 0.92) {
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * Math.PI * 2 + Math.PI / 12;
      const nx = Math.cos(t);
      const ny = Math.sin(t);
      if (cam.facing(nx, ny)) folds.push(open([P(TOP_R * nx, TOP_R * ny, TOP_Z - 8), P(HEM_R * nx, HEM_R * ny, 6)]));
    }
  }
  parts.push({ id: "cloth-folds", d: folds.join(""), cls: "fine", fill: false, depth: clothDepth + 0.02 });

  // Ten places: a plate and its well on the cloth.
  for (let i = 0; i < SEATS; i++) {
    const t = seatAngle(i);
    const x = PLATE_RING * Math.cos(t);
    const y = PLATE_RING * Math.sin(t);
    const d = near(x, y, TOP_Z + 0.4);
    parts.push({ id: `plate-${i}`, d: poly(circle(cam, x, y, TOP_Z + 0.4, PLATE_R, 28)), cls: "cr", fill: true, depth: d });
    parts.push({ id: `well-${i}`, d: poly(circle(cam, x, y, TOP_Z + 0.5, PLATE_R * 0.62, 24)), cls: "fine", fill: false, depth: d + 0.001 });
  }

  // Four candlesticks: a foot, a stem, a cup, a flame.
  for (let i = 0; i < 4; i++) {
    const t = candleAngle(i);
    const x = CANDLE_RING * Math.cos(t);
    const y = CANDLE_RING * Math.sin(t);
    const b = P(x, y, TOP_Z);
    const top = P(x, y, TOP_Z + CANDLE_H);
    const s = pose.S;
    const flame = `M${r2(top[0])} ${r2(top[1] - 1.5 * s)}q${r2(2.2 * s)} ${r2(-3.6 * s)} 0 ${r2(-7.5 * s)}q${r2(-2.2 * s)} ${r2(3.9 * s)} 0 ${r2(7.5 * s)}Z`;
    const d = near(x, y, TOP_Z + CANDLE_H / 2);
    parts.push({
      id: `candle-${i}`,
      d: poly(circle(cam, x, y, TOP_Z, 4.5, 20)) + open([b, top]) + poly(circle(cam, x, y, TOP_Z + CANDLE_H, 2.6, 16)),
      cls: "sil",
      fill: true,
      depth: d,
    });
    parts.push({ id: `flame-${i}`, d: flame, cls: "cr", fill: true, depth: d + 0.01 });
  }

  // The flowers, bloom by bloom: a disc and its heart.
  BLOOMS.forEach(([x, y, z, r], i) => {
    const c = P(x, y, z);
    const disc = (rr: number) => {
      const pts: Pt[] = [];
      for (let j = 0; j < 24; j++) {
        const a = (j / 24) * Math.PI * 2;
        pts.push([c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a)]);
      }
      return poly(pts);
    };
    const d = near(x, y, z) + 0.001 * i;
    parts.push({ id: `bloom-${i}`, d: disc(r * pose.S), cls: i === 0 ? "sil" : "cr", fill: true, depth: d });
    parts.push({ id: `heart-${i}`, d: disc(r * pose.S * 0.4), cls: "fine", fill: false, depth: d + 0.0005 });
  });

  // Ten chairs facing the centre: four legs, a seat, a back at the outer edge.
  for (let i = 0; i < SEATS; i++) {
    const th = seatAngle(i);
    const cu = Math.cos(th);
    const su = Math.sin(th);
    const seat = prism(cam, chairRing(th, SEAT_IN, OUTER_R, -SEAT_HALF, SEAT_HALF, 4), SEAT_Z0, SEAT_Z1);
    const back = prism(cam, chairRing(th, OUTER_R - 4, OUTER_R, -SEAT_HALF, SEAT_HALF, 1.5), SEAT_Z1, BACK_Z1);
    const legs: string[] = [];
    for (const [u, v] of [
      [SEAT_IN + 3, -SEAT_HALF + 3],
      [SEAT_IN + 3, SEAT_HALF - 3],
      [OUTER_R - 3, -SEAT_HALF + 3],
      [OUTER_R - 3, SEAT_HALF - 3],
    ]) {
      const x = u * cu - v * su;
      const y = u * su + v * cu;
      legs.push(open([P(x, y, SEAT_Z0), P(x, y, 0)]));
    }
    const mid = SEAT_IN + SEAT_DEPTH / 2;
    const seatD = near(mid * cu, mid * su, SEAT_Z1);
    const backD = near((OUTER_R - 2) * cu, (OUTER_R - 2) * su, (SEAT_Z1 + BACK_Z1) / 2);
    parts.push({ id: `legs-${i}`, d: legs.join(""), cls: "cr", fill: false, depth: near(mid * cu, mid * su, SEAT_Z0 / 2) });
    parts.push({ id: `seat-${i}`, d: seat.sil, cls: "sil", fill: true, depth: seatD });
    parts.push({ id: `seat-top-${i}`, d: seat.top, cls: "cr", fill: false, depth: seatD + 0.01 });
    parts.push({ id: `back-${i}`, d: back.sil, cls: "sil", fill: true, depth: backD });
    parts.push({ id: `back-top-${i}`, d: back.top, cls: "cr", fill: false, depth: backD + 0.01 });
  }

  // The one bright line: the cloth's outline while the drawing measures the table, the flowers once
  // it is about the details.
  const bright = pose.detail > 0.5 ? "bloom-0" : pose.ink < 0.5 ? "cloth" : null;
  for (const part of parts) if (part.id === bright) part.cls = "hi";

  parts.sort((a, b) => a.depth - b.depth);

  // --- Dimensions, in the drawing's own measure (metres, two decimals), clear of the seats ---
  const reach = circle(cam, 0, 0, 0, OUTER_R, 48).concat(circle(cam, 0, 0, BACK_Z1, OUTER_R, 48));
  const minY = Math.min(...reach.map((q) => q[1]));
  const minX = Math.min(...reach.map((q) => q[0]));
  const left = P(-TOP_R, 0, TOP_Z);
  const right = P(TOP_R, 0, TOP_Z);
  const planY = minY - 24;
  const sideX = minX - 28;
  const floorPt = P(-HEM_R, 0, 0);
  const topPt = P(-TOP_R, 0, TOP_Z);
  const dims: Dimension[] = [
    {
      id: "across",
      a: [left[0], planY],
      b: [right[0], planY],
      fromA: [left[0], left[1] - 4],
      fromB: [right[0], right[1] - 4],
      figure: [(left[0] + right[0]) / 2, planY],
      value: "1.80",
      vertical: false,
      shown: pose.dimPlan,
    },
    {
      id: "high",
      a: [sideX, floorPt[1]],
      b: [sideX, topPt[1]],
      fromA: [floorPt[0] - 4, floorPt[1]],
      fromB: [topPt[0] - 4, topPt[1]],
      figure: [sideX, (floorPt[1] + topPt[1]) / 2],
      value: "0.75",
      vertical: true,
      shown: pose.dimSide,
    },
  ];

  // --- The details: four callouts, each on its own part ---
  const callout = (id: string, label: string, w: P3, dx: number, dy: number): Callout => {
    const at = P(...w);
    return { id, label, at, text: [at[0] + dx, at[1] + dy], side: dx < 0 ? "left" : "right" };
  };
  const c3 = candleAngle(3);
  const p2 = seatAngle(2);
  const callouts: Callout[] = [
    callout("flowers", "סידור פרחים נמוך", [0, 0, 100], 104, -92),
    callout("candle", "פמוט", [CANDLE_RING * Math.cos(c3), CANDLE_RING * Math.sin(c3), TOP_Z + CANDLE_H + 4], -150, -40),
    callout("plate", "צלחת הגשה", [PLATE_RING * Math.cos(p2), PLATE_RING * Math.sin(p2), TOP_Z], 112, 48),
    callout("cloth", "מפה עד הרצפה", [TOP_R * Math.cos(rad(125)), TOP_R * Math.sin(rad(125)), TOP_Z - 18], -70, 150),
  ];

  return { parts, dims, callouts };
}

// --- The four acts, and the tour through them ---

export const ACTS = [
  { name: "תוכנית", scale: "1:20", fact: "שולחן עגול 1.80 מ׳", sub: "10 מקומות" },
  { name: "חזית", scale: "1:20", fact: "גובה השולחן 0.75 מ׳", sub: "מפה עד הרצפה" },
  { name: "תלת־ממד", scale: "איזומטרי", fact: "שולחן 7, עיצוב ב׳", sub: "10 מקומות" },
  { name: "פרטים", scale: "1:10", fact: "פרחים, פמוטים, צלחות", sub: "עיצוב ב׳" },
] as const;

export const POSES: Pose[] = [
  { az: 0, k: 1, S: 1.6, fx: 0, fy: 0, fz: 0, ink: 0, dimPlan: 1, dimSide: 0, detail: 0 },
  { az: 0, k: 0.0001, S: 2, fx: 0, fy: 0, fz: 43, ink: 0, dimPlan: 0, dimSide: 1, detail: 0 },
  { az: 34, k: 0.5, S: 1.85, fx: 0, fy: 0, fz: 40, ink: 1, dimPlan: 0, dimSide: 0, detail: 0 },
  { az: 26, k: 0.6, S: 2.6, fx: 0, fy: 8, fz: 70, ink: 1, dimPlan: 0, dimSide: 0, detail: 1 },
];

/** The act the page opens on (and the server draws): the plan, on the blueprint. */
export const OPEN_ACT = 0;
/** The act the tour rests on: the standing table, on paper. */
export const REST_ACT = 2;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
/** The one curve every camera move takes: a slow in-out. */
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const e = easeInOut(clamp01(t));
  // What the view being left shows goes first; what the arriving view shows comes last, once the
  // camera has landed — so a figure is never on the sheet while the drawing moves under it.
  const fade = (v0: number, v1: number) => (v1 >= v0 ? lerp(v0, v1, clamp01((t - 0.7) / 0.3)) : lerp(v0, v1, clamp01(t / 0.25)));
  return {
    az: lerp(a.az, b.az, e),
    k: lerp(a.k, b.k, e),
    S: lerp(a.S, b.S, e),
    fx: lerp(a.fx, b.fx, e),
    fy: lerp(a.fy, b.fy, e),
    fz: lerp(a.fz, b.fz, e),
    ink: lerp(a.ink, b.ink, e),
    dimPlan: fade(a.dimPlan, b.dimPlan),
    dimSide: fade(a.dimSide, b.dimSide),
    detail: fade(a.detail, b.detail),
  };
}

/** The tour: a hold on each act, then the move to the next, in ms. */
const TOUR: { act: number; hold: number; move: number }[] = [
  { act: 0, hold: 1500, move: 1300 },
  { act: 1, hold: 1300, move: 1600 },
  { act: 2, hold: 1100, move: 1200 },
  { act: 3, hold: 2000, move: 1300 },
  { act: 2, hold: 0, move: 0 },
];
export const TOUR_MS = TOUR.reduce((n, s) => n + s.hold + s.move, 0);

/** The pose at a time in the tour, and the act the title strip names (it turns at mid-move). A pure
 *  function of time, so any frame can be sought. */
export function tourAt(ms: number): { pose: Pose; act: number } {
  let t = Math.max(0, ms);
  for (let i = 0; i < TOUR.length; i++) {
    const s = TOUR[i];
    if (t < s.hold || i === TOUR.length - 1) return { pose: POSES[s.act], act: s.act };
    t -= s.hold;
    if (t < s.move) {
      const next = TOUR[i + 1].act;
      const f = t / s.move;
      return { pose: mixPose(POSES[s.act], POSES[next], f), act: f < 0.5 ? s.act : next };
    }
    t -= s.move;
  }
  return { pose: POSES[REST_ACT], act: REST_ACT };
}

/** The sheet's colours between the blueprint (ink 0) and the paper (ink 1). */
export function sheetColours(ink: number) {
  const t = clamp01(ink);
  const mix = (a: [number, number, number], b: [number, number, number]) =>
    `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(" ")})`;
  return {
    ground: mix([20, 58, 130], [255, 255, 255]),
    line: mix([255, 255, 255], [22, 24, 28]),
    hi: mix([255, 210, 122], [31, 79, 196]),
    frame: mix([180, 196, 228], [200, 200, 194]),
    soft: r2(lerp(0.72, 0.6, t)),
    dim: r2(lerp(0.42, 0.3, t)),
  };
}
