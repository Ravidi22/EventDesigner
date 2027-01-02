# The public inquiry form: decisions

The long form of `.claude/rules/inquiries.md`. Spec: docs/superpowers/specs/2027-01-02-inquiry-form-design.md.

- **A stranger's inquiry is a row of its own until the studio opens it (2027-01-02, migration 0051).** `inquiries` holds what was sent; `openInquiry` (lib/inquiries/actions.ts) writes the event, its `quote_drafts` row and the inquiry's `event_id` in ONE transaction (`writeEvent`'s `afterWrite`), claiming the inquiry with `event_id is null`. Two designers pressing at once get one event; the loser's transaction rolls back and it is handed the winner's id. Deleting the event sets `event_id` back to null, so the inquiry waits again.

- **The public page reads through an allow-list (2027-01-02).** `lib/inquiries/items.ts` names its columns one by one and `publicItem` names what leaves. Both folders are in `CLIENT_FACING`, so `check:costs` fails on a cost. The database walk is `lib/db/verify-inquiries.ts` and not in `lib/inquiries`, because it writes a cost price in order to prove that it does not leave.

- **A supplier's photo waits for the supplier (2027-01-02).** A row added from the marketplace has its photo COPIED under the studio's own file prefix, so the address says nothing about whose it is: only `products.source_org_id` does. `studio_settings.photos_on_forms` is the supplier's switch, written by `savePhotoConsent` alone.

- **The form is the one page another site may frame (2027-01-02).** `frame-ancestors *` and no `X-Frame-Options` on `/inquiry/<code>` only. Two header rules must never both match: a browser enforces every policy it is sent, and `'none'` wins. Hence `UNFRAMED_ROUTE`'s negative lookahead in lib/security/headers.ts, which `check:headers` runs over real paths. `/inquiries`, the studio's screen, is still unframed. The page reads no session.

- **A quote of typed lines alone is a quote (2027-01-02).** The quote screen used to call a quote with no drawing empty, and blocked sharing it. It now asks `allRaw`, the drawing's lines and the typed ones.

- **No row in the side menu (2027-01-02).** The first build had a פניות row with two tabs, the list and the form; it was turned down on sight. A new inquiry is work that waits, so it is a card at the top of the dashboard and is not there at all when none waits. `page.tsx` awaits `readInquiries(org, { waiting: true })` with the page's other small reads, because a card that arrived later would push the screen down; a failed read costs the card alone. Crew's page never asks. `InquiriesCard` stays mounted with nothing to show: answering the last one revalidates the dashboard, and its drawer must outlive its row while it leads to the new event. Publishing the form is set up once, so it is a settings section, saved by its own button; moving to another section asks `mayLeave()` first.
