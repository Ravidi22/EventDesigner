/** Whether billing is OFFERED: the חשבונות row, the event's order, payment, invoice and request, and the four
 *  actions behind them. Closed until the legal work on tax documents is done (EVE-16, 2026-12-30).
 *
 *  CLOSED IS THE DEFAULT: only NEXT_PUBLIC_BILLING_OPEN=1 opens it, so a deployment that forgets the variable
 *  issues nothing. A document that was already issued stays the law's: it is listed, opened, printed, sent,
 *  cancelled and credited as before, whatever this says.
 *
 *  A function, so a verify script can walk both answers. The name is written out in full: Next puts the value
 *  into the browser's code only where it reads `process.env.NEXT_PUBLIC_…` literally. */
export const billingOpen = (): boolean => process.env.NEXT_PUBLIC_BILLING_OPEN?.trim() === "1";

export const BILLING_CLOSED = "הפקת הזמנות, חשבוניות וקבלות עוד לא נפתחה ב־Eve.";
