// A change to the sketch, in words — the line on the client's "what I changed" list and on the
// designer's review panel, so both read the same sentence about the same change.
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import type { ConflictReason, DocChange, TableAspect } from "@/lib/design-document/delta";
import { addedTable } from "@/lib/design-document/added-table";
import { isReserveTable, tableLabel } from "@/lib/design-document/groups";

/** Numbers in a Hebrew line read right-to-left unless isolated: "8 → 10" would print as "10 ← 8". */
const iso = (s: string) => `⁦${s}⁩`;
const arrow = (a: number | undefined, b: number | undefined) => iso(`${a ?? 0} → ${b ?? 0}`);

const ASPECT_WORD: Record<TableAspect, (b: DesignTable, a: DesignTable) => string> = {
  position: () => "הוזז",
  rotation: () => "סובב",
  type: (_b, a) => `הוחלף ל${a.type}`,
  size: () => "שונה גודל",
  seats: (b, a) => `מקומות ${arrow(b.seats, a.seats)}`,
  seated: (b, a) => `תפוסה ${arrow(b.seated, a.seated)}`,
  number: (b, a) => `מספר ${arrow(b.number, a.number)}`,
  numbered: (_b, a) => (isReserveTable(a) ? "סומן כרזרבה" : a.unnumbered ? "ללא מספור" : "קיבל מספר"),
};

export interface ChangeWords {
  /** What it is about: "שולחן 12", "שולחן חדש". */
  title: string;
  /** What happened to it: "הוזז · מקומות 10 → 12". */
  detail: string;
  /** For the icon and the tint: what kind of change. */
  tone: "add" | "remove" | "edit";
}

export function describeChange(c: DocChange, base: DesignDocumentContent, proposed: DesignDocumentContent): ChangeWords {
  if (c.kind === "group") {
    const member = base.tables.find((t) => t.groupId === c.id);
    return { title: member ? tableLabel(base, member) : "שולחן משולב", detail: `מספר ${arrow(c.before.number, c.after.number)}`, tone: "edit" };
  }
  if (c.op === "add") {
    const t = c.after!;
    const seats = t.seats ? ` · ${iso(String(t.seats))} מקומות` : "";
    return { title: isReserveTable(t) ? "שולחן רזרבה חדש" : t.unnumbered ? "שולחן חדש" : `שולחן חדש ${iso(String(t.number))}`, detail: `${t.type}${seats}`, tone: "add" };
  }
  if (c.op === "remove") return { title: tableLabel(base, c.before!), detail: "הוסר", tone: "remove" };
  const words = c.aspects.map((a) => ASPECT_WORD[a](c.before!, c.after!));
  return { title: tableLabel(proposed, c.after!), detail: words.join(" · "), tone: "edit" };
}

/** Everything an added table brings, one line each, as it will land (EVE-225): its chairs, its place
 *  setting, what stands on it and what hangs over it, with how many and at what size. */
export function describeBrought(base: DesignDocumentContent, proposed: DesignDocumentContent, sent: DesignTable, nameOf: (variantId: string) => string | undefined): string[] {
  const { table, placements } = addedTable(base, proposed, sent);
  const cm = (s: { widthMm: number; depthMm: number }) => `${iso(`${Math.round(s.widthMm / 10)}×${Math.round(s.depthMm / 10)}`)} ס״מ`;
  const high = (mm: number) => `בגובה ${iso(String(Math.round(mm / 10)))} ס״מ`;
  const name = (variantId: string) => nameOf(variantId) ?? "פריט שאינו בקטלוג";
  const items = new Map<string, number>();
  for (const p of placements) {
    const line = name(p.variantId) + (p.vessel ? ` ב${name(p.vessel)}` : "") + (p.sizeMm ? ` ${cm(p.sizeMm)}` : "") + (p.heightMm ? ` ${high(p.heightMm)}` : "");
    items.set(line, (items.get(line) ?? 0) + p.quantity);
  }
  return [
    ...(table.sizeMm ? [`שולחן במידה ${cm(table.sizeMm)}`] : []),
    ...(table.heightMm ? [`שולחן ${high(table.heightMm)}`] : []),
    ...(table.chairVariantId ? [`כיסאות: ${name(table.chairVariantId)}`] : []),
    ...(table.setting ? [`עריכת מקום: ${[...new Set(table.setting.pieces.map((q) => name(q.variantId)))].join(", ")}`] : []),
    ...[...items].map(([line, n]) => (n === 1 ? line : `${line} ${iso(`×${n}`)}`)),
  ];
}

/** A change as the designer decides it: an added table says everything that comes with it. */
export function describeForReview(c: DocChange, base: DesignDocumentContent, proposed: DesignDocumentContent, nameOf: (variantId: string) => string | undefined): ChangeWords {
  const words = describeChange(c, base, proposed);
  const brought = c.kind === "table" && c.op === "add" && c.after ? describeBrought(base, proposed, c.after, nameOf) : [];
  return brought.length ? { ...words, detail: `${words.detail} · יחד איתו: ${brought.join(" · ")}` } : words;
}

export const CONFLICT_WORD: Record<ConflictReason, string> = {
  removed: "המעצב הסיר את השולחן הזה בינתיים",
  changed: "המעצב שינה את אותו הדבר בינתיים",
  "edited-since": "המעצב עבד על השולחן הזה מאז",
  "number-taken": "המספר כבר תפוס בסקיצה",
  "copy-changed": "השולחן שהועתק השתנה בסקיצה בינתיים",
};
