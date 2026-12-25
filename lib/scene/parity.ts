// The 3D parity guard (item editor plan 1, task 1): a canonical form and a hash of a built scene, so
// a change to the builder can PROVE it left every existing product looking the same.
//
// `scripts/scene-parity.ts` hashes every supplier row's and every base-library item's one-item scene
// and keeps the hashes in scripts/data/parity/item-scenes.json; after each engine task it compares.
// A scene is reduced to what is SEEN: every body instance becomes its own record (so "one body with
// two transforms" and "two bodies with one each" are the same room), the order of nodes and
// instances is forgotten, and the bookkeeping that names parts but does not draw them is dropped.
//
// Server/Node only: `sceneHash` uses node:crypto. This module is imported by its self-check and by
// the script — never by the app or the browser bundle. `normalizeScene` itself has no Node imports.
import { createHash } from "node:crypto";
import type { Scene } from "./types";

/** Keys that tag a part without changing what is drawn — stripped from every part before hashing.
 *  Add a name here and every baseline comparison ignores it (a later task adds `keepPieces`, the
 *  body-node flag that keeps pieces apart, the same way). */
export const NON_VISUAL_PART_KEYS: readonly string[] = ["piece", "stackR", "run", "asBuilt", "tie", "stone", "cutFrame", "link", "notShell", "copy", "shellR", "shellAsBuilt", "whole", "vesselAsBuilt"];

/** Numbers are rounded to this many decimals (a ten-thousandth of a millimetre) so a reordered sum
 *  does not read as a moved part. */
const DECIMALS = 4;

function canonical(v: unknown): unknown {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 10 ** DECIMALS) / 10 ** DECIMALS + 0 : String(v);
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as object).sort()) {
      const x = (v as Record<string, unknown>)[k];
      if (x !== undefined) out[k] = canonical(x);
    }
    return out;
  }
  return v;
}

function withoutNonVisual(part: object): object {
  const out: Record<string, unknown> = { ...(part as Record<string, unknown>) };
  for (const k of NON_VISUAL_PART_KEYS) delete out[k];
  return out;
}

/** The scene as canonical JSON: one record per body INSTANCE (parts without `piece`, the body's
 *  material, the transform, its near/far tier and shadow flag), emitters and labels as they are,
 *  every key sorted, the records sorted by their own text. */
export function normalizeScene(scene: Scene): string {
  const records: string[] = [];
  for (const node of scene.nodes) {
    if (node.kind === "body") {
      const parts = node.parts.map(withoutNonVisual);
      for (const transform of node.instances) {
        records.push(JSON.stringify(canonical({ k: "body", parts, material: node.material, transform, lod: node.lod, castShadow: node.castShadow })));
      }
    } else {
      records.push(JSON.stringify(canonical(node)));
    }
  }
  records.sort();
  return `[${records.join(",")}]`;
}

/** sha256 (hex) of `normalizeScene`. */
export function sceneHash(scene: Scene): string {
  return createHash("sha256").update(normalizeScene(scene)).digest("hex");
}
