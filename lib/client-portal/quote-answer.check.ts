// npm run check:quote-answer — when a client may approve a quote in their own area (EVE-74).
import { approvalStands, quoteAnswer, type QuoteApproval } from "./quote-answer";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const at = (iso: string) => new Date(iso).getTime();
const issuedAt = at("2027-01-01T10:00:00Z");
const base = { now: new Date("2027-01-05T10:00:00Z"), issuedAt, validDays: 14, eventDate: "2027-06-01", confirmedAt: null, lost: false, approval: null, role: "editor" as const };
const state = (over: Partial<Parameters<typeof quoteAnswer>[0]>) => quoteAnswer({ ...base, ...over }).state;
const yes = (over: Partial<QuoteApproval> = {}): QuoteApproval => ({ issuedAt, at: at("2027-01-03T10:00:00Z"), total: 100, by: "נועה", ...over });

assert(state({}) === "open", "a quote that was sent may be approved");
assert(state({ role: "viewer" }) === "viewer", "not by somebody who only looks");
assert(state({ now: new Date("2027-01-15T21:30:00Z") }) === "open", "the last day of its validity counts to midnight in Israel");
assert(state({ now: new Date("2027-01-15T22:30:00Z") }) === "expired", "…and not a minute into the next");
assert(state({ now: new Date("2027-05-01T10:00:00Z"), validDays: 0 }) === "open", "no validity set is no end");
assert(state({ eventDate: "2027-01-04" }) === "closed" && state({ eventDate: "2027-01-05" }) === "open", "an event that is over takes no approval, one today does");
assert(state({ eventDate: null }) === "open", "an event with no date yet does");
assert(state({ lost: true }) === "closed" && state({ lost: true, approval: yes(), confirmedAt: yes().at }) === "closed", "an event the studio closed takes none, approved before or not");

assert(state({ approval: yes(), confirmedAt: yes().at }) === "approved", "approved here");
assert(state({ approval: yes(), confirmedAt: yes().at, role: "viewer" }) === "approved", "…and everybody it is shared with sees so");
assert(state({ approval: yes(), confirmedAt: yes().at, now: new Date("2027-05-01T10:00:00Z") }) === "approved", "…also after its validity passed");
assert(state({ approval: yes(), confirmedAt: at("2027-01-02T10:00:00Z") }) === "approved", "…also where the studio had recorded a yes before");
assert(state({ confirmedAt: at("2027-01-02T10:00:00Z") }) === "studio", "a yes the studio recorded leaves nothing to approve");

const again = { issuedAt: at("2027-01-04T10:00:00Z") };
const next = quoteAnswer({ ...base, ...again, approval: yes(), confirmedAt: yes().at });
assert(next.state === "open" && next.earlier === yes().at, "a new quote is approved on its own, and says a former one was");
assert(state({ ...again, confirmedAt: at("2027-01-02T10:00:00Z") }) === "open", "…also after a yes the studio recorded for the former one");

assert(state({ approval: yes(), confirmedAt: null }) === "open", "an event the studio opened again asks again");
assert(state({ approval: yes(), confirmedAt: at("2027-01-04T10:00:00Z") }) === "studio", "a yes recorded after that is the studio's");
assert(!approvalStands(null, 1) && !approvalStands(yes(), undefined), "no approval, or no confirmed event, is no approval");
console.log("quote answer self-check passed");
