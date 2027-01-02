// npm run check:stage-tone — the self-check of ./stage-tone.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Product } from "@/lib/catalog/types";
import { inkClassOn, STAGE_TONE, stageTone } from "./stage-tone";

function assert(ok: boolean, what: string) {
  if (!ok) throw new Error(`stage-tone: ${what}`);
}
const row = (category: string, appearance: object = {}, swatch?: string) => ({ swatch, product: { id: "p", name: "p", category, appearance: { shape: "rect", content: "none", ...appearance } } as unknown as Product });

assert(/^#[0-9a-f]{6}$/.test(STAGE_TONE), "a bare stage's colour is a fixed one, never a theme token");
assert(stageTone(undefined) === STAGE_TONE && stageTone(row("stage-decks")) === STAGE_TONE, "a row with no colour, or none at all, rests in it");
assert(stageTone(row("stages", { style: { fill: "#a8505c" } })) === "#a8505c", "a platform keeps its row's colour");
assert(stageTone(row("stage-surfaces", { style: { fill: "#a8505c" } }, "#111111")) === "#111111", "the shade picked wins over the row's fill");
assert(stageTone(row("stage-surfaces", { texture: "wood" })) !== STAGE_TONE && stageTone(row("stage-decks", { texture: "wood" })) === STAGE_TONE, "a wooden floor is wood; the decks under it are drawn plain");
assert(inkClassOn(STAGE_TONE) === "on-item" && inkClassOn("#111111") === "on-dark-item" && inkClassOn("var(--color-accent-tint)") === "on-item", "the inks follow the colour");

const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");
for (const cls of ["on-item", "on-dark-item"]) assert(css.includes(`.${cls} {`), `app/globals.css declares .${cls}`);

// What the client changed is drawn over the floor pass, or a stage hides it (canvas-stage.tsx).
const canvas = readFileSync(join(__dirname, "../../app/(app)/studio/canvas-stage.tsx"), "utf8");
assert(canvas.indexOf("{extraOverlay?.(ctx)}") > canvas.indexOf("{clearance.issues.map("), "the change marks are drawn after everything that stands on the floor");
console.log("check:stage-tone ok");
