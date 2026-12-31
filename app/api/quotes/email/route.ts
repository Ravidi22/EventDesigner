// POST /api/quotes/email — an issued quote's PDF, mailed to the client (EVE-64, lib/quotes/email-write.ts).
//
// A route and not a server action: the file is a few megabytes, and a server action's body is capped at
// 1 MB for every action together.
import { inViewAs } from "@/lib/admin/in-view";
import { currentSession } from "@/lib/auth/session";
import { MAIL_PDF_MAX } from "@/lib/quotes/email";
import { emailQuote } from "@/lib/quotes/email-write";
import { moneyActor } from "@/lib/team/role-guard";

/** The provider is given 45 seconds for a message with a file (lib/email/send.ts). */
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };
const answer = (body: object, status = 200) => Response.json(body, { status, headers: NO_STORE });

export async function POST(request: Request): Promise<Response> {
  // Only this app's own page asks (the session cookie is SameSite as well).
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return answer({ error: "not allowed" }, 403);
  if (!(await currentSession())) return answer({ error: "not signed in" }, 401);
  // An operator's read-only view (EVE-41): nothing leaves on the business's behalf.
  if (inViewAs()) return answer({ error: "view only" }, 403);
  const actor = await moneyActor().catch(() => null);
  if (!actor) return answer({ error: "not allowed" }, 403);
  // Refused before it is read into memory; the bytes themselves are counted by emailQuote.
  if (Number(request.headers.get("content-length") ?? 0) > MAIL_PDF_MAX + 64 * 1024) return answer({ error: "too large" }, 413);

  const form = await request.formData().catch(() => null);
  const pdf = form?.get("pdf");
  if (!form || !(pdf instanceof File)) return answer({ error: "bad request" }, 400);
  try {
    return answer(
      await emailQuote(actor, {
        eventId: form.get("eventId"),
        to: form.get("to"),
        note: form.get("note"),
        issuedAt: Number(form.get("issuedAt")),
        attempt: form.get("attempt"),
        fileName: pdf.name,
        pdf: new Uint8Array(await pdf.arrayBuffer()),
      }),
    );
  } catch (e) {
    console.error("[quote email]", e);
    return answer({ error: "bad request" }, 400);
  }
}
