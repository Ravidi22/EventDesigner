// Run: npm run check:plan-dash
//
// A dash drawn with `vector-effect: non-scaling-stroke` is measured in px on the screen or the paper, as the
// line's width is. Written in the plan's millimetres it is hundreds of px long: an outline shorter than one
// dash has no gap, and a hung item prints like one that stands on the floor (EVE-226).
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { OVERHEAD_DASH } from "@/components/footprint-shape";
import { HIDDEN_DASH, HIDDEN_SWATCH_OFFSET, LED_DASH, LED_OFF_WALL_MM, LINE_WEIGHTS } from "@/app/(app)/outputs/sheet-frame";

function assert(ok: unknown, what: string): asserts ok {
  if (!ok) throw new Error(`plan-dash: ${what}`);
}

const PX_PER_MM = 96 / 25.4;
const total = (dash: string) => dash.split(" ").map(Number).reduce((a, b) => a + b, 0);

/** The smallest thing hung on a sheet that must read as dashed: a 40 cm lamp at 1:100, 4 mm across. */
const smallest = Math.PI * 4 * PX_PER_MM;
for (const [name, dash] of Object.entries({ OVERHEAD_DASH, HIDDEN_DASH })) {
  assert(total(dash) * 2 <= smallest, `${name} "${dash}" leaves a 4 mm circle on paper fewer than two gaps`);
  assert(Number(dash.split(" ")[1]) >= 1 * PX_PER_MM, `${name} "${dash}" has a gap under 1 mm on paper, which a photocopy closes`);
}
assert(total(HIDDEN_DASH) > total(OVERHEAD_DASH) * 1.4, "a hidden edge is told from an overhead one by its longer dash");
assert(Math.abs(total(LED_DASH) - 7.2 * PX_PER_MM) < 0.01, "an LED strip's dash-dot repeats every 7.2 mm of paper");

// The key's 4 mm swatch of the hidden line shows its gap whole, with some dash on both sides of it.
{
  const [dash, gap] = HIDDEN_DASH.split(" ").map(Number);
  const before = dash - HIDDEN_SWATCH_OFFSET;
  assert(before >= 1 * PX_PER_MM && 4 * PX_PER_MM - before - gap >= 1 * PX_PER_MM, "the key draws the hidden line dashed, not as one solid dash");
}
// A strip on a wall is told from the wall: paper shows between the two lines.
assert(LED_OFF_WALL_MM * PX_PER_MM - LINE_WEIGHTS.wall / 2 - LINE_WEIGHTS.feature / 2 >= 0.4 * PX_PER_MM, "an LED strip's line stands clear of its wall's");

// No other line falls into it: a non-scaling line whose dash is written out has none over 16 px.
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith(".tsx") ? [path.join(dir, e.name)] : []));
const tooLong = ["app", "components"].flatMap(files).flatMap((file) =>
  [...readFileSync(file, "utf8").matchAll(/<\w+[^<]*?strokeDasharray="([\d. ]+)"[^<]*?\/?>/g)]
    .filter(([tag, dash]) => tag.includes("non-scaling-stroke") && dash.split(" ").some((n) => Number(n) > 16))
    .map(([, dash]) => `${file} "${dash}"`),
);
assert(tooLong.length === 0, `a dash in the plan's mm on a non-scaling line: ${tooLong.join(", ")}`);

console.log("plan-dash: ok");
