"use client";

// A table's ״מראה״, or one look over several tables: a block's, a multi-selection's (EVE-193, the
// studio's twin of /halls' EVE-187). The look shows what the tables SHARE (`sharedStyle`) and marks
// the fields they differ on as mixed, the way /halls does (StyleFields' `mixed`, lib/style-controls.ts);
// an edit writes only the field it changed onto each table's own style (`tablesStyleWrite` →
// `patchTableStyles`). Before, it showed the first table's style and wrote that WHOLE style to every
// table. Its own module so check:studio-colour-writes can build it and drive its fields (the
// inspector is too heavy to load in a check).
import { Palette } from "lucide-react";
import { panelGroup as G, type PanelGroup } from "@/components/end-panel";
import { StyleFields } from "@/components/style-fields";
import { Swatch } from "@/components/swatch-field";
import { styleWrites, type PlanWrites } from "@/lib/colour/live-writes";
import { sharedStyle, type ElementStyle, type StyleKey } from "@/lib/element-style";
import type { DesignTable } from "@/lib/design-document/types";
import { resolve } from "@/lib/studio/catalog-resolver";
import { tablesStyleWrite, type DesignEdit } from "@/lib/studio/colour-writes";

/** The canvas's own line weight for a table whose row names none. */
const CANVAS_WIDTH = 2.5;

/** The weight a table is drawn with at rest: its catalog row's (productStyle,
 *  components/footprint-shape.tsx), not the canvas's own 2.5 when the row says otherwise. */
const restingWidth = (t: DesignTable) => (t.variantId ? resolve(t.variantId)?.product.appearance?.style?.strokeWidthPx : undefined) ?? CANVAS_WIDTH;

/** What the look of these tables shows: the style they share, the keys they differ on, and the width
 *  the box shows when the shared style holds none.
 *
 *  The width is judged by what each table is DRAWN at (EVE-197): its own width, else its row's. The
 *  stored widths alone read an own 2 beside a row's 2 as mixed, though both are drawn at 2. So it is
 *  mixed exactly when the tables are drawn at more than one width; otherwise the box's default is the
 *  one width they are all drawn at (never the first table's row weight when the rows differ). A mixed
 *  box is blank, so its default is never shown. */
export function tableLook(tables: readonly DesignTable[]): { style: ElementStyle | undefined; mixed: ReadonlySet<StyleKey>; strokeWidthDefault: number } {
  const { style, mixed } = sharedStyle(tables.map((t) => t.style));
  const drawn = tables.map((t) => t.style?.strokeWidthPx ?? restingWidth(t));
  const strokeWidthDefault = drawn[0] ?? CANVAS_WIDTH;
  const others = new Set<StyleKey>([...mixed].filter((k) => k !== "strokeWidthPx"));
  return { style, mixed: drawn.some((w) => w !== strokeWidthDefault) ? others.add("strokeWidthPx") : others, strokeWidthDefault };
}

/** The ״מראה״ group of these tables: one table's (`[t]`), a block's members, a multi-selection's.
 *  Every edit is ONE undo step over all of them, a colour dragged in its picker too (EVE-186). On a
 *  block the look is every member's, as the block is one table to every design action. */
export function tableLookGroup(tables: readonly DesignTable[], writes: PlanWrites<DesignEdit>): PanelGroup {
  const { style, mixed, strokeWidthDefault } = tableLook(tables);
  return G(
    "look",
    Palette,
    "מראה",
    mixed.has("fill") ? "שונים" : style?.fill ? <Swatch color={style.fill} size={12} /> : "ברירת מחדל",
    <StyleFields style={style} mixed={mixed} {...styleWrites(writes, tablesStyleWrite(tables.map((t) => t.id)))} strokeWidthDefault={strokeWidthDefault} />,
  );
}
