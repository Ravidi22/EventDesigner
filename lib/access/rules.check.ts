// npm run check:waitlist — the waitlist's pure rules (lib/access/rules.ts).
import assert from "node:assert/strict";
import { approvedWhatsapp, gateHolds, isOperatorEmail, operatorEmails, waitlistArmed, waNumber } from "./rules";

// Operators: comma, space or semicolon separated, case-insensitive, junk dropped.
assert.deepEqual([...operatorEmails(" A@x.co , b@y.co;c@z.co  nope ")], ["a@x.co", "b@y.co", "c@z.co"]);
assert.equal(operatorEmails(undefined).size, 0);
assert.equal(isOperatorEmail("B@Y.co", "a@x.co,b@y.co"), true);
assert.equal(isOperatorEmail("d@y.co", "a@x.co,b@y.co"), false);
assert.equal(isOperatorEmail(null, "a@x.co"), false);
assert.equal(isOperatorEmail("a@x.co", undefined), false);

// Armed only by an explicit yes; anything else (unset, "off", a typo) leaves the environment open.
for (const v of ["on", "ON", " 1 ", "true", "yes"]) assert.equal(waitlistArmed(v), true, v);
for (const v of [undefined, "", "off", "0", "false", "onn"]) assert.equal(waitlistArmed(v), false, String(v));

// The gate holds only when armed and not opened.
assert.equal(gateHolds(true, false), true);
assert.equal(gateHolds(true, true), false);
assert.equal(gateHolds(false, false), false);
assert.equal(gateHolds(false, true), false);

// WhatsApp numbers.
assert.equal(waNumber("050-1234567"), "972501234567");
assert.equal(waNumber("+972 50 123 4567"), "972501234567");
assert.equal(waNumber("123"), null);
assert.equal(waNumber(""), null);
assert.equal(approvedWhatsapp("", "סטודיו", null), null);
const link = approvedWhatsapp("0501234567", "סטודיו נוי", "https://evestudio.co.il")!;
assert.ok(link.startsWith("https://wa.me/972501234567?text="));
assert.ok(decodeURIComponent(link).includes("סטודיו נוי"));
assert.ok(decodeURIComponent(link).includes("https://evestudio.co.il/login"));

console.log("waitlist rules: ok");
