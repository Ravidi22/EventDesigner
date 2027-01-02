// Self-check of lib/scene/sofas.ts. Run: npm run check:scene-sofas
import type { SofaStyle } from "@/lib/catalog/symbols";
import { sofaCushionCount } from "@/lib/catalog/sofa";
import { SOFA_SEAT_Z_MM, sofaParts } from "./sofas";
import type { Part } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
type Skin = Extract<Part, { shape: "sheet" }>;
const skins = (parts: Part[]) => parts.filter((p): p is Skin => p.shape === "sheet");
const span = (p: Skin, k: "x" | "y" | "z") => { const v = p.rows.flat().map((q) => q[k]); return [Math.min(...v), Math.max(...v)]; };
const SIZES: [SofaStyle, number, number, number][] = [["classic", 2000, 900, 800], ["chesterfield", 2000, 900, 750], ["corner", 2400, 1700, 800], ["curved", 2600, 1100, 780], ["armless", 2400, 900, 800], ["ottoman", 1400, 600, 450]];
for (const [style, widthMm, depthMm, heightMm] of [...SIZES, ["classic", 900, 800, 800], ["classic", 2000, 900, 300], ["curved", 1500, 800, 700], ["corner", 1800, 1400, 700]] as [SofaStyle, number, number, number][]) {
  const parts = sofaParts({ style, widthMm, depthMm, heightMm, tone: "#ccbbaa" });
  const all = skins(parts);
  const pts = all.flatMap((p) => p.rows.flat());
  const name = `${style} ${widthMm}×${depthMm}×${heightMm}`;
  assert(all.length > 1 && pts.every((q) => Number.isFinite(q.x + q.y + q.z)), `${name}: stuffed skins`);
  assert(pts.every((q) => Math.abs(q.x) <= widthMm / 2 + 1 && Math.abs(q.y) <= depthMm / 2 + 1 && q.z >= 0 && q.z <= heightMm + 1), `${name}: inside its own size`);
  assert(Math.max(...pts.map((q) => q.z)) > heightMm * 0.85, `${name}: as high as it is typed`);
  assert(pts.length * 2 < 12000, `${name}: light enough for a lounge of twenty (${pts.length} points)`);
}
const classic = skins(sofaParts({ widthMm: 2000, depthMm: 900, heightMm: 800, tone: "#ccbbaa" }));
const seats = classic.filter((p) => Math.abs(span(p, "z")[1] - SOFA_SEAT_Z_MM) < 2);
assert(seats.length === sofaCushionCount(2000, 900), `a classic sofa shows as many seats as it is counted by (${seats.length})`);
console.log("scene-sofas: all checks passed");
