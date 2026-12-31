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
