// The admin console (EVE-41, lib/admin/): the PLATFORM's desk. Every action reads or acts ACROSS
// businesses on purpose, so the tenancy test is the gate itself: nobody in this run is on
// OPERATOR_EMAILS, so B's calls with A's ids — and A's own, in the positive control — must THROW.
// db:verify:admin (lib/admin/verify.ts) is the operator's positive control: there each one works.
import { disablePerson, fetchBusiness, fetchBusinesses, fetchPeople, fetchStorage, fetchViews, resendVerification, restorePerson, startView } from "@/lib/admin/actions";
import type { Cases } from "./types";

const OPERATOR_ONLY =
  "operator-only (OPERATOR_EMAILS, lib/admin/operator.ts): it reads or acts across businesses BY DESIGN, so the test is that a business owner who is not an operator is refused - A's own owner is refused the same way; db:verify:admin is the operator's positive control";
const refused = (r: unknown) => r instanceof Error;

export const ADMIN_CASES: Cases = {
  "lib/admin/actions.ts#fetchBusinesses": { call: () => fetchBusinesses({ since: "ever" }), expect: refused, control: OPERATOR_ONLY },
  "lib/admin/actions.ts#fetchBusiness": { call: (a) => fetchBusiness({ id: a.orgA }), expect: refused, control: OPERATOR_ONLY },
  "lib/admin/actions.ts#fetchStorage": { call: (a) => fetchStorage({ id: a.orgA }), expect: refused, control: OPERATOR_ONLY },
  "lib/admin/actions.ts#fetchPeople": { call: () => fetchPeople({ who: "all" }), expect: refused, control: OPERATOR_ONLY },
  "lib/admin/actions.ts#disablePerson": { call: (a) => disablePerson({ userId: a.memberA }), expect: refused, control: OPERATOR_ONLY },
  "lib/admin/actions.ts#restorePerson": { call: (a) => restorePerson({ userId: a.memberA }), expect: refused, control: OPERATOR_ONLY },
  "lib/admin/actions.ts#resendVerification": { call: (a) => resendVerification({ userId: a.memberA }), expect: refused, control: OPERATOR_ONLY },
  "lib/admin/actions.ts#startView": { call: (a) => startView({ id: a.orgA }), expect: refused, control: OPERATOR_ONLY },
  "lib/admin/actions.ts#fetchViews": { call: () => fetchViews(), expect: refused, control: OPERATOR_ONLY },
  "lib/admin/actions.ts#endView": {
    reason:
      "takes no id and reaches nobody else's view: it reads the caller's OWN eve.viewAs cookie (cookies(), so no script can call it) and ends a view only where operator_user_id is the person really signed in, then redirects. db:verify:view-as ends a view through the same closeView it calls",
  },
};
