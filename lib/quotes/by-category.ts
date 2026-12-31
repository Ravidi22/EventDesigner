// THE QUOTE BY CATEGORY — the designer's other way to lay a quote out (Alik, 2026-12-31): the same
// lines the drawing derives (lib/outputs/quote-sections.ts), gathered under the catalog's departments
// instead of the event's areas. Nothing is counted here: a line is the area's line, and the same item
// standing in two areas is one line of their sum. PURE (npm run check:quote-layout).
//
// The layout keeps what the designer hid or gave by the AREA line's key, so a mark survives a change of
// arrangement. A gathered line therefore names every area line it stands for (`keys`).
import { CATEGORY_BY_ID, CATEGORY_GROUPS, type CategoryGroupId } from "@/lib/catalog/categories";
import type { ResolvedLine, ResolvedSection } from "./layout";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** The way a designer walks a client through an event, not the catalog's shelf order. */
const ORDER: CategoryGroupId[] = [
  "grp-chuppahs",
  "grp-table-design",
  "grp-florals",
  "grp-ceiling-design",
  "grp-seating",
  "grp-stages",
  "grp-bars",
  "grp-scenery",
  "grp-composites",
  "grp-accessories",
  "grp-flowers",
];
const LABEL = new Map(CATEGORY_GROUPS.map((g) => [g.id, g.label]));

/** What a line is of, whatever area it stands in: its key without the area's. */
export const itemOf = (lineKey: string): string => lineKey.slice(lineKey.indexOf("|") + 1);

const joined = (a?: string, b?: string) => (!a || a === b ? b : !b ? a : `${a} · ${b}`);

/** Two lines of one item: their amounts and sums together. */
function merged(a: ResolvedLine, b: ResolvedLine): ResolvedLine {
  const quantity = round2(a.quantity + b.quantity);
  const lineTotal = round2(a.lineTotal + b.lineTotal);
  const unitPrice = a.unitPrice === b.unitPrice ? a.unitPrice : quantity > 0 ? round2(lineTotal / quantity) : undefined;
  return {
    ...a,
    quantity,
    lineTotal,
    unitPrice,
    priced: a.priced || b.priced,
    partial: a.partial || b.partial || a.priced !== b.priced || undefined,
    detail: joined(a.detail, b.detail),
    keys: [...a.keys, ...b.keys],
  };
}

/** Sections by area → sections by department, empty ones never made. The typed extras stay their own. */
export function byCategory(areas: readonly ResolvedSection[]): ResolvedSection[] {
  const groups = new Map<CategoryGroupId, Map<string, ResolvedLine>>();
  const extras: ResolvedSection[] = [];
  for (const s of areas) {
    if (s.kind === "extras") {
      extras.push(s);
      continue;
    }
    for (const l of s.lines) {
      const id = CATEGORY_BY_ID[l.categoryId ?? ""]?.group ?? "grp-accessories";
      const lines = groups.get(id) ?? new Map<string, ResolvedLine>();
      groups.set(id, lines);
      const item = itemOf(l.key);
      // A gift beside a charged one is two lines; so are two stages, each built its own way.
      const own = item === "stages" ? l.key : `${item}${l.gift ? "|gift" : ""}`;
      const { perUnit: _perTable, ...line } = l;
      const hit = lines.get(own);
      lines.set(own, hit ? merged(hit, line) : { ...line, key: `cat:${id}|${own}` });
    }
  }
  const out = ORDER.flatMap((id): ResolvedSection[] => {
    const lines = [...(groups.get(id)?.values() ?? [])].sort((a, b) => a.categoryOrder - b.categoryOrder || a.label.localeCompare(b.label, "he"));
    const title = LABEL.get(id) ?? "";
    return lines.length ? [{ key: `cat:${id}`, kind: "category", title, defaultTitle: title, note: "", lines, subtotal: 0 }] : [];
  });
  return [...out, ...extras];
}
