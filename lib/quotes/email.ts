// Emailing a quote (EVE-64): what the screen, the route and the server write agree on. Pure, so the
// browser may import it; the sending itself is ./email-write.ts.

/** The most the PDF may weigh. The host refuses a request body over 4.5 MB (Vercel), and the address,
 *  the note and the form's own framing travel in the same body. The screen builds a heavier quote again
 *  with lighter pictures (`MAIL_PHOTOS`). */
export const MAIL_PDF_MAX = 4 * 1024 * 1024;

/** How the pages are photographed when the shared file is over the limit: tried in order. */
export const MAIL_PHOTOS = [
  { pixelRatio: 1.6, quality: 0.8 },
  { pixelRatio: 1.3, quality: 0.65 },
] as const;

export const MAIL_NOTE_MAX = 1000;

/** How many addresses a sent quote remembers. */
const KEPT = 20;

/** One mailing of the issued quote: to whom and when (epoch ms). */
export interface QuoteMailing {
  to: string;
  at: number;
}

/** What the "send by email" window opens with. */
export interface QuoteMailOptions {
  /** Whether this deployment can send mail at all; off, the button is not drawn. */
  enabled: boolean;
  /** The addresses known for this event's clients, best first. */
  addresses: string[];
  /** Where the client's reply goes: whoever is sending. */
  replyTo: string;
}

const ADDRESS = /^[^\s@<>",;:()[\]\\]+@[^\s@<>",;:()[\]\\]+\.[^\s@<>",;:()[\]\\]+$/;

/** One address, trimmed and in lower case; null when it is not one. Never a list: a comma is refused. */
export function mailAddress(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const address = value.trim().toLowerCase();
  return address.length <= 254 && ADDRESS.test(address) ? address : null;
}

/** The mailings stored beside an issued layout, whatever is there. */
export function mailingsOf(layout: unknown): QuoteMailing[] {
  const list = layout && typeof layout === "object" ? (layout as { emailed?: unknown }).emailed : undefined;
  if (!Array.isArray(list)) return [];
  return list
    .filter((m): m is QuoteMailing => !!m && typeof m === "object" && typeof (m as QuoteMailing).to === "string" && typeof (m as QuoteMailing).at === "number")
    .map(({ to, at }) => ({ to, at }))
    .slice(-KEPT);
}

/** The list with one more, the newest last. */
export const withMailing = (list: readonly QuoteMailing[], sent: QuoteMailing): QuoteMailing[] => [...list, sent].slice(-KEPT);

/** Whether the bytes are a PDF: what is attached is what the browser sent, so it is looked at. */
export function isPdf(bytes: Uint8Array): boolean {
  return bytes.length > 5 && String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-";
}
