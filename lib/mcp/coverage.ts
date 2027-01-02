// What an AI app can do of everything Eve does (EVE-211, spec
// docs/superpowers/specs/2026-12-29-flower-areas-and-mcp-coverage-design.md §9). Two lists: every action
// of the drawing (lib/design-document/actions.ts) and every server action, each with ONE row:
//
//   { tools: [...] }      these tools do it. `via` names the plain function or the equal action they use
//                         when the action itself is not what they call; `missing` a part they do not reach.
//   { why, note }         not for an AI: a reason from the closed list below, and what it means here.
//   { gap: "EVE-…" }      it should have a tool and has none yet. The Jira key is the round that adds it.
//
// `npm run check:mcp-coverage` (./coverage.check.ts, rules in ./coverage-rules.ts) fails when an action
// has no row, a row names no action, or a row is not true. Nothing in the app imports this file.
import type { Action } from "@/lib/design-document/actions";
import type { ToolName } from "./tools";

/** Why an action is not for an AI. Closed: a new reason is a decision, taken in a PR that says so. */
export const REASONS = {
  person: "a person's decision",
  account: "sign-in and accounts",
  other: "another business or the client",
  venue: "the venue is read-only",
  screen: "screen plumbing",
  hand: "drawn by hand",
  superseded: "superseded: another tool gives the same result",
} as const;
export type Reason = keyof typeof REASONS;

export type Coverage<Tool extends string = ToolName> =
  | { tools: readonly Tool[]; via?: string; missing?: { gap: string; note: string } }
  | { why: Reason; note: string }
  | { gap: string; note?: string };

/** How many gaps there may be, `missing` parts included. None since EVE-224: an action that
 *  arrives with no tool and no reason is written `{ gap: "EVE-…", note }`, and this is raised in a PR that
 *  says why. */
export const GAP_MAX = 0;

const tools = (names: readonly ToolName[], via?: string): Coverage => (via ? { tools: names, via } : { tools: names });
const why = (reason: Reason, note: string): Coverage => ({ why: reason, note });

// ── The drawing ─────────────────────────────────────────────────────────────────────────────────

const STAGE = "A stage is drawn whole by draw_stage; its sides, seats and later changes are the person's.";
const RUG = "A rug is laid to its shape by draw_rug; bending it, its print and a cover are the person's.";
const CURTAIN = "Part of a curtain or a rod, which the person draws (round 2, D4).";

export const REDUCER_COVERAGE: Record<Action["type"], Coverage> = {
  // Sent by a tool.
  addTable: tools(["place_items", "place_sketch_tables"]),
  addPlacement: tools(["place_items", "draw_flower_area", "draw_stage", "draw_rug"]),
  removeTable: tools(["remove_items"]),
  removePlacement: tools(["remove_items", "dress_tables"]),
  moveMany: tools(["move_items"]),
  applyToTables: tools(["dress_tables"]),
  hangOverTables: tools(["dress_tables"]),
  setTableChair: tools(["place_items", "dress_tables", "place_sketch_tables"]),
  setTableSetting: tools(["dress_tables"]),
  resizePlacement: tools(["set_item_measures"], "ownMeasureActions"),
  setPlacementHeight: tools(["set_item_measures", "draw_flower_area", "set_flower_area"], "ownMeasureActions"),
  setPlacementDensity: tools(["set_flower_area"]),
  setPlacementOutline: tools(["set_flower_area"]), // a flower area's. A rug's is drawn by the person (round 2, D4)
  setPlacementScale: tools(["set_item_measures"], "ownMeasureActions"),

  // The same result by another action.
  moveTable: tools(["move_items"], "moveMany"),
  movePlacement: tools(["move_items"], "moveMany"),
  setPlacementQuantity: tools(["dress_tables"], "applyToTables"), // on a table
  setPlacementSpread: tools(["dress_tables"], "applyToTables"), // on a table

  // Dressing.
  arrangeDressing: tools(["arrange_table"], "dressSurface"),
  arrangeOnTables: tools(["arrange_table"], "dressSurface"),
  resetDressing: tools(["arrange_table"]),
  copyDressing: tools(["apply_table_design"], "unitDressingActions"),
  wearItems: tools(["apply_table_design"], "unitDressingActions"),
  setPlacementVessel: tools(["edit_items"]),
  setPlacementHang: tools(["draw_flower_area", "set_flower_area", "edit_items"]),

  // Tables.
  renumberTable: tools(["number_tables"], "renumberActions"),
  setTablesNumbered: tools(["number_tables"]),
  setTablesReserve: tools(["number_tables"]),
  retypeTable: tools(["edit_tables"], "retypeActions"),
  resizeTable: tools(["edit_tables"]),
  rotateTable: tools(["turn_items"], "faceActions"),
  setTableBlockedSides: why("hand", "Which sides of a table have no chairs, picked on the plan."),
  setTableHeight: tools(["edit_tables"], "tableHeightActions"),
  setTableSeated: tools(["edit_tables"]),
  setTableSeats: tools(["edit_tables"], "seatActions"),
  styleTable: why("superseded", "One table's look at a time. edit_tables changes the same through patchTableStyles."),
  patchTableStyles: tools(["edit_tables"]),
  group: tools(["group_items"], "groupAction"),
  ungroup: tools(["group_items"], "ungroupActions"),
  renumberGroup: tools(["number_tables"], "renumberActions"),

  // Items.
  mirrorMany: tools(["turn_items"], "mirrorAction"),
  rotateMany: tools(["turn_items"], "faceActions"),
  rotatePlacement: tools(["turn_items"], "faceActions"),
  setLocked: why("person", "Pinning says what nobody may move, an AI included. The tools leave pinned things alone."),
  restack: tools(["edit_items"], "restackAction"),
  setChairRows: tools(["edit_items"], "chairRowsAction"),
  setPlacementVariant: tools(["set_flower_area", "edit_items"]),
  setPlacementOver: tools(["edit_items"]),
  setPlacementSeating: tools(["edit_items"]),
  composite: tools(["place_items"], "clipActions"),
  uncomposite: tools(["group_items"]),

  // Stages, rugs, drapes and edges.
  setPlacementStage: why("hand", STAGE),
  setPlacementClimb: why("hand", STAGE),
  setPlacementBench: why("hand", STAGE),
  setPlacementPerch: why("hand", STAGE),
  setPlacementEdgeSides: why("hand", "Which sides a table's edging runs along, picked on the plan."),
  setKantBlockSides: why("hand", "Which sides of a block its edging runs along, picked on the plan."),
  setPlacementCloth: why("hand", "The parts of a cloth, picked on the drawing. dress_tables lays the cloth itself."),
  setPlacementBorder: why("hand", "The contour of a rug or a cloth, picked on the drawing."),
  setPlacementAisle: why("hand", "An aisle is drawn by the person (round 2, D4)."),
  setPlacementCover: why("hand", RUG),
  setPlacementBows: why("hand", RUG),
  setPlacementCorners: why("hand", RUG),
  setPlacementPrint: why("hand", RUG),
  setPlacementPrintImage: why("hand", RUG),
  setPlacementRail: why("hand", CURTAIN),
  setPlacementSpan: why("hand", CURTAIN),
  setPlacementTie: why("hand", CURTAIN),

  // The venue's fixtures, moved for this event alone.
  setClearArea: tools(["place_items"]),
  removeClearArea: tools(["remove_items"]),
  arrangeFeature: tools(["arrange_venue_fixtures"], "arrangeFeatures"),
  arrangeFeatures: tools(["arrange_venue_fixtures"]),
  removeFeatures: tools(["arrange_venue_fixtures"]),
  resetFeature: tools(["arrange_venue_fixtures"]),
  restoreFeatures: tools(["arrange_venue_fixtures"]),

  loadDocument: tools(["load_saved_sketch"]),
};

// ── The server actions ──────────────────────────────────────────────────────────────────────────

const OPERATOR = "Eve's own operator screens, not a business's work.";
const ACCOUNT = "The business's own account and its closing, by its owner.";
const SIGN_IN = "A person signing in or changing how they do.";
const TEAM = "Who is in the business and what they may do.";
const FISCAL = "A numbered document with legal weight. A person issues it and marks it.";
const FISCAL_READ = "Billing and bank details, read on their own screens by the people who handle them.";
const CLIENT = "The client's own side of an event, which no AI connection signs in to.";
const SHARING = "Decides what a client sees and who is invited, and mails them.";
const LINK = "Between a venue and a designer: two businesses agreeing.";
const HOSTING = "A venue business's own work. A venue cannot connect an AI app.";
const SETTINGS = "How the business works for everyone in it, set on its own screen.";
const SETTINGS_READ = "Read by the screens that follow this setting.";
const LIBRARY = "Shapes and finishes kept from the item editor, where they are drawn.";
const COLOURS = "The colour picker's own list of saved colours.";
const PHOTOS = "Photographs picked by eye for a presentation.";
const PHOTOS_READ = "Feeds the gallery and its pickers, which show pictures.";
const VENUE = "A venue's plan and who may open it are changed on /halls alone (round 2, D3).";
const BELL = "The signed-in person's own bell and mail settings.";
const GOOGLE = "The person's own Google Calendar connection.";
const HALL = "The linked venue's side of the guest list. A venue cannot connect an AI app.";
const GUEST_LIST = "No tool deletes from the guest list: a party or a category goes by a person's hand.";
const DELETES = "Deletes for good. No tool deletes a business's record.";
const MONEY = "What the business pays and what it keeps. An AI app is never shown a cost or a margin (round 1, DECIDE-7).";
const EVERY_DESIGN_READ: readonly ToolName[] = ["get_event_design", "get_packing_list", "get_quote"];
const EVERY_DESIGN_WRITE: readonly ToolName[] = ["place_items", "dress_tables", "move_items", "remove_items", "set_item_measures"];

export const SERVER_COVERAGE: Record<string, Coverage> = {
  // Sign-in, accounts, team, admin, audit, AI connections.
  "lib/access/actions.ts#approveAccess": why("account", OPERATOR),
  "lib/access/actions.ts#fetchAccessAdmin": why("account", OPERATOR),
  "lib/access/actions.ts#setWaitlistOpen": why("account", OPERATOR),
  "lib/account/actions.ts#closeBusiness": why("account", ACCOUNT),
  "lib/account/actions.ts#fetchClosePreview": why("account", ACCOUNT),
  "lib/account/actions.ts#fetchLastExport": why("account", ACCOUNT),
  "lib/account/actions.ts#reopenBusiness": why("account", ACCOUNT),
  "lib/admin/actions.ts#disablePerson": why("account", OPERATOR),
  "lib/admin/actions.ts#endView": why("account", OPERATOR),
  "lib/admin/actions.ts#fetchBusiness": why("account", OPERATOR),
  "lib/admin/actions.ts#fetchBusinesses": why("account", OPERATOR),
  "lib/admin/actions.ts#fetchPeople": why("account", OPERATOR),
  "lib/admin/actions.ts#fetchStorage": why("account", OPERATOR),
  "lib/admin/actions.ts#fetchViews": why("account", OPERATOR),
  "lib/admin/actions.ts#resendVerification": why("account", OPERATOR),
  "lib/admin/actions.ts#restorePerson": why("account", OPERATOR),
  "lib/admin/actions.ts#startView": why("account", OPERATOR),
  "lib/ai-connections/actions.ts#decideConnection": why("account", "Approving an AI app is what a person does before it can act at all."),
  "lib/ai-connections/actions.ts#disconnectAi": why("account", "Ending an AI connection is the person's, never the app's."),
  "lib/ai-connections/actions.ts#fetchAiConnections": why("account", "Which AI apps are connected, for the settings screen that ends them."),
  "lib/audit/actions.ts#fetchAuditLog": why("account", "The record of who did what, the AI included. The owner reads it."),
  "lib/auth/actions.ts#acceptInvite": why("account", SIGN_IN),
  "lib/auth/actions.ts#changePassword": why("account", SIGN_IN),
  "lib/auth/actions.ts#completeOnboarding": why("account", SIGN_IN),
  "lib/auth/actions.ts#currentUser": why("account", SIGN_IN),
  "lib/auth/actions.ts#deleteMyAccount": why("account", SIGN_IN),
  "lib/auth/actions.ts#inviteInfo": why("account", SIGN_IN),
  "lib/auth/actions.ts#requestEmailChange": why("account", SIGN_IN),
  "lib/auth/actions.ts#requestPasswordReset": why("account", SIGN_IN),
  "lib/auth/actions.ts#resetPassword": why("account", SIGN_IN),
  "lib/auth/actions.ts#signIn": why("account", SIGN_IN),
  "lib/auth/actions.ts#signInFromForm": why("account", SIGN_IN),
  "lib/auth/actions.ts#signOut": why("account", SIGN_IN),
  "lib/auth/actions.ts#signUp": why("account", SIGN_IN),
  "lib/auth/actions.ts#startGoogleSignIn": why("account", SIGN_IN),
  "lib/auth/actions.ts#startGoogleSignUp": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#confirmEmailTwoStep": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#confirmTwoStep": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#newBackupCodes": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#sendCodeAgain": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#sendCodeAgainFromForm": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#signInCode": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#signInCodeFromForm": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#startEmailTwoStep": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#startTwoStep": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#stopTwoStep": why("account", SIGN_IN),
  "lib/auth/two-factor-actions.ts#twoStepFacts": why("account", SIGN_IN),
  "lib/team/actions.ts#emailInvite": why("account", TEAM),
  "lib/team/actions.ts#fetchCurrentMember": why("account", TEAM),
  "lib/team/actions.ts#fetchMembers": why("account", TEAM),
  "lib/team/actions.ts#fetchTeamLoad": why("account", TEAM),
  "lib/team/actions.ts#inviteMember": why("account", TEAM),
  "lib/team/actions.ts#regenerateInvite": why("account", TEAM),
  "lib/team/actions.ts#removeMember": why("account", TEAM),
  "lib/team/actions.ts#setMemberRole": why("account", TEAM),
  "lib/team/actions.ts#updateMyName": why("account", TEAM),

  // Billing documents and the quote.
  "lib/billing/actions.ts#cancelDocument": why("person", FISCAL),
  "lib/billing/actions.ts#creditDocument": why("person", FISCAL),
  "lib/billing/actions.ts#fetchCollections": why("person", FISCAL_READ),
  "lib/billing/actions.ts#fetchCounters": why("person", FISCAL_READ),
  "lib/billing/actions.ts#fetchDocument": why("person", FISCAL_READ),
  "lib/billing/actions.ts#fetchEventBilling": why("person", FISCAL_READ),
  "lib/billing/actions.ts#fetchLedger": why("person", FISCAL_READ),
  "lib/billing/actions.ts#issueInvoice": why("person", FISCAL),
  "lib/billing/actions.ts#issueOrder": why("person", FISCAL),
  "lib/billing/actions.ts#issuePaymentRequest": why("person", FISCAL),
  "lib/billing/actions.ts#markOriginal": why("person", FISCAL),
  "lib/billing/actions.ts#markSent": why("person", FISCAL),
  "lib/billing/actions.ts#recordPayment": why("person", FISCAL),
  "lib/billing/actions.ts#setAllocationNumber": why("person", FISCAL),
  "lib/billing/actions.ts#setCounterStart": why("person", FISCAL),
  "lib/billing/entity-actions.ts#deleteLegalEntity": why("person", "Whose name and number the documents carry, set by the owner."),
  "lib/billing/entity-actions.ts#fetchEventIssuer": why("person", FISCAL_READ),
  "lib/billing/entity-actions.ts#fetchLegalEntities": why("person", FISCAL_READ),
  "lib/billing/entity-actions.ts#saveLegalEntity": why("person", "Whose name and number the documents carry, set by the owner."),
  "lib/billing/entity-actions.ts#setVenueEntity": why("person", "Whose name and number the documents carry, set by the owner."),
  "lib/client-messages/actions.ts#fetchClientMessages": why("screen", SETTINGS_READ),
  "lib/client-messages/actions.ts#setClientMessage": why("person", "Mails the studio's clients by itself from then on: the owner turns it on."),
  "lib/client-messages/actions.ts#fetchEventMessages": why("screen", "The event card's list of the automatic mails to its client."),
  "lib/client-messages/actions.ts#setEventMessagesStopped": why("person", "Whether a client is mailed by itself is the studio's decision."),
  // The public inquiry form (lib/inquiries).
  "lib/inquiries/actions.ts#sendInquiry": why("person", "A stranger's own form on the studio's website; a connected app acts for the studio."),
  "lib/inquiries/actions.ts#fetchInquiries": why("screen", "Feeds the inquiries screen: people who have no account and did not agree to an AI app."),
  "lib/inquiries/actions.ts#fetchInquiryForm": why("screen", "Feeds the form's own settings."),
  "lib/inquiries/actions.ts#saveInquiryForm": why("person", "Puts the catalog and its prices in front of the public: the owner decides it."),
  "lib/inquiries/actions.ts#closeInquiry": why("person", "Turning a couple down is the studio's decision."),
  "lib/inquiries/actions.ts#deleteInquiry": why("person", "Deletes a person's details for good; no tool deletes."),
  "lib/inquiries/actions.ts#openInquiry": why("person", "The person reads the inquiry and corrects its quantities first. create_event and update_quote_draft do the rest."),
  "lib/inquiries/actions.ts#fetchPhotoConsent": why("screen", "Feeds the supplier's own switch in the settings."),
  "lib/inquiries/actions.ts#savePhotoConsent": why("person", "A supplier's consent to show its photographs to the public."),
  "lib/quotes/actions.ts#fetchIssuedQuote": tools(["get_quote"]),
  "lib/quotes/actions.ts#fetchQuoteMail": why("person", "Sends a price to the client: the person emails the quote."),
  "lib/quotes/actions.ts#fetchQuoteDraft": tools(["get_quote"]),
  "lib/quotes/actions.ts#issueQuote": why("person", "Sends a price to the client. update_quote_draft fills the draft and the person sends it."),
  "lib/quotes/actions.ts#saveQuoteDraft": tools(["update_quote_draft"], "writeQuoteDraft"),

  // The catalog and its library.
  "lib/catalog/actions.ts#fetchCatalogShades": why("screen", "Colour chips for the event form. search_catalog lists each product's shades."),
  "lib/catalog/actions.ts#fetchProducts": tools(["search_catalog", "get_product", "find_duplicates"], "readLiveProducts"),
  "lib/catalog/actions.ts#importProducts": tools(["create_products", "create_flower_mix", "create_arrangement"], "writeNewProducts"),
  "lib/catalog/actions.ts#installStageBasics": why("hand", "The decks the stage tool draws with, added from the tool itself."),
  "lib/catalog/actions.ts#installStageParts": why("hand", "The stage parts its tool draws with, added from the tool itself."),
  "lib/catalog/actions.ts#isPlacedAnywhere": why("screen", "Tells the drawer whether a row will be deleted or archived."),
  "lib/catalog/actions.ts#isStandardProduct": why("screen", "Tells the drawer that a row came with Eve."),
  "lib/catalog/actions.ts#removeProduct": why("person", "No tool deletes or archives a catalog row (EVE-117, DECIDE-4)."),
  "lib/catalog/actions.ts#saveProduct": tools(["update_product", "design_product"], "writeProduct"),
  "lib/catalog/actions.ts#saveStockCount": why("superseded", "The crew's one catalog write. update_product sets the same count."),
  "lib/catalog/library-actions.ts#deleteLibraryItem": why("screen", LIBRARY),
  "lib/catalog/library-actions.ts#fetchLibrary": why("screen", LIBRARY),
  "lib/catalog/library-actions.ts#renameLibraryItem": why("screen", LIBRARY),
  "lib/catalog/library-actions.ts#saveLibraryItem": why("screen", LIBRARY),
  "lib/colour/actions.ts#addSavedColour": why("screen", COLOURS),
  "lib/colour/actions.ts#fetchSavedColours": why("screen", COLOURS),
  "lib/colour/actions.ts#removeSavedColour": why("screen", COLOURS),
  "lib/files/actions.ts#fileStorageBackend": why("screen", "Tells the page where this deployment keeps its files."),
  "lib/files/actions.ts#requestUpload": tools(["attach_photo"], "putFile"), // a product's photo only

  // The client, linked businesses, a venue's bookings and menus.
  "lib/client-portal/access-actions.ts#fetchClientAccess": tools(["get_client_access"]),
  "lib/client-portal/access-actions.ts#fetchStartPreview": tools(["suggest_table_layouts"], "startLayouts"),
  "lib/client-portal/access-actions.ts#saveClientAccess": tools(["set_client_access"]),
  "lib/client-portal/actions.ts#approveQuote": why("other", CLIENT),
  "lib/client-portal/actions.ts#discardProposal": why("other", CLIENT),
  "lib/client-portal/actions.ts#fetchClientQuote": why("other", CLIENT),
  "lib/client-portal/actions.ts#fetchClientScene": why("other", CLIENT),
  "lib/client-portal/actions.ts#fetchClientSketch": why("other", CLIENT),
  "lib/client-portal/actions.ts#fetchClientStatus": why("other", CLIENT),
  "lib/client-portal/actions.ts#fetchMyEvents": why("other", CLIENT),
  "lib/client-portal/actions.ts#saveProposal": why("other", CLIENT),
  "lib/client-portal/actions.ts#startProposal": why("other", CLIENT),
  "lib/client-portal/actions.ts#submitProposal": why("other", CLIENT),
  "lib/client-portal/actions.ts#withdrawProposal": why("other", CLIENT),
  "lib/comments/actions.ts#addComment": tools(["add_sketch_comment"]),
  "lib/comments/actions.ts#deleteComment": why("person", "Takes back words already read by the other side. Their writer does it."),
  "lib/comments/actions.ts#editComment": why("person", "Changes words already read by the other side. Their writer does it."),
  "lib/comments/actions.ts#fetchComments": tools(["list_sketch_comments"]),
  "lib/comments/actions.ts#replyToComment": tools(["add_sketch_comment"]),
  "lib/comments/actions.ts#resolveComment": tools(["resolve_sketch_comment"]),
  "lib/events/client-actions.ts#canEmailClients": why("other", SHARING),
  "lib/events/client-actions.ts#emailClientInvite": why("other", SHARING),
  "lib/events/client-actions.ts#fetchEventClients": why("other", SHARING),
  "lib/events/client-actions.ts#regenerateClientInvite": why("other", SHARING),
  "lib/events/client-actions.ts#setEventClientRole": why("other", SHARING),
  "lib/events/client-actions.ts#shareEventWithClient": why("other", SHARING),
  "lib/events/client-actions.ts#unshareEventClient": why("other", SHARING),
  "lib/proposals/actions.ts#fetchPendingProposals": why("other", "What clients asked to change, reviewed on the drawing side by side."),
  "lib/proposals/actions.ts#fetchSubmittedProposal": tools(["get_client_proposal"]),
  "lib/proposals/actions.ts#resolveProposal": why("other", "The designer's answer to the client, given by the designer."),
  "lib/event-links/actions.ts#acceptLinkInvite": why("other", LINK),
  "lib/event-links/actions.ts#cancelDesignerLink": why("other", LINK),
  "lib/event-links/actions.ts#declineLinkInvite": why("other", LINK),
  "lib/event-links/actions.ts#fetchDesignerSketch": why("other", LINK),
  "lib/event-links/actions.ts#fetchHostingForEvent": why("other", LINK),
  "lib/event-links/actions.ts#fetchStudioLinks": why("other", LINK),
  "lib/event-links/actions.ts#inviteDesigner": why("other", LINK),
  "lib/event-links/actions.ts#unlinkFromVenue": why("other", LINK),
  "lib/hosting/actions.ts#closeFinalCount": why("other", HOSTING),
  "lib/hosting/actions.ts#fetchBookings": why("other", HOSTING),
  "lib/hosting/actions.ts#saveBooking": why("other", HOSTING),
  "lib/menus/actions.ts#archiveDish": why("other", HOSTING),
  "lib/menus/actions.ts#archiveMenuPackage": why("other", HOSTING),
  "lib/menus/actions.ts#fetchMenu": why("other", HOSTING),
  "lib/menus/actions.ts#saveDish": why("other", HOSTING),
  "lib/menus/actions.ts#saveMenuPackage": why("other", HOSTING),

  // Settings, notifications, Google, help, the sample.
  "lib/settings/actions.ts#deleteStageTemplate": why("hand", "A saved stage shape, for the stage tool the person draws with."),
  "lib/settings/actions.ts#fetchCheckpointOffsets": why("screen", SETTINGS_READ),
  "lib/settings/actions.ts#fetchMeetingFlow": why("screen", SETTINGS_READ),
  "lib/settings/actions.ts#fetchSettings": tools(["get_quote"]),
  "lib/settings/actions.ts#fetchSetupRules": why("screen", SETTINGS_READ),
  "lib/settings/actions.ts#fetchStageRules": why("screen", SETTINGS_READ),
  "lib/settings/actions.ts#fetchStageTemplates": why("hand", "The saved stage shapes, for the stage tool the person draws with."),
  "lib/settings/actions.ts#resetCheckpointOffsets": why("person", SETTINGS),
  "lib/settings/actions.ts#resetMeetingFlow": why("person", SETTINGS),
  "lib/settings/actions.ts#saveCheckpointOffsets": why("person", SETTINGS),
  "lib/settings/actions.ts#saveDocStyle": why("person", SETTINGS),
  "lib/settings/actions.ts#saveLetterheadImage": why("person", SETTINGS),
  "lib/settings/actions.ts#saveMeetingFlow": why("person", SETTINGS),
  "lib/settings/actions.ts#saveSettings": why("person", SETTINGS),
  "lib/settings/actions.ts#saveSetupRules": why("person", SETTINGS),
  "lib/settings/actions.ts#saveStageRules": why("person", SETTINGS),
  "lib/settings/actions.ts#saveStageTemplate": why("hand", "A stage shape saved from the stage tool the person draws with."),
  "lib/notifications/actions.ts#fetchNotifications": why("screen", BELL),
  "lib/notifications/actions.ts#markNotificationsRead": why("screen", BELL),
  "lib/notifications/settings-actions.ts#fetchEmailSettings": why("screen", BELL),
  "lib/notifications/settings-actions.ts#setEmailGroup": why("person", BELL),
  "lib/google/actions.ts#disconnectGoogle": why("person", GOOGLE),
  "lib/google/actions.ts#fetchGoogleBusy": why("screen", "The person's private diary, shown to them alone as busy blocks."),
  "lib/google/actions.ts#fetchGoogleStatus": why("screen", GOOGLE),
  "lib/google/actions.ts#setGoogleDirections": why("person", GOOGLE),
  "lib/google/actions.ts#startGoogleConnect": why("person", GOOGLE),
  "lib/google/actions.ts#syncGoogleNow": why("screen", GOOGLE),
  "lib/help/actions.ts#sendHelpMessage": why("person", "A message to Eve's support in the person's own name."),
  "lib/onboarding/actions.ts#openSample": why("screen", "The sample event a new studio opens to look around."),
  "lib/onboarding/actions.ts#removeSample": why("person", "Deletes the sample event and its venue."),

  // Venues.
  "lib/venues/actions.ts#createVenue": why("venue", VENUE),
  "lib/venues/actions.ts#deleteVenue": why("venue", VENUE),
  "lib/venues/actions.ts#fetchVenueDirectory": why("venue", "Venues not on the business's list yet. The person picks one to follow."),
  "lib/venues/actions.ts#fetchVenueGeometry": tools(["get_venue", "get_event_design"]),
  "lib/venues/actions.ts#fetchVenueGrants": why("venue", "Names and addresses of the people a venue is shared with."),
  "lib/venues/actions.ts#fetchVenuePlan": why("venue", "The plan editor's working copy. get_venue reads the plan itself."),
  "lib/venues/actions.ts#fetchVenues": tools(["list_venues", "get_venue", "get_event"]),
  "lib/venues/actions.ts#followVenue": why("venue", VENUE),
  "lib/venues/actions.ts#renameVenue": why("venue", VENUE),
  "lib/venues/actions.ts#revokeGrant": why("venue", VENUE),
  "lib/venues/actions.ts#saveVenue": why("venue", VENUE),
  "lib/venues/actions.ts#saveVenuePlan": why("venue", VENUE),
  "lib/venues/actions.ts#setGrantRole": why("venue", VENUE),
  "lib/venues/actions.ts#setVenueLogo": why("venue", VENUE),
  "lib/venues/actions.ts#shareVenue": why("venue", VENUE),

  // Suppliers, procurement, orders, the marketplace, expenses.
  "lib/suppliers/actions.ts#assignSupplier": why("superseded", "One product's supplier from the procurement screen. update_product sets it."),
  "lib/suppliers/actions.ts#assignSupplierMany": why("superseded", "One supplier for many products. set_sourcing does it, with how they are held."),
  "lib/suppliers/actions.ts#fetchEventMargin": why("person", MONEY),
  "lib/suppliers/actions.ts#fetchExpenses": why("person", MONEY),
  "lib/suppliers/actions.ts#fetchProcurement": tools(["get_procurement"]),
  "lib/suppliers/actions.ts#fetchProcurementSetup": why("screen", "Explains an empty procurement table on its own screen."),
  "lib/suppliers/actions.ts#fetchSuppliers": tools(["list_suppliers"]),
  "lib/suppliers/actions.ts#removeExpense": why("person", DELETES),
  "lib/suppliers/actions.ts#removeSupplier": why("person", "No tool deletes or archives a supplier."),
  "lib/suppliers/actions.ts#saveExpense": why("person", MONEY),
  "lib/suppliers/actions.ts#saveSupplier": tools(["create_supplier", "update_supplier"], "writeSupplier"),
  "lib/suppliers/actions.ts#setSourcing": tools(["set_sourcing"]),
  "lib/orders/actions.ts#answerOrder": why("person", "A supplier's commitment to a studio, given by the supplier."),
  "lib/orders/actions.ts#fetchIncomingOrders": why("other", "A supplier's side of a studio's orders. A supplier's AI app has the catalog alone (round 2, D2)."),
  "lib/orders/actions.ts#fetchOrders": tools(["list_orders"]),
  "lib/orders/actions.ts#sendOrder": why("person", "Orders goods from a supplier. The person presses send."),
  "lib/orders/actions.ts#setOrderStatus": why("person", "Marks an order confirmed or closed with the supplier."),
  "lib/marketplace/actions.ts#acceptSourcePrice": why("person", "Takes a supplier's new price as the cost. The person agrees to it."),
  "lib/marketplace/actions.ts#addToCatalog": tools(["add_from_marketplace"]),
  "lib/marketplace/actions.ts#fetchMarketFlowers": why("screen", "Suggestions for the flower rows of the product drawer."),
  "lib/marketplace/actions.ts#fetchMarketShops": why("screen", "The marketplace's shop fronts, a digest of fetchMarketplace."),
  "lib/marketplace/actions.ts#fetchMarketplace": tools(["search_marketplace"]),
  "lib/marketplace/actions.ts#fetchSourceStatus": why("screen", "The line under a copied product that offers acceptSourcePrice."),

  // The guest list and the seating.
  "lib/seating/actions.ts#addGroup": tools(["import_guests"], "importGuests"), // with its first parties
  "lib/seating/actions.ts#addGuest": tools(["import_guests"], "importGuests"),
  "lib/seating/actions.ts#applyGuestCount": why("superseded", "The event's guest count set from the list. update_event sets the same count."),
  "lib/seating/actions.ts#clearGuestList": why("person", "Deletes every guest for good. The person types the number to confirm."),
  "lib/seating/actions.ts#deleteGroup": why("person", GUEST_LIST),
  "lib/seating/actions.ts#deleteGuests": why("person", GUEST_LIST),
  "lib/seating/actions.ts#exportGuestsCsv": why("superseded", "The list as a spreadsheet file to download. get_seating reads the same list."),
  "lib/seating/actions.ts#fetchGuestList": tools(["get_seating"], "readList"),
  "lib/seating/actions.ts#fetchHallMeals": why("other", HALL),
  "lib/seating/actions.ts#fetchHallSeating": why("other", HALL),
  "lib/seating/actions.ts#fetchSeatedCounts": tools(["get_event_design"], "readCounts"),
  "lib/seating/actions.ts#fetchSeating": tools(["get_seating"], "readList"),
  "lib/seating/actions.ts#fetchSeatingPlan": why("superseded", "The plain hall sketch under the seating screen. get_event_design reads the drawing itself."),
  "lib/seating/actions.ts#fetchSeatingStamp": why("screen", "Tells an open screen that the list has moved."),
  "lib/seating/actions.ts#importGuests": tools(["import_guests"]),
  "lib/seating/actions.ts#lockSeating": why("person", "Locked means it was printed or sent. The person locks it."),
  "lib/seating/actions.ts#moveGuests": tools(["update_guest"], "saveGuest"),
  "lib/seating/actions.ts#reorderGroups": why("screen", "The order the categories are listed in on the seating screen."),
  "lib/seating/actions.ts#saveGroup": tools(["update_guest_category"]),
  "lib/seating/actions.ts#saveGuest": tools(["update_guest"]),
  "lib/seating/actions.ts#seatGuests": tools(["seat_guests"]),
  "lib/seating/actions.ts#sendSeating": why("person", "Tells the studio and the venue that the seating is finished. The person says so."),
  "lib/seating/actions.ts#setSideLabels": tools(["name_guest_sides"]),
  "lib/seating/actions.ts#splitGuest": tools(["split_guest"]),
  "lib/seating/actions.ts#unlockSeating": why("person", "Opens a list that was printed or sent. The person decides."),

  // An event's daily work.
  "lib/events/actions.ts#confirmEvent": why("person", "The client said yes: the person records it."),
  "lib/events/actions.ts#deleteEvent": why("person", DELETES),
  "lib/events/actions.ts#fetchActiveEvent": why("screen", "Which event this device has open."),
  "lib/events/actions.ts#fetchEvent": tools(["get_event", ...EVERY_DESIGN_READ]),
  "lib/events/actions.ts#fetchEventFootprint": why("screen", "Counts what deleting an event takes with it, for the question before it."),
  "lib/events/actions.ts#fetchEvents": tools(["list_events"]),
  "lib/events/actions.ts#markEventLost": why("person", "The client said no: the person records it."),
  "lib/events/actions.ts#patchEvent": why("superseded", "One field of an event from a screen. update_event changes the details."),
  "lib/events/actions.ts#reachStep": why("screen", "Remembers how far a meeting got on its own screen."),
  "lib/events/actions.ts#reopenEvent": why("person", "Takes back the client's answer: the person decides."),
  "lib/events/actions.ts#saveEvent": tools(["create_event", "update_event"], "writeEvent"),
  "lib/events/actions.ts#saveEventShades": tools(["set_event_palette"], "writeEventShades"),
  "lib/events/actions.ts#saveSetupDay": tools(["set_setup_day"], "writeSetupDay"),
  "lib/events/workspace.ts#fetchEventWorkspace": why("screen", "One read for opening a screen on an event. get_event and get_event_design give the same."),
  "lib/appointments/actions.ts#deleteAppointment": why("person", DELETES),
  "lib/appointments/actions.ts#fetchAppointments": tools(["list_meetings"]),
  "lib/appointments/actions.ts#saveAppointment": tools(["save_meeting"]),
  "lib/appointments/actions.ts#setAppointmentDone": tools(["save_meeting"]),
  "lib/production/actions.ts#fetchEventProduction": tools(["get_production"]),
  "lib/production/actions.ts#fetchLoadIn": tools(["get_production"]),
  "lib/production/actions.ts#fetchRunway": tools(["get_production"]),
  "lib/production/actions.ts#fetchStockElsewhere": why("screen", "Feeds the sketch's live warning. get_production answers what is missing for an event."),
  "lib/production/actions.ts#setEventCrew": tools(["set_event_crew"]),
  "lib/outputs/actions.ts#fetchExports": why("screen", "The history of sheets a person printed or sent."),
  "lib/outputs/actions.ts#fetchNextExportNumber": why("screen", "The number the next printed sheet carries."),
  "lib/outputs/actions.ts#fetchSpares": tools(["get_packing_list"]),
  "lib/outputs/actions.ts#recordExport": why("screen", "Records that a person printed or sent a sheet."),
  "lib/outputs/actions.ts#saveSpare": tools(["set_spares"]),
  "lib/gallery/actions.ts#deletePresentation": why("person", DELETES),
  "lib/gallery/actions.ts#fetchFolder": why("screen", PHOTOS_READ),
  "lib/gallery/actions.ts#fetchImages": why("screen", PHOTOS_READ),
  "lib/gallery/actions.ts#fetchPresentations": why("screen", PHOTOS_READ),
  "lib/gallery/actions.ts#saveImage": why("person", PHOTOS),
  "lib/gallery/actions.ts#saveImagesBatch": why("person", PHOTOS),
  "lib/gallery/actions.ts#savePresentation": why("person", PHOTOS),
  "lib/gallery/actions.ts#toggleLike": why("person", "What the client and the designer like, said in the meeting."),
  "lib/scene/actions.ts#fetchSceneLinks": why("other", "The links to the 3D room that clients were sent."),
  "lib/scene/actions.ts#fetchSceneSettings": why("screen", "The saved camera views, read by the 3D viewer."),
  "lib/scene/actions.ts#mintSceneLink": why("other", "Opens the 3D room to anyone with the link, and ends the one before."),
  "lib/scene/actions.ts#revokeSceneLink": why("other", "Takes back a link a client was sent."),
  "lib/scene/actions.ts#saveSceneSettings": why("person", "Camera views chosen by eye in the 3D room."),
  "lib/studio/actions.ts#clearDocument": why("person", "Empties a whole drawing. remove_items takes away what is named."),
  "lib/studio/actions.ts#fetchDocument": tools(EVERY_DESIGN_READ),
  "lib/studio/actions.ts#saveDocument": tools(["create_event", "undo_last_change", ...EVERY_DESIGN_WRITE], "writeDrawing"),
  "lib/studio/actions.ts#sealDocument": tools(EVERY_DESIGN_WRITE),
  "lib/studio/sketch-actions.ts#deleteSketchTemplate": why("person", DELETES),
  "lib/studio/sketch-actions.ts#fetchSketchTemplateContent": tools(["load_saved_sketch"]),
  "lib/studio/sketch-actions.ts#fetchSketchTemplates": tools(["list_saved_sketches"]),
  "lib/studio/sketch-actions.ts#saveSketchTemplate": tools(["save_sketch"]),
  "lib/studio/sketch-actions.ts#seedEventDocument": tools(["load_saved_sketch"], "fetchSketchTemplateContent"), // after create_event
  "lib/studio/sketch-actions.ts#setSketchPhoto": why("screen", "The photograph on a saved sketch's card in the meeting."),
};
