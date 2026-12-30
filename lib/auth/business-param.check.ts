// npm run check:business-param — the business a public page's button names in the address (EVE-32,
// ./kinds.ts). It comes from a stranger's URL, so only the three known words are ever read, and what is
// written back into an address is one of those three or nothing.
import { readFileSync } from "node:fs";
import { signUpOf } from "@/lib/marketing/audiences";
import { PAGES } from "@/lib/marketing/pages";
import { CHOICE_LABEL, businessFrom, withBusiness, type BusinessChoice } from "./kinds";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

for (const b of ["designer", "supplier", "venue"] as const) {
  assert(businessFrom(b) === b, `${b} is read`);
  assert(withBusiness("/welcome", businessFrom(b)) === `/welcome?business=${b}`, `${b} is carried to /welcome`);
}
const HOSTILE: unknown[] = [
  undefined, null, "", "client", "studio", "owner", "admin", "Venue", " venue", "venue ", "venue&next=//evil.example",
  "//evil.example", "https://evil.example", "__proto__", "constructor", "toString", ["venue"], ["venue", "supplier"], { business: "venue" }, 1, true,
];
for (const v of HOSTILE) {
  assert(businessFrom(v) === null, `${JSON.stringify(v)} is no business`);
  assert(withBusiness("/signup", businessFrom(v)) === "/signup", `${JSON.stringify(v)} leaves the address bare`);
}

// The address only picks which card /welcome opens on. What a business IS comes from the form's own answer
// (completeOnboarding's orgKind), and an account that already has one is sent home before the address is read.
const welcome = readFileSync("app/welcome/page.tsx", "utf8");
const read = welcome.indexOf("BUSINESS_PARAM]");
assert(read > welcome.indexOf('session.kind !== "studio"') && welcome.includes('session.kind !== "studio"'), "/welcome sends an event owner away before it reads the address");
assert(read > welcome.indexOf("if (session.organizationId) redirect") && welcome.includes("if (session.organizationId) redirect"), "…and a member of a business too");
const actions = readFileSync("lib/auth/actions.ts", "utf8");
const from = actions.indexOf("export async function completeOnboarding");
const onboarding = actions.slice(from, actions.indexOf("\nexport ", from + 1));
assert(from > 0 && !/business(From|\b(?! is\b))\s*[(:?]/.test(onboarding.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), "completeOnboarding takes no business from an address");
assert((actions.match(/businessFrom\(input\?\.business\)/g) ?? []).length === 2, "both sign-up actions read it through businessFrom");

// Every business's button leads to its own card, in both wordings. The buttons are on the businesses' own pages,
// and the home page leads to each (check:seo holds that link): its own button is for everyone.
const frame = readFileSync("components/marketing/audience-page.tsx", "utf8");
const kinds = Object.keys(CHOICE_LABEL) as BusinessChoice[];
assert(kinds.length === 3, "three businesses");
for (const id of kinds) {
  for (const early of [true, false]) {
    const to = signUpOf(id, early);
    assert(to.href === `/signup?business=${id}`, `${id}'s button carries its business`);
    assert(early ? to.label.startsWith("בקשת גישה") : !to.label.includes("בקשת"), `${id}'s button says what it leads to`);
  }
  const page = readFileSync(`app${PAGES[id].path}/page.tsx`, "utf8");
  assert(page.includes(`business="${id}"`), `${PAGES[id].path} is ${id}'s page`);
}
assert(frame.includes("signUp={signUpOf(business, EARLY).href}") && frame.includes("<SignUpLink business={business}"), "…and its head and its foot have that business's button");

console.log("check:business-param ok");
