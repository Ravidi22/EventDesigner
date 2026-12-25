// The waitlist's rules — PURE (check:waitlist). Who is an operator, whether the gate holds, and the
// words and links the screens use. Spec: docs/superpowers/specs/2026-12-04-waitlist-design.md.

/** The addresses in OPERATOR_EMAILS (comma or whitespace separated), lowercased. */
export function operatorEmails(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes("@")),
  );
}

export function isOperatorEmail(email: string | null | undefined, raw: string | undefined): boolean {
  return !!email && operatorEmails(raw).has(email.trim().toLowerCase());
}

/** ACCESS_WAITLIST arms the gate in this environment: "on", "1", "true" or "yes". Production sets it
 *  in Vercel; develop and local leave it out and are open. */
export function waitlistArmed(raw: string | undefined): boolean {
  return ["on", "1", "true", "yes"].includes((raw ?? "").trim().toLowerCase());
}

/** Does the gate hold new businesses back? Armed here, and the operator has not opened it. */
export function gateHolds(armed: boolean, openedByOperator: boolean): boolean {
  return armed && !openedByOperator;
}

/** wa.me wants the number in international form, digits only: 050-1234567 → 972501234567. Null when
 *  there is no number worth linking. */
export function waNumber(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 9) return null;
  if (digits.startsWith("972")) return digits;
  if (digits.startsWith("0")) return `972${digits.slice(1)}`;
  return digits;
}

/** The message an operator sends a person who was just let in. Plural, so it never guesses a
 *  gender, and it names the business, not the person. */
export function approvedMessage(studioName: string, appUrl: string | null): string {
  const where = appUrl ? ` ${appUrl}/login` : "";
  return `שלום! החשבון של ${studioName} ב־Eve נפתח — אפשר להתחבר עם האימייל והסיסמה שבחרתם:${where}`;
}

/** The link that sends that message, or null without a phone. */
export function approvedWhatsapp(phone: string, studioName: string, appUrl: string | null): string | null {
  const wa = waNumber(phone);
  return wa ? `https://wa.me/${wa}?text=${encodeURIComponent(approvedMessage(studioName, appUrl))}` : null;
}
