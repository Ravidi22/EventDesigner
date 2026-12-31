// The browser's half of emailing a quote (EVE-64): the file made light enough, and handed to the route.
import { MAIL_PDF_MAX, MAIL_PHOTOS, type QuoteMailing } from "@/lib/quotes/email";

const FAILED = "המייל לא נשלח - נסו שוב";

/** What a press keeps for the next one: `attempt` until a mail is out, so a second press after a lost
 *  answer is not a second email, and the lighter copy of a file that was too heavy. */
export interface MailMemory {
  attempt: string | null;
  light: { of: File; file: File } | null;
}

/** `file` as it is, or its pages photographed again a little lighter when the route would refuse it. */
async function light(file: File, memory: MailMemory, photograph: (photo: { pixelRatio: number; quality: number }) => Promise<File>): Promise<File> {
  if (file.size <= MAIL_PDF_MAX) return file;
  if (memory.light?.of === file) return memory.light.file;
  let made = file;
  for (const photo of MAIL_PHOTOS) {
    made = await photograph(photo);
    if (made.size <= MAIL_PDF_MAX) break;
  }
  memory.light = { of: file, file: made };
  return made;
}

/** Never throws: what went wrong comes back as words for the window. */
export async function mailQuote(
  input: { file: File; eventId: string; to: string; note: string; issuedAt: number },
  memory: MailMemory,
  photograph: (photo: { pixelRatio: number; quality: number }) => Promise<File>,
  onStep: (step: "pdf" | "mail") => void,
): Promise<{ emailed: QuoteMailing[] } | { error: string }> {
  try {
    if (input.file.size > MAIL_PDF_MAX) onStep("pdf");
    const pdf = await light(input.file, memory, photograph);
    if (pdf.size > MAIL_PDF_MAX) return { error: "הקובץ גדול מדי למייל. אפשר להוריד אותו ולשלוח בדרך אחרת." };
    onStep("mail");
    memory.attempt ??= crypto.randomUUID();
    const form = new FormData();
    form.set("eventId", input.eventId);
    form.set("to", input.to);
    form.set("note", input.note);
    form.set("issuedAt", String(input.issuedAt));
    form.set("attempt", memory.attempt);
    form.set("pdf", pdf, pdf.name);
    const response = await fetch("/api/quotes/email", { method: "POST", body: form });
    const answer = (await response.json().catch(() => ({}))) as { emailed?: QuoteMailing[]; error?: string };
    if (!answer.emailed) return { error: (response.ok && answer.error) || FAILED };
    memory.attempt = null;
    return { emailed: answer.emailed };
  } catch (e) {
    console.error("quote email failed", e);
    return { error: FAILED };
  }
}
