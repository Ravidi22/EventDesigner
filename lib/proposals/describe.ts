// A change to the sketch, in words — the line on the client's "what I changed" list and on the
// designer's review panel, so both read the same sentence about the same change.
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import type { ChangeRow, ConflictReason, DocChange, TableAspect } from "@/lib/design-document/delta";
import { addedCopy, extrasOf } from "@/lib/design-document/item-delta";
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
  chair: () => "כיסאות אחרים",
};

type NameOf = (variantId: string) => string | undefined;
const NO_NAME: NameOf = () => undefined;

export interface ChangeWords {
  /** What it is about: "שולחן 12", "שולחן חדש". */
  title: string;
  /** What happened to it: "הוזז · מקומות 10 → 12". */
  detail: string;
  /** For the icon and the tint: what kind of change. */
  tone: "add" | "remove" | "edit";
}

/** A change to an item (EVE-212). Said as what was done and not as what it did, so the words agree with
 *  whatever the item is called. */
function describeItem(c: Extract<DocChange, { kind: "placement" }>, base: DesignDocumentContent, proposed: DesignDocumentContent, nameOf: NameOf): ChangeWords {
  const name = (p: Placement | undefined) => (p && nameOf(p.variantId)) || "פריט";
  const place = (doc: DesignDocumentContent, p: Placement | undefined) => {
    const t = doc.tables.find((x) => x.id === (p?.tableId ?? p?.over));
    return t ? `${p?.tableId ? "על" : "מעל"} ${tableLabel(doc, t)}` : "";
  };
  if (c.op === "add") return { title: name(c.after), detail: ["תוספת", place(proposed, c.after)].filter(Boolean).join(" "), tone: "add" };
  if (c.op === "remove") return { title: name(c.before), detail: ["הסרה", place(base, c.before)].filter(Boolean).join(" · "), tone: "remove" };
  const moved = c.aspects.includes("position");
  const words = [
    ...(c.aspects.includes("variant") ? [`החלפה ל${name(c.after)}`] : []),
    ...(moved ? [["הזזה", place(proposed, c.after)].filter(Boolean).join(" ")] : []),
    ...(c.aspects.includes("rotation") ? ["סיבוב"] : []),
    ...(!moved ? [place(proposed, c.after)] : []),
  ];
  return { title: name(c.before), detail: words.filter(Boolean).join(" · "), tone: "edit" };
}

const tablesWord = (n: number) => (n === 1 ? "שולחן אחד" : `${iso(String(n))} שולחנות`);

/** A whole new layout, as one line: how many tables for how many, of which kinds, and what they bring. */
function describeLayout({ from, to }: { from: number; to: number }, keys: readonly string[], base: DesignDocumentContent, proposed: DesignDocumentContent, nameOf: NameOf): ChangeWords {
  const mine = new Set(keys);
  const added = proposed.tables.filter((t) => mine.has(`table:${t.id}`));
  const kinds = new Map<string, number>();
  for (const t of added) kinds.set(t.type, (kinds.get(t.type) ?? 0) + 1);
  const brought = new Set(added.flatMap((t) => describeBrought(base, proposed, t, nameOf)));
  return {
    title: "פריסה חדשה של השולחנות",
    detail: [
      `${tablesWord(to)} במקום ${iso(String(from))}`,
      [...kinds].map(([type, n]) => (kinds.size === 1 ? type : `${type} ${iso(`×${n}`)}`)).join(", "),
      ...(brought.size ? [`יחד איתם: ${[...brought].join(" · ")}`] : []),
    ].join(" · "),
    tone: "edit",
  };
}

/** A row of changes (changeRows): one change in its own words, or the same thing done over many tables. */
export function describeRow(row: Pick<ChangeRow, "keys" | "change" | "layout">, base: DesignDocumentContent, proposed: DesignDocumentContent, nameOf: NameOf): ChangeWords {
  if (row.layout) return describeLayout(row.layout, row.keys, base, proposed, nameOf);
  const { change: c, keys } = row;
  const words = describeForReview(c, base, proposed, nameOf);
  const chairs = c.kind === "table" && c.op === "edit" && c.aspects.length === 1 && c.aspects[0] === "chair";
  if (keys.length < 2 || (c.kind !== "placement" && !chairs)) return words;
  const over = `ב־${iso(String(keys.length))} שולחנות`;
  if (chairs) return { ...words, title: "כיסאות", detail: `${words.detail} · ${over}` };
  const { op } = c as Extract<DocChange, { kind: "placement" }>;
  const did = op === "add" ? "תוספת" : op === "remove" ? "הסרה" : `החלפה ל${nameOf(c.after && "variantId" in c.after ? (c.after.variantId ?? "") : "") ?? "פריט"}`;
  return { ...words, detail: `${did} · ${over}` };
}

export function describeChange(c: DocChange, base: DesignDocumentContent, proposed: DesignDocumentContent, nameOf: NameOf = NO_NAME): ChangeWords {
  if (c.kind === "placement") return describeItem(c, base, proposed, nameOf);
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
  const words = c.aspects.map((a) => {
    const chair = a === "chair" && c.after?.chairVariantId ? nameOf(c.after.chairVariantId) : undefined;
    return chair ? `כיסאות: ${chair}` : ASPECT_WORD[a](c.before!, c.after!);
  });
  return { title: tableLabel(proposed, c.after!), detail: words.join(" · "), tone: "edit" };
}

/** Everything an added table brings, one line each, as it will land (EVE-225): its chairs, its place
 *  setting, what stands on it and what hangs over it, with how many and at what size. */
export function describeBrought(base: DesignDocumentContent, proposed: DesignDocumentContent, sent: DesignTable, nameOf: (variantId: string) => string | undefined): string[] {
  const { table, placements } = addedCopy(base, proposed, sent, extrasOf(base, proposed, sent));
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
  const words = describeChange(c, base, proposed, nameOf);
  const brought = c.kind === "table" && c.op === "add" && c.after ? describeBrought(base, proposed, c.after, nameOf) : [];
  return brought.length ? { ...words, detail: `${words.detail} · יחד איתו: ${brought.join(" · ")}` } : words;
}

export const CONFLICT_WORD: Record<ConflictReason, string> = {
  removed: "המעצב הסיר את השולחן הזה בינתיים",
  changed: "המעצב שינה את אותו הדבר בינתיים",
  "edited-since": "המעצב עבד על השולחן הזה מאז",
  "number-taken": "המספר כבר תפוס בסקיצה",
  "copy-changed": "השולחן שהועתק השתנה בסקיצה בינתיים",
  closed: "הפריט כבר לא פתוח ללקוח",
};

/** Why a change was held back, in words that fit what it is about. */
export function conflictWord(reason: ConflictReason, kind: DocChange["kind"]): string {
  if (kind !== "placement") return CONFLICT_WORD[reason];
  if (reason === "removed") return "המעצב הסיר את הפריט או את השולחן שלו בינתיים";
  if (reason === "edited-since") return "המעצב שינה את הפריט הזה מאז";
  return CONFLICT_WORD[reason];
}
