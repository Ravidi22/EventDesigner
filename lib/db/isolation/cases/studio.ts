// The studio's own work: events, drawings, quotes, outputs, the 3D scene, production, proposals,
// gallery and diary. Every call is B's studio owner with A's ids.
import { fetchActiveEvent, fetchEvent, fetchEventFootprint, fetchEvents, confirmEvent, deleteEvent, markEventLost, patchEvent, saveEventShades, saveSetupDay, reachStep, reopenEvent, saveEvent } from "@/lib/events/actions";
import { canEmailClients, emailClientInvite, fetchEventClients, regenerateClientInvite, setEventClientRole, shareEventWithClient, unshareEventClient } from "@/lib/events/client-actions";
import { fetchEventWorkspace } from "@/lib/events/workspace";
import { clearDocument, fetchDocument, saveDocument, sealDocument } from "@/lib/studio/actions";
import { deleteLibraryItem, fetchLibrary, renameLibraryItem, saveLibraryItem } from "@/lib/catalog/library-actions";
import { deleteSketchTemplate, fetchSketchTemplateContent, fetchSketchTemplates, saveSketchTemplate, seedEventDocument, setSketchPhoto } from "@/lib/studio/sketch-actions";
import { fetchIssuedQuote, fetchQuoteDraft, fetchQuoteMail, issueQuote, saveQuoteDraft } from "@/lib/quotes/actions";
import { DEFAULT_LAYOUT } from "@/lib/quotes/layout";
import { readQuoteDraft } from "@/lib/quotes/draft-write";
import { fetchExports, fetchNextExportNumber, fetchSpares, recordExport, saveSpare } from "@/lib/outputs/actions";
import { fetchSceneLinks, fetchSceneSettings, mintSceneLink, revokeSceneLink, saveSceneSettings } from "@/lib/scene/actions";
import { fetchEventProduction, fetchLoadIn, fetchRunway, fetchStockElsewhere, setEventCrew } from "@/lib/production/actions";
import { addComment, deleteComment, editComment, fetchComments, replyToComment, resolveComment } from "@/lib/comments/actions";
import { fetchPendingProposals, fetchSubmittedProposal, resolveProposal } from "@/lib/proposals/actions";
import { deletePresentation, fetchFolder, fetchImages, fetchPresentations, saveImage, saveImagesBatch, savePresentation, toggleLike } from "@/lib/gallery/actions";
import { deleteAppointment, fetchAppointments, saveAppointment, setAppointmentDone } from "@/lib/appointments/actions";
import { fetchClientMessages, fetchEventMessages, setClientMessage, setEventMessagesStopped } from "@/lib/client-messages/actions";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { Cases } from "./types";

const EMPTY = { calibration: { mmPerUnit: 1 }, tables: [], placements: [] } as unknown as DesignDocumentContent;
/** A drawing with one thing on it (an empty one is refused as a template by everyone). Its variant is
 *  a fresh id, so B's own template points at nothing of A's. */
const SOMETHING = {
  calibration: { mmPerUnit: 1 },
  tables: [],
  placements: [{ id: "p-1", variantId: "00000000-0000-4000-8000-0000000000aa", layer: "floor", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1 }],
} as unknown as DesignDocumentContent;
const stray = (who: string) => `isolation-stray-${who}-${Date.now()}@example.test`;
const isError = (r: unknown) => r instanceof Error || (!!r && typeof r === "object" && typeof (r as { error?: unknown }).error === "string");
/** A count an outsider may get: nothing, an error, or zero of everything. */
const noCounts = (r: unknown) => isError(r) || r === null || r === undefined || !/[1-9]/.test(JSON.stringify(r));

export const STUDIO_CASES: Cases = {
  // ── events ──
  "lib/events/actions.ts#fetchEvents": { call: () => fetchEvents() },
  "lib/events/actions.ts#fetchEvent": { call: (a) => fetchEvent(a.eventId) },
  "lib/events/actions.ts#fetchActiveEvent": { call: (a) => fetchActiveEvent(a.eventId) },
  "lib/events/actions.ts#saveEvent": { call: (a) => saveEvent({ ...a.event, clientName: "B was here" }) },
  "lib/events/actions.ts#patchEvent": { call: (a) => patchEvent(a.eventId, { clientName: "B was here" } as never) },
  "lib/events/actions.ts#saveSetupDay": { call: (a) => saveSetupDay(a.eventId, { loadTime: "04:00", transport: "B was here" }) },
  "lib/events/actions.ts#saveEventShades": { call: (a) => saveEventShades(a.eventId, ["B was here"]) },
  // The bare event: A's main one holds billing documents, which even A may not delete.
  "lib/events/actions.ts#deleteEvent": { call: (a) => deleteEvent(a.bareEventId) },
  "lib/events/actions.ts#fetchEventFootprint": { call: (a) => fetchEventFootprint(a.eventId), expect: noCounts },
  "lib/events/actions.ts#reachStep": { call: (a) => reachStep(a.eventId, 4) },
  "lib/events/actions.ts#confirmEvent": { call: (a) => confirmEvent(a.eventId) },
  "lib/events/actions.ts#markEventLost": { call: (a) => markEventLost(a.eventId) },
  "lib/events/actions.ts#reopenEvent": { call: (a) => reopenEvent(a.eventId) },
  "lib/events/workspace.ts#fetchEventWorkspace": { call: (a) => fetchEventWorkspace(a.eventId) },

  // ── the automatic client messages ──
  "lib/client-messages/actions.ts#fetchClientMessages": { call: () => fetchClientMessages() },
  "lib/client-messages/actions.ts#setClientMessage": { call: () => setClientMessage("quote", { on: true }) },
  "lib/client-messages/actions.ts#fetchEventMessages": { call: (a) => fetchEventMessages(a.eventId) },
  "lib/client-messages/actions.ts#setEventMessagesStopped": { call: (a) => setEventMessagesStopped(a.eventId, true) },

  // ── an event's clients ──
  "lib/events/client-actions.ts#fetchEventClients": { call: (a) => fetchEventClients(a.eventId) },
  "lib/events/client-actions.ts#canEmailClients": {
    call: () => canEmailClients(),
    control: "whether THIS server can send mail (off in this run); it takes no id and holds no data",
  },
  "lib/events/client-actions.ts#shareEventWithClient": { call: (a) => shareEventWithClient(a.eventId, { name: "B", email: stray("share") }) },
  "lib/events/client-actions.ts#regenerateClientInvite": { call: (a) => regenerateClientInvite(a.eventId, a.clientC) },
  "lib/events/client-actions.ts#emailClientInvite": {
    call: (a) => emailClientInvite(a.eventId, a.clientC, "x"),
    control: "mail is off in this run, so even A's call stops there - but the event's ownership (ownEvent) is checked BEFORE the mail settings, so B's refusal is the tenancy check",
  },
  "lib/events/client-actions.ts#setEventClientRole": { call: (a) => setEventClientRole(a.eventId, a.clientC, "viewer" as never) },
  "lib/events/client-actions.ts#unshareEventClient": { call: (a) => unshareEventClient(a.eventId, a.clientC) },

  // ── the drawing and saved sketches ──
  "lib/studio/actions.ts#fetchDocument": { call: (a) => fetchDocument(a.eventId) },
  "lib/studio/actions.ts#saveDocument": { call: (a) => saveDocument(a.eventId, EMPTY) },
  "lib/studio/actions.ts#sealDocument": { call: (a) => sealDocument(a.eventId) },
  // Empties the drawing it is given, so it runs LAST in the control pass (`ENDS`, verify-isolation.ts):
  // A's drawing is what fetchDocument's positive control has to get back.
  "lib/studio/actions.ts#clearDocument": { call: (a) => clearDocument(a.eventId) },
  "lib/studio/sketch-actions.ts#fetchSketchTemplates": { call: () => fetchSketchTemplates() },
  "lib/studio/sketch-actions.ts#saveSketchTemplate": {
    call: (a) => saveSketchTemplate({ name: "B", venueId: a.venueId, content: SOMETHING }),
    allow: (a) => [a.venueId],
    reason: "B may pin its OWN sketch to A's venue - every business opens every venue's plan",
  },
  "lib/studio/sketch-actions.ts#deleteSketchTemplate": { call: (a) => deleteSketchTemplate(a.sketchTemplateId) },
  "lib/studio/sketch-actions.ts#setSketchPhoto": { call: (a) => setSketchPhoto(a.sketchTemplateId, "https://example.test/x.jpg") },
  "lib/studio/sketch-actions.ts#fetchSketchTemplateContent": { call: (a) => fetchSketchTemplateContent(a.sketchTemplateId) },
  // The bare event: an event that already has a drawing is never seeded over, even by A.
  "lib/studio/sketch-actions.ts#seedEventDocument": { call: (a) => seedEventDocument(a.bareEventId, a.sketchTemplateId, 1) },

  // ── the library ──
  "lib/catalog/library-actions.ts#fetchLibrary": { call: () => fetchLibrary() },
  // B saves its OWN entry: nothing of A's is named, so nothing is allowed — the scan proves A's id is absent.
  "lib/catalog/library-actions.ts#saveLibraryItem": { call: () => saveLibraryItem({ name: "B", data: { kind: "finish", finish: { colour: "#112233" } } }) },
  "lib/catalog/library-actions.ts#renameLibraryItem": { call: (a) => renameLibraryItem(a.libraryItemId, "B") },
  "lib/catalog/library-actions.ts#deleteLibraryItem": { call: (a) => deleteLibraryItem(a.libraryItemId) },

  // ── quotes ──
  "lib/quotes/actions.ts#fetchIssuedQuote": { call: (a) => fetchIssuedQuote(a.eventId) },
  "lib/quotes/actions.ts#fetchQuoteDraft": { call: (a) => fetchQuoteDraft(a.eventId) },
  "lib/quotes/actions.ts#fetchQuoteMail": { call: (a) => fetchQuoteMail(a.eventId) },
  // At the draft's CURRENT revision (read by the harness, not the caller), so A's own call lands and
  // B's refusal is the ownership check, not a stale revision.
  "lib/quotes/actions.ts#saveQuoteDraft": {
    call: async (a) => saveQuoteDraft(a.eventId, { ...DEFAULT_LAYOUT, paletteNote: "B" }, (await readQuoteDraft(a.orgA, a.eventId))?.revision ?? ""),
  },
  // At the draft's current revision too, so A's control issues and B's refusal is the ownership check.
  "lib/quotes/actions.ts#issueQuote": {
    call: async (a) => issueQuote(a.eventId, { layout: DEFAULT_LAYOUT, total: 1, discount: 0 } as never, (await readQuoteDraft(a.orgA, a.eventId))?.revision ?? ""),
  },

  // ── outputs ──
  "lib/outputs/actions.ts#fetchSpares": { call: (a) => fetchSpares(a.eventId) },
  "lib/outputs/actions.ts#saveSpare": { call: (a) => saveSpare(a.eventId, a.variantId, 9) },
  // A has one export, so its next number is 2: an outsider must not learn it.
  "lib/outputs/actions.ts#fetchNextExportNumber": { call: (a) => fetchNextExportNumber(a.eventId), expect: (r) => isError(r) || r !== 2 },
  "lib/outputs/actions.ts#recordExport": { call: (a) => recordExport(a.eventId, "quote" as never) },
  "lib/outputs/actions.ts#fetchExports": { call: (a) => fetchExports(a.eventId), expect: (r) => isError(r) || (Array.isArray(r) && r.length === 0) },

  // ── the 3D scene ──
  // A's settings turn the place settings off; an outsider must not read that.
  "lib/scene/actions.ts#fetchSceneSettings": { call: (a) => fetchSceneSettings(a.eventId), expect: (r) => isError(r) || (r as { tableware?: unknown })?.tableware !== false },
  "lib/scene/actions.ts#saveSceneSettings": { call: (a) => saveSceneSettings(a.eventId, { tableware: true }) },
  "lib/scene/actions.ts#fetchSceneLinks": { call: (a) => fetchSceneLinks(a.eventId) },
  "lib/scene/actions.ts#mintSceneLink": { call: (a) => mintSceneLink(a.eventId) },
  "lib/scene/actions.ts#revokeSceneLink": { call: (a) => revokeSceneLink(a.eventId, a.sceneLinkId) },

  // ── production ──
  "lib/production/actions.ts#fetchRunway": { call: () => fetchRunway() },
  // An empty crew: A's member is already on it, so naming them again would change nothing even for A.
  "lib/production/actions.ts#setEventCrew": { call: (a) => setEventCrew(a.eventId, []) },
  "lib/production/actions.ts#fetchEventProduction": { call: (a) => fetchEventProduction(a.eventId) },
  "lib/production/actions.ts#fetchStockElsewhere": { call: (a) => fetchStockElsewhere(a.eventId) },
  "lib/production/actions.ts#fetchLoadIn": { call: (a) => fetchLoadIn(a.eventId) },

  // ── a client's proposals ──
  "lib/proposals/actions.ts#fetchSubmittedProposal": { call: (a) => fetchSubmittedProposal(a.eventId) },
  "lib/proposals/actions.ts#fetchPendingProposals": { call: () => fetchPendingProposals() },
  "lib/proposals/actions.ts#resolveProposal": { call: (a) => resolveProposal(a.proposalId, { accept: [], force: [] } as never) },

  // ── comments pinned to the sketch (both sides read and write them; delete last) ──
  "lib/comments/actions.ts#fetchComments": { as: "clientB", call: (a) => fetchComments(a.eventId) },
  "lib/comments/actions.ts#addComment": { as: "clientB", call: (a) => addComment(a.draftEventId, { at: { x: 1, y: 1 } }, "B was here") },
  "lib/comments/actions.ts#replyToComment": { call: (a) => replyToComment(a.eventId, a.commentId, "B was here") },
  "lib/comments/actions.ts#editComment": { as: "clientB", call: (a) => editComment(a.draftEventId, a.clientCommentId, "B was here") },
  "lib/comments/actions.ts#resolveComment": { call: (a) => resolveComment(a.eventId, a.commentId, true) },
  "lib/comments/actions.ts#deleteComment": { call: (a) => deleteComment(a.eventId, a.commentId) },

  // ── gallery ──
  "lib/gallery/actions.ts#fetchImages": { call: () => fetchImages() },
  "lib/gallery/actions.ts#saveImage": { call: (a) => saveImage({ ...a.image, name: "B was here" }) },
  "lib/gallery/actions.ts#saveImagesBatch": { call: (a) => saveImagesBatch([{ ...a.image, name: "B was here" }]) },
  "lib/gallery/actions.ts#fetchPresentations": { call: () => fetchPresentations() },
  "lib/gallery/actions.ts#savePresentation": { call: (a) => savePresentation({ ...a.presentation, name: "B was here" }) },
  "lib/gallery/actions.ts#deletePresentation": { call: (a) => deletePresentation(a.presentation.id) },
  "lib/gallery/actions.ts#fetchFolder": { call: (a) => fetchFolder(a.eventId) },
  "lib/gallery/actions.ts#toggleLike": { call: (a) => toggleLike(a.eventId, a.image.id) },

  // ── the diary ──
  "lib/appointments/actions.ts#fetchAppointments": { call: () => fetchAppointments() },
  "lib/appointments/actions.ts#saveAppointment": { call: (a) => saveAppointment({ ...a.appointment, clientName: "B was here" }) },
  "lib/appointments/actions.ts#setAppointmentDone": { call: (a) => setAppointmentDone(a.appointment.id, true) },
  "lib/appointments/actions.ts#deleteAppointment": { call: (a) => deleteAppointment(a.appointment.id) },
};
