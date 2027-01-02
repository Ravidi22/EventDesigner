# The inquiry form: a couple marks what they like, and it arrives as a draft quote

Version 1.0 | 2027-01-02 | Built. Ravid said yes to the idea on 2027-01-02. The DECIDEs below were taken while building it, and each can still be changed.

## What it is

A studio turns on a public page, `/inquiry/<code>`, and links to it from its own website or places it inside a page there. A couple marks items from the studio's catalog and leaves a name and a phone. The inquiry waits on a card at the top of לוח בקרה (until 2027-01-02 a **פניות** row in the side menu, which was turned down), already counted and priced as a draft. One press opens an event whose quote holds the marked items.

## DECIDEs

1. **An inquiry waits in its own list first.** It is not an event until the studio opens it. A public form gets junk, and junk must not reach the calendar, the production list or the client list.
2. **Couples are never asked how many.** They mark what they like. Eve suggests a quantity from the guest count: a chair or a setting piece for each guest, a table and what stands on it for every ten, and one of anything else. The designer corrects it before opening.
3. **Off by default, and the owner's to publish.** A designer sees the form's settings and cannot change them. Crew sees neither the form nor the inquiries.
4. **Prices are hidden by default.** Turned on, the client price is shown. Cost and stock are never read for this page.
5. **A supplier's photo waits for the supplier's yes.** A catalog row copied from the marketplace shows without its photo until that supplier turns on "מותר להציג את התמונות שלנו" in its own settings. Of the three seeded suppliers only Sami has agreed.
6. **No mail goes to the couple.** A form that mails any address typed into it is a way to send mail to strangers. The confirmation is on the screen.
7. **The form is saved by a button,** unlike the rest of Eve: half a change must not be in public.
8. **The marked items are typed lines of the quote** (`QuoteLayout.extras`), since nothing is drawn yet. Each remembers its catalog row. If the item is drawn later, the quote says that it is charged twice and offers to remove the line.

## Against junk

In order: a hidden field, the input's own rules, Cloudflare Turnstile (when its keys are set), 5 inquiries an hour from one address, and 40 an hour for one form.

## Not in this round

- The message and the place stay on the inquiry. They are not copied to the event.
- Inquiries are not deleted by themselves after a time.
- The form is in Hebrew only, and a venue owner has none.
- The privacy policy has a line about the form, and is still a draft. The form links to it once it is published.
