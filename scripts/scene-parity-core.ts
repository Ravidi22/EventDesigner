// The 3D parity guard's two halves (item editor plan 1): hash the one-item scene of every seeded
// supplier row IN EVERY SHADE and of every base-library item, and compare those hashes with the
// baseline kept in scripts/data/parity/item-scenes.json. Run by the CLI (./scene-parity.ts --write |
// --compare) and by CI (`check:item-parity`, ./scene-parity.check.ts).
//
// Keys: `<supplier>/<row key>@<shade key>` for every shade of a supplier row (a finish may be a
// shade's own — the striped shades of a chair — so the first shade alone proves nothing of the
// others); `<supplier>/<row key>` for a row with no shades and `standard/<item key>` for a base item,
// which has none on purpose. Each shade is built in the shade itself (itemScene's `variantId` — a
// placement of that shade), never by reordering the row's shades: a pendant's mixed glass reads the
// shades in their order.
//
// Scenes are built the way the catalog's 3D pane builds them (lib/scene/item-scene.ts itemScene), as
// scripts/supplier-check.ts does; the hash is lib/scene/parity.ts's. A row that THROWS, or builds
// nothing but the room round it, is a failure in its own right — reported and failed whatever the
// baseline says, so a row broken before a change and after it can never pass as "unchanged".
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { itemScene } from "@/lib/scene/item-scene";
import { sceneHash } from "@/lib/scene/parity";
import type { NodeType, Scene } from "@/lib/scene/types";
import type { Product } from "@/lib/catalog/types";
import { STANDARD_ITEMS, standardProduct } from "@/lib/catalog/standard/items";
import { KISS } from "./data/suppliers/kiss";
import { DECOR } from "./data/suppliers/decor";
import { SAMI } from "./data/suppliers/sami";
import { productOf, variantIdOf } from "./data/suppliers/build";
import type { SupplierDef } from "./data/suppliers/types";

export const PARITY_FILE = resolve(__dirname, "data/parity/item-scenes.json");

export interface ParityRow {
  name: string;
  /** sha256 of the normalised scene — or `FAIL <message>` (the build threw) / `EMPTY` (it built
   *  nothing but the room). */
  hash: string;
}

/** The room the one-item scene stands the item in — what an EMPTY scene still has. */
const ROOM: ReadonlySet<NodeType> = new Set<NodeType>(["ground", "floor", "wall", "door", "window", "ceiling"]);

/** The rows that build nothing in a room of their own BY DESIGN, each with why — hashed as they are
 *  (the room alone), never counted as failed. Keep it short: a row lands here only when an empty one-
 *  item room is its right picture, never to make a broken one pass. */
export const EMPTY_BY_DESIGN: Readonly<Record<string, string>> = {
  // An LED strip is light along a RAIL (lib/scene/build.ts → ledStrip): a placement with no rail —
  // the one-item room's — has no line to light.
  "standard/builtin-led-strip": "an LED strip is built along its rail, and the one-item room gives it none",
};

export const EMPTY = "EMPTY";
/** A row that did not build: it threw, or it built nothing. */
export const isFailure = (hash: string): boolean => hash === EMPTY || hash.startsWith("FAIL");

/** Whether a scene has anything in it but the room: a body with parts, placed at least once. */
export function builtSomething(scene: Scene): boolean {
  return scene.nodes.some((n) => n.kind === "body" && !ROOM.has(n.tag.type) && n.parts.length > 0 && n.instances.length > 0);
}

/** Every catalog row the guard builds, ONCE each (not per shade), in the guard's own order — the
 *  suppliers' rows (`<supplier>/<row key>`), then the base library's (`standard/<item key>`). What a
 *  check that needs a real row of some kind picks its sample from (scripts/part-fields.check.ts). */
export function parityRows(): { key: string; product: Product }[] {
  const rows: { key: string; product: Product }[] = [];
  for (const s of [KISS, DECOR, SAMI] as SupplierDef[]) for (const def of s.products) rows.push({ key: `${s.key}/${def.key}`, product: productOf(s, def) });
  for (const item of STANDARD_ITEMS) rows.push({ key: `standard/${item.key}`, product: standardProduct(item, `standard:${item.key}`) });
  return rows;
}

/** A row measured off its photograph (lib/scene/crystal-arms.ts) as its STYLE builds it: what a check of the
 *  styles' own recipes, their levels and their strands samples. */
export function inItsStyle(p: Product): Product {
  if (!p.appearance?.lamp?.form) return p;
  const { form: _form, ...lamp } = p.appearance.lamp;
  return { ...p, appearance: { ...p.appearance, lamp } };
}

/** Every row's hash, keyed as above, sorted by key. */
export function buildParity(): Record<string, ParityRow> {
  const rows: Record<string, ParityRow> = {};
  const add = (key: string, name: string, make: () => Scene) => {
    try {
      const scene = make();
      rows[key] = { name, hash: builtSomething(scene) || Object.hasOwn(EMPTY_BY_DESIGN, key) ? sceneHash(scene) : EMPTY };
    } catch (e) {
      rows[key] = { name, hash: `FAIL ${e instanceof Error ? e.message : String(e)}` };
    }
  };
  for (const s of [KISS, DECOR, SAMI] as SupplierDef[]) {
    for (const def of s.products) {
      const product = productOf(s, def);
      if (!def.shades.length) add(`${s.key}/${def.key}`, def.name, () => itemScene(product).scene);
      for (const sh of def.shades) add(`${s.key}/${def.key}@${sh.key}`, `${def.name} · ${sh.name}`, () => itemScene(product, variantIdOf(s, def, sh.key)).scene);
    }
  }
  for (const item of STANDARD_ITEMS) add(`standard/${item.key}`, item.product.name, () => itemScene(standardProduct(item, `standard:${item.key}`)).scene);
  const sorted: Record<string, ParityRow> = {};
  for (const k of Object.keys(rows).sort()) sorted[k] = rows[k];
  return sorted;
}

export function readBaseline(): Record<string, ParityRow> {
  return JSON.parse(readFileSync(PARITY_FILE, "utf8")) as Record<string, ParityRow>;
}

export function writeBaseline(rows: Record<string, ParityRow>): void {
  mkdirSync(dirname(PARITY_FILE), { recursive: true });
  writeFileSync(PARITY_FILE, JSON.stringify(rows, null, 1) + "\n");
}

export interface ParityReport {
  /** One line per row that is not as it was: FAIL, NEW, GONE, MOVED. */
  lines: string[];
  compared: number;
  /** Rows that threw or built nothing — failed however the baseline reads. */
  failed: number;
  /** Rows whose hash differs from the baseline's, or that are new or gone. */
  moved: number;
}

/** `now` against `base`. */
export function compareParity(base: Record<string, ParityRow>, now: Record<string, ParityRow>): ParityReport {
  const lines: string[] = [];
  let failed = 0;
  let moved = 0;
  for (const k of [...new Set([...Object.keys(base), ...Object.keys(now)])].sort()) {
    const was = base[k];
    const is = now[k];
    if (is && isFailure(is.hash)) {
      lines.push(`FAIL  ${k} ${is.name} — ${is.hash === EMPTY ? "built nothing but the room" : is.hash.slice(5)}`);
      failed++;
      continue;
    }
    if (!was) lines.push(`NEW   ${k} ${is.name}`);
    else if (!is) lines.push(`GONE  ${k} ${was.name}`);
    else if (was.hash !== is.hash) lines.push(`MOVED ${k} ${is.name}`);
    else continue;
    moved++;
  }
  return { lines, compared: Object.keys(now).length, failed, moved };
}
