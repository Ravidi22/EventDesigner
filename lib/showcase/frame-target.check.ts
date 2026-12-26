// npm run check:frame-target — the self-check of ./frame-target.ts, kept beside it so it never ships in the browser bundle.
import { frameTarget } from "./frame-target";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const norm = (p: string | null) => (p === null ? null : p.replace(/\\/g, "/"));

const ok = norm(frameTarget("wide", "000.png"));
assert(ok !== null && ok.endsWith(".dive-out/wide/000.png"), "wide/000.png lands under .dive-out/wide");
for (const folder of ["wide", "tall", "welcome", "docs", "plan"]) {
  assert(frameTarget(folder, "a-1.svg") !== null, `${folder} accepts an svg`);
}

const refused: Array<[string, string]> = [
  ["../x", "000.png"],
  ["wide", "../000.png"],
  ["wide", "a.exe"],
  ["public", "x.png"],
  ["wide", "a/b.png"],
  ["wide", "a\\b.png"],
  ["wide/..", "000.png"],
  ["", "000.png"],
  ["wide", ""],
  ["wide", ".png"],
  ["wide", "A.png"],
  ["wide", "a.png\n"],
  ["wide", "a.png.exe"],
  ["wide", "x".repeat(41) + ".png"],
  ["__proto__", "000.png"],
];
for (const [f, n] of refused) assert(frameTarget(f, n) === null, `refuses ${JSON.stringify([f, n])}`);
assert(frameTarget("wide", "x".repeat(40) + ".png") !== null, "40 characters is allowed");

console.log("frame-target.check: ok");
