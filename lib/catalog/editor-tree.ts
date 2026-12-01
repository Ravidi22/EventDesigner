// THE ITEM EDITOR'S TREE AND VIEWS (Plan 2, direction B): the parts tree comes in Task 11.
import type { SymbolKind } from "./symbols";

/** The editor's view tabs: the item in its room, its plan, its front, its side. */
export type EditorView = "3d" | "plan" | "front" | "side";

/** The pictures whose look is their body, not their outline — a chair, a lamp, a chandelier, a
 *  candlestick, a vase: from above they are a circle, so the editor opens on the room (DECIDE 13). */
const OPENS_IN_3D: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["chair", "lamp", "chandelier", "candlestick", "vase"]);

/** The view the editor opens on: the room for the pieces above, the plan for everything else — and
 *  always the plan for a stretch row (a drape, a rug), which has no shapes and shows its preview. */
export function defaultView(symbol: SymbolKind | null, stretch: boolean): EditorView {
  return !stretch && symbol && OPENS_IN_3D.has(symbol) ? "3d" : "plan";
}
