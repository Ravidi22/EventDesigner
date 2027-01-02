// npm run check:garden-bed — the self-check of ./garden-bed.ts, kept beside it so it never ships in the browser bundle.
import type { StructureFeature } from "@/lib/venues/structure";
import { BED_SOIL_MM, bedBudgets, bedFlowers, bedOf, BEDS_INSTANCES } from "./garden-bed";
import { transform, vec3 } from "./types";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const plant = (id: string, w: number, d: number): StructureFeature => ({ id, kind: "plant", label: "ערוגה", x: 0, y: 0, widthMm: w, depthMm: d, heightMm: 400, shape: "rect", rotationDeg: 0, plant: "flowers" });
const build = (f: StructureFeature, phone = false) => {
  const bed = bedOf(f, "#c05a6a");
  return bedFlowers(bed, "ערוגה", { type: "feature", id: f.id }, transform(vec3(0, 0, 0), 0), bedBudgets([{ id: f.id, bed }], phone).get(f.id)!);
};
const placed = (nodes: ReturnType<typeof build>) => nodes.flatMap((n) => n.instances);

const small = build(plant("a", 3000, 1200));
const at = placed(small);
assert(at.length > 100, `a 3 m bed is full of flowers (${at.length})`);
assert(at.every((t) => Math.abs(t.at.x) <= 1500 && Math.abs(t.at.y) <= 600), "…all of them in the bed");
assert(at.every((t) => t.at.z >= BED_SOIL_MM - 1), "…standing on its soil");
assert(at.some((t) => t.at.x > 1100) && at.some((t) => t.at.x < -1100), "…from end to end");
assert(!small.some((n) => n.parts.some((p) => p.shape === "sphere")), "…and none a plain ball");
assert(new Set(small.map((n) => n.material.colour)).size >= 4, "…in several colours");

assert(bedOf(plant("a", 3000, 1200), "#c05a6a") === bedOf(plant("a", 3000, 1200), "#c05a6a"), "the same bed is the same object, so it is built once");
assert(bedOf(plant("a", 3000, 1200), "#ffffff") !== bedOf(plant("a", 3000, 1200), "#c05a6a"), "…and another colour is another");

// A garden of beds costs the room one budget, however many they are.
const many = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, bed: bedOf(plant(`m${i}`, 9000, 3000), "#c05a6a") }));
const budgets = bedBudgets(many, false);
assert([...budgets.values()].reduce((n, b) => n + b.instances, 0) <= BEDS_INSTANCES + many.length, "all the beds share one budget");
const drawn = many.reduce((n, { id, bed }) => n + placed(bedFlowers(bed, "", { type: "feature", id }, transform(vec3(0, 0, 0), 0), budgets.get(id)!)).length, 0);
assert(drawn <= BEDS_INSTANCES * 1.35, `…and keep to it (${drawn})`);
console.log("garden bed ok");
