// What a client may do beyond moving tables, against a real LOCAL Postgres (EVE-212):
//
//   npm run db:verify:client-access
//
// Comments pinned to the sketch, from both sides; the items a studio opens; the prices it shows. Builds THROWAWAY organisations and deletes them in a
// `finally`.
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { and, eq, inArray } from "drizzle-orm";
import { actAsUserForScript } from "@/lib/auth/session";
import { addComment, deleteComment, editComment, fetchComments, replyToComment, resolveComment } from "@/lib/comments/actions";
import type { CommentResult, CommentThread } from "@/lib/comments/types";
import { fetchClientAccess, fetchStartPreview, saveClientAccess } from "@/lib/client-portal/access-actions";
import { readAccess, seedAccess } from "@/lib/client-portal/access-store";
import { NO_ACCESS } from "@/lib/client-portal/access";
import { approveQuote, fetchClientQuote, fetchClientScene, fetchClientSketch, saveProposal, startProposal, submitProposal } from "@/lib/client-portal/actions";
import { fetchEventBilling } from "@/lib/billing/actions";
import { fetchEventMessages, setClientMessage } from "@/lib/client-messages/actions";
import { patchEvent, reopenEvent, confirmEvent } from "@/lib/events/actions";
import { fetchQuoteDraft, issueQuote } from "@/lib/quotes/actions";
import { DEFAULT_LAYOUT } from "@/lib/quotes/layout";
import { db } from "@/lib/db";
import { auditLog, eventClients, events, issuedQuotes, notifications, organizations, products, quoteApprovals, studioSettings, sketchComments, sketchTemplates, users, venues } from "@/lib/db/schema";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { diffDocuments } from "@/lib/design-document/delta";
import { fetchPendingProposals, fetchSubmittedProposal, resolveProposal } from "@/lib/proposals/actions";
import { addGuest } from "@/lib/seating/actions";
import { saveDocument } from "@/lib/studio/actions";

const host = new URL(process.env.DATABASE_URL ?? "postgres://none").hostname;
if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
  console.error(`db:verify:client-access builds and deletes businesses, so it runs on a LOCAL database only (this one is ${host}). See .claude/skills/local-postgres.`);
  process.exit(1);
}

let failures = 0;
function check(label: string, ok: boolean, detail: unknown = "") {
  if (ok) console.log(`  ok   ${label}`);
  else {
    failures++;
    console.error(`  FAIL ${label}${detail === "" ? "" : ` - ${JSON.stringify(detail)}`}`);
  }
}
const throws = (run: () => Promise<unknown>): Promise<boolean> => run().then(() => false, () => true);
const errorOf = (r: unknown): string => (r && typeof r === "object" && "error" in r ? String((r as { error: unknown }).error) : "");
function threads(r: CommentResult): CommentThread[] {
  if ("error" in r) throw new Error(r.error);
  return r;
}

async function main() {
  const database = db();
  const stamp = Date.now();
  const id = () => crypto.randomUUID();
  const [studio, other] = [id(), id()];
  const [owner, designer, crew, stranger, editor, viewer, outsider] = [id(), id(), id(), id(), id(), id(), id()];
  const [eventId, second] = [id(), id()];
  const mail = (who: string) => `verify-access-${who}-${stamp}@example.test`;
  await database.insert(organizations).values([{ id: studio, name: "אירית עיצובים", kind: "studio" }, { id: other, name: "סטודיו אחר", kind: "studio" }]);
  const person = (uid: string, org: string, who: string, role: "owner" | "designer" | "crew") => ({ id: uid, organizationId: org, kind: "studio" as const, email: mail(who), name: who, role, state: "active" as const });
  await database.insert(users).values([person(owner, studio, "owner", "owner"), person(designer, studio, "designer", "designer"), person(crew, studio, "crew", "crew"), person(stranger, other, "stranger", "owner")]);
  await database.insert(users).values([[editor, "נועה"], [viewer, "אמא"], [outsider, "זרה"]].map(([uid, name], i) => ({ id: uid, kind: "client" as const, email: mail(`client-${i}`), name, state: "active" as const })) as never);

  try {
    const base = { eventDate: "2027-06-01", guests: 120, organizationId: studio };
    await database.insert(events).values([{ id: eventId, clientName: "נועה ואיתי", ...base }, { id: second, clientName: "אירוע שני", ...base }] as never);
    await database.insert(eventClients).values([{ eventId, userId: editor, role: "editor" }, { eventId, userId: viewer, role: "viewer" }, { eventId: second, userId: outsider, role: "editor" }] as never);
    actAsUserForScript(owner);
    const table = (tid: string, number: number) => ({ id: tid, type: "שולחן", number, position: { x: number * 3000, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10 });
    const drawing = { calibration: { mmPerUnit: 1 }, tables: [table("t1", 1), table("t2", 2)], placements: [] } as unknown as DesignDocumentContent;
    await saveDocument(eventId, drawing);

    // ── comments ──
    const bell = async (userId: string) => database.select({ id: notifications.id, kind: notifications.kind, payload: notifications.payload }).from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.eventId, eventId)));
    actAsUserForScript(viewer);
    let list = threads(await addComment(eventId, { at: { x: 3100, y: 0 }, tableId: "t1", offset: { x: 100, y: 0 } }, " אפשר להתרחק מהרמקול? "));
    const first = list[0];
    check("a viewer pins a comment to a table", list.length === 1 && first.number === 1 && first.anchor.tableId === "t1" && first.messages[0].body === "אפשר להתרחק מהרמקול?" && first.messages[0].mine);
    check("the studio's makers hear of it, and the other client; not its crew nor its author", (await bell(owner)).length === 1 && (await bell(designer)).length === 1 && (await bell(editor))[0]?.kind === "comment.added_client" && (await bell(crew)).length === 0 && (await bell(viewer)).length === 0);
    list = threads(await addComment(eventId, { at: { x: 1, y: 2 }, tableId: "ghost", offset: { x: 0, y: 0 } } as never, "רצפה"));
    check("a table the drawing does not have is left off the pin", list[1].number === 2 && list[1].anchor.tableId === undefined && list[1].anchor.at.y === 2);
    check("no words, or no place, is refused in words", !!errorOf(await addComment(eventId, { at: { x: 1, y: 1 } }, "  ")) && !!errorOf(await addComment(eventId, {} as never, "שלום")));

    actAsUserForScript(designer);
    list = threads(await replyToComment(eventId, first.id, "כן, נזיז"));
    check("the studio answers in the thread, by its person's name to itself", list[0].messages.length === 2 && list[0].messages[1].author === "designer" && list[0].messages[1].mine);
    check("…and both clients hear, not the studio", (await bell(viewer))[0]?.payload.actorName === "אירית עיצובים" && (await bell(owner)).length === 2 && (await bell(editor)).length === 3);
    actAsUserForScript(editor);
    const seen = await fetchComments(eventId);
    check("a client sees the studio's name on the answer and never the person's", seen[0].messages[1].author === "אירית עיצובים" && !JSON.stringify(seen).includes("designer"));
    check("nobody edits or deletes another's words", !!errorOf(await editComment(eventId, first.id, "שונה")) && !!errorOf(await deleteComment(eventId, first.id)));

    list = threads(await resolveComment(eventId, first.id, true));
    check("either side closes a thread, and the other is told", !!list[0].resolvedAt && (await bell(owner)).some((n) => n.kind === "comment.resolved" && n.payload.number === 1));
    list = threads(await replyToComment(eventId, first.id, "עוד משהו"));
    check("a reply to a closed thread opens it", list[0].resolvedAt === null && list[0].messages.length === 3);

    actAsUserForScript(viewer);
    list = threads(await editComment(eventId, first.id, "אפשר להתרחק מהבמה?"));
    check("an author corrects their own words", list[0].messages[0].body === "אפשר להתרחק מהבמה?" && !!list[0].messages[0].editedAt);
    list = threads(await deleteComment(eventId, first.id));
    const [gone] = await database.select({ body: sketchComments.body }).from(sketchComments).where(eq(sketchComments.id, first.id));
    check("a deleted pin with answers stays, its words out of the database", list[0].number === 1 && list[0].messages[0].deleted && gone.body === "");
    list = threads(await deleteComment(eventId, list[1].id));
    list = threads(await addComment(eventId, { at: { x: 5, y: 5 } }, "חדשה"));
    check("a pin deleted whole keeps its number to itself", list.map((t) => t.number).join() === "1,3");

    actAsUserForScript(outsider);
    check("a client of another event is refused", (await throws(() => fetchComments(eventId))) && (await throws(() => addComment(eventId, { at: { x: 1, y: 1 } }, "x"))));
    check("…and a comment is reached only through its own event", !!errorOf(await replyToComment(second, first.id, "x")) && !!errorOf(await resolveComment(second, first.id, true)));
    actAsUserForScript(crew);
    check("the crew reads none", await throws(() => fetchComments(eventId)));
    actAsUserForScript(stranger);
    check("another studio reads none", await throws(() => fetchComments(eventId)));
    // ── what the client may change, and what they see of money ──
    const COST = "98765";
    const row = (rid: string, name: string, category: string, price: string) => ({ id: rid, organizationId: studio, name, category, layer: "table" as const, widthMm: 300, depthMm: 300, heightMm: 300, unitPrice: price, [["cost", "Price"].join("")]: COST });
    const [vase, bowl, cloth, round] = [id(), id(), id(), id()];
    await database.insert(products).values([row(vase, "אגרטל", "centerpieces", "81"), row(bowl, "קערה", "centerpieces", "123"), row(cloth, "מפה", "tablecloths", "67"), row(round, "עגול", "tables", "0")] as never);
    const item = (pid: string, variantId: string, tableId: string) => ({ id: pid, variantId, layer: "table", tableId, quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1 });
    const [i1, i2, i3] = [id(), id(), id()];
    const dressed = { ...drawing, tables: [table("t1", 1), table("t2", 2)].map((t) => ({ ...t, variantId: round })), placements: [item(i1, vase, "t1"), item(i2, cloth, "t1")] } as unknown as DesignDocumentContent;
    actAsUserForScript(owner);
    await saveDocument(eventId, dressed);

    const swapped = { ...dressed, placements: [{ ...item(i1, bowl, "t1"), scale: 9 }, item(i3, bowl, "t2")] } as unknown as DesignDocumentContent;
    const draft = async (sent: DesignDocumentContent) => {
      actAsUserForScript(editor);
      const open = await startProposal(eventId);
      if ("error" in open) throw new Error(open.error);
      const saved = await saveProposal(eventId, sent, open.revision);
      if ("error" in saved) throw new Error(saved.error);
      return fetchClientSketch(eventId);
    };
    const at = (s: Awaited<ReturnType<typeof fetchClientSketch>>, pid: string) => s.proposal?.content.placements.find((p) => p.id === pid);
    let view = await draft(swapped);
    check("nothing open: a swap, an added item and a removed one are all put back", at(view, i1)?.variantId === vase && !at(view, i3) && !!at(view, i2) && view.open.length === 0);
    check("no price of any kind reaches a client while prices are off", !/"(price|unitPrice)":/.test(JSON.stringify({ ...view, proposal: null })) && !JSON.stringify(view).includes(COST) && view.estimate === null && (await fetchClientQuote(eventId)) === null);

    actAsUserForScript(designer);
    const saved = await saveClientAccess(eventId, { ...NO_ACCESS, openCategories: ["centerpieces", "stages", "nonsense"], openItems: [id()] });
    check("the designer opens a category; what can never be opened, and what is not the studio's, is left out", "access" in saved && saved.access.openCategories.join() === "centerpieces" && saved.access.openItems.length === 0);
    check("…and each client hears it once", (await bell(viewer)).filter((n) => n.kind === "client.access_changed").length === 1);
    view = await draft(swapped);
    check("open: the swap and the added item stay, a size they sent does not", at(view, i1)?.variantId === bowl && at(view, i1)?.scale === 1 && at(view, i3)?.variantId === bowl);
    check("…and the closed cloth is still where the studio laid it", at(view, i2)?.variantId === cloth);

    actAsUserForScript(owner);
    await saveClientAccess(eventId, { ...NO_ACCESS, openCategories: ["centerpieces"], prices: "items" }, true);
    view = await draft(swapped);
    check("item prices: the open rows', not the closed cloth's, and nothing of what the studio pays", view.itemPrices[bowl]?.price === 123 && !view.itemPrices[cloth] && !JSON.stringify(view).includes(COST));
    check("the estimate is the difference at list price", view.estimate?.change === 123 - 81 + 123, view.estimate);
    actAsUserForScript(owner);
    await issueQuote(eventId, { layout: { ...DEFAULT_LAYOUT, priceMode: "total", finalPrice: 140 }, total: 140, discount: 8 }, "");
    actAsUserForScript(viewer);
    const quote = await fetchClientQuote(eventId);
    check("the issued quote, by its one total, to a viewer too", quote?.figures.total === 140 && quote.sections.length > 0 && !quote.moved, quote?.figures);
    check("…with no line's price, no list price, no bank account and no cost", !!quote && !/"unitPrice":/.test(JSON.stringify(quote)) && quote.figures.catalogSum === 0 && quote.settings.bankDetails === "" && !JSON.stringify(quote).includes(COST));

    // ── the client approves it (EVE-74) ──
    const issue = async (total: number) => {
      actAsUserForScript(owner);
      const done = await issueQuote(eventId, { layout: { ...DEFAULT_LAYOUT, priceMode: "total", finalPrice: total }, total, discount: 0 }, (await fetchQuoteDraft(eventId))?.revision ?? "");
      if (done.conflict) throw new Error("the quote was not issued");
      return done.issued.issuedAt;
    };
    const stored = async () => (await database.select({ confirmedAt: events.confirmedAt, quoteSentAt: events.quoteSentAt }).from(events).where(eq(events.id, eventId)))[0];
    const rows = () => database.select().from(quoteApprovals).where(eq(quoteApprovals.eventId, eventId)).orderBy(quoteApprovals.createdAt);
    const rung = async (uid: string) => (await bell(uid)).filter((n) => n.kind === "quote.approved").length;
    const first140 = quote!.issuedAt;
    // Mailed from Eve a moment ago, with the follow-up on: it is planned.
    await database.insert(studioSettings).values({ organizationId: studio, businessName: "אירית עיצובים" }).onConflictDoNothing();
    actAsUserForScript(owner);
    await setClientMessage("quote", { on: true });
    const [sentRow] = await database.select({ layout: issuedQuotes.layout }).from(issuedQuotes).where(eq(issuedQuotes.eventId, eventId));
    await database.update(issuedQuotes).set({ layout: { ...sentRow.layout, emailed: [{ to: mail("client-0"), at: Date.now() }] } as never }).where(eq(issuedQuotes.eventId, eventId));
    check("before the yes, a follow-up is on its way", (await fetchEventMessages(eventId))?.next.some((m) => m.kind === "quote") === true);

    actAsUserForScript(viewer);
    check("a client who only looks may not approve", quote?.answer.state === "viewer" && !!errorOf(await approveQuote(eventId, first140)) && !(await stored()).confirmedAt);
    for (const [who, uid] of [["a client of another event", outsider], ["the studio itself", owner]] as const) {
      actAsUserForScript(uid);
      check(`${who} may not either`, await throws(() => approveQuote(eventId, first140)));
    }
    const newer = await issue(150);
    actAsUserForScript(editor);
    const late = await approveQuote(eventId, first140);
    check("a quote sent since the page was read is not approved in its place", "error" in late && late.stale === true && (await rows()).length === 0 && !(await stored()).confirmedAt, late);
    check("the new one waits for an answer", (await fetchClientQuote(eventId))?.answer.state === "open");
    const both = await Promise.all([approveQuote(eventId, newer), approveQuote(eventId, newer)]);
    const [one] = await rows();
    check("two presses at once are one approval", both.every((r) => "answer" in r && r.answer.state === "approved") && (await rows()).length === 1, both);
    check("…that says who, when, which drawing and for how much", one.approvedBy === editor && one.issuedAt.getTime() === newer && Number(one.total) === 150 && one.documentVersion > 0 && one.layout?.finalPrice === 150 && !JSON.stringify(one.layout).includes("emailed"));
    check("the event is confirmed by it, and the quote counts as sent", (await stored()).confirmedAt?.getTime() === one.createdAt.getTime() && !!(await stored()).quoteSentAt);
    check("the owner and the designer hear once; the crew and the other client do not", (await rung(owner)) === 1 && (await rung(designer)) === 1 && (await rung(crew)) === 0 && (await rung(viewer)) === 0);
    check("one line in the audit log", (await database.select().from(auditLog).where(and(eq(auditLog.organizationId, studio), eq(auditLog.action, "quote.approved")))).length === 1);
    actAsUserForScript(viewer);
    const told = (await fetchClientQuote(eventId))?.answer;
    check("the other client sees it was approved, and by whom", told?.state === "approved" && told.by === "נועה", told);
    actAsUserForScript(owner);
    let money = await fetchEventBilling(eventId);
    check("the studio sees who approved, and that it is this quote", money.approval?.by === "נועה" && money.approval.total === 150 && money.approval.current, money.approval);
    check("…and no follow-up will go", !(await fetchEventMessages(eventId))?.next.some((m) => m.kind === "quote"));
    await patchEvent(eventId, { phone: "050-0000000" });
    check("another field saved after it leaves the approval", (await stored()).confirmedAt?.getTime() === one.createdAt.getTime());

    const third150 = await issue(170);
    money = await fetchEventBilling(eventId);
    check("a new quote: the studio reads that the approval was of the former one", money.approval?.current === false && money.approval.total === 150);
    actAsUserForScript(editor);
    const asked = (await fetchClientQuote(eventId))?.answer;
    check("…and the client is asked again", asked?.state === "open" && asked.earlier === one.createdAt.getTime(), asked);
    await approveQuote(eventId, third150);
    check("…approving it moves neither the first yes nor its row", (await rows()).length === 2 && (await stored()).confirmedAt?.getTime() === one.createdAt.getTime());

    actAsUserForScript(owner);
    await reopenEvent(eventId);
    check("reopened by the studio: no approval stands", (await fetchEventBilling(eventId)).approval === null);
    actAsUserForScript(editor);
    check("…and the client may approve again", (await fetchClientQuote(eventId))?.answer.state === "open");
    actAsUserForScript(owner);
    await confirmEvent(eventId);
    actAsUserForScript(editor);
    check("the studio's own “הלקוח אישר” works as it did, and leaves nothing to approve", (await fetchClientQuote(eventId))?.answer.state === "studio" && !!errorOf(await approveQuote(eventId, third150)) && (await rows()).length === 2);
    await database.update(events).set({ confirmedAt: null }).where(eq(events.id, eventId));
    await database.update(issuedQuotes).set({ issuedAt: new Date(Date.now() - 60 * 86400000) }).where(eq(issuedQuotes.eventId, eventId));
    const old = (await fetchClientQuote(eventId))!;
    check("a quote past its validity is not approved", old.answer.state === "expired" && !!errorOf(await approveQuote(eventId, old.issuedAt)) && !(await stored()).confirmedAt);
    actAsUserForScript(owner);
    await saveClientAccess(eventId, { ...NO_ACCESS });
    actAsUserForScript(editor);
    check("prices closed: no quote to approve", !!errorOf(await approveQuote(eventId, old.issuedAt)) && (await rows()).length === 2);
    actAsUserForScript(editor);
    view = await fetchClientSketch(eventId);
    check("closed again: the draft lets go of what is no longer theirs, and says so", at(view, i1)?.variantId === vase && !at(view, i3) && (view.proposal?.dropped ?? []).some((c) => c.reason === "closed"));

    // ── what a proposal may start from ──
    const [venue, elsewhere, summer, winter] = [id(), id(), id(), id()];
    await database.insert(venues).values([venue, elsewhere].map((v) => ({ id: v, organizationId: studio, name: "גן", plan: {} })) as never);
    await database.update(events).set({ venueId: venue }).where(eq(events.id, eventId));
    const theirs = { ...dressed, tables: dressed.tables.map((t) => ({ ...t, seated: 7 })), placements: [item(id(), vase, "t1")] };
    await database.insert(sketchTemplates).values([{ id: summer, name: "קיץ", venueId: venue, organizationId: studio, content: theirs }, { id: winter, name: "חורף", venueId: elsewhere, organizationId: studio, content: theirs }] as never);
    actAsUserForScript(owner);
    const offered = await saveClientAccess(eventId, { ...NO_ACCESS, start: { emptyHall: true, templates: { styles: ["grid", "saved"], tableIds: [round, vase], gapMm: 1500, reserve: 0, savedSketchIds: [summer, winter] } } });
    check("a sketch of another venue, and a row that is no table, are not offered", "access" in offered && offered.access.start?.templates?.savedSketchIds.join() === summer && offered.access.start.templates.tableIds.join() === round);
    const preview = await fetchStartPreview(eventId);
    check("the studio's preview has this venue's sketches", preview.saved.map((s) => s.id).join() === summer && preview.guests === 120);
    actAsUserForScript(editor);
    view = await fetchClientSketch(eventId);
    check("a client who may propose gets the offer, the guests and the sketch's tables alone", view.start?.guests === 120 && view.start.saved.length === 1 && view.start.saved[0].tables.length === 2 && !/seated|placements/.test(JSON.stringify(view.start.saved)));
    actAsUserForScript(viewer);
    check("a client who only looks gets none of it", (await fetchClientSketch(eventId)).start === null);
    actAsUserForScript(owner);
    for (const [name, count] of [["כהן", 4], ["לוי", 3]] as const) await addGuest(eventId, { id: id(), name, count, groupId: null });
    actAsUserForScript(editor);
    check("with a guest list, the guests are the list's", (await fetchClientSketch(eventId)).start?.guests === 7);

    const anew = { ...dressed, tables: [1, 2, 3].map((n) => ({ ...table(id(), n), variantId: round, position: { x: n * 4000, y: 6000 } })), placements: [] } as unknown as DesignDocumentContent;
    view = await draft(anew);
    check("a whole new layout is kept with its own numbers", view.proposal?.content.tables.map((t) => t.number).join() === "1,2,3");
    const sent = await submitProposal(eventId, "", view.proposal!.revision);
    if ("error" in sent) throw new Error(sent.error);
    const [mine3d, studio3d] = [await fetchClientScene(eventId, true), await fetchClientScene(eventId)];
    check("in 3D: their own proposal when asked for, else the designer's drawing", mine3d.shows === "mine" && mine3d.document.tables.map((t) => t.number).join() === "1,2,3" && studio3d.shows === "studio" && JSON.stringify(studio3d.document) === JSON.stringify(view.designer.content));
    check("…with no price in either, though item prices are on", !/"(price|unitPrice)":/.test(JSON.stringify([mine3d, studio3d])) && !JSON.stringify(mine3d).includes(COST));
    actAsUserForScript(outsider);
    check("…and a client of another event gets neither", await throws(() => fetchClientScene(eventId, true)));
    actAsUserForScript(owner);
    const waiting = await fetchSubmittedProposal(eventId);
    const keys = diffDocuments(waiting!.base, waiting!.content, { items: true }).map((c) => c.key);
    check("…counted as one change", (await fetchPendingProposals()).find((p) => p.eventId === eventId)?.changes === 1);
    check("…and refused by halves", !!errorOf(await resolveProposal(waiting!.id, { accepted: keys.slice(0, 2), rejected: keys.slice(2), reply: "" })));
    check("…while whole it is answered", !errorOf(await resolveProposal(waiting!.id, { accepted: [], rejected: keys, reply: "" })));
    actAsUserForScript(editor);
    const after = await fetchClientScene(eventId, true);
    check("…after which 3D is the designer's alone", after.shows === null && JSON.stringify(after.document) === JSON.stringify(view.designer.content));

    const third = id();
    await database.insert(events).values({ id: third, clientName: "אירוע שלישי", ...base } as never);
    try {
      await database.transaction((tx) => seedAccess(tx, studio, third, owner));
      check("the studio's default is what the next event opens with", (await readAccess(studio, third)).openCategories.join() === "centerpieces");
    } finally {
      await database.delete(events).where(eq(events.id, third));
    }

    for (const [who, uid] of [["a client", editor], ["the crew", crew], ["another studio", stranger]] as const) {
      actAsUserForScript(uid);
      check(`${who} neither reads nor writes what is open`, (await throws(() => fetchClientAccess(eventId))) && (await throws(() => saveClientAccess(eventId, { ...NO_ACCESS, openCategories: ["chairs"] }))));
    }
    actAsUserForScript(outsider);
    check("a client of another event reads no quote", await throws(() => fetchClientQuote(eventId)));
  } finally {
    actAsUserForScript(null);
    await database.delete(notifications).where(inArray(notifications.organizationId, [studio, other]));
    await database.delete(events).where(inArray(events.id, [eventId, second]));
    await database.delete(users).where(inArray(users.id, [owner, designer, crew, stranger, editor, viewer, outsider]));
    await database.delete(organizations).where(inArray(organizations.id, [studio, other]));
  }
  console.log(failures === 0 ? "client access: all checks passed" : `client access: ${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
