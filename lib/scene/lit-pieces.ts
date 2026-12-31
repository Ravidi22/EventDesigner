// PIECES SET WITH LIGHTS OR STONES that stand on a table or the floor: the crystal candle ball (Sami 15713,
// 15715) and the LED tree (15703), each measured off its photograph.
//
// PURE. Run: npm run check:scene-gems
import type { ItemBuild } from "./collect";
import { studded } from "./crystal-skin";
import { ENVELOPE, crystalMaterial, metalMaterial } from "./materials";
import { type MaterialRef, tagged, transform, vec3, type Part, type Vec3 } from "./types";

/** A ball of round stones wired side by side in the row's metal, open at its top, a small candle low inside it that
 *  lights the stones from behind. */
export function crystalCandleBall(widthMm: number, depthMm: number, heightMm: number, tone: string): ItemBuild {
  const R = Math.min(widthMm, depthMm) / 2;
  const h = heightMm > 0 ? heightMm : 2 * R;
  const metal = metalMaterial(tone);
  const b: ItemBuild = { parts: [], material: metal, instanced: [], emitters: [] };
  const at = (deg: number) => ({ r: R * 0.97 * Math.cos((deg * Math.PI) / 180), z: h / 2 + (h / 2) * 0.97 * Math.sin((deg * Math.PI) / 180) });
  const ball = Array.from({ length: 21 }, (_, i) => at(-64 + (i * 122) / 20));
  const stones = Math.max(20, Math.min(36, Math.round((2 * Math.PI * R) / 26)));
  studded(b, ball, vec3(0, 0, 0), { round: stones, crystal: { ...crystalMaterial("#fff0d8"), glass: "beads" }, wire: metal, wireMm: Math.max(1, R * 0.012) });
  for (const p of [ball[0], ball[ball.length - 1]]) b.parts.push(tagged("body", { shape: "torus", r: p.r, tube: Math.max(1.6, R * 0.022), at: vec3(0, 0, p.z), segments: 40, material: metal } as Part));
  b.parts.push(tagged("base", { shape: "cylinder", rBottom: ball[0].r, rTop: ball[0].r, h: Math.max(3, ball[0].z), at: vec3(0, 0, 0), segments: 32, material: metal }));
  // The candle's light on the inside of the stones, and the candle.
  const wax = R * 0.3;
  b.parts.push(tagged("candles", { shape: "cylinder", rBottom: wax, rTop: wax, h: h * 0.24, at: vec3(0, 0, ball[0].z), segments: 20, material: { colour: "#fbeed6", kind: "lit" } }));
  b.parts.push(tagged("candles", { shape: "sphere", r: R * 0.62, at: vec3(0, 0, h / 2 - R * 0.62), segments: 20, material: { colour: "#ffc987", kind: "emissive", opacity: 0.35 } }));
  b.emitters.push({ at: vec3(0, 0, ball[0].z + h * 0.34), radiusMm: R * 1.2, colour: ENVELOPE.flame, strength: 0.8 });
  return b;
}

/** A steady 0-1 for a number. */
const steady = (n: number) => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

/** A dark trunk forking wide into bare branches, every branch set with small warm lamps like blossom. */
export function ledTree(R: number, H: number, tone: string): ItemBuild {
  const bark: MaterialRef = { colour: "#3b2a20", kind: "matte" };
  const b: ItemBuild = { parts: [], material: bark, instanced: [], emitters: [] };
  const lamp: MaterialRef = { colour: tone, kind: "emissive" };
  const bud: Part = { shape: "sphere", r: Math.max(9, R * 0.011), at: vec3(0, 0, 0), segments: 6, material: lamp };
  let seed = 1;
  const branch = (from: Vec3, yaw: number, pitch: number, len: number, r: number, depth: number): void => {
    // Out and up, then bowing back toward level, inside the crown's own ellipse.
    const pts: Vec3[] = [from];
    let [y, p] = [yaw, pitch];
    for (let i = 1; i <= 4; i++) {
      y += (steady(seed++) - 0.5) * 0.5;
      p += (steady(seed++) - 0.62) * 0.28;
      const q = pts[i - 1];
      let [nx, ny] = [q.x + (len / 4) * Math.cos(p) * Math.cos(y), q.y + (len / 4) * Math.cos(p) * Math.sin(y)];
      const out = Math.hypot(nx, ny);
      if (out > R * 0.97) [nx, ny] = [(nx * R * 0.97) / out, (ny * R * 0.97) / out];
      pts.push(vec3(nx, ny, Math.min(H * 0.985, q.z + (len / 4) * Math.sin(p))));
    }
    b.parts.push({ shape: "tube", points: pts, r, at: vec3(0, 0, 0), radii: [r, r * 0.85, r * 0.7, r * 0.55, r * 0.4], radialSegments: depth > 1 ? 7 : 4, tubularSegments: 8, material: bark } as Part);
    if (depth < 3)
      for (let k = 1; k <= 4; k++)
        for (let j = 0; j < (depth === 0 ? 5 : 4); j++) {
          const [u, v, w] = [steady(seed++), steady(seed++), steady(seed++)];
          const [q0, q1] = [pts[k - 1], pts[k]];
          const near = R * (depth === 0 ? 0.075 : 0.045);
          const at = vec3(q0.x + (q1.x - q0.x) * u + (v - 0.5) * near, q0.y + (q1.y - q0.y) * u + (w - 0.5) * near, Math.min(H - 12, q0.z + (q1.z - q0.z) * u + (steady(seed++) - 0.4) * near));
          b.instanced.push({ key: "led-bud", parts: [bud], material: lamp, tag: { type: "item" }, at: transform(at), castShadow: false, fine: true });
        }
    if (depth === 0) return;
    const forks = depth === 3 ? 4 : 3;
    for (let k = 0; k < forks; k++) {
      const start = pts[k === 0 ? 4 : 2 + (k % 3)];
      branch(start, y + (k - (forks - 1) / 2) * 0.75 + (steady(seed++) - 0.5) * 0.4, p * 0.75 + (steady(seed++) - 0.35) * 0.5, len * 0.68, r * 0.5, depth - 1);
    }
  };
  const fork = H * 0.34;
  const trunkR = R * 0.05;
  b.parts.push({ shape: "lathe", profile: [{ r: trunkR * 1.7, z: 0 }, { r: trunkR * 1.15, z: H * 0.03 }, { r: trunkR, z: H * 0.14 }, { r: trunkR * 0.9, z: fork }], at: vec3(0, 0, 0), segments: 14, material: bark });
  for (let i = 0; i < 6; i++) branch(vec3(0, 0, fork - i * H * 0.012), (i * Math.PI) / 3 + 0.3, 0.75 + 0.3 * (i % 2), R * 0.62, trunkR * 0.55, 3);
  b.emitters.push({ at: vec3(0, 0, H * 0.7), radiusMm: R, colour: tone, strength: 1.4 });
  return b;
}
