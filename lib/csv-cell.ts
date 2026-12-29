// What a CSV cell of somebody's TEXT is written as, for every sheet the app hands out: the account's
// export, the catalog's, the billing ledger. A name or a note can come from outside the business (a
// client, a supplier), and a spreadsheet runs a cell that opens with one of these signs.

/** A leading = + - @, or a tab or carriage return (OWASP), makes a spreadsheet evaluate the cell: an
 *  apostrophe in front makes it text. Left as typed: a plain (negative) number, and a phone: digits with
 *  spaces, dashes and brackets after a sign call no function; the apostrophe showed on every +972…
 *  number (PR #5 review). */
export function defused(s: string): string {
  return /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) && !/^\+?[\d ()-]*\d[\d ()-]*$/.test(s) ? `'${s}` : s;
}

/** …and back, for a sheet that is read in again: only an apostrophe `defused` put there. */
export function undefused(s: string): string {
  return s.startsWith("'") && defused(s.slice(1)) === s ? s.slice(1) : s;
}

/** RFC 4180: quote a field holding a delimiter, a quote or a newline, and double the quotes inside it. */
export function csvField(text: string): string {
  const s = defused(text);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
