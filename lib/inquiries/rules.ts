// The inquiry form's rules (spec docs/superpowers/specs/2027-01-02-inquiry-form-design.md): what a
// stranger may send, and what their picks become on a draft quote. PURE: the public page, the studio's
// screen, the actions and `check:inquiries` all read it. ⚠ CLIENT-FACING (check:costs): no cost, no stock.
import type { PriceUnit } from "@/lib/catalog/types";
import { MAX_EXTRAS, type QuoteExtra } from "@/lib/quotes/layout";

/** An item the couple marked: the catalog row, and its name as it stood on the form. */
export interface InquiryPick {
  productId: string;
  name: string;
}

/** The most items a form shows, and the most one inquiry marks. Every pick is a line of the draft quote,
 *  which holds MAX_EXTRAS: what is left is room for הובלה and the like. */
export const MAX_FORM_ITEMS = 80;
export const MAX_PICKS = 20;
export const INTRO_MAX = 400;
export const MESSAGE_MAX = 1000;

/** How many one address, and how many one studio's form, may send in an hour. */
export const PER_SENDER_HOUR = 5;
export const PER_FORM_HOUR = 40;

/** What the public page needs of one item. An ALLOW-list, built in ./public-read.ts. */
export interface FormItem {
  id: string;
  name: string;
  /** Its department's label (CATEGORY_GROUPS), what the chips filter by. */
  group: string;
  image: string | null;
  /** The client price, only where the studio shows prices. */
  price?: number;
  /** The shades differ in price: "החל מ־". */
  from?: true;
  unit?: PriceUnit;
}

export interface PublicForm {
  studioName: string;
  logo: string | null;
  phone: string;
  intro: string;
  items: FormItem[];
}

/** What the form sends, cleaned. */
export interface InquiryInput {
  name: string;
  phone: string;
  email: string;
  eventType: string;
  date: string;
  guests: number;
  place: string;
  message: string;
  productIds: string[];
}
export type InquiryField = "name" | "phone" | "email" | "date";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** A form's address: ten characters with none that read alike. */
export const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const CODE_RE = /^[a-hjkmnp-z2-9]{10}$/;

const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
/** One line of typed text: control and direction marks out (a name goes into a mail's subject). */
const line = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "";
const text = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").trim().slice(0, max) : "";

/** A calendar day that exists. */
export function isDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Whatever a browser sent, as an inquiry, or what is wrong with it, by field. `today` is Israel's day. */
export function cleanInquiry(value: unknown, today: string): { input: InquiryInput } | { errors: Partial<Record<InquiryField, string>> } {
  const v = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const guests = typeof v.guests === "number" && Number.isFinite(v.guests) ? Math.min(20_000, Math.max(0, Math.round(v.guests))) : 0;
  const input: InquiryInput = {
    name: line(v.name, 120),
    phone: line(v.phone, 30),
    email: line(v.email, 254),
    eventType: line(v.eventType, 40),
    date: typeof v.date === "string" ? v.date : "",
    guests,
    place: line(v.place, 120),
    message: text(v.message, MESSAGE_MAX),
    productIds: Array.isArray(v.productIds) ? [...new Set(v.productIds.filter(isId).map((x) => x.toLowerCase()))].slice(0, MAX_PICKS) : [],
  };
  const errors: Partial<Record<InquiryField, string>> = {};
  if (!input.name) errors.name = "איך קוראים לכם?";
  const digits = input.phone.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15 || !/^[\d\s+()./-]+$/.test(input.phone)) errors.phone = "מספר הטלפון לא תקין";
  if (input.email && !EMAIL.test(input.email)) errors.email = "כתובת האימייל לא תקינה";
  if (input.date && (!isDay(input.date) || input.date < today || Number(input.date.slice(0, 4)) > Number(today.slice(0, 4)) + 10)) errors.date = "בחרו תאריך עתידי";
  return Object.keys(errors).length ? { errors } : { input };
}

/** About ten guests to a table: what a first guess at a table's dressing is counted by. */
export const GUESTS_PER_TABLE = 10;

/** A first guess at how many, for the designer to correct: a chair a guest, a piece for each table, a place
 *  setting's piece a guest, and one of anything else. Couples mark what they LIKE; they are never asked how many. */
export function suggestedQuantity(item: { category: string; layer: string; unit: PriceUnit; perSeat: boolean }, guests: number): number {
  if (guests <= 0 || item.unit !== "unit") return 1;
  if (item.category === "chairs" || item.perSeat) return guests;
  if (item.category === "tables" || item.layer === "table") return Math.max(1, Math.ceil(guests / GUESTS_PER_TABLE));
  return 1;
}

/** One pick as the designer reads it, before the event is opened. */
export interface DraftLine {
  productId: string;
  name: string;
  image: string | null;
  /** Today's client price; null = none, or the row is gone. */
  price: number | null;
  unit: PriceUnit;
  quantity: number;
}

export const MAX_QUANTITY = 20_000;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const lineTotal = (l: Pick<DraftLine, "price" | "quantity">): number => round2((l.price ?? 0) * l.quantity);

/** Beside a price: "120 ₪ למטר". */
export const UNIT_LABEL: Record<PriceUnit, string> = { unit: "", m: "למטר", m2: "למ״ר" };
const UNIT_WORD: Record<PriceUnit, string> = { unit: "", m: " מ׳", m2: " מ״ר" };

/** The picks as the draft quote's typed lines. Each remembers its catalog row, so the quote can say when the
 *  same item was drawn too (it would be charged twice). */
export function draftExtras(lines: readonly DraftLine[], newId: () => string): QuoteExtra[] {
  return lines
    .filter((l) => l.quantity > 0)
    .slice(0, Math.min(MAX_PICKS, MAX_EXTRAS))
    .map((l) => ({
      id: newId(),
      label: l.quantity === 1 && l.unit === "unit" ? l.name.slice(0, 120) : `${l.name.slice(0, 100)} × ${l.quantity}${UNIT_WORD[l.unit]}`,
      price: lineTotal(l),
      productId: l.productId,
    }));
}

/** The quantities the designer typed, by product: whole numbers in range; anything else is left out. */
export function cleanQuantities(value: unknown): Map<string, number> {
  const out = new Map<string, number>();
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const [id, q] of Object.entries(value as Record<string, unknown>).slice(0, 200)) {
    if (isId(id) && typeof q === "number" && Number.isFinite(q) && q >= 0 && q <= MAX_QUANTITY) out.set(id, Math.round(q));
  }
  return out;
}

/** What the studio reads and edits of its form. */
export interface InquiryFormSettings {
  enabled: boolean;
  showPrices: boolean;
  intro: string;
  productIds: string[];
  /** The form's full address; null before it was first saved. */
  url: string | null;
}

/** What arrives from the studio's screen, cleaned. Whose products they are is the action's to check. */
export function cleanForm(value: unknown): Pick<InquiryFormSettings, "enabled" | "showPrices" | "intro" | "productIds"> {
  const v = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    enabled: v.enabled === true,
    showPrices: v.showPrices === true,
    intro: text(v.intro, INTRO_MAX),
    productIds: Array.isArray(v.productIds) ? [...new Set(v.productIds.filter(isId).map((x) => x.toLowerCase()))].slice(0, MAX_FORM_ITEMS) : [],
  };
}

/** One inquiry on the studio's list. */
export interface Inquiry {
  id: string;
  name: string;
  phone: string;
  email: string;
  eventType: string;
  date: string;
  guests: number;
  place: string;
  message: string;
  /** ISO. */
  createdAt: string;
  eventId: string | null;
  closed: boolean;
  lines: DraftLine[];
}
