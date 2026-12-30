// npm run check:arrange-edit — one edit of a part's סידור in the item editor (plan
// docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md L8, L9, Task 5): the arrangement written,
// a candlestick's arm count following its levels (and staying put edit after edit), the item grown to a
// ⌀ or a height typed past its box — and nothing else grown, on real rows.
import { inItsStyle, parityRows } from "@/scripts/scene-parity-core";
import { ITEM_COPIES_MAX, type Arrangement, type LevelSpec } from "./arrange";
import { arrangedDraft, builtArms } from "./arrange-edit";
import { previewOf, type PartDraft } from "./part-size-edit";
import { shapesOf } from "./shape-list";
import type { Product } from "./types";
import { itemScene } from "@/lib/scene/item-scene";
import { levelViews } from "@/lib/scene/pieces";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const rows = parityRows();
const row = (key: string): Product => {
  const r = rows.find((x) => x.key === key);
  if (!r) throw new Error(`no parity row ${key}`);
  return inItsStyle(r.product);
};
const draftOf = (p: Product): PartDraft => ({ look: p, shapes: shapesOf(p) });
const levels = (...specs: LevelSpec[]): Arrangement => ({ levels: specs });
const flames = (p: Product) => itemScene(p).scene.nodes.filter((n) => n.kind === "emitter").length;
const CS = { kind: "candlestick" as const };

// ── L8: a candlestick's count follows its levels ─────────────────────────────────────────────────────
{
  const d = draftOf(row("sami/16713")); // ring of 6, 120 cm
  const two = arrangedDraft(d, "arms", levels({ id: "0", count: 4 }, { id: "1", count: 4, turn: "half" }), CS);
  assert(!!two && two.draft.look.categoryFields.arms === 8, `a ring of 6 laid as 4 + 4 counts 8 arms on the row (${two?.draft.look.categoryFields.arms})`);
  assert(two!.words === null && two!.draft.look.dimensions.heightMm === d.look.dimensions.heightMm, "…and grows nothing (no ⌀ or height typed)");
  assert(flames(previewOf(two!.draft)) === 8, "…the room lights 8 — no centre candle");

  const minted = arrangedDraft(d, "arms", levels({ id: "0" }, { id: "1" }), CS)!;
  const stored = minted.draft.look.appearance!.arrange!.arms!.levels!;
  assert(stored.every((l) => typeof l.count === "number"), `an untyped level's count is stamped from the build (${stored.map((l) => l.count).join(" + ")})`);
  const n = minted.draft.look.categoryFields.arms;
  const again = builtArms(previewOf(minted.draft));
  assert(stored.every((l) => again.get(l.id) === l.count) && n === stored.reduce((s, l) => s + l.count!, 0), `…so the row's ${n} is what the room lays, built again at that count`);
  assert(arrangedDraft(minted.draft, "arms", minted.draft.look.appearance!.arrange!.arms!, CS) === null, "the same arrangement again: no step");

  const odd = draftOf(row("sami/16883")); // a turned ring of 9: 8 arms and a centre candle
  const kept = arrangedDraft(odd, "arms", levels({ id: "0" }), CS)!;
  assert(kept.draft.look.categoryFields.arms === 9 && flames(previewOf(kept.draft)) === 9, "an odd ring arranged keeps its centre candle: 8 + 1 on the row, 9 lit");
  const more = arrangedDraft(kept.draft, "arms", levels({ id: "0" }, { id: "1", count: 3 }), CS)!;
  assert(more.draft.look.categoryFields.arms === 12 && flames(previewOf(more.draft)) === 12, `…a level of 3 added: 12 on the row, 12 lit (${flames(previewOf(more.draft))})`);

  // At the cap: levels typed to ITEM_COPIES_MAX on a piece with a centre candle keep its place (PR #60 review).
  const full = arrangedDraft(kept.draft, "arms", levels({ id: "0", count: 24 }, { id: "1", count: 24 }, { id: "2", count: 1 }), CS)!;
  const fullLevels = full.draft.look.appearance!.arrange!.arms!.levels!;
  const fullSum = fullLevels.reduce((s, l) => s + (l.count ?? 0), 0);
  assert(fullSum === ITEM_COPIES_MAX - 1 && full.draft.look.categoryFields.arms === ITEM_COPIES_MAX, `levels of 24 + 24 + 1 with a centre candle: ${fullSum} arms + the centre = ${full.draft.look.categoryFields.arms} on the row`);
  assert(flames(previewOf(full.draft)) === ITEM_COPIES_MAX, `…and the room lights ${ITEM_COPIES_MAX}, the centre candle kept (${flames(previewOf(full.draft))})`);

  const back = arrangedDraft(two!.draft, "arms", null, CS)!;
  assert(!back.draft.look.appearance?.arrange && back.draft.look.categoryFields.arms === 8, "the levels cleared: the style's own again, the count as it was last written");
}

// ── L9: a ⌀ or a height past the box grows the item, once ────────────────────────────────────────────
{
  const d = draftOf(row("sami/16713")); // ⌀ 70 cm, 120 cm high
  const tall = arrangedDraft(d, "arms", levels({ id: "0", count: 6 }, { id: "1", count: 3, heightMm: 1300 }), CS)!;
  const h = tall.draft.look.dimensions.heightMm;
  assert(h > 1200 && h % 10 === 0 && !!tall.words?.includes("גובה"), `a level raised to 130 cm on a 120 cm piece grows its height (${h} mm — "${tall.words}")`);
  // …and never moves the level nobody typed: its height as built, stamped before the box grew.
  const ownZ = (p: Product) => levelViews(itemScene(p).scene, "arms").find((v) => v.id === "0")?.z ?? NaN;
  const z0 = ownZ(previewOf({ ...d, look: { ...d.look, appearance: { ...d.look.appearance!, arrange: { arms: { levels: [{ id: "0", count: 6 }, { id: "1", count: 3, heightMm: 1300 }] } } } } }));
  const z1 = ownZ(previewOf(tall.draft));
  assert(Math.abs(z1 - z0) < 1 && tall.draft.look.appearance?.arrange?.arms?.levels?.[0]?.heightMm !== undefined, `…the level below stays where it stood as the item grows (${Math.round(z0)} → ${Math.round(z1)} mm), its height stamped`);
  const wide = arrangedDraft(d, "arms", levels({ id: "0", count: 6, diameterMm: 1100 }), CS)!;
  const across = wide.draft.shapes[0]?.diameterMm ?? wide.draft.look.dimensions.diameterMm;
  assert((across ?? 0) >= 1100 && !!wide.words?.includes("קוטר"), `a ring typed ⌀ 110 cm on a 70 cm piece grows it across (${across} — "${wide.words}")`);
  const turned = arrangedDraft(tall.draft, "arms", levels({ id: "0", count: 6 }, { id: "1", count: 3, heightMm: 1300, turn: "half" }), CS)!;
  assert(turned.draft.look.dimensions.heightMm === h && turned.words === null, "a later edit that types no ⌀ or height grows nothing more (R19)");
  const lower = arrangedDraft(tall.draft, "arms", levels({ id: "0", count: 6 }, { id: "1", count: 3, heightMm: 900 }), CS)!;
  assert(lower.draft.look.dimensions.heightMm === h, "a level lowered never shrinks the item");
}

// ── a chandelier: the count is the formula's base, never rewritten (L8) ─────────────────────────────
{
  const d = draftOf(row("sami/15598"));
  const three = arrangedDraft(d, "arms", levels({ id: "0" }, { id: "1" }, { id: "2" }), { kind: "chandelier" })!;
  assert(JSON.stringify(three.draft.look.categoryFields) === JSON.stringify(d.look.categoryFields), "a chandelier's third tier leaves its categoryFields alone");
  assert(three.draft.look.appearance!.arrange!.arms!.levels!.every((l) => l.count === undefined), "…and stores only what was typed");
}

console.log("arrange-edit: all ok");
