"use server";

import { currentSession } from "@/lib/auth/session";
import { cleanMessage } from "./support";
import { mayWrite, tellOperators } from "./write";

/** Write to Eve from the settings' help or the client's help page: any signed-in person, a client included. It takes the text alone; who
 *  is writing is the session's, so nobody can write as somebody else. */
export async function sendHelpMessage(text: string): Promise<{ ok: true } | { error: string }> {
  const session = await currentSession();
  if (!session) throw new Error("not signed in");
  const message = cleanMessage(text);
  if (!message) return { error: "כתבו כמה מילים על מה שקרה" };
  if (!(await mayWrite(session.userId))) return { error: "נשלחו כמה הודעות בשעה האחרונה. אפשר לכתוב שוב בעוד שעה." };
  return (await tellOperators(session, message)) ? { ok: true } : { error: "ההודעה לא נשלחה. נסו שוב בעוד רגע." };
}
