// npm run check:email — the self-check of ./index.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { invitationEmail } from "./invitation";
import { clientInvitationEmail } from "./client-invitation";
import { resetPasswordEmail } from "./reset-password";
import { businessClosedEmail } from "./business-closed";
import { verifyEmailEmail } from "./verify-email";
import { changeEmailEmail } from "./change-email";
import { emailChangedEmail } from "./email-changed";
import { accessRequestedEmail } from "./access-requested";
import { accessApprovedEmail } from "./access-approved";
import { helpMessageEmail } from "./help-message";
import { notificationEmail } from "./notification";
import { venueInvitationEmail } from "./venue-invitation";
import { signInCodeEmail } from "./sign-in-code";
import { quoteEmail } from "./quote";
import { EMAIL_GROUP } from "@/lib/notifications/email-groups";
import type { NotificationKind } from "@/lib/notifications/types";
import type { RenderedEmail } from "./layout";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const URL_ = "https://eve.studio/join/abc_DEF-123";

const rendered: [string, RenderedEmail][] = [
  ["invitation", invitationEmail({ studioName: "סטודיו לילך", inviterName: "לילך", url: URL_, expiresInDays: 14 })],
  ["invitation, no inviter", invitationEmail({ studioName: "", inviterName: null, url: URL_, expiresInDays: 14 })],
  ["client invitation", clientInvitationEmail({ studioName: "סטודיו לילך", url: URL_, expiresInDays: 14 })],
  ["reset", resetPasswordEmail({ url: URL_, expiresInMinutes: 60 })],
  ["closed", businessClosedEmail({ name: "אירית עיצובים", eraseOn: "27.12.2026", url: URL_ })],
  ["sign-in code", signInCodeEmail({ code: "048213", minutes: 10, purpose: "sign-in" })],
  ["sign-in code, setup, its last minute", signInCodeEmail({ code: "048213", minutes: 1, purpose: "setup" })],
  ["verify", verifyEmailEmail({ url: URL_, expiresInHours: 24 })],
  ["change email", changeEmailEmail({ url: URL_, expiresInHours: 24 })],
  ["email changed", emailChangedEmail({ newEmail: "ronit.levi@gmail.com", url: URL_ })],
  ["access requested", accessRequestedEmail({ personName: "רונית לוי", personEmail: "ronit.levi@gmail.com", studioName: "רונית עיצובים", orgKind: "studio", phone: "050-1234567", url: URL_ })],
  ["access requested, no name or phone", accessRequestedEmail({ personName: "", personEmail: "ronit.levi@gmail.com", studioName: "אולם הגן", orgKind: "venue", phone: "", url: URL_ })],
  ["access approved", accessApprovedEmail({ studioName: "רונית עיצובים", url: URL_ })],
  ["help message", helpMessageEmail({ personName: "רונית לוי", personEmail: "ronit.levi@gmail.com", businessName: "רונית עיצובים", kind: "studio", message: "הסקיצה לא נפתחת.\nזה קורה רק בטלפון." })],
  ["help message, from a client with no name", helpMessageEmail({ personName: "", personEmail: "ronit.levi@gmail.com", businessName: "", kind: "client", message: "איך רואים את השולחנות?" })],
  ["venue invitation", venueInvitationEmail({ venueName: "אולמי הגן", clientName: "מיכל ודניאל", url: URL_, hasAccount: false })],
  ["venue invitation, has an account", venueInvitationEmail({ venueName: "", clientName: null, url: URL_, hasAccount: true })],
  ["quote", quoteEmail({ studioName: "סטודיו לילך", title: "הצעת מחיר לעיצוב חתונה", clientName: "מיכל ודניאל", note: "היה כיף לפגוש אתכם.\nמחכה לשמוע." })],
  ["quote, no note and no names", quoteEmail({ studioName: "", title: "הצעת מחיר", clientName: "", note: "" })],
  // Every kind that is mailed (EMAIL_GROUP), with a full payload and with an empty one.
  ...(Object.keys(EMAIL_GROUP) as NotificationKind[]).flatMap((kind): [string, RenderedEmail][] => [
    [
      `notification ${kind}`,
      notificationEmail({
        kind,
        url: URL_,
        toClient: kind === "proposal.resolved",
        payload: {
          proposalId: "p1",
          actorName: "אירית עיצובים",
          eventLabel: "מיכל ודניאל",
          changes: 3,
          accepted: 2,
          dates: "12.1 עד 14.1",
          status: "אושרה",
          declined: kind === "order.answered",
          reply: "נדבר מחר",
          amount: 12500,
          dueDate: "2026-12-01",
        },
      }),
    ],
    [`notification ${kind}, empty payload`, notificationEmail({ kind, url: URL_, payload: {} })],
  ]),
];

// Every change declined: the client must not read that approved changes are in the sketch (PR #51 review).
const noneAccepted = notificationEmail({ kind: "proposal.resolved", url: URL_, toClient: true, payload: { changes: 2, accepted: 0, reply: "נשאיר כך" } });
assert(!noneAccepted.text.includes("שאושרו") && noneAccepted.text.includes("הסקיצה נשארה כפי שהייתה"), "a proposal with nothing accepted says the sketch stayed as it was");
const someAccepted = notificationEmail({ kind: "proposal.resolved", url: URL_, toClient: true, payload: { changes: 2, accepted: 1 } });
assert(someAccepted.text.includes("השינויים שאושרו כבר מופיעים"), "…and one with an accepted change says it is in the sketch");

for (const [name, m] of rendered) {
  assert(m.subject.trim().length > 0, `${name}: has a subject`);
  assert(m.html.trim().length > 0 && m.text.trim().length > 0, `${name}: has both an html and a text body`);
  for (const [part, body] of [["subject", m.subject], ["html", m.html], ["text", m.text]] as const) {
    assert(!/undefined|null|NaN|\[object Object\]/.test(body), `${name}: no undefined/null in the ${part}`);
  }
  assert(m.html.includes('dir="rtl"') && m.html.includes('lang="he"'), `${name}: the html is Hebrew, right to left`);
  // A quote carries no link either: the document is the attachment, and it says so.
  if (name.startsWith("quote")) {
    assert(!/https?:|href=/.test(m.html + m.text) && m.text.includes("מצורף"), `${name}: no link, and the attachment is named`);
    continue;
  }
  // Everything links into the app but the help message, whose one thing to do is answer its writer, and a
  // code, which carries no link at all.
  const isCode = name.startsWith("sign-in code");
  if (isCode) assert(!/https?:|href=/.test(m.html + m.text) && !m.subject.includes("048213"), `${name}: no link, and the subject keeps the code to itself`);
  const link = isCode ? "048213" : name.startsWith("help message") ? "mailto:ronit.levi@gmail.com" : URL_;
  assert(m.html.includes(link) && m.text.includes(link), `${name}: the link is in both bodies`);
  assert(!/<style/i.test(m.html), `${name}: inline styles only`);
  assert(!/[—–]/.test(m.subject + m.text), `${name}: no long dashes in the copy`);
}

// A studio's name is user input: it must arrive as text, never as markup.
const hostile = invitationEmail({
  studioName: `<script>alert(1)</script>"><img src=x onerror=alert(1)>`,
  inviterName: "<b>x</b>",
  url: URL_,
  expiresInDays: 14,
});
assert(!hostile.html.includes("<script>") && !hostile.html.includes("<img src=x"), "names are escaped in the html");
assert(hostile.html.includes("&lt;script&gt;"), "…as visible text");

// So is a link: a quote in it must not be able to close the href.
const quoted = resetPasswordEmail({ url: `https://eve.studio/reset/a"onmouseover="x`, expiresInMinutes: 60 });
assert(!quoted.html.includes(`a"onmouseover`), "a quote in the url cannot break out of the attribute");

console.log(`email templates self-check passed (${rendered.length} messages)`);
