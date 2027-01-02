---
paths:
  - "lib/inquiries/**"
  - "app/inquiry/**"
  - "app/*/inquiries/**"
  - "app/*/dashboard/inquiries-card.tsx"
  - "app/*/settings/inquiry-form-section.tsx"
  - "lib/db/verify-inquiries.ts"
---

# The public inquiry form

A couple marks items at `/inquiry/<code>`; it waits on the dashboard's card as a priced draft (`InquiriesCard`, read with the page); /inquiries lists every one, and the form is set up in /settings#inquiries. Long form: docs/decisions/inquiries.md.

- **A stranger's inquiry is a row of its own until the studio opens it (2027-01-02, migration 0051).** `openInquiry` writes event, draft quote and link in one transaction. Never write an inquiry straight into `events`.
- **The public page reads through an allow-list (2027-01-02).** A new column on the form goes through `readItems` and `publicItem`; never spread a product row. `sendInquiry` is the only action here without a session: keep its order (trap, rules, bot check, limits). No mail to the address a stranger typed.
- **A supplier's photo waits for the supplier (2027-01-02).** Ask `photoHeld`, never the photo's address: the file is copied under the studio's prefix.
- **The form is the one page another site may frame (2027-01-02).** Nothing that reads a session may live under `/inquiry/`. A response gets one of the two header rules, never both.
- **A quote of typed lines alone is a quote (2027-01-02).** A pick is an `extras` line with its `productId`; whoever rebuilds an extra keeps that field, or the "charged twice" warning goes.
- **No row in the side menu (2027-01-02).** The card shows only while one waits; the older ones are reached from the card, the settings' section and the bell.
- Checks: `check:inquiries`, `check:headers`, `db:verify:inquiries`, e2e flow 9.
