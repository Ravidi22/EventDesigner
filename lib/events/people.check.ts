// npm run check:event-people — the self-check of ./people.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { EventSummary } from "./types";
import { cleanPeople, displayName, forRole, keepHidden, legacyMirror, numberOntoPerson, peopleOf, primaryPhone, ROLE_SUGGESTIONS } from "./people";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const event = (over: Partial<EventSummary>): EventSummary => ({
  id: "e1",
  clientName: "נועה ואיתי",
  phone: "",
  date: "2027-06-01",
  zoneIds: [],
  zonesLabel: "",
  guests: 0,
  step: 0,
  createdAt: 0,
  ...over,
});

// AN OLD EVENT (the single columns only) reads as one client and one contact — and saving those
// lists back writes the very same columns (Review Focus 3: opened and saved, nothing lost).
const legacy = event({ contactName: "נועה", phone: "050-1", contact2Name: "רונית", contact2Phone: "052-2" });
const lp = peopleOf(legacy);
assert(lp.clients.length === 1 && lp.clients[0].name === "נועה" && lp.clients[0].phone === "050-1", "the old primary contact is the first client");
assert(lp.contacts.length === 1 && lp.contacts[0].name === "רונית" && lp.contacts[0].phone === "052-2", "the old second contact is a contact");
const back = legacyMirror(lp);
assert(back.phone === "050-1" && back.contactName === "נועה" && back.contact2Name === "רונית" && back.contact2Phone === "052-2", "…and the lists mirror back to exactly the old columns");
assert(peopleOf(event({ phone: "050-9" })).clients[0].name === "נועה ואיתי", "no contact name: the client is the event's own name");
assert(peopleOf(event({})).contacts.length === 0, "no second contact: no contacts");

// THE LISTS, once stored, are the truth — the old columns are not read again.
const listed = event({
  phone: "000",
  contactName: "ישן",
  clients: [
    { id: "c1", name: "נועה", idNumber: "123456789" },
    { id: "c2", name: "איתי", phone: "054-3" },
  ],
  contacts: [{ id: "k1", name: "רונית", role: "אמא של הכלה", phone: "052-2" }],
});
assert(peopleOf(listed).clients.map((c) => c.name).join() === "נועה,איתי", "stored lists win over the old columns");
assert(primaryPhone(listed) === "054-3", "the primary phone is the first CLIENT with one");
assert(primaryPhone(event({ clients: [{ id: "c1", name: "נועה" }], contacts: [{ id: "k1", name: "מפיק", phone: "053-7" }] })) === "053-7", "…else the first contact's");
assert(primaryPhone(event({ clients: [], contacts: [] })) === "", "…else none");

// The display name, from the names.
assert(displayName([]) === "" && displayName(["", " "]) === "", "no names, no display name");
assert(displayName(["נועה"]) === "נועה", "one name is itself");
assert(displayName(["נועה", "איתי"]) === "נועה ואיתי", "two names: נועה ואיתי");
assert(displayName(["א", "ב", "ג"]) === "א, ב וג", "three: commas, then ו before the last");

// Cleaning what arrives over HTTP.
const cleaned = cleanPeople({
  clients: [{ id: "c1", name: "  נועה ", idNumber: "12a3-45 6", phone: " 050-1 ", email: " noa@example.test " }, { id: "c2", name: "", phone: "" }, "junk"],
  contacts: [{ id: "k1", name: "מפיק", role: "מפיק/ה" }],
});
assert(cleaned.clients.length === 1 && cleaned.clients[0].name === "נועה" && cleaned.clients[0].phone === "050-1", "an empty row and junk are dropped, the rest trimmed");
assert(cleaned.clients[0].email === "noa@example.test", "a client's email is kept, trimmed");
assert(cleaned.clients[0].idNumber === "123-456", "a ת.ז keeps digits and dashes only");
assert(cleaned.contacts[0].role === "מפיק/ה", "a contact keeps its role");
assert(cleanPeople(undefined).clients.length === 0 && cleanPeople({ clients: "x" }).clients.length === 0, "nothing usable is an empty list");
assert(cleanPeople({ clients: Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, name: `n${i}` })) }).clients.length === 20, "at most twenty of each");
assert(ROLE_SUGGESTIONS.includes("אמא של הכלה") && ROLE_SUGGESTIONS.includes("מפיק/ה"), "the role suggestions name a mother and a producer");

// CREW never receive a ת.ז or the billing details (billing is owners and designers only).
const books = { ...listed, billingName: "נועה כהן", billingAddress: "הרצל 1", billingNumber: "123456789" };
const crew = forRole(books, "crew");
assert(crew.clients?.every((c) => c.idNumber === undefined) === true, "crew: no ת.ז on any client");
assert(crew.billingName === undefined && crew.billingAddress === undefined && crew.billingNumber === undefined, "crew: no billing details");
assert(crew.clients?.[0].name === "נועה", "crew still see the names");
assert(forRole(books, "designer") === books && forRole(books, "owner") === books, "a designer and an owner get the event as it is");
// …and a crew member's save never wipes what they were never sent (Review Focus 4).
const restored = keepHidden(crew, books, "crew");
assert(restored.clients?.[0].idNumber === "123456789" && restored.billingNumber === "123456789" && restored.billingAddress === "הרצל 1", "crew's save keeps the stored ת.ז and billing details");
assert(keepHidden(crew, books, "designer") === crew, "a designer's save is taken as sent");
assert(keepHidden(crew, null, "crew") === crew, "a new event (nothing stored) is taken as sent");

// THE ORDER'S ת.ז WRITTEN BACK (2026-11-30 review): only onto lists the event already has — an event
// never saved as lists (every venue booking: its form writes the single columns) is left as it is, or
// the next booking save would mirror stale lists over the phone and contact it typed — and cleaned
// as the form cleans it.
assert(numberOntoPerson(undefined, "legacy-1", "123456789") === null, "no stored lists: nothing written");
assert(numberOntoPerson([{ id: "c1", name: "נועה" }], "c9", "123") === null, "a person not on the list: nothing written");
const written = numberOntoPerson([{ id: "c1", name: "נועה" }, { id: "c2", name: "איתי" }], "c1", "12a3-45 6");
assert(written?.[0].idNumber === "123-456" && written[1].idNumber === undefined, "the picked client gets the ת.ז, digits and dashes only");

// Every read that hands whole events to a member's browser filters them by role — the studio's AND a
// venue's (its bookings list is read by its crew too; 2026-11-30 review).
for (const file of ["lib/events/actions.ts", "lib/hosting/actions.ts"]) {
  assert(readFileSync(join(__dirname, "..", "..", file), "utf8").includes("forRole("), `${file} sends events through forRole`);
}

// No client-facing or printing surface may even name a ת.ז.
const root = join(__dirname, "..", "..");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
for (const dir of ["lib/client-portal", "app/client", "app/(app)/outputs", "lib/scene"]) {
  for (const file of walk(join(root, dir))) {
    assert(!readFileSync(file, "utf8").includes("idNumber"), `${file} must not read a client's ת.ז`);
  }
}

console.log("event-people: ok");
