// A design as an AI app sends it (item-model.ts): the fluted table lamp with the printed band, 73 cm
// high and 35 wide, read off its photograph (Alik, 2026-12-31). Read by the checks alone.
const CREAM = "#e9dfc9";
const LINE = "#f3e6d4";
const TERRACOTTA = "#a8432a";

export const FLUTED_LAMP: readonly unknown[] = [
  // the foot: four feet, a stepped square pedestal, a row of beads on each side
  { shape: "box", size: [3.8, 3.8, 1.4], at: [6.2, 6.2, 0], colour: CREAM, repeat: [{ count: 4, around: true }] },
  { shape: "turned", sides: 4, profile: [[8.1, 1.2], [8.1, 3], [7.5, 3.4], [7.3, 3.6], [6.5, 6], [6.7, 6.3], [6.7, 6.9], [6, 7.2], [5.2, 7.8], [4, 9.6], [3.5, 11], [3.6, 11.5], [0.1, 11.5]], colour: CREAM },
  { shape: "ball", radius: 0.46, at: [7, -5.5, 5.2], colour: CREAM, repeat: [{ count: 11, step: [0, 1.1, 0] }, { count: 4, around: true }] },
  // the turned rings, the fluted body, the two rings above it, the fluted crown
  { shape: "turned", profile: [[2.6, 11.5], [3.4, 11.9], [3.4, 12.6], [2.5, 13.2], [2.4, 13.8], [3.1, 14.3], [3.1, 14.9], [2.6, 15.4]], colour: CREAM },
  { shape: "turned", profile: [[2.6, 15.4], [3.3, 17], [4, 20], [4.55, 24], [4.8, 28], [4.8, 31]], flutes: { count: 28, depth: 0.26 }, colour: CREAM },
  { shape: "turned", profile: [[4.8, 31], [5.3, 31.3], [5.3, 32.2], [4.7, 32.6], [4.7, 33], [5.2, 33.3], [5.2, 34], [4.6, 34.4]], colour: CREAM },
  { shape: "turned", profile: [[4.6, 34.4], [4.2, 35.2], [3.1, 36.8], [2.5, 38.4], [2.4, 39.6]], flutes: { count: 24, depth: 0.2 }, colour: CREAM },
  { shape: "turned", profile: [[2.4, 39.6], [2.6, 39.8], [2.6, 40.4], [1.3, 40.8]], colour: CREAM },
  { shape: "turned", profile: [[1.2, 40], [1.2, 52]], colour: "#f7f3ee" },
  // the shade, its band and the band's print: 40 long ovals, a tick and a dot between them
  { shape: "turned", profile: [[17.35, 49], [17.35, 73]], material: "linen", colour: "#f7f3ee", glows: true },
  { shape: "turned", profile: [[17.45, 49.3], [17.45, 56]], material: "linen", colour: TERRACOTTA },
  { shape: "ring", radius: 17.45, thickness: 0.3, at: [0, 0, 49.2], colour: LINE },
  { shape: "ring", radius: 17.45, thickness: 0.3, at: [0, 0, 56.1], colour: LINE },
  { shape: "ring", radius: 17.35, thickness: 0.2, at: [0, 0, 72.9], colour: LINE },
  { shape: "rod", closed: true, straight: true, thickness: 0.14, points: [[17.5, 0, 49.7], [17.48, 0.8, 50.4], [17.46, 1.15, 51.3], [17.46, 1.15, 54], [17.48, 0.8, 54.9], [17.5, 0, 55.6], [17.48, -0.8, 54.9], [17.46, -1.15, 54], [17.46, -1.15, 51.3], [17.48, -0.8, 50.4]], colour: LINE, repeat: [{ count: 40, around: true }] },
  { shape: "rod", thickness: 0.14, points: [[17.5, 0, 49.7], [17.5, 0, 50.9]], turn: 4.5, colour: LINE, repeat: [{ count: 40, around: true }] },
  { shape: "ball", radius: 0.16, at: [17.44, 1.37, 55.3], colour: LINE, repeat: [{ count: 40, around: true }] },
];

const C = "#e9dcc0";
const DARK = "#a88c62";
const WHITE = "#f0ece6";
const PRINT = "#ebcdb2";
const four = [{ count: 4, around: true }];
const forty = [{ count: 40, around: true }];
const oval = (s: 1 | -1, z: number): number[][] => [[-1.39, 0], [-1.39, 1.12], [-1.2, 1.65], [-0.69, 2.05], [0, 2.19], [0.69, 2.05], [1.2, 1.65], [1.39, 1.12], [1.39, 0], [1.26, 0], [1.26, 1.12], [1.09, 1.58], [0.63, 1.93], [0, 2.05], [-0.63, 1.93], [-1.09, 1.58], [-1.26, 1.12], [-1.26, 0]].map(([x, y]) => [x, z + s * y]);

/** The same lamp as Claude sent it on 2026-12-31, before a design's parts had names: what the item
 *  editor has to list by itself (model-groups.ts). */
export const UNNAMED_LAMP: readonly unknown[] = [
  { shape: "box", size: [2.9, 1.3, 0.9], at: [5.9, 6.7, 0], colour: C, repeat: four },
  { shape: "box", size: [1.3, 1.6, 0.9], at: [6.7, 5.25, 0], colour: C, repeat: four },
  { shape: "box", size: [0.32, 1.3, 0.35], at: [4.29, 6.7, 0.55], colour: C, repeat: four },
  { shape: "box", size: [1.3, 0.32, 0.35], at: [6.7, 4.29, 0.55], colour: C, repeat: four },
  { shape: "turned", sides: 4, colour: C, profile: [[0, 0.9], [7.35, 0.9], [7.35, 2.45], [7.23, 2.6], [6.35, 2.86], [5.98, 2.95]] },
  { shape: "turned", sides: 4, colour: C, profile: [[5.98, 2.9], [5.98, 3.3], [5.8, 3.42], [5.62, 3.55]] },
  { shape: "turned", sides: 4, colour: "#d6c5a2", profile: [[5.62, 3.55], [5.35, 4.1], [4.95, 4.75], [4.78, 5.12], [4.78, 5.3]] },
  { shape: "rod", straight: true, colour: C, points: [[-4.4, 5.52, 3.68], [-4.4, 5.22, 4.28], [-4.4, 4.92, 4.86]], thickness: 0.74, endThickness: 0.55, repeat: [{ step: [0.88, 0, 0], count: 11 }, ...four] },
  { shape: "turned", sides: 6, colour: C, at: [-5.75, 6, 2.93], profile: [[0, 0], [0.19, 0.1], [0.19, 0.28], [0, 0.38]], repeat: [{ step: [0.5, 0, 0], count: 24 }, ...four] },
  { shape: "turned", sides: 4, colour: C, profile: [[4.55, 5.2], [4.95, 5.42], [4.95, 5.85], [4.85, 6], [3.75, 6.4], [2.95, 6.95], [2.4, 7.6], [2.05, 8.3], [1.4, 9.1]] },
  { shape: "turned", colour: C, profile: [[2.3, 7.5], [2.12, 8.3], [2, 9.3], [2.1, 9.9], [2.42, 10.15], [2.52, 10.45], [2.4, 10.77], [2.06, 11.2], [2.3, 12.05], [2.9, 12.2], [3.12, 12.6], [2.85, 13.05], [2.4, 13.25]] },
  { shape: "turned", colour: DARK, profile: [[2.28, 13.15], [2.67, 15.5], [3.44, 18.4], [4.04, 21.6], [4.44, 27], [4.44, 28.9]] },
  { shape: "rod", straight: true, colour: C, points: [[0, 2.2, 13.15], [0, 2.85, 16.1], [0, 3.6, 19.2], [0, 4, 21.6], [0, 4.25, 24.6], [0, 4.34, 28.9]], thickness: 0.5, endThickness: 0.76, repeat: forty },
  { shape: "turned", colour: C, profile: [[4.5, 28.7], [4.95, 28.8], [5.14, 29.15], [4.95, 29.5], [4.73, 29.62], [4.73, 31.05], [4.98, 31.14], [5.16, 31.5], [4.98, 31.86], [4.4, 31.98]] },
  { shape: "turned", colour: DARK, profile: [[4.36, 31.95], [4.2, 32.7], [3.34, 33.55], [2.6, 34.5], [2.14, 35.7]] },
  { shape: "rod", straight: true, colour: C, points: [[0, 4.28, 31.95], [0, 4.18, 32.7], [0, 3.32, 33.5], [0, 2.57, 34.5], [0, 2.13, 35.7]], thickness: 0.76, endThickness: 0.38, repeat: forty },
  { shape: "turned", colour: C, profile: [[2.1, 35.6], [2.4, 35.85], [2.4, 36.15], [2.13, 36.35], [2.13, 37.42], [2.4, 37.6], [2.36, 37.9], [1.7, 38.2], [1.38, 38.85], [0, 38.9]] },
  { shape: "rod", straight: true, colour: C, points: [[7.3, -0.75, 1.75], [7.75, -0.75, 1.75]], thickness: 0.5 },
  { shape: "rod", straight: true, colour: C, points: [[7.3, 0.75, 1.75], [7.75, 0.75, 1.75]], thickness: 0.5 },
  { shape: "turned", colour: WHITE, profile: [[1.08, 38.8], [1.08, 55]] },
  { shape: "turned", colour: WHITE, profile: [[0, 54.9], [1.75, 55], [1.75, 59.3], [0, 59.6]] },
  { shape: "rod", straight: true, colour: WHITE, points: [[0, 1.5, 55.3], [0, 17.25, 55.3]], thickness: 0.28, repeat: [{ count: 3, around: true }] },
  { shape: "turned", colour: "#fff6e4", material: "glass-frosted", profile: [[1.25, 59.5], [1.5, 60.6], [2.9, 63.7], [2.6, 66.5], [1.2, 67.75], [0, 67.95]] },
  { shape: "turned", colour: "#f6f2ea", profile: [[17.42, 49], [17.25, 49.02], [17.25, 72.98], [17.42, 73]] },
  { shape: "turned", colour: "#f4f0e9", material: "linen", profile: [[17.42, 49], [17.42, 49.55]] },
  { shape: "turned", colour: "#8f3a22", profile: [[17.36, 49.55], [17.36, 56.05]] },
  { shape: "turned", colour: "#f4f0e9", material: "linen", profile: [[17.42, 56.05], [17.42, 73]] },
  { shape: "turned", colour: PRINT, profile: [[17.45, 49.74], [17.5, 49.82], [17.45, 49.9]] },
  { shape: "turned", colour: PRINT, profile: [[17.45, 55.7], [17.5, 55.78], [17.45, 55.86]] },
  { shape: "box", size: [0.14, 0.08, 5.1], at: [0, 17.42, 50.25], colour: PRINT, repeat: forty },
  { shape: "plate", upright: true, thickness: 0.06, outline: oval(1, 0), at: [0, 17.42, 52.8], colour: PRINT, repeat: forty },
  { shape: "plate", upright: true, thickness: 0.06, outline: oval(-1, 2.19), at: [0, 17.42, 50.61], colour: PRINT, repeat: forty },
  { shape: "plate", upright: true, thickness: 0.1, outline: [[0.21, 0.21], [0.15, 0.36], [0, 0.42], [-0.15, 0.36], [-0.21, 0.21], [-0.15, 0.06], [0, 0], [0.15, 0.06]], at: [0, 17.42, 50.06], colour: PRINT, repeat: forty },
  { shape: "plate", upright: true, thickness: 0.1, outline: [[0.21, 0.21], [0.15, 0.36], [0, 0.42], [-0.15, 0.36], [-0.21, 0.21], [-0.15, 0.06], [0, 0], [0.15, 0.06]], at: [0, 17.42, 55.12], colour: PRINT, repeat: forty },
];

// An upholstered chair as an AI app sends it: a quilted shell of a back that wraps the sitter, a thick
// plain seat, black metal legs with an H between them; 50 × 56 × 87 cm (Alik's photographs, 2027-01-02).
const MOCHA = "#ab958a";
const METAL = "#1b1a1a";
const CLOTH = { material: "velvet", colour: MOCHA, brushed: true };
/** One row of the back: half its width, its middle's and its ends' y and z. */
const wrap = (half: number, y: number, ends: number, z: number, endsZ = z): number[][] =>
  [-1, -0.88, -0.55, 0, 0.55, 0.88, 1].map((t) => [half * t, y + (ends - y) * Math.abs(t) ** 2.6, z + (endsZ - z) * Math.abs(t) ** 2.4].map((v) => Math.round(v * 10) / 10));
export const QUILTED_CHAIR: readonly unknown[] = [
  { name: "רגליים", shape: "rod", points: [[17.5, 17, 37], [22, 23.5, 0]], thickness: 2.9, endThickness: 1.7, colour: METAL, shine: "satin" },
  { name: "רגליים", shape: "rod", points: [[-17.5, 17, 37], [-22, 23.5, 0]], thickness: 2.9, endThickness: 1.7, colour: METAL, shine: "satin" },
  { name: "רגליים", shape: "rod", points: [[15, -13, 38], [21, -24, 0]], thickness: 2.9, endThickness: 1.7, colour: METAL, shine: "satin" },
  { name: "רגליים", shape: "rod", points: [[-15, -13, 38], [-21, -24, 0]], thickness: 2.9, endThickness: 1.7, colour: METAL, shine: "satin" },
  { name: "רגליים", shape: "rod", points: [[19.7, 20, 19], [18, -18.5, 19]], thickness: 1.6, colour: METAL, shine: "satin" },
  { name: "רגליים", shape: "rod", points: [[-19.7, 20, 19], [-18, -18.5, 19]], thickness: 1.6, colour: METAL, shine: "satin" },
  { name: "רגליים", shape: "rod", points: [[-18.9, 1, 19], [18.9, 1, 19]], thickness: 1.6, colour: METAL, shine: "satin" },
  { name: "מושב", shape: "cushion", at: [0, 0, 35.5], outline: [[0, 28], [14, 27.3], [22.3, 22.5], [24, 13], [22.8, 4], [21.6, -5], [18.3, -12.5], [11, -17.3], [0, -18.5], [-11, -17.3], [-18.3, -12.5], [-21.6, -5], [-22.8, 4], [-24, 13], [-22.3, 22.5], [-14, 27.3]], thickness: 9.5, crown: 1.2, ...CLOTH },
  // the pad the sitter leans on, stitched on its face alone, its plain sides running down into the seat
  {
    name: "משענת", shape: "shell", thickness: 5.8, quilt: { size: 5.5, border: 2.8 }, ...CLOTH,
    rows: [wrap(17.5, -14.5, -8, 37.5), wrap(18.8, -16, -6, 42), wrap(19.3, -17.2, -4, 46.5), wrap(19.1, -18, -4.8, 50), wrap(18.9, -19.2, -6, 55), wrap(19.7, -20.6, -4.8, 63), wrap(21.6, -22, -2.6, 72), wrap(21.2, -23.2, -5.6, 80), wrap(15.5, -24.3, -16, 85, 83.4)],
  },
  // the outer back behind it, its corded edge coming in at the waist and hooking forward under the seat;
  // its rows run right to left, so the face that is stitched is the one behind
  {
    name: "משענת", shape: "shell", thickness: 2.4, piping: 0.8, quilt: { size: 5.5, border: 0.5 }, ...CLOTH,
    rows: [wrap(14, -12, -5, 34.6), wrap(19.5, -17, -7, 37), wrap(21.8, -19.8, -10.5, 42), wrap(21.6, -21.2, -11, 49), wrap(21.4, -22.8, -8.5, 60), wrap(23.6, -24.6, -5.5, 71), wrap(23.3, -25.8, -8.5, 80), wrap(17, -27, -18.5, 86.6, 85)].map((row) => [...row].reverse()),
  },
  { name: "רוכסן", shape: "rod", points: [[0, -19.6, 38.5], [0, -22.6, 50], [0, -24.5, 62], [0, -26, 72]], thickness: 0.7, colour: "#2b2625" },
];

/** A plain drum shade of velvet, 95 × 54 cm, hung: as Claude built Alik's on 2027-01-02. */
export const DRUM_SHADE: readonly unknown[] = [
  { name: "אהיל", material: "velvet", shape: "turned", profile: [[47.1, 0.4], [47.5, 0.4], [47.5, 14], [47.5, 27], [47.5, 40], [47.5, 53.6], [47.1, 53.6]] },
  { name: "שוליים", colour: "#e6cfa0", material: "linen", shape: "turned", profile: [[46.8, 0], [47.5, 0], [47.5, 0.4], [46.8, 0.4]] },
  { name: "שוליים", colour: "#e6cfa0", material: "linen", shape: "turned", profile: [[46.8, 53.6], [47.5, 53.6], [47.5, 54], [46.8, 54]] },
  { name: "בטנה פנימית", colour: "#fbe3b8", material: "linen", glows: true, shape: "turned", profile: [[46.8, 0.2], [46.8, 18], [46.8, 36], [46.8, 53.8]] },
  { name: "שלד", colour: "#b79a6a", material: "metal", repeat: [{ count: 6, around: true }], shape: "rod", points: [[46.4, 0, 0.5], [46.4, 0, 53.5]], thickness: 0.4, straight: true },
  { name: "שלד", colour: "#b79a6a", material: "metal", repeat: [{ count: 3, around: true }], shape: "rod", points: [[1.5, 0, 50], [46.5, 0, 50]], thickness: 0.6, straight: true },
  { name: "כבל עטוף בד", colour: "#c4976a", material: "linen", shape: "turned", profile: [[0, 38], [2, 38], [2.3, 42], [2.1, 47], [2.5, 51], [2.4, 54], [0, 54]] },
  { name: "בית נורה", colour: "#b79a6a", material: "metal", shape: "turned", profile: [[0, 32], [2, 32], [2, 38], [0, 38]] },
  { name: "נורה", colour: "#ffe9c0", glows: true, at: [0, 0, 28.5], shape: "ball", radius: 4 },
];
