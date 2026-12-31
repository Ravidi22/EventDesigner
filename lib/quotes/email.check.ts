// npm run check:quote-email — the self-check of ./email.ts.
import { isPdf, mailAddress, mailingsOf, withMailing } from "./email";
import { DEFAULT_LAYOUT, normalizeLayout } from "./layout";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

assert(mailAddress("  Noa@Example.TEST ") === "noa@example.test", "an address is trimmed and lowered");
for (const bad of ["", "noa", "noa@example", "a@b.test, c@d.test", "a@b.test;c@d.test", "Noa <a@b.test>", "a@b.test\r\nBcc: c@d.test", `${"x".repeat(250)}@b.test`, null, 7, ["a@b.test"]]) {
  assert(mailAddress(bad) === null, `not one address: ${JSON.stringify(bad)}`);
}

const sent = { to: "a@b.test", at: 5 };
assert(mailingsOf({ ...DEFAULT_LAYOUT, emailed: [sent, null, "x", { to: 3, at: 1 }] }).length === 1, "only whole mailings are read");
assert(mailingsOf(null).length === 0 && mailingsOf(DEFAULT_LAYOUT).length === 0, "none stored, none read");
let many = [sent];
for (let i = 0; i < 40; i++) many = withMailing(many, { to: `c${i}@b.test`, at: i });
assert(many.length === 20 && many[19].to === "c39@b.test", "the newest twenty are kept, the newest last");
// Everything that hands a layout to a screen, the client's portal included, goes through normalizeLayout.
assert(!("emailed" in normalizeLayout({ ...DEFAULT_LAYOUT, emailed: [sent] })), "a layout handed to a screen never carries the addresses");

assert(isPdf(new TextEncoder().encode("%PDF-1.7\n")) && !isPdf(new TextEncoder().encode("<html>")) && !isPdf(new Uint8Array()), "a PDF is told by its first bytes");

console.log("quote-email: ok");
