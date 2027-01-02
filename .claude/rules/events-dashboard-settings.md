---
paths:
  - "app/*/dashboard/**"
  - "app/*/settings/**"
  - "app/meeting/**"
  - "lib/events/**"
  - "lib/appointments/**"
  - "lib/meeting/**"
  - "lib/google/**"
  - "lib/settings/**"
  - "lib/notifications/**"
  - "components/modal-frame.tsx"
  - "components/notifications-sheet.tsx"
  - "app/*/catalog/product-drawer.tsx"
---

# Events, the dashboard, the meeting, settings

The event and its people, the dashboard and its dialogs, the meeting flow vs the diary, Google Calendar, and /settings. This is the short form: each rule's reasoning, history and "how it breaks" list is in `docs/decisions/events-dashboard-settings.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **THE DASHBOARD REDESIGN (2026-11-10, the user's claude.ai/design project "Dashboard structure design": boards Modals, Dashboard, Event Drawer; plans docs/superpowers/plans/2026-11-10-dashboard-modals.md and …-dashboard-notifications-drawer.md).**
  - EVERY dashboard window wears `components/modal-frame.tsx`: the alert tile tint for a destructive question ONLY; its footer is ui-design-system's ("Dialog footers").
  - Issuing a numbered billing document is final, not destructive (`ConfirmDialog` `tone` neutral).
  - The event delete question (`event-delete-dialog.tsx`) refuses an event with billing documents and offers `markEventLost`.
  - Never an absolute panel inside a scrolling dialog body. A `<dialog>` that renders a ConfirmDialog as a child must ignore the child's close (`e.target === e.currentTarget`).
  - A calendar day's "+" is ONE quick-add `Menu` (`quick-add.ts`), `Menu fixed` because the grid clips.
  - Notification copy never guesses an actor's gender.

- **The two drawers are ordered the way their subject happens.**
  - Item drawer (product-drawer.tsx): nothing the old form asked was dropped — fold it, never cut it. A stretch category keeps its small `AppearancePreview` and the editor button — the user kept them.
  - Event drawer (event-detail-drawer.tsx): it reads its event live off the screen's list by id and stays open behind the delete question. Crew gets no billing fold, no sharing fold and no quote or payment waiting items, and the reads behind them are not called (EVE-172).
  - `Drawer` reacts only to its OWN `close` — React dispatches a nested dialog's close up the fiber tree.

- **Google Calendar is two one-way syncs, not a two-way one (`lib/google/`).**
  - Each side owns its own entries: there is no conflict resolution and none should be added.
  - Per USER, not per studio: `google_event_links` is keyed on (connection, appointment), never on the appointment alone.
  - `lib/google/sync.ts` is a plain module on purpose — it must not be a POST endpoint.
  - The push is best-effort: it records failures in `google_connections.last_error` rather than throwing.
  - `calendar.app.created` writes only the app's own calendar, never the primary one.
  - Deleting an appointment must read its links BEFORE the delete — the FK cascades.
  - The pull reads `minAccessRole=writer`, so Google's holiday feeds don't flood the grid.

- **`lib/meeting/` and `lib/appointments/` are two different things.**
  - `lib/meeting/` is the guided flow; `lib/appointments/` is the diary — "appointment" in code, "פגישה" on screen, so `lib/meetings/` never gets created.
  - An appointment's `eventId` is nullable on purpose. Don't re-add a date column to `events`.

- **Event shades and the meeting's stage.**
  - `events.shades` is an ordered list of catalog variant NAMES, capped at `MAX_EVENT_SHADES` (lib/catalog/shades.ts, `check:shades`).
  - The palette is picked in the event drawer and the studio's document panel (`EventPalette`, EVE-40), never in the event form: the form never sends a `shades` key (an explicit undefined would CLEAR it in patchEvent). Writes go through `saveEventShades`; the studio re-primes `primeEventShades` at once.
  - The stage the designer is ON is `?stage=<id>`; `event.step` is only the furthest reached (`check:meeting`). Never make an effect depend on the `useSearchParams()` object.
  - Every way out of a sketch stage goes through `guarded()` (meeting-screen.tsx).
  - The details form never reads an unloaded zone list as "no zones" (`lib/events/zone-selection.ts`, `check:zone-selection`); the name AND the date are required.
  - Outputs inside the meeting take `frame="meeting"`; their empty states go back via `app/(app)/outputs/back-to-studio.tsx`, never a `<Link href="/studio">`.

- **The quote stage carries the room, one tab away (EVE-176, 2026-12-26).**
  - `QuoteStage` (meeting-screen.tsx): `UnderlineTabs` הצעת מחיר · תלת־ממד over the stage's card; the room is `SceneScreen frame="meeting"` filling it (client view, no link, no export), never the floating card. The `scene` stage stays out of `DEFAULT_FLOW`.
  - Neither tab unmounts the other or goes `display: none`: the one not chosen is `invisible` + `inert` (SheetStage measures its column, so the quote keeps its page, scroll and zoom). The room mounts on its FIRST open, then is only held (`SceneScreen hidden` → the viewer's `hidden`): one GL context, built once. A print is the quote's.
  - In the meeting the room is the client view only: no `EndPanel`, no `ClientChip`, `curated = client || meeting` (no save button). `check:meeting` reads all of it as a syntax tree.

- **/settings is five groups and an owner fold (2026-12-03, the same design project's board "Settings", 5a–5c; same PR #14).**
  - The settings ROW is held and autosaved ONCE by the screen (`useBusinessDraft`, settings-screen.tsx) — a section holding its own copy would write the others' stale fields back. Other sections hand back what they saved through `put`.
  - **The letterhead's pictures are written alone (EVE-173).** `saveLetterheadImage` is the logo's and the signature's only writer (owner-only, a URL not this studio's upload throws); `saveSettings` ignores `logoUrl`/`signatureUrl`, so a stale copy of the row never puts an old picture back or deletes the new file. On the client only settings-screen.tsx and quote-studio-details.tsx import `saveSettings` (`check:settings-writers`); `db:verify:settings` walks the visit. Both screens save a picture through `useLetterheadImages` (settings/letterhead-images.ts): a refused one goes back to the picture STORED and says so. A debounced settings save still waiting is SENT when its section or screen closes, never dropped.
  - The settings ROW is the OWNER's (EVE-162; long form in docs/decisions/billing.md, "Crew never touches the money"): `saveSettings` throws for anyone else, so פרטי העסק, הצעת מחיר, חיוב ומספור, the branding logo and the quote's "פרטי הסטודיו" render inert for a non-owner (`OwnerFields`/`ViewOnlyFlag` in settings/ui.tsx) and `useBusinessDraft` never writes for them. `fetchSettings` empties the bank for crew.
  - The STUDIO-WIDE settings (מצב פגישה, לוח זמנים להפקה, יום ההקמה, במות and their templates, מיתוג מסמכים' style, saved colours) are the owner's AND designers' (EVE-172; long form in docs/decisions/billing.md, "Crew sees no money for an event"): their writes throw for crew (`studioSettingsActor`), every member reads them, and each section gets `editable` and renders inert for crew (`StudioFields`). The role reaches the client through `StudioRoleProvider`/`useRoleCan` (components/studio-role-context.tsx): it hides controls, never decides data.
  - יום ההקמה is typed per studio (`studio_settings.setup_rules`, lib/production/setup-rules.ts, `check:setup-rules`); `chaseList` and `toOrder` read it in place of constants.
  - An old `?setup=two-step#account` link still lands on the two-step section (`hashSection`).

- **An event's people are two lists** (`events.clients`, `events.contacts`; lib/events/people.ts, `check:event-people`).
  - Read ONLY through `peopleOf`. `toEventRow` mirrors the lists back onto the four single columns on every save (`legacyMirror`); `saveEvent` writes the lists and `billingAddress` only when the save carries them.
  - A ת.ז reaches no crew member (`forRole`, `keepHidden`), no client page, crew sheet or 3D link; the account erase clears both lists.
  - ת.ז and address are required only on a document (`needsIdentity` + `missingFields`; `documentCustomer` server-side).

- **The details form puts the billing address beside the FIRST client's ת.ז (EVE-138, 2026-12-18).** `ClientRows` is name · phone, then ת.ז · כתובת, then מייל, where the quote is mailed (EVE-64; one column on a phone); the address is the EVENT's, so only the first client's row has it. That second line wears VISIBLE labels (ת.ז, כתובת לחיוב) — a filled address looks like any other text. "שם לתצוגה" is a full-width row of its own.

- **Automatic client messages are off until the owner turns one on (EVE-233, 2026-12-31).** lib/client-messages: `rules.ts` alone decides what is due and to whom (settings, the drawer and the job read it); `sweep.ts` is the only sender, from /api/cron/client-messages.
  - A quote is followed up only where it was MAILED (`emailed`, never `quote_sent_at`, which a download sets too). `since` is the server's day: no backlog. The unique `client_message_log` row is written BEFORE the send. CLIENT-FACING: no prices. `check:client-messages`, `db:verify:client-messages`.

- **"מחיקת הסקיצה" empties the drawing and keeps the event (EVE-137, 2026-12-18).** `clearDocument` (`lib/studio/actions.ts`) WRITES an empty document through `saveDocument` — never deletes rows: a sealed row (a quote's or an export's) is never touched and the empty drawing opens the NEXT version; a WORKING drawing with something on it is SEALED first, so the old sketch stays a version back (no screen restores it). What it leaves is `clearedContent` (`lib/studio/cleared.ts`, `check:cleared`): scale kept, `layoutAdopted` SET (or the venue's default tables come back on the next open — `wantsLayout`), `features` dropped. A studio open elsewhere autosaves over the clear: not handled. Asked from the event drawer's menu (the drawer owns its dialog), danger tone.

- **The calendar is read by ZONE and by half of the day (2026-12-31).** `zones.colour` (lib/venues/zone-colour.ts; null = automatic; not `zones.tint`) colours the cards; status is the rail and an icon; every zone is named, a second one on its own colour (no stripe). No legend, no "free" labels. `dayPartOf` (lib/events/day-part.ts) splits the day at `SetupRules.eveningFrom`; no hour = evening; a venue's booking says its slot. A clash warns in words (no outline), never blocks. A venue's availability line is for the office dialog only (it names other clients).
