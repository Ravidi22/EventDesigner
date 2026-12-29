// People and accounts: auth, the team, notifications, Google, settings, files.
import { openSample, removeSample } from "@/lib/onboarding/actions";
import { sendHelpMessage } from "@/lib/help/actions";
import { existsSync } from "node:fs";
import { currentUser } from "@/lib/auth/actions";
import { emailInvite, fetchCurrentMember, fetchMembers, fetchTeamLoad, inviteMember, regenerateInvite, removeMember, setMemberRole, updateMyName } from "@/lib/team/actions";
import { fetchNotifications, markNotificationsRead } from "@/lib/notifications/actions";
import { fetchEmailSettings, setEmailGroup } from "@/lib/notifications/settings-actions";
import { fetchAuditLog } from "@/lib/audit/actions";
import { approveAccess, fetchAccessAdmin, setWaitlistOpen } from "@/lib/access/actions";
import { fetchClosePreview, fetchLastExport } from "@/lib/account/actions";
import { disconnectAi, fetchAiConnections } from "@/lib/ai-connections/actions";
import { disconnectGoogle, fetchGoogleBusy, fetchGoogleStatus, setGoogleDirections, startGoogleConnect, syncGoogleNow } from "@/lib/google/actions";
import {
  deleteStageTemplate,
  fetchCheckpointOffsets,
  fetchMeetingFlow,
  fetchSettings,
  fetchStageRules,
  fetchStageTemplates,
  resetCheckpointOffsets,
  resetMeetingFlow,
  saveCheckpointOffsets,
  fetchSetupRules,
  saveSetupRules,
  saveDocStyle,
  saveLetterheadImage,
  saveMeetingFlow,
  saveSettings,
  saveStageRules,
  saveStageTemplate,
} from "@/lib/settings/actions";
import { fileStorageBackend, requestUpload } from "@/lib/files/actions";
import { addSavedColour, fetchSavedColours, removeSavedColour } from "@/lib/colour/actions";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { oauthConsents, studioSettings } from "@/lib/db/schema";
import type { Cases } from "./types";

const stray = (who: string) => `isolation-stray-${who}-${Date.now()}@example.test`;
const isErr = (r: unknown) => r instanceof Error || (!!r && typeof r === "object" && typeof (r as { error?: unknown }).error === "string");
/** A's settings carry A's business name; an outsider must not read it. */
const notAs = (r: unknown) => !JSON.stringify(r ?? null).includes("סטודיו א");
const GOOGLE = "the caller's own Google connection: it takes no id, and Google is not configured in this run";
const OWN_SETTINGS = "the caller's own settings row; it takes no id";
const OPERATOR_ONLY =
  "operator-only (OPERATOR_EMAILS): it reads across businesses BY DESIGN, so the test is that a business owner who is not an operator is refused - A's own owner is refused the same way";
const CREDENTIALS = "a credential flow - takes an email, a password or a token, never an organisation's id; it acts on whoever holds them";

export const PEOPLE_CASES: Cases = {
  // ── the first steps and help (EVE-37, EVE-38) ──
  "lib/onboarding/actions.ts#openSample": { call: () => openSample(), control: "it takes no id: the sample is the caller's own business's, its ids derived from that business's" },
  "lib/onboarding/actions.ts#removeSample": { call: () => removeSample(), control: "it takes no id: it removes the caller's own sample, whose ids are derived" },
  "lib/help/actions.ts#sendHelpMessage": { call: () => sendHelpMessage("B was here"), control: "it takes the text alone and answers sent or not; the writer is the session's" },

  // ── auth: credential flows act on the caller or on a token, never on another tenant's id ──
  "lib/auth/actions.ts#signUp": { reason: `${CREDENTIALS}; opens a NEW person and organisation` },
  "lib/auth/actions.ts#completeOnboarding": { reason: "names the caller's own new organisation; takes no id" },
  "lib/auth/actions.ts#signIn": { reason: CREDENTIALS },
  "lib/auth/actions.ts#signInFromForm": { reason: `${CREDENTIALS}; a form post that redirects` },
  "lib/auth/actions.ts#startGoogleSignIn": { reason: "redirects to Google; takes no id" },
  "lib/auth/actions.ts#startGoogleSignUp": { reason: "redirects to Google; takes no id" },
  "lib/auth/actions.ts#inviteInfo": { reason: "reads one invitation by its TOKEN - holding the token is the authorisation (/join is public by design)" },
  "lib/auth/actions.ts#acceptInvite": { reason: "accepts the invitation its TOKEN names - holding the token is the authorisation" },
  "lib/auth/actions.ts#signOut": { reason: "ends the caller's own session" },
  // AI connections (EVE-117): a SIGNED query names an AI app, never a business; the consent is
  // stored for the caller's own person and business (lib/auth/oauth.ts consentReferenceId).
  "lib/ai-connections/actions.ts#decideConnection": {
    reason: "approves or refuses an AI app for the caller's OWN business, from a query Better Auth signed; takes no id",
  },
  // Settings › חיבורי AI (step 6): B lists its own connections and cannot end A's — the delete is
  // scoped to the CALLER's business (the consent's reference), whatever person and app it names.
  "lib/ai-connections/actions.ts#fetchAiConnections": { call: () => fetchAiConnections() },
  "lib/ai-connections/actions.ts#disconnectAi": {
    call: (a) => disconnectAi({ clientId: a.aiClientId, userId: a.ownerA }),
    verify: async (a) => (await db().select({ id: oauthConsents.id }).from(oauthConsents).where(eq(oauthConsents.clientId, a.aiClientId))).length === 1,
  },
  "lib/account/actions.ts#closeBusiness": { reason: "closes the caller's OWN business (owner only, its typed name); takes no id - db:verify:account walks it" },
  // Take no id: the caller's own business's counts and last download. B's must hold nothing of A's.
  // The preview is counts and the business's name, which an id scan cannot judge: it must name the
  // CALLER's business, never A's ("סטודיו א …", lib/db/isolation/fixture.ts) — A's own call flips it.
  "lib/account/actions.ts#fetchClosePreview": {
    call: () => fetchClosePreview(),
    expect: (r) => r instanceof Error || !String((r as { name?: unknown } | null)?.name ?? "").startsWith("סטודיו א "),
  },
  "lib/account/actions.ts#fetchLastExport": {
    call: () => fetchLastExport(),
    control: "takes no id at all - the caller's own audit log, and the fixture downloads nothing, so A's call is null too; fetchAuditLog's case holds the log's scope",
  },
  "lib/account/actions.ts#reopenBusiness": { reason: "reopens the caller's OWN closed business; takes no id - db:verify:account walks it" },
  "lib/auth/actions.ts#deleteMyAccount": { reason: "deletes the caller's OWN account through Better Auth's delete-user (password or a fresh session); takes no id - db:verify:account walks it" },
  "lib/auth/actions.ts#changePassword": { reason: `${CREDENTIALS}; the caller's own, checked against the current password` },
  "lib/auth/actions.ts#requestPasswordReset": { reason: `${CREDENTIALS}; answers the same whether or not the address exists` },
  "lib/auth/actions.ts#resetPassword": { reason: `${CREDENTIALS}; the reset token names the person` },
  "lib/auth/actions.ts#currentUser": { call: () => currentUser() },
  "lib/auth/actions.ts#requestEmailChange": { reason: `${CREDENTIALS}; the caller's own address, password-checked - db:verify:two-step walks it` },
  // Two-step sign-in (EVE-49): the caller's own second step; db:verify:two-step walks each one.
  "lib/auth/two-factor-actions.ts#startTwoStep": { reason: `${CREDENTIALS}; the caller's own second step` },
  "lib/auth/two-factor-actions.ts#confirmTwoStep": { reason: `${CREDENTIALS}; the caller's own second step` },
  "lib/auth/two-factor-actions.ts#startEmailTwoStep": { reason: `${CREDENTIALS}; a code to the caller's own address; takes no input` },
  "lib/auth/two-factor-actions.ts#confirmEmailTwoStep": { reason: `${CREDENTIALS}; the caller's own second step` },
  "lib/auth/two-factor-actions.ts#sendCodeAgain": { reason: `${CREDENTIALS}; the pending sign-in's signed cookie names the person` },
  "lib/auth/two-factor-actions.ts#sendCodeAgainFromForm": { reason: `${CREDENTIALS}; a form post that redirects` },
  "lib/auth/two-factor-actions.ts#stopTwoStep": { reason: `${CREDENTIALS}; the caller's own second step` },
  "lib/auth/two-factor-actions.ts#newBackupCodes": { reason: `${CREDENTIALS}; the caller's own second step` },
  "lib/auth/two-factor-actions.ts#signInCode": { reason: `${CREDENTIALS}; the pending sign-in's signed cookie names the person` },
  "lib/auth/two-factor-actions.ts#twoStepFacts": { reason: "the caller's own second step: a date and a count; takes no id" },
  "lib/auth/two-factor-actions.ts#signInCodeFromForm": { reason: `${CREDENTIALS}; a form post that redirects` },

  // ── the waitlist (lib/access/): the PLATFORM's desk, operator-only. Nobody in this run is on
  // OPERATOR_EMAILS, so every call must be refused — B's and A's alike ──
  "lib/access/actions.ts#fetchAccessAdmin": { call: () => fetchAccessAdmin(), expect: (r) => r instanceof Error, control: OPERATOR_ONLY },
  "lib/access/actions.ts#approveAccess": { call: (a) => approveAccess(a.memberA), expect: (r) => r instanceof Error, control: OPERATOR_ONLY },
  "lib/access/actions.ts#setWaitlistOpen": { call: () => setWaitlistOpen(true), expect: (r) => r instanceof Error, control: OPERATOR_ONLY },

  // ── the team ──
  "lib/team/actions.ts#fetchMembers": { call: () => fetchMembers() },
  // Keyed by user id: none of A's people may appear in B's answer.
  "lib/team/actions.ts#fetchTeamLoad": { call: () => fetchTeamLoad(), expect: (r, a) => isErr(r) || !JSON.stringify(r).includes(a.memberA) },
  // Takes no id: the caller's own business's log. B's must hold nothing of A's (EVE-52).
  "lib/audit/actions.ts#fetchAuditLog": { call: () => fetchAuditLog() },
  "lib/team/actions.ts#fetchCurrentMember": { call: () => fetchCurrentMember() },
  "lib/team/actions.ts#inviteMember": { call: () => inviteMember("B", stray("member"), "designer" as never) },
  "lib/team/actions.ts#regenerateInvite": { call: (a) => regenerateInvite(a.pendingMemberA) },
  "lib/team/actions.ts#emailInvite": {
    call: (a) => emailInvite(a.pendingMemberA, "x"),
    control: "mail is off in this run, so even A's call stops at the mail settings; the member is then read only within the caller's organisation (lib/team/actions.ts, users.organizationId = actor's) - not exercised here",
  },
  // "crew": a role an owner may set (owner is refused to everyone, which would prove nothing).
  "lib/team/actions.ts#setMemberRole": { call: (a) => setMemberRole(a.memberA, "crew" as never) },
  "lib/team/actions.ts#removeMember": { call: (a) => removeMember(a.memberA) },
  "lib/team/actions.ts#updateMyName": { call: () => updateMyName("B") },

  // ── notifications ──
  "lib/notifications/actions.ts#fetchNotifications": { call: () => fetchNotifications() },
  "lib/notifications/actions.ts#markNotificationsRead": { call: (a) => markNotificationsRead(a.notificationIds) },
  // Takes no id: the caller's OWN email switches (EVE-36), keyed by the session's user and nothing else.
  "lib/notifications/settings-actions.ts#fetchEmailSettings": {
    call: () => fetchEmailSettings(),
    control: "takes no id at all: it reads the caller's own notification_settings row by session.userId, so there is nothing of A's to name",
  },
  "lib/notifications/settings-actions.ts#setEmailGroup": {
    call: () => setEmailGroup("orders", false),
    control: "takes no id at all: it writes the caller's own notification_settings row by session.userId, so there is nothing of A's to name",
  },

  // ── Google: every call is about the caller's OWN connection, takes no id — and Google is off here ──
  "lib/google/actions.ts#fetchGoogleStatus": { call: () => fetchGoogleStatus(), control: GOOGLE },
  "lib/google/actions.ts#startGoogleConnect": { call: () => startGoogleConnect(), control: GOOGLE },
  "lib/google/actions.ts#disconnectGoogle": { call: () => disconnectGoogle(), control: GOOGLE },
  "lib/google/actions.ts#setGoogleDirections": { call: () => setGoogleDirections(true, true), control: GOOGLE },
  "lib/google/actions.ts#syncGoogleNow": { call: () => syncGoogleNow(), control: GOOGLE },
  "lib/google/actions.ts#fetchGoogleBusy": { call: () => fetchGoogleBusy("2027-01-01", "2027-02-01"), control: GOOGLE },

  // ── settings: the caller's own row; reads must not be A's ──
  "lib/settings/actions.ts#fetchSettings": { call: () => fetchSettings(), expect: notAs },
  "lib/settings/actions.ts#saveSettings": { call: async () => saveSettings(await fetchSettings()), expect: notAs },
  "lib/settings/actions.ts#saveDocStyle": { call: () => saveDocStyle({}) },
  // A's own LOGO file as B's logo (EVE-173): refused, A's file untouched. As A it becomes A's logo — a
  // file uploaded as a logo, since the letterhead refuses any other kind (a gallery photo would throw
  // for A too, and the control would prove nothing).
  "lib/settings/actions.ts#saveLetterheadImage": { call: (a) => saveLetterheadImage("logo", `/api/files/${a.logoKey}`), verify: async (a) => existsSync(a.logoPath) },
  // A's flow has no gallery stage; the default (B's) does.
  "lib/settings/actions.ts#fetchMeetingFlow": { call: () => fetchMeetingFlow(), expect: (r) => isErr(r) || JSON.stringify(r).includes("gallery") },
  "lib/settings/actions.ts#saveMeetingFlow": { call: async () => saveMeetingFlow(await fetchMeetingFlow()) },
  "lib/settings/actions.ts#resetMeetingFlow": { call: () => resetMeetingFlow() },
  // A set its first checkpoint to 77 days; nobody else's says so.
  "lib/settings/actions.ts#fetchCheckpointOffsets": { call: () => fetchCheckpointOffsets(), expect: (r) => isErr(r) || !JSON.stringify(r).includes('"zones":77') },
  "lib/settings/actions.ts#saveCheckpointOffsets": { call: () => saveCheckpointOffsets({}) },
  "lib/settings/actions.ts#resetCheckpointOffsets": { call: () => resetCheckpointOffsets() },
  // A waits 23 days for a quote's answer; nobody else does.
  "lib/settings/actions.ts#fetchSetupRules": { call: () => fetchSetupRules(), expect: (r) => isErr(r) || !JSON.stringify(r).includes('"quoteWaitDays":23') },
  "lib/settings/actions.ts#saveSetupRules": { call: () => saveSetupRules({}) },
  // A rails its stages above 777 mm; nobody else does.
  "lib/settings/actions.ts#fetchStageRules": { call: () => fetchStageRules(), expect: (r) => isErr(r) || !JSON.stringify(r).includes("777") },
  "lib/settings/actions.ts#saveStageRules": { call: () => saveStageRules({}) },
  "lib/settings/actions.ts#fetchStageTemplates": { call: () => fetchStageTemplates(), control: `${OWN_SETTINGS}; neither A nor B has a stage template` },
  "lib/settings/actions.ts#saveStageTemplate": { call: () => saveStageTemplate({ name: "B" }), control: `${OWN_SETTINGS}; a template with no stage is refused to everyone` },
  "lib/settings/actions.ts#deleteStageTemplate": { call: () => deleteStageTemplate("00000000-0000-4000-8000-000000000000") },
  // A saved #a1b2c3 among its colours (EVE-142); nobody else has.
  "lib/colour/actions.ts#fetchSavedColours": { call: () => fetchSavedColours(), expect: (r) => isErr(r) || !JSON.stringify(r).includes("#a1b2c3") },
  "lib/colour/actions.ts#addSavedColour": { call: () => addSavedColour({ hex: "#0b0c0d", name: "B" }) },
  // B taking #a1b2c3 off ITS list must leave A's list holding it.
  "lib/colour/actions.ts#removeSavedColour": {
    call: () => removeSavedColour("#a1b2c3"),
    verify: async (a) => JSON.stringify((await db().select({ c: studioSettings.savedColours }).from(studioSettings).where(eq(studioSettings.organizationId, a.orgA)))[0]?.c ?? null).includes("#a1b2c3"),
  },

  // ── files: a key's first segment is its organisation, minted by the server from B's session ──
  "lib/files/actions.ts#requestUpload": { call: () => requestUpload({ kind: "gallery", contentType: "image/jpeg", size: 10 }) },
  "lib/files/actions.ts#fileStorageBackend": { call: () => fileStorageBackend(), control: "which storage this server uses; it takes no id and holds no data" },
};
