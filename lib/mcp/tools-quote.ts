// The quote's DRAFT, filled by an AI app (EVE-117 round 2, stage 4 — events:write, studios only, and
// only for a role that sees money). The same choices the outputs screen stores: how prices show, the
// agreed price, the concept and closing words, notes and titles per section, hidden sections, gifts,
// extra lines. Never issued, sent or confirmed (DECIDE 6): the person does that in Eve.
//
// The draft is read and written by its REVISION (EVE-154): an outputs screen open on the same event
// that autosaves in between turns this write into a refusal (DRAFT_MOVED — read again, try again),
// and this write turns the screen's next autosave into a reload with a notice. Neither is lost.
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DEFAULT_LAYOUT, MAX_EXTRAS, type QuoteLayout } from "@/lib/quotes/layout";
import { readQuoteDraft, writeQuoteDraft } from "@/lib/quotes/draft-write";
import { readEvent } from "@/lib/events/event-write";
import { appNameOf } from "@/lib/ai-connections/audit";
import { peopleOf as auditPeople, recordAudit } from "@/lib/audit/write";
import { auditText } from "@/lib/audit/render";
import { NO_EVENT } from "./tools-events";
import { caller, FAILED, json, NO_MONEY, refused } from "./tool-kit";

type Register = (server: McpServer) => void;

/** The draft changed between this tool's read and its write — on the outputs screen, most likely. */
export const DRAFT_MOVED = "טיוטת הצעת המחיר השתנתה עכשיו במקום אחר (כנראה ב־Eve). קראו אותה שוב ב־get_quote ונסו שוב.";

export const QUOTE_DRAFT_FIELDS = {
  priceMode: z.enum(["total", "sections", "itemized"]).optional().describe("total = one sum; sections = a sum per area; itemized = every line priced."),
  agreedPrice: z.number().min(0).max(100_000_000).nullable().optional().describe("The agreed price in ₪ (null = the catalog sum)."),
  showDiscount: z.boolean().optional().describe("Show the difference between the catalog sum and the agreed price as a discount."),
  concept: z.string().max(1200).optional().describe("The concept paragraph."),
  paletteNote: z.string().max(400).optional(),
  closing: z.string().max(200).optional().describe("The closing line above the studio's signature."),
  sketch: z.boolean().optional().describe("Include the drawing."),
  tableSets: z.boolean().optional().describe("Show and charge the plates, cutlery and glasses of the table sets. Napkins have their own line, with their colour, either way."),
  sectionNotes: z.record(z.string().max(200), z.string().max(1000)).optional().describe("A note per section key (from get_quote); \"\" removes one."),
  sectionTitles: z.record(z.string().max(200), z.string().max(120)).optional().describe("A title per section key; \"\" goes back to the default."),
  hiddenSections: z.array(z.string().max(200)).max(200).optional().describe("Section keys left out of the quote (replaces the list)."),
  gifts: z.array(z.string().max(200)).max(500).optional().describe("Line keys given as a gift - shown, not charged (replaces the list)."),
  extras: z.array(z.object({ label: z.string().min(1).max(120), price: z.number().min(0).max(100_000_000) })).max(MAX_EXTRAS).optional().describe("Lines the drawing cannot know (הובלה, פיזור ואיסוף) with their price in ₪ - replaces the list."),
} as const;

type DraftChanges = { [K in keyof typeof QUOTE_DRAFT_FIELDS]?: z.infer<(typeof QUOTE_DRAFT_FIELDS)[K]> };

/** The draft with the changes laid over it, and the names of what changed. Pure. */
export function changedDraft(current: QuoteLayout, c: DraftChanges, newId: () => string): { layout: QuoteLayout; changed: string[] } {
  const next: QuoteLayout = { ...current, titles: { ...current.titles }, notes: { ...current.notes } };
  const changed: string[] = [];
  const mark = (k: string, differs: boolean) => {
    if (differs) changed.push(k);
  };
  if (c.priceMode !== undefined) {
    mark("priceMode", c.priceMode !== current.priceMode);
    next.priceMode = c.priceMode;
  }
  if (c.agreedPrice !== undefined) {
    mark("agreedPrice", c.agreedPrice !== current.finalPrice);
    next.finalPrice = c.agreedPrice;
  }
  if (c.showDiscount !== undefined) {
    mark("showDiscount", c.showDiscount !== current.showDiscount);
    next.showDiscount = c.showDiscount;
  }
  for (const k of ["concept", "paletteNote", "closing"] as const) {
    const v = c[k];
    if (v === undefined) continue;
    mark(k, v !== current[k]);
    next[k] = v;
  }
  if (c.sketch !== undefined) {
    mark("sketch", c.sketch !== current.sketch);
    next.sketch = c.sketch;
  }
  if (c.tableSets !== undefined) {
    mark("tableSets", c.tableSets !== current.sets);
    next.sets = c.tableSets;
  }
  for (const [key, text] of Object.entries(c.sectionNotes ?? {})) {
    if ((current.notes[key] ?? "") !== text) changed.push("notes");
    if (text.trim()) next.notes[key] = text;
    else delete next.notes[key];
  }
  for (const [key, text] of Object.entries(c.sectionTitles ?? {})) {
    if ((current.titles[key] ?? "") !== text) changed.push("titles");
    if (text.trim()) next.titles[key] = text;
    else delete next.titles[key];
  }
  if (c.hiddenSections) {
    mark("hidden", JSON.stringify(c.hiddenSections) !== JSON.stringify(current.hidden));
    next.hidden = [...c.hiddenSections];
  }
  if (c.gifts) {
    mark("gifts", JSON.stringify(c.gifts) !== JSON.stringify(current.gifts));
    next.gifts = [...c.gifts];
  }
  if (c.extras) {
    // A line of the same label keeps its id, so a gift or a hide set on it stays. Each existing id is
    // taken ONCE: a second line of the same label (two "הובלה") takes the next unused one of that
    // label, or a new id — never a shared one, which a gift or a hide would then apply to both
    // (PR #94 review).
    const used = new Set<string>();
    const extras = c.extras.map((e) => {
      const keep = current.extras.find((x) => x.label === e.label && !used.has(x.id));
      const id = keep?.id ?? newId();
      used.add(id);
      return { id, label: e.label, price: e.price, ...(keep?.productId ? { productId: keep.productId } : {}) };
    });
    mark("extras", JSON.stringify(extras) !== JSON.stringify(current.extras));
    next.extras = extras;
  }
  return { layout: next, changed: [...new Set(changed)] };
}

export const QUOTE_TOOLS = {
  update_quote_draft: (server) =>
    server.registerTool(
      "update_quote_draft",
      {
        title: "Fill in an event's quote draft",
        description:
          "Changes the quote DRAFT's choices - only what is named: price mode, agreed price, discount line, concept, palette note, closing, notes and titles per section, hidden sections, gifts and extra lines. Section and line keys come from get_quote. The quote's lines themselves come from the drawing. It is never issued or sent: the person reviews and sends it in Eve. Roles without money access are refused.",
        inputSchema: { eventId: z.string().uuid().describe("The event's id from list_events."), ...QUOTE_DRAFT_FIELDS },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      },
      async ({ eventId, ...changes }) => {
        const c = await caller();
        if (!c.seesMoney) return refused({ error: NO_MONEY });
        const event = await readEvent(c.organizationId, eventId);
        if (!event) return refused({ error: NO_EVENT });
        const stored = await readQuoteDraft(c.organizationId, eventId);
        const current = stored?.layout ?? DEFAULT_LAYOUT;
        const next = changedDraft(current, changes, () => crypto.randomUUID());
        if (!next.changed.length) return refused({ error: "לא נשלח שום שינוי." });
        try {
          const saved = await writeQuoteDraft(c.organizationId, eventId, next.layout, stored?.revision ?? "", async (tx) => {
            const app = await appNameOf(tx, c.clientId);
            await recordAudit(tx, {
              organizationId: c.organizationId,
              actorUserId: c.userId,
              action: "ai.quote_draft_saved",
              target: { kind: "event", id: eventId },
              summary: `דרך ${app}: טיוטת הצעת המחיר של ״${auditText(event.clientName)}״`,
              people: await auditPeople(tx, [c.userId]),
              details: { clientId: c.clientId, app, eventId, changed: next.changed, ...(next.changed.includes("agreedPrice") ? { money: { before: current.finalPrice, after: next.layout.finalPrice } } : {}) },
            });
          });
          if (saved.conflict) return refused({ error: DRAFT_MOVED });
          const { layout } = saved;
          return json({ eventId, changed: next.changed, agreedPrice: layout.finalPrice, priceMode: layout.priceMode, extras: layout.extras.map((e) => ({ label: e.label, price: e.price })) });
        } catch (err) {
          console.error("[mcp] update_quote_draft could not save:", err instanceof Error ? err.name : "error");
          return refused({ error: FAILED });
        }
      },
    ),
} satisfies Record<string, Register>;
