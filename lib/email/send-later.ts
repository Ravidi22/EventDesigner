import { after } from "next/server";
import { inViewAs } from "@/lib/admin/in-view";

/**
 * Mail goes out AFTER the response, never awaited inside it: a reset request for an address that
 * exists must take the same time as one for an address that does not, or the delay itself says
 * which addresses have accounts. Outside a request (a script) there is no after(); send inline.
 */
export function sendLater(task: () => Promise<unknown>): void {
  // Dropped in an operator's view (EVE-41, D5), decided NOW: the task runs after the response, and
  // sendEmail's own refusal must not be the only one standing between a view and a mail.
  if (inViewAs()) return;
  try {
    after(task);
  } catch {
    void task();
  }
}
