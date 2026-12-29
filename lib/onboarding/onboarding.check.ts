// npm run check:onboarding — the first steps and the sample (EVE-37), without a database:
// the sample's drawing stands inside its zones with nothing on top of anything else, its ids are one per
// business and stable, its date is always ahead, and the steps count as they should. And the copy guard
// (EVE-209): what a new business reads first never speaks as one person, to one person, or as a man.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHOICE_HINT, CHOICE_LABEL } from "@/lib/auth/kinds";
import { CATEGORIES } from "@/lib/catalog/categories";
import { parseCsvImport } from "@/lib/catalog/csv";
import { SHEET_ROWS, sheetCsv } from "@/lib/marketing/sheet";
import { STANDARD_ITEMS, standardProduct } from "@/lib/catalog/standard/items";
import { standardProductId } from "@/lib/catalog/standard/id";
import { orderedNumbering } from "@/lib/design-document/groups";
import { chairRowsCount } from "@/lib/design-document/chair-rows";
import { GARDEN, HALL, SAMPLE_GUESTS, SAMPLE_KEYS, sampleDate, sampleDrawing, sampleEvent, sampleQuote, sampleStructure, sampleVenue, type SampleRows } from "./sample-content";
import { isSampleVenue, sampleIds } from "./sample-id";
import { lead, newSince, nudgeWaits, progress, STEPS, type FirstSteps } from "./steps";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
};

const ORG = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
const now = Date.UTC(2026, 11, 25);

// ── ids ──
const ids = sampleIds(ORG);
assert(JSON.stringify(ids) === JSON.stringify(sampleIds(ORG)), "a second press finds the first sample");
assert(new Set([...Object.values(ids), ...Object.values(sampleIds(OTHER))]).size === 8, "every id is its own, and no two businesses share one");
assert(isSampleVenue(ids.venueId, ORG) && !isSampleVenue(ids.venueId, OTHER) && !isSampleVenue(OTHER, ORG), "a sample venue is known by its owner");

// ── the drawing, over the base catalog as it is installed ──
const rows: SampleRows = {};
for (const key of SAMPLE_KEYS) {
  const item = STANDARD_ITEMS.find((i) => i.key === key);
  if (!item) throw new Error(`FAIL: the base catalog still has "${key}"`);
  rows[key] = standardProduct(item, standardProductId(ORG, key));
}
let n = 0;
const drawing = sampleDrawing(rows, () => `id-${++n}`);

interface Box { what: string; x0: number; y0: number; x1: number; y1: number }
const byId = new Map(Object.values(rows).map((p) => [p!.id, p!]));
const box = (what: string, x: number, y: number, w: number, d: number): Box => ({ what, x0: x - w / 2, y0: y - d / 2, x1: x + w / 2, y1: y + d / 2 });
/** A chair pushed back from a table. */
const CHAIR_RING = 600;
const boxes: Box[] = [
  ...drawing.tables.map((t) => box(`table ${t.number}`, t.position.x, t.position.y, (t.diameterMm ?? t.widthMm ?? 0) + 2 * CHAIR_RING, (t.diameterMm ?? t.depthMm ?? 0) + 2 * CHAIR_RING)),
  ...drawing.placements.map((p) => {
    const row = byId.get(p.variantId)!;
    if (p.rows) return box("ceremony", p.position.x, p.position.y, p.rows.perRow * 500 + (p.rows.aisleMm ?? 0), p.rows.rows * 900);
    return box(row.name, p.position.x, p.position.y, row.dimensions.widthMm ?? row.dimensions.diameterMm ?? 0, row.dimensions.depthMm ?? row.dimensions.diameterMm ?? 0);
  }),
];
assert(boxes.length === drawing.tables.length + 7 && boxes.every((b) => b.x1 > b.x0 && b.y1 > b.y0), "every piece is drawn at a real size");
for (const b of boxes) {
  const inHall = b.y0 >= 0 && b.y1 <= HALL.depthMm;
  const inGarden = b.y0 >= GARDEN.topMm && b.y1 <= GARDEN.bottomMm;
  assert(b.x0 >= 0 && b.x1 <= HALL.widthMm && (inHall || inGarden), `${b.what} stands inside one zone`);
}
for (let i = 0; i < boxes.length; i++)
  for (let j = i + 1; j < boxes.length; j++) {
    const [a, b] = [boxes[i], boxes[j]];
    assert(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, `${a.what} and ${b.what} stand apart`);
  }
// Nothing of the garden's stands in a tree or a pot.
for (const f of sampleStructure().features ?? []) {
  if (f.kind !== "plant") continue;
  const tree = box("plant", f.x, f.y, f.widthMm, f.depthMm);
  for (const b of boxes) assert(b.x1 <= tree.x0 || tree.x1 <= b.x0 || b.y1 <= tree.y0 || tree.y1 <= b.y0, `${b.what} is clear of the planting`);
}
const seats = drawing.tables.reduce((s, t) => s + (t.seats ?? 0), 0);
assert(seats >= SAMPLE_GUESTS, `${SAMPLE_GUESTS} guests have a seat (${seats})`);
assert(new Set(drawing.tables.map((t) => t.number)).size === drawing.tables.length, "every table has its own number");
assert(orderedNumbering(drawing).length === 0, "…in the order the studio itself numbers a room");
assert(drawing.tables.every((t) => (t.setting?.pieces.length ?? 0) > 0), "every table is laid");
const ceremony = drawing.placements.find((p) => p.rows)!;
assert(ceremony.quantity === chairRowsCount(ceremony.rows!), "the ceremony's chairs are counted from its rows");

// A studio that archived the round table, or the whole base catalog, still gets a drawing that opens.
assert(sampleDrawing({ ...rows, "table-round-180": undefined }, () => `id-${++n}`).tables.length === 1, "a missing row leaves its pieces out");
assert(sampleDrawing({}, () => "x").tables.length === 0, "no catalog, no pieces, no throw");

// ── the event ──
for (let day = 0; day < 14; day++) {
  const from = now + day * 86_400_000;
  const date = new Date(`${sampleDate(from)}T00:00:00Z`);
  const ahead = (date.getTime() - from) / 86_400_000;
  assert(date.getUTCDay() === 4 && ahead >= 69 && ahead < 78, "a Thursday about ten weeks ahead");
}
const { venue, zones } = sampleVenue(ids, now);
const event = sampleEvent(ids, zones, now);
assert(event.venueId === venue.id && zones.every((z) => event.zoneIds?.includes(z.id)), "the event stands in both zones");
assert(!event.confirmedAt, "a sample is never a confirmed event: procurement would order for it");
assert(!!sampleQuote(() => "x").finalPrice, "the quote opens with a price");

// ── the steps ──
for (const [kind, steps] of Object.entries(STEPS)) {
  assert(steps.length >= 3 && new Set(steps.map((s) => s.id)).size === steps.length, `${kind}: a few steps, each once`);
  assert(steps.every((s) => s.href.startsWith("/") && s.name && s.headline && s.action), `${kind}: every step is named, headed, and leads somewhere`);
  for (const s of steps) {
    assert(s.headline.includes(s.accent) && s.accent.length > 0 && !/\s/.test(s.accent), `${kind}/${s.id}: the accent is one word of the headline`);
    assert(s.line.length <= 64 && s.line.endsWith("."), `${kind}/${s.id}: the line is one sentence of at most 64 characters (${s.line.length})`);
    for (const total of [steps.length]) for (let count = 0; count < total; count++) {
      const shown = `${lead(count, total)} ${s.headline}`;
      assert(shown.length <= 30, `${kind}/${s.id}: "${shown}" fits one display line`);
    }
  }
}
assert(lead(0, 4) === "קודם כול:" && lead(1, 4) === "עכשיו:" && lead(2, 4) === "עכשיו:" && lead(3, 4) === "ולבסוף:", "the lead word follows the count");
assert(lead(0, 3) === "קודם כול:" && lead(2, 3) === "ולבסוף:", "…for three steps too");
const fs = (kind: FirstSteps["kind"], done: FirstSteps["done"]): FirstSteps => ({ kind, done, sample: null, sampleVenueId: null });
assert(nudgeWaits(fs("studio", {})) && nudgeWaits(fs("studio", { venue: true, catalog: true })), "the two-step reminder waits for a studio with no event");
assert(!nudgeWaits(fs("studio", { event: true })), "…and not once the first real event is there");
assert(nudgeWaits(fs("venue", { venue: true, menu: true })) && !nudgeWaits(fs("venue", { booking: true })), "a venue waits for its first booking");
assert(!nudgeWaits(fs("supplier", {})) && !nudgeWaits(null), "a supplier, and a read that failed, never wait");
assert(progress("studio", {}).next === "venue" && progress("studio", {}).count === 0, "nothing done: the first step is next");
assert(progress("studio", { venue: true, event: true }).next === "catalog", "done out of order, the first one left is next");
assert(progress("supplier", { items: true, publish: true, details: true }).next === null, "all done: nothing is next");
assert(progress("supplier", { items: true, venue: true }).count === 1, "only this kind's own steps are counted");
assert(now - newSince(now).getTime() === 60 * 86_400_000, "a business is new for sixty days");

// ── the sheet on the suppliers' page (EVE-60) ── the importer takes it as it is drawn.
{
  const { products, refused } = parseCsvImport(sheetCsv(), CATEGORIES, () => crypto.randomUUID(), { isSupplier: true });
  assert(refused.length === 0 && products.length === SHEET_ROWS.length, `every line of it is imported: ${refused.join(" ")}`);
  assert(products.every((p) => p.unitPrice && p.stockQty === undefined && p.dimensions.heightMm && (p.dimensions.diameterMm || (p.dimensions.widthMm && p.dimensions.depthMm))), "…with its size and price, and no count: a supplier's catalog keeps none");
  assert(products.every((p) => p.visibility === undefined), "…as a draft, until it is published");
}

// ── the copy guard (EVE-209) ──
// Hebrew word edges: \b is ASCII only. A one-letter prefix (ו, ש, כש, ל, ב, מ, ה) is heard where it cannot
// make another word: on the pronouns and the singular verbs, every prefix ("ואני", "כשתלחץ", "שעליך"); on
// the imperatives only ו ("ולחץ"), since ה/ב/מ turn some into nouns ("הפתח", "בפתח", "המחק"); and on the two
// short ones (לי, לך) none, since "בלי" and "הלך" are ordinary words.
const PREFIX = { all: "(?:ו|כש|ש|ל|ב|מ|ה)?", and: "ו?", none: "" } as const;
const word = (w: string, prefix: keyof typeof PREFIX) => new RegExp(`(?<![\u0590-\u05FF])${PREFIX[prefix]}${w}(?![\u0590-\u05FF])`);
const VOICE: readonly [what: string, prefix: keyof typeof PREFIX, words: readonly string[]][] = [
  ["the first person", "all", ["אני", "שלי", "אצלי"]],
  ["the first person", "none", ["לי"]],
  ["a singular you", "all", ["אתה", "שלך", "תוכל", "הנך", "הינך", "עליך", "אותך", "תלחץ", "תבחר", "תצטרך"]],
  ["a singular you", "none", ["לך"]],
  ["a masculine imperative", "and", ["הוסף", "לחץ", "בחר", "צור", "הזן", "שמור", "פתח", "הקלד", "ערוך", "מחק", "שלח", "היכנס"]],
];
const voiceFault = (text: string): string | null => {
  for (const [what, prefix, words] of VOICE) for (const w of words) if (word(w, prefix).test(text)) return `${what} ("${w}")`;
  return null;
};
/** A /welcome option names the business, never the person who runs it. */
const PERSON_LABEL = /^(בעל|בעלת|מעצב|מעצבת)(?![\u0590-\u05FF])/;
// The guard catches what it is for, and leaves the plural and the noun alone.
assert(voiceFault("אני מעצב אירועים") !== null && voiceFault("הקטלוג שלי") !== null && voiceFault("הוסף פריט") !== null && voiceFault("שלך") !== null, "the guard hears one person");
assert(["ואני", "כשתלחץ כאן", "שעליך", "אותך", "תצטרך", "ולחץ", "שלח הצעה", "היכנס"].every((t) => voiceFault(t) !== null), "…with a prefix, and in the forms added after review");
assert(voiceFault("הוספת פריט") === null && voiceFault("הקטלוג שלכם") === null && voiceFault("נסו שוב.") === null && voiceFault("פותחים…") === null, "…and not the plural or a noun");
assert(["בלי", "הלך", "הפתח", "בפתח", "המחק", "שלחו", "נשלח", "היכנסו", "עליכם"].every((t) => voiceFault(t) === null), "…nor a word a prefix makes of a short one");
assert(PERSON_LABEL.test("בעל אולם") && PERSON_LABEL.test("מעצבת אירועים") && !PERSON_LABEL.test("סטודיו לעיצוב אירועים"), "a person-shaped label is told from a business");

/** The source with its comments taken out: what is left in Hebrew is copy. */
const copyOf = (path: string, from?: string, to?: string) => {
  let src = readFileSync(join(...path.split("/")), "utf8");
  if (from) {
    const at = src.indexOf(from);
    assert(at >= 0, `${path} still has ${from}`);
    const end = to ? src.indexOf(to, at) : src.length;
    assert(end > at, `${path}: ${from} ends at ${to}`);
    src = src.slice(at, end);
  }
  return src.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");
};
const COPY: [string, string][] = [
  ...Object.values(STEPS).flat().map((s) => [`step ${s.id}`, [s.name, s.headline, s.line, s.action].join(" ")] as [string, string]),
  ...Object.entries(CHOICE_LABEL).map(([k, v]) => [`CHOICE_LABEL.${k}`, v] as [string, string]),
  ...Object.entries(CHOICE_HINT).map(([k, v]) => [`CHOICE_HINT.${k}`, v] as [string, string]),
  ["welcome-screen.tsx PLACEHOLDER", copyOf("app/welcome/welcome-screen.tsx", "const PLACEHOLDER", "\n};")],
  ["welcome-screen.tsx BusinessChooser", copyOf("app/welcome/welcome-screen.tsx", "function BusinessChooser")],
  ["components/first-steps.tsx", copyOf("components/first-steps.tsx")],
  ["components/sample-row.tsx", copyOf("components/sample-row.tsx")],
  ["components/two-step-nudge.tsx", copyOf("components/two-step-nudge.tsx")],
  ["app/(app)/dashboard/quiet-diary.tsx", copyOf("app/(app)/dashboard/quiet-diary.tsx")],
  ["app/(app)/catalog/first-catalog.tsx", copyOf("app/(app)/catalog/first-catalog.tsx")],
  // The public pages (EVE-32): the same voice before sign-up as after it.
  ["lib/marketing/audiences.ts", copyOf("lib/marketing/audiences.ts")],
  ["lib/marketing/faq.ts", copyOf("lib/marketing/faq.ts")],
  ["lib/marketing/pages.ts", copyOf("lib/marketing/pages.ts")],
  ["app/designers/page.tsx", copyOf("app/designers/page.tsx")],
  ["app/venues/page.tsx", copyOf("app/venues/page.tsx")],
  ["app/equipment-suppliers/page.tsx", copyOf("app/equipment-suppliers/page.tsx")],
  ["components/marketing/audience-page.tsx", copyOf("components/marketing/audience-page.tsx")],
  ["app/page.tsx", copyOf("app/page.tsx")],
  ["components/marketing/parts.tsx", copyOf("components/marketing/parts.tsx")],
  ["signup-screen.tsx TITLE", copyOf("app/signup/signup-screen.tsx", "const TITLE", "\n};")],
  ["orders-screen.tsx, the line under the first steps", copyOf("app/(app)/orders/orders-screen.tsx", "if (cardStands)", "return (\n      <div className={PAGE_GUTTER}>\n        {notice}\n        <EmptyState")],
];
for (const [where, text] of COPY) {
  const fault = voiceFault(text);
  assert(!fault, `${where} speaks in ${fault}`);
}
for (const [k, label] of Object.entries(CHOICE_LABEL)) assert(!PERSON_LABEL.test(label), `/welcome option ${k} names the business, not a person ("${label}")`);

console.log(`check:onboarding ok — ${drawing.tables.length} tables, ${seats} seats, ${drawing.placements.length} items, ${COPY.length} pieces of copy heard`);
