// What a browser may hand the guest list, made safe (EVE-213, spec §6): every action is a public POST.
// A thing a person can correct comes back as a Hebrew refusal; a thing no screen sends throws.
//
// PURE.
import { SPECIAL_MEALS, type SpecialMeal } from "@/lib/hosting/types";
import { isUuid } from "./ids";
import { normalPhone, withoutContacts } from "./contacts";
import { cleanText } from "./parse";
import { MAX_COUNT, MAX_GROUP_NAME, MAX_GUESTS, MAX_NAME, MAX_NOTE, MAX_SIDE_NAME, type SideNo } from "./types";

/** Something the person can correct. ./write.ts turns it into `{ error }`, its transaction undone. */
export class Refused extends Error {}

export function idOf(value: unknown, field: string): string {
  if (!isUuid(value)) throw new Error(`${field} must be a uuid`);
  return value.toLowerCase();
}

export function idList(value: unknown, field: string, max = MAX_GUESTS): string[] {
  if (!Array.isArray(value) || value.length > max) throw new Error(`${field} must be a list of at most ${max}`);
  return [...new Set(value.map((v) => idOf(v, field)))];
}

/** What the caller sent, read BEFORE ./write.ts opens its transaction: nothing holds the list's row while a
 *  long text is looked through. */
export function checked<T extends object>(read: () => T): T | { error: string } {
  try {
    return read();
  } catch (err) {
    if (err instanceof Refused) return { error: err.message };
    throw err;
  }
}

const MAX_PHONE_RAW = 60;
export const BAD_PHONE = "מספר הטלפון לא תקין";
/** What was typed in a phone field, as it is stored; null when it is no phone. Words beside it are refused,
 *  not dropped: whoever typed them should see it. */
export const phoneTyped = (value: string): string | null => (/\p{L}/u.test(value) ? null : normalPhone(value));

/** The longest text any field is read from. Far above what every one of them keeps. */
export const MAX_RAW = 1000;

/** Every word that is stored goes through here, so no phone or address is, whoever sent it. */
function line(value: unknown): string {
  if (typeof value !== "string") return "";
  if (value.length > MAX_RAW) throw new Refused(`הטקסט ארוך מדי (עד ${MAX_RAW} תווים בשדה)`);
  return withoutContacts(cleanText(value.toWellFormed())).replace(/\s+/g, " ").trim();
}

/** Cut to `max`. A cut can fall inside an emoji or a rare letter, and half a character is one Postgres
 *  refuses inside JSON: the whole import would fail with it. */
const cut = (text: string, max: number): string => text.slice(0, max).toWellFormed();

export function nameOf(value: unknown): string {
  const name = line(value);
  if (!name) throw new Refused("חסר שם");
  if (name.length > MAX_NAME) throw new Refused(`השם ארוך מדי (עד ${MAX_NAME} תווים)`);
  return name;
}

export function groupNameOf(value: unknown): string {
  const name = line(value);
  if (!name) throw new Refused("חסר שם לקבוצה");
  if (name.length > MAX_GROUP_NAME) throw new Refused(`שם הקבוצה ארוך מדי (עד ${MAX_GROUP_NAME} תווים)`);
  return name;
}

export function countOf(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > MAX_COUNT) throw new Refused(`כמות האנשים היא בין 1 ל־${MAX_COUNT}`);
  return value;
}

export function noteOf(value: unknown): string {
  const note = line(value);
  if (note.length > MAX_NOTE) throw new Refused(`ההערה ארוכה מדי (עד ${MAX_NOTE} תווים)`);
  return note;
}

/** "" = none. Written one way, whoever sent it. */
export function phoneOf(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value !== "string") throw new Error("phone must be text");
  if (value.length > MAX_PHONE_RAW) throw new Refused(BAD_PHONE);
  if (!value.trim()) return "";
  const phone = phoneTyped(value);
  if (!phone) throw new Refused(BAD_PHONE);
  return phone;
}

export function mealOf(value: unknown): SpecialMeal | null {
  if (value === null || value === undefined || value === "") return null;
  if (!SPECIAL_MEALS.includes(value as SpecialMeal)) throw new Error("meal is not one of the four");
  return value as SpecialMeal;
}

export function sideOf(value: unknown): SideNo | null {
  if (value === null || value === undefined) return null;
  if (value !== 1 && value !== 2) throw new Error("side must be 1, 2 or null");
  return value;
}

/** The two sides' names; a trailing unnamed one is dropped. */
export function sideLabelsOf(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 2) throw new Error("labels must be at most two names");
  const labels = value.map((v) => cut(line(v), MAX_SIDE_NAME));
  while (labels.length && !labels[labels.length - 1]) labels.pop();
  if (labels.length === 2 && labels[0] === labels[1]) throw new Refused("שני הצדדים צריכים שמות שונים");
  return labels;
}

/** One line of an import, as the preview sends it. */
export interface ImportRow {
  /** The new party's id, minted by the preview: the same import sent twice adds it once. */
  id?: string;
  name: string;
  /** Null, on an update only: the line says no number, so the party keeps its own. */
  count: number | null;
  group: string | null;
  side: string | null;
  meal: SpecialMeal | null;
  note: string;
  /** "" = the line has none. */
  phone: string;
  /** Take this line's facts into the party on the list with this id, instead of adding one. */
  update: string | null;
  /** The list has this name and the person asked for another. Without it such a line is not added:
   *  somebody pasted the same list meanwhile. */
  again?: true;
}

export function importRowsOf(value: unknown): ImportRow[] {
  if (!Array.isArray(value)) throw new Error("rows must be a list");
  if (value.length > MAX_GUESTS) throw new Refused(`אפשר לייבא עד ${MAX_GUESTS} רשומות בפעם אחת`);
  return value.map((v) => {
    if (!v || typeof v !== "object") throw new Error("a row must be an object");
    const r = v as Record<string, unknown>;
    const update = r.update === null || r.update === undefined ? null : idOf(r.update, "update");
    return {
      ...(r.id === undefined ? {} : { id: idOf(r.id, "id") }),
      name: nameOf(r.name),
      count: update && r.count === null ? null : countOf(r.count),
      group: cut(line(r.group), MAX_GROUP_NAME) || null,
      side: cut(line(r.side), MAX_SIDE_NAME) || null,
      meal: mealOf(r.meal),
      note: cut(line(r.note), MAX_NOTE),
      phone: phoneOf(r.phone),
      update,
      ...(r.again === true ? { again: true as const } : {}),
    };
  });
}
