// What the tools that change a drawing share (./tools-design.ts, ./tools-areas.ts): their common inputs, a
// live row and its shade, and the zone a call names.
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { Product } from "@/lib/catalog/types";
import { defaultVariantId } from "@/lib/studio/catalog-resolver";
import type { ChangeOutcome } from "./design-change";
import { zoneBoxes, type ZoneBox } from "./event-view";
import type { EventScope } from "./event-read";
import { json, refused } from "./tool-kit";

export const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;
export const EVENT_ID = z.string().uuid().describe("The event's id from list_events.");
export const PRODUCT_ID = z.string().uuid().describe("A product's id from search_catalog.");

export const answer = (o: ChangeOutcome) => (o.ok ? json(o.answer) : refused(o.refusal));
export const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase("he").replace(/\s+/g, " ").trim();

export function liveProduct(scope: EventScope, id: string): Product | undefined {
  return scope.products.find((p) => p.id === id && !p.archived);
}

/** The shade asked for by name, else the event's default for the row. */
export function variantOf(product: Product, shade: string | undefined): string | { error: string } {
  if (!shade) return defaultVariantId(product);
  const v = product.variants.find((x) => !x.archived && fold(x.name) === fold(shade));
  return v ? v.id : { error: `ל״${product.name}״ אין גוון בשם ״${shade}״. הגוונים: ${product.variants.filter((x) => !x.archived).map((x) => x.name).join(", ") || "אין"}` };
}

/** The zone a call names — or the event's only zone. */
export function zoneOf(scope: EventScope, name: string | undefined): ZoneBox | { error: string } {
  if (!scope.event.venueId) return { error: "לאירוע עוד אין מתחם - קבעו אותו ב־update_event." };
  const all = zoneBoxes(scope.plan.all, scope.plan.mmPerUnit);
  const own = zoneBoxes(scope.plan.zones, scope.plan.mmPerUnit);
  if (!name) {
    if (own.length === 1) return own[0];
    if (all.length === 1) return all[0];
    return { error: `באיזה אזור? ${(own.length ? own : all).map((z) => z.name).join(", ")}` };
  }
  const hit = all.find((z) => fold(z.name) === fold(name)) ?? (all.filter((z) => fold(z.name).includes(fold(name))).length === 1 ? all.find((z) => fold(z.name).includes(fold(name))) : undefined);
  return hit ?? { error: `אין אזור בשם ״${name}״. האזורים: ${all.map((z) => z.name).join(", ") || "אין"}` };
}
