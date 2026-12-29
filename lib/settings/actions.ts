"use server";
// The studio's own settings row: the letterhead, the VAT rate, and the shape of its client meeting.
//
// ONE ROW, ONE OWNER. studio_settings is keyed by organization id — a studio has one letterhead and
// one meeting shape, and a table that could hold two invites the question of which is live. The
// meeting flow is a column on it, so this module owns that too rather than letting lib/meeting write
// the same row from a second place. That is why the flow functions live here and not next to
// lib/meeting/steps.ts: the flow is a studio SETTING, configured on the settings screen, and the
// alternative was two modules upserting one row and having to agree forever about which columns
// each may touch.
//
// Same rules as every other action module: every export starts with currentOrg(), which throws for
// a client account, and nothing trusts what it was handed.
//
// WHO (EVE-162, Ravid 2026-12-25): the settings ROW is the owner's — saveSettings refuses a designer
// and crew alike (the letterhead, the VAT standing and rate, the bank a payment request sends the
// client to). Every member still READS it (the quote, the crew sheets, the build sheet print the
// letterhead), but the bank account only reaches a role that sees the money (ROLE_CAPABILITIES).
//
// The STUDIO-WIDE settings below it (EVE-172, Ravid 2026-12-25) — the documents' look, the meeting's
// stages, the checkpoint schedule, the setup and stage rules, the stage templates — are changed by the
// owner AND designers: every write starts with studioSettingsActor() (lib/team/role-guard.ts) and
// refuses crew by a throw. Every member still reads every one of them; no screen offers crew a write.
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentActor, currentOrg } from "@/lib/db/org";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { studioSettingsActor } from "@/lib/team/role-guard";
import { revalidateProduction, revalidateSettings, revalidateShell } from "@/lib/db/revalidate";
import { studioSettings } from "@/lib/db/schema";
import { ownedFileUrl } from "@/lib/files/owned";
import { fileUrlFor } from "@/lib/files/private-url";
import { removeReplacedFile } from "@/lib/files/release";
import { DEFAULT_FLOW, normalizeFlow, type MeetingStepId } from "@/lib/meeting/steps";
import {
  DEFAULT_OFFSETS,
  normalizeOffsets,
  type CheckpointOffsets,
} from "@/lib/production/runway";
import { cleanSetupRules, isDefaultSetupRules, type SetupRules } from "@/lib/production/setup-rules";
import { DEFAULT_SETTINGS, type BusinessSettings, type LetterheadImage } from "./types";
import { VAT_STATUSES as STATUS_LIST, type VatStatus } from "@/lib/billing/types";
import { normalizeDocStyle, type DocStyleSetting } from "@/lib/documents/style";
import type { Point, StageTemplate } from "@/lib/design-document/types";

/** Postgres `numeric` arrives as a string — arbitrary precision, so the driver will not silently
 *  narrow it. A VAT rate is a small decimal well inside what a double holds exactly. */
const toRate = (v: string | null): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : DEFAULT_SETTINGS.vatRate;
};

function clean(value: unknown, max = 200): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

/** The settings row, for any member — with the bank account emptied for a role that does not see
 *  the money (crew): it is printed only on a payment request, which crew never issues. */
export async function fetchSettings(): Promise<BusinessSettings> {
  const actor = await currentActor();
  const organizationId = actor.organizationId;
  const [row] = await db()
    .select()
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);

  // Sign-up writes this row, so its absence means an organisation created some other way (the seed,
  // a migration). Defaults rather than an error: a studio with no settings yet is a studio that has
  // not filled them in.
  if (!row) return DEFAULT_SETTINGS;

  return {
    businessName: row.businessName,
    ownerName: row.ownerName,
    phone: row.phone,
    address: row.address,
    businessNumber: row.businessNumber,
    email: row.email,
    instagram: row.instagram,
    logoUrl: row.logoUrl ?? undefined,
    vatRate: toRate(row.vatRate),
    pricesIncludeVat: row.pricesIncludeVat,
    // A private file (EVE-55): the row keeps its address, the screen gets a link that expires.
    signatureUrl: fileUrlFor(row.signatureUrl, organizationId) ?? undefined,
    showBsd: row.showBsd,
    quotePlaceSettings: row.quotePlaceSettings,
    currency: row.currency,
    quoteValidityDays: row.quoteValidityDays,
    quoteTerms: row.quoteTerms,
    vatStatus: row.vatStatus,
    bankDetails: ROLE_CAPABILITIES[actor.role].money ? row.bankDetails : "",
    docStyle: normalizeDocStyle(row.docStyle),
  };
}

const VAT_STATUSES = new Set<VatStatus>(STATUS_LIST);

/**
 * Write the settings.
 *
 * ⚠ Callers must debounce. The settings form autosaves on every keystroke — against localStorage
 * that was free, against a database it is one request per character typed into "שם העסק".
 *
 * OWNER-ONLY (EVE-162, Ravid 2026-12-25): it rewrites the whole row — the bank account included,
 * which crew reads as "" — so a designer's or crew's call throws, and no screen offers them a save.
 *
 * NOT THE PICTURES (EVE-173): the logo and the signature are written only by saveLetterheadImage, and
 * whatever `logoUrl`/`signatureUrl` this is handed is ignored. A caller of this holds a COPY of the
 * row, and a copy taken before a picture changed (the settings screen's autosave, waiting its 600ms;
 * the quote's own studio details) would put the old picture back, and then delete the new one's file
 * as "replaced". Nor the documents' look (saveDocStyle).
 */
export async function saveSettings(input: BusinessSettings): Promise<BusinessSettings> {
  const actor = await currentActor();
  if (actor.role !== "owner") throw new Error("only the owner changes the business settings");
  if (!input || typeof input !== "object") throw new Error("settings must be an object");
  const organizationId = actor.organizationId;

  // A percentage, stored as a fraction. Clamped rather than rejected: the field is a number input
  // and 0 is a legitimate answer (a business not registered for VAT), while a rate above 1 is
  // someone who typed 18 where 0.18 was meant and should not be able to multiply every quote by 18.
  const rate = Number(input.vatRate);
  const vatRate = Number.isFinite(rate) ? Math.min(Math.max(rate, 0), 1) : DEFAULT_SETTINGS.vatRate;

  const values = {
    businessName: clean(input.businessName),
    ownerName: clean(input.ownerName),
    phone: clean(input.phone, 40),
    address: clean(input.address, 300),
    businessNumber: clean(input.businessNumber, 40),
    email: clean(input.email, 120),
    // A handle, not a URL: "@iritdesign" and "instagram.com/iritdesign/" both store as the name.
    instagram: clean(input.instagram, 120)
      .trim()
      .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
      .replace(/^@/, "")
      .replace(/\/+$/, ""),
    vatRate: String(vatRate),
    pricesIncludeVat: input.pricesIncludeVat !== false,
    showBsd: input.showBsd === true,
    // On unless the caller said false in so many words: a missing field keeps the line.
    quotePlaceSettings: input.quotePlaceSettings !== false,
    // Clamped, not rejected, for the same reason as the VAT rate: it is a number input on an
    // autosaving form, so it passes through 0 and through half-typed values on the way to 30.
    // A quote in force for a negative number of days is not a state a client should ever see.
    quoteValidityDays: Number.isFinite(Number(input.quoteValidityDays))
      ? Math.min(Math.max(Math.round(Number(input.quoteValidityDays)), 0), 365)
      : DEFAULT_SETTINGS.quoteValidityDays,
    quoteTerms: clean(input.quoteTerms, 4000),
    // Three words, checked against the list — a document's title follows from this column.
    vatStatus: VAT_STATUSES.has(input.vatStatus) ? input.vatStatus : DEFAULT_SETTINGS.vatStatus,
    bankDetails: clean(input.bankDetails, 300),
    // Not taken from the caller: phase 1 is shekels, the field is read-only on the screen, and a
    // currency symbol that can be set to anything is a quote that can be made to say anything.
    currency: DEFAULT_SETTINGS.currency,
    updatedAt: new Date(),
  };

  await db()
    .insert(studioSettings)
    .values({ organizationId, ...values })
    // Insert-or-update rather than update: see fetchSettings on why the row may not exist. Note
    // `meetingFlow` is absent from both halves, so writing the letterhead cannot wipe the meeting;
    // `logoUrl` and `signatureUrl` too, so it cannot put back an old picture (saveLetterheadImage).
    .onConflictDoUpdate({ target: studioSettings.organizationId, set: values });

  revalidateSettings();
  return fetchSettings();
}

/**
 * The letterhead's logo or signature, and nothing else of the row (EVE-173). Its own write because
 * every other writer of the row holds a copy: the logo saved from מיתוג מסמכים used to send that
 * section's whole copy, and a business detail typed in פרטי העסק the same visit went back to its old
 * value; the screen's autosave, later, put the old logo back and deleted the new file.
 *
 * OWNER-ONLY, like the rest of the letterhead (saveSettings, EVE-162): anyone else THROWS.
 *
 * The picture is an uploaded object, so it gets the two guarantees of every image column
 * (lib/files/owned.ts): only a URL naming an object THIS studio uploaded — as this picture, a logo
 * under `logo/` and a signature under `signature/` — is stored, and the object it replaces is
 * deleted. Unlike saveSettings, which drops an unknown URL as one field of many, a URL
 * that is not this studio's file THROWS here: the screen only ever hands over what it just uploaded,
 * and silently clearing the picture instead would delete the one the studio has. `null` (or "")
 * clears it.
 *
 * The old value is read under a row lock in the write's own transaction (an upsert answers with the
 * new row), so two changes at once delete each other's predecessor and never the picture kept.
 * Answers the picture now stored, as fetchSettings hands it to a screen: the logo's URL, or the
 * signature's link that expires.
 */
export async function saveLetterheadImage(which: LetterheadImage, url: string | null): Promise<string | null> {
  const actor = await currentActor();
  if (actor.role !== "owner") throw new Error("only the owner changes the business settings");
  if (which !== "logo" && which !== "signature") throw new Error("which must be logo or signature");
  if (url !== null && typeof url !== "string") throw new Error("url must be a string or null");
  const organizationId = actor.organizationId;
  // Uploaded as THIS picture (ImageField's kind="logo" / kind="signature"): a gallery photo named
  // as the logo would be deleted as "replaced" the day the logo changes.
  const next = url ? ownedFileUrl(url, organizationId, [which]) : null;
  if (url && !next) throw new Error("a letterhead picture must be a file this studio uploaded for it");

  const column = which === "logo" ? studioSettings.logoUrl : studioSettings.signatureUrl;
  const set = which === "logo" ? { logoUrl: next, updatedAt: new Date() } : { signatureUrl: next, updatedAt: new Date() };
  const previous = await db().transaction(async (tx) => {
    const [before] = await tx.select({ url: column }).from(studioSettings).where(eq(studioSettings.organizationId, organizationId)).for("update");
    await tx
      .insert(studioSettings)
      .values({ organizationId, ...set })
      .onConflictDoUpdate({ target: studioSettings.organizationId, set });
    return before?.url ?? null;
  });
  await removeReplacedFile(previous, next, organizationId);
  revalidateSettings();
  return fileUrlFor(next, organizationId);
}

/**
 * How the studio's documents look (Settings → מיתוג מסמכים). Its own write, not a field of
 * saveSettings: the letterhead form autosaves the whole BusinessSettings it holds, and a stale copy
 * of the style riding along would undo a change made on the branding screen a second earlier.
 */
export async function saveDocStyle(input: unknown): Promise<DocStyleSetting> {
  const { organizationId } = await studioSettingsActor();
  const docStyle = normalizeDocStyle(input);
  await db()
    .insert(studioSettings)
    .values({ organizationId, docStyle, updatedAt: new Date() })
    .onConflictDoUpdate({ target: studioSettings.organizationId, set: { docStyle, updatedAt: new Date() } });
  revalidateSettings();
  return docStyle;
}

/**
 * The stages this studio's meeting has, in order.
 *
 * An EMPTY column means "never customised", and is answered with the flow the app ships. That is
 * the same meaning the old localStorage version gave to an absent key, and it is worth keeping: a
 * studio that never touched this screen should follow DEFAULT_FLOW even after DEFAULT_FLOW changes,
 * rather than being frozen at whatever the default happened to be on the day they signed up.
 */
export async function fetchMeetingFlow(): Promise<MeetingStepId[]> {
  const organizationId = await currentOrg();
  const [row] = await db()
    .select({ meetingFlow: studioSettings.meetingFlow })
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);

  const saved = row?.meetingFlow;
  // normalizeFlow on READ as well as write: a flow stored before a stage was renamed or removed
  // would otherwise hand /meeting a stage id it cannot render.
  return saved?.length ? normalizeFlow(saved) : [...DEFAULT_FLOW];
}

/** Normalises before writing, so an impossible meeting can never be persisted in the first place —
 *  the details stage stays first and required, and unknown ids are dropped. */
export async function saveMeetingFlow(flow: readonly MeetingStepId[]): Promise<MeetingStepId[]> {
  const { organizationId } = await studioSettingsActor();
  if (!Array.isArray(flow)) throw new Error("flow must be an array");
  const next = normalizeFlow(flow);

  await db()
    .insert(studioSettings)
    .values({ organizationId, meetingFlow: next, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: studioSettings.organizationId,
      set: { meetingFlow: next, updatedAt: new Date() },
    });

  revalidateShell();
  return next;
}

/** Back to the flow the app ships with. Stores an EMPTY list rather than a copy of DEFAULT_FLOW —
 *  see fetchMeetingFlow: "never customised" has to stay distinguishable from "customised to
 *  something that currently matches the default". */
export async function resetMeetingFlow(): Promise<MeetingStepId[]> {
  const { organizationId } = await studioSettingsActor();
  await db()
    .insert(studioSettings)
    .values({ organizationId, meetingFlow: [], updatedAt: new Date() })
    .onConflictDoUpdate({
      target: studioSettings.organizationId,
      set: { meetingFlow: [], updatedAt: new Date() },
    });
  revalidateShell();
  return [...DEFAULT_FLOW];
}

/**
 * When each production checkpoint is due, in days before the event (lib/production/runway.ts).
 *
 * Same shape as the meeting flow above, and for the same reason: it is a studio SETTING that one
 * screen rewrites whole. A NULL column means "never configured" and is answered with the defaults —
 * so a studio that never opened this screen follows the app's schedule even after that schedule
 * changes, rather than being frozen at whatever it was on the day they signed up.
 */
export async function fetchCheckpointOffsets(): Promise<CheckpointOffsets> {
  const organizationId = await currentOrg();
  const [row] = await db()
    .select({ checkpointOffsets: studioSettings.checkpointOffsets })
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);

  // normalizeOffsets on READ as well as write: a record stored before a checkpoint was added would
  // otherwise hand the runway an offset it has no key for.
  return normalizeOffsets(row?.checkpointOffsets);
}

/** Normalises before writing, so an impossible schedule cannot be persisted: unknown ids dropped,
 *  negatives and fractions refused. A checkpoint due AFTER the event is the one thing this cannot
 *  catch and does not try to — a studio that wants the packing list due on the day itself is
 *  entitled to say so with a 0. */
export async function saveCheckpointOffsets(input: unknown): Promise<CheckpointOffsets> {
  const { organizationId } = await studioSettingsActor();
  const next = normalizeOffsets(input);

  await db()
    .insert(studioSettings)
    .values({ organizationId, checkpointOffsets: next, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: studioSettings.organizationId,
      set: { checkpointOffsets: next, updatedAt: new Date() },
    });

  // Both screens, because this write changes one and is READ BY the other. A schedule saved here
  // that /production keeps computing against for another thirty seconds (next.config.ts staleTimes)
  // is the worst version of this feature: the designer sets a number precisely to make an alert go
  // away, switches tab, and it is still there.
  revalidateSettings();
  revalidateProduction();
  return next;
}

/** Back to the schedule the app ships with. Writes NULL rather than a copy of DEFAULT_OFFSETS, so
 *  "never configured" stays distinguishable from "configured to match the current default" — the
 *  same argument resetMeetingFlow makes for its empty array. */
export async function resetCheckpointOffsets(): Promise<CheckpointOffsets> {
  const { organizationId } = await studioSettingsActor();
  await db()
    .insert(studioSettings)
    .values({ organizationId, checkpointOffsets: null, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: studioSettings.organizationId,
      set: { checkpointOffsets: null, updatedAt: new Date() },
    });
  revalidateSettings();
  revalidateProduction();
  return { ...DEFAULT_OFFSETS };
}

// ── Setup-day rules ──────────────────────────────────────────────────────────────────────────────

/** The setup day's studio rules (lib/production/setup-rules.ts): its usual hours, and how long each
 *  kind of silence waits before "למי לחזור היום" names it. Read by /settings, /production and
 *  /suppliers; null in the row = the defaults. */
export async function fetchSetupRules(): Promise<SetupRules> {
  const organizationId = await currentOrg();
  const [row] = await db()
    .select({ setupRules: studioSettings.setupRules })
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);
  return cleanSetupRules(row?.setupRules);
}

/** Cleaned before it is written, whole. Equal to the app's own = NULL, so "never set" follows the app
 *  if its numbers change (resetCheckpointOffsets' argument). */
export async function saveSetupRules(input: unknown): Promise<SetupRules> {
  const { organizationId } = await studioSettingsActor();
  const next = cleanSetupRules(input);
  const stored = isDefaultSetupRules(next) ? null : next;
  await db()
    .insert(studioSettings)
    .values({ organizationId, setupRules: stored, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: studioSettings.organizationId,
      set: { setupRules: stored, updatedAt: new Date() },
    });
  revalidateSettings();
  revalidateProduction();
  return next;
}

// ── Stage rules ──────────────────────────────────────────────────────────────────────────────────

/** How a studio wants its stages checked (lib/design-document/stage.ts). One rule today: above what
 *  height the open sides of a stage need a railing — null when the studio has not said, which is the
 *  default and means no railing is ever asked for. */
export interface StageRules {
  railingAboveMm: number | null;
  /** THE STAIR MODULE the crew builds flights from — the height of one step and the depth of one
   *  tread, mm (StageBuild.riserMm / treadMm). Null = the comfortable defaults (≤18cm, 28cm). Seeds
   *  every new stage; a stage already drawn keeps the step it was built in. */
  stairRiserMm: number | null;
  stairTreadMm: number | null;
}

/** Its own read, like the checkpoint schedule: three columns off the settings row, asked for by the
 *  studio (which draws the railing and seeds new stages), the stage plan (which prints the railing)
 *  and the settings screen. */
export async function fetchStageRules(): Promise<StageRules> {
  const organizationId = await currentOrg();
  const [row] = await db()
    .select({
      railingAboveMm: studioSettings.stageRailingAboveMm,
      stairRiserMm: studioSettings.stageStairRiserMm,
      stairTreadMm: studioSettings.stageStairTreadMm,
    })
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);
  return { railingAboveMm: row?.railingAboveMm ?? null, stairRiserMm: row?.stairRiserMm ?? null, stairTreadMm: row?.stairTreadMm ?? null };
}

/** Null turns a rule off (the railing) or falls back to the default (the stair step). A number is
 *  clamped to its sane range and whole millimetres — anything else is a typo, not a rule. */
export async function saveStageRules(input: unknown): Promise<StageRules> {
  const { organizationId } = await studioSettingsActor();
  const o = input && typeof input === "object" ? (input as { railingAboveMm?: unknown; stairRiserMm?: unknown; stairTreadMm?: unknown }) : {};
  const mm = (raw: unknown, min: number, max: number) => (typeof raw === "number" && Number.isFinite(raw) ? Math.round(Math.min(max, Math.max(min, raw))) : null);
  const railingAboveMm = mm(o.railingAboveMm, 100, 3000);
  // A step from 8 to 30cm, a tread from 15 to 60 — outside that nobody climbs it.
  const stairRiserMm = mm(o.stairRiserMm, 80, 300);
  const stairTreadMm = mm(o.stairTreadMm, 150, 600);
  await db()
    .insert(studioSettings)
    .values({ organizationId, stageRailingAboveMm: railingAboveMm, stageStairRiserMm: stairRiserMm, stageStairTreadMm: stairTreadMm, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: studioSettings.organizationId,
      set: { stageRailingAboveMm: railingAboveMm, stageStairRiserMm: stairRiserMm, stageStairTreadMm: stairTreadMm, updatedAt: new Date() },
    });
  revalidateSettings();
  return { railingAboveMm, stairRiserMm, stairTreadMm };
}

// ── Stage templates ──────────────────────────────────────────────────────────────────────────────

const MAX_TEMPLATES = 40;
const MAX_TEMPLATE_BYTES = 60_000;

/** A template as it arrived over the wire, checked enough to keep garbage out of the row: an id and a
 *  name, a stage with an outline of real points, and a size cap. Every POST reaches here. */
function cleanTemplate(input: unknown): StageTemplate | null {
  if (!input || typeof input !== "object") return null;
  const t = input as Partial<StageTemplate>;
  const point = (q: unknown) => !!q && typeof q === "object" && Number.isFinite((q as Point).x) && Number.isFinite((q as Point).y);
  if (typeof t.id !== "string" || t.id.length > 64) return null;
  if (typeof t.name !== "string" || !t.name.trim()) return null;
  const st = t.stage;
  if (!st || !Array.isArray(st.outline) || st.outline.length < 3 || st.outline.length > 200 || !st.outline.every(point)) return null;
  if (!Array.isArray(st.decks) || typeof st.front !== "number") return null;
  const clean: StageTemplate = {
    id: t.id,
    name: t.name.trim().slice(0, 60),
    stage: st,
    ...(Array.isArray(t.dressing) ? { dressing: t.dressing.slice(0, 200) } : {}),
  };
  return JSON.stringify(clean).length <= MAX_TEMPLATE_BYTES ? clean : null;
}

export async function fetchStageTemplates(): Promise<StageTemplate[]> {
  const organizationId = await currentOrg();
  const [row] = await db()
    .select({ templates: studioSettings.stageTemplates })
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);
  return row?.templates ?? [];
}

async function writeTemplates(organizationId: string, templates: StageTemplate[]): Promise<StageTemplate[]> {
  await db()
    .insert(studioSettings)
    .values({ organizationId, stageTemplates: templates, updatedAt: new Date() })
    .onConflictDoUpdate({ target: studioSettings.organizationId, set: { stageTemplates: templates, updatedAt: new Date() } });
  return templates;
}

/** Save (or replace, by id) one template. A bad shape is a user-correctable failure, not a throw. */
export async function saveStageTemplate(input: unknown): Promise<StageTemplate[] | { error: string }> {
  const { organizationId } = await studioSettingsActor();
  const t = cleanTemplate(input);
  if (!t) return { error: "לא ניתן לשמור את הבמה כתבנית" };
  const current = await fetchStageTemplates();
  const next = [...current.filter((x) => x.id !== t.id), t];
  if (next.length > MAX_TEMPLATES) return { error: `אפשר לשמור עד ${MAX_TEMPLATES} תבניות במה` };
  return writeTemplates(organizationId, next);
}

export async function deleteStageTemplate(id: unknown): Promise<StageTemplate[]> {
  const { organizationId } = await studioSettingsActor();
  if (typeof id !== "string") throw new Error("id must be a string");
  const current = await fetchStageTemplates();
  return writeTemplates(organizationId, current.filter((x) => x.id !== id));
}

// ── Table designs ────────────────────────────────────────────────────────────────────────────────
// Gone from here: a saved table design is a TABLE SET in the catalog now (lib/catalog/composition.ts),
// and the designs this column held are adopted into it on the studio's next catalog read
// (lib/catalog/actions.ts adoptTableDesigns), which empties the column.
