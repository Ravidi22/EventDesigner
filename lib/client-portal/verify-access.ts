// What a client may do beyond moving tables, against a real LOCAL Postgres (EVE-212):
//
//   npm run db:verify:client-access
//
// Comments pinned to the sketch, from both sides. Builds THROWAWAY organisations and deletes them in a
// `finally`.
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { and, eq, inArray } from "drizzle-orm";
import { actAsUserForScript } from "@/lib/auth/session";
import { addComment, deleteComment, editComment, fetchComments, replyToComment, resolveComment } from "@/lib/comments/actions";
import type { CommentResult, CommentThread } from "@/lib/comments/types";
import { db } from "@/lib/db";
import { eventClients, events, notifications, organizations, sketchComments, users } from "@/lib/db/schema";
import type { DesignDocumentContent } from "@/lib/design-document/types";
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
