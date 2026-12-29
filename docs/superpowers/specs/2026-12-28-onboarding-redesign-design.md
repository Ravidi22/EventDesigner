# Onboarding redesign: one next step, a quiet line of the rest, neutral /welcome options

Written 2026-12-28 from Ravid's answers (1b, 2a, 3a, 5a, 6 yes; 4 left to Claude). It follows
`docs/superpowers/specs/2026-12-25-first-run-design.md` (EVE-37/38). Jira EVE-209. **Ravid approved the copy
table in §6 on 2026-12-28 and accepted every recommendation and DECIDE (§10)**; it is built as written.

Ravid's complaint: the onboarding "looks AI generated (not the image, the info and everything below), also
it's not full width". The inventory (a scratchpad walk of the live screens, 2026-12-27, with screenshots; not kept in the repo) traces it to six
causes:
- **A stock SaaS checklist:** number circles that turn into green checks, "0 מתוך 4", "הסתרה".
- **Copy written to a formula:** every hint has the same shape ("משרטטים X, או מוסיפים Y"), lists of
  three, and reassurance filler ("משנים בו הכול, ומסירים בלחיצה", "לוקח דקה").
- **One text size of 13–15 px**, and no display type anywhere in the card.
- **A stack of identical cards** under it (icon, heading, sentence), which is PRODUCT.md's anti-reference.
- **A stretched card at 1920 px:** 389 px cells holding 250 px of text, 1,300 px of nothing between the title
  and "הסתרה", and the film capped at 272 px, so it shows as a letterbox.
- **/welcome's options are written as a man speaking:** "אני מעצב אירועים…", "אני מוכר…". That breaks the
  rule that copy never guesses a person's gender.

---

## 0. What exists (origin/master bbf1cbc9)

| Piece | Where | What it does today |
| --- | --- | --- |
| The steps per kind | `lib/onboarding/steps.ts` (`STEPS`, `progress`, `FIRST_STEPS_DAYS` = 60, `newSince`) | `Step = { id, title, hint, href }`. studio: venue → catalog → event → quote. venue: venue → menu → booking. supplier: items → publish → details. |
| Which steps are done | `lib/onboarding/reads.ts` (`stepsDone`, `readFirstSteps`) | One `SELECT` of `EXISTS` subqueries, run only while the business is under 60 days old. It never throws. The sample never counts. |
| The card | `components/first-steps.tsx` (`FirstStepsCard`, `StepCell`) | The film strip `h-[clamp(132px,20vw,272px)]`, then a header ("צעדים ראשונים", "N מתוך M", "הסתרה"), then a grid of numbered cells, then the sample row. `narrow` = the settings' help (no film, not dismissible). Two steps act in place (`inPlace`): the studio's event opens the shell's dialog, and the studio's venue picks or makes its own venue while the sample stands. |
| The sample | `components/sample-row.tsx`, `lib/onboarding/actions.ts`, `sample-*.ts` | One sentence plus "פתיחת אירוע לדוגמה" / "הסרת הדוגמה" (through `ConfirmDialog`). |
| The film | `components/event-film/steps-film.tsx`, `lib/event-film/rotation.ts` (`levelFor`, `levelBefore`), `seen.ts` | The hall (EVENTS[0]) at four levels. It follows the COUNT of steps done. |
| The two-step reminder | `components/two-step-nudge.tsx`, placed by `app/(app)/dashboard/page.tsx` | A separate card: an icon in a tinted square, a heading, a sentence, a filled "הפעלה" and "לא עכשיו" (put away per device, `eve.nudge.twoStep`). It shows to an owner with a password and no two-step, **from the first day**. |
| The three cards under it | `app/(app)/dashboard/today-focus.tsx` (`TodayEvents` hero, `TodayMeetings`, `WeekAhead`), in `dashboard-screen.tsx:263` and `venue-dashboard.tsx` | Each draws its own empty state with icon, heading and sentence. The events card is the screen's one `.hero-card`, with the flower window. |
| A supplier's home | `app/(app)/orders/page.tsx`, `orders-screen.tsx` | The same card as `notice`, then `EmptyState` "עדיין אין הזמנות" with a two-sentence body. |
| /welcome | `app/welcome/welcome-screen.tsx` (`BusinessChooser`), `lib/auth/kinds.ts` (`CHOICE_LABEL`, `CHOICE_HINT`) | Three radio rows: venue, designer, supplier. The hints are in the first person and masculine. `KIND_LABEL` and `KIND_HINT` in the same file are read by nothing (grep, 2026-12-28). |
| Help | `lib/help/articles.ts`, `app/(app)/settings/help-section.tsx` | The articles quote labels exactly (`check:help`). The settings' help shows `FirstStepsCard narrow`, or else the sample's own panel. |
| Guards | `check:onboarding`, `check:help`, `check:event-film`, `check:theme`, `db:verify:onboarding` | All of them stay. |

**Prerequisite (not specced here):** another developer is shipping the phone rail collapse. Today `<main>` is
96 px wide on a 390 px phone (the inventory, §4). The 390 layouts below assume that change has landed and that
the card gets at least 320 px.

## 1. The definition

On a new business's home, ONE thing is asked: **the next step, named in display type, with the one button
that starts it.** The film of the hall being built stands beside it and gets taller as the screen gets wider.
The other steps shrink to one quiet line of short names. Under the card there are no empty cards: while the
account is new and its diary is empty, the three diary cards are one sentence. The two-step reminder waits
until there is something to protect, which is the first real event.

/welcome names each business (not the person), with one short line under each name.

## 2. Data model: nothing new is stored

No column, no table and no migration. The `isolation` case, `lib/account/tables.ts` and `live-data-changes`
are all untouched.

| Field | Type | Stored / derived | Where |
| --- | --- | --- | --- |
| `Step.name` | string | constant (replaces `title`) | steps.ts: the short word in the progress line ("קטלוג") |
| `Step.headline` | string | constant | steps.ts: what the display line names ("הקטלוג שלכם") |
| `Step.accent` | string | constant, a substring of `headline` | steps.ts: the one accented word |
| `Step.line` | string | constant (replaces `hint`) | steps.ts: one sentence, at most 64 characters |
| `Step.action` | string | constant | steps.ts: the button's label |
| `Step.href` | string | constant (unchanged; the supplier's `details` becomes `/settings#business`) | steps.ts |
| `lead(count, total)` | `"קודם כול:" \| "עכשיו:" \| "ולבסוף:"` | DERIVED, pure | steps.ts. `count === 0` gives "קודם כול:", `total − count === 1` gives "ולבסוף:", anything else gives "עכשיו:" |
| `nudgeWaits(steps)` | boolean | DERIVED, pure | steps.ts. True when `steps` is not null and its kind's first-event step (`event` for a studio, `booking` for a venue) is not done. A supplier never sees the nudge (no /dashboard). |
| `quietDiary` | boolean | DERIVED in the screen | dashboard and venue dashboard. True when the business is new (`firstSteps !== null`, passed down as `fresh`), there is no live event in scope on any date, and the week has no diary entry or Google block |
| Done / next / count | — | DERIVED (unchanged) | `stepsDone` and `progress` |
| Hidden on this device | `usePref("first-steps")` | per device (unchanged) | |
| Nudge put away | `eve.nudge.twoStep` | per device (unchanged) | |
| Film level seen | `lib/event-film/seen.ts` | per device (unchanged) | |

## 3. Behaviour: the card (`FirstStepsCard`, home)

### 3.1 Anatomy (every width)

1. **The film**, `StepsFilm level={levelFor(count, total)}`, unchanged in what it plays.
2. **The copy column**, on the start side (right in RTL), top to bottom:
   - **The headline**, an `h2`: `lead()` + " " + `headline`. The `accent` word is in `text-accent`. Assistant
     800 (`font-display font-extrabold`), `text-h2` (22) below `md` and `text-h1` (32) from `md` up. It is never
     larger than the screen's own name (`text-title`, 38). One line from `md` up; it may wrap to two at 390.
   - **The "…" menu** (`components/menu.tsx`) at the headline row's end. Its rows:
     - "הסתרה במכשיר הזה", only on the home (`dismissible`).
     - "הסרת האירוע לדוגמה" (`danger`, through the existing `ConfirmDialog`), for a studio while the sample
       exists.
     
     With no rows (the settings' help, and no sample) there is no "…".
   - **The line**: `step.line`, `text-body` (16) `text-ink-soft`, `max-w-[46ch]`.
   - **The actions**: ONE `Button variant="outline" size="lg"` labelled `step.action`, wired as today: a `Link`
     to `href`, or the `inPlace` handler. For a studio only, a `Button variant="ghost" size="lg"` beside it:
     "פתיחת אירוע לדוגמה", or "לאירוע לדוגמה" once the sample exists. It reuses SampleRow's `open()`, its
     busy word and its error line.
   - **The progress line**, at the foot of the column under a hairline (`border-t border-border-soft`). An
     `<ol aria-label="צעדים ראשונים">` of `step.name`, inline, separated by " · " (`text-[13px]`). For each name:
     - **Done:** a 12 px `Check` in `text-success-ink`, the name in `text-muted`, and `<span class="sr-only"> - בוצע</span>`.
     - **Next:** `text-ink font-bold`, with `aria-current="step"`.
     - **Still to come:** `text-ink-soft`.
     
     Every name is a link, using the same `inPlace` and `href` as its button: a done step still links (EVE-37).
     It sits at the FOOT, not above the headline, because DESIGN.md has no eyebrows.
3. **The frame**: `section`, `rounded-lg card overflow-hidden mb-6`, `aria-labelledby` the headline. There is
   no visible "צעדים ראשונים" title, no counter and no numbered circles.

### 3.2 Layout per width

Content widths are measured from the inventory: the card is 1562 px at 1920 and 1082 px at 1440. At 390 it
assumes the rail collapse.

**1920 × 1080:** side by side from `xl`. The copy column is `w-[clamp(400px,34%,540px)]`, which comes to
531 px here. The film fills the rest (≈1031 px) at `h-[clamp(320px,22vw,440px)]` = 422 px, about 2.4:1, where
today's strip is 5.7:1. The copy column is `p-9`, with `flex flex-col` and the progress line pushed to the
foot (`mt-auto`).

```
┌───────────────────────────────────────────────────────────────────────────────────────────┐
│                                                         ┊                             ···  │
│                                                         ┊        קודם כול: האולם שלכם     │
│                                                         ┊   (32/800; "האולם" in accent)   │
│        THE HALL FILM  ≈1031 × 422                       ┊  אם האולם כבר שורטט ב־Eve,       │
│        drawn → draped → dressed → lit                   ┊      בוחרים אותו מהרשימה.        │
│        (rounded by the card at its end corners)        ┊                                  │
│                                                         ┊ (פתיחת אירוע לדוגמה) [לתוכנית המתחם]│
│                                                         ┊ ─────────────────────────────── │
│                                                         ┊   אולם · קטלוג · אירוע · הצעת מחיר │
└───────────────────────────────────────────────────────────────────────────────────────────┘
  film = end side (left)                                    copy = start side (right), 531 px
```

**1440 × 900:** the same `xl` layout. The copy column is clamped to 400 px and the film is ≈682 × 320 (2.1:1).
The card is 320 px tall, so the card, the folded diary line and the top of the calendar all fit in the first
900 px.

```
┌──────────────────────────────────────────────────────────────────────────┐
│                                             ┊                       ···  │
│                                             ┊    עכשיו: הקטלוג שלכם      │
│      THE HALL FILM  ≈682 × 320              ┊ פריטי הבסיס כבר שם. חסרים  │
│                                             ┊      רק המחירים שלכם.      │
│                                             ┊ (לאירוע לדוגמה) [לקטלוג המוצרים]│
│                                             ┊ ───────────────────────── │
│                                             ┊ ✓אולם · קטלוג · אירוע · הצעת מחיר│
└──────────────────────────────────────────────────────────────────────────┘
```

**`md` up to `xl` (tablet, a 1024–1279 window):** stacked. The film is on top at
`h-[clamp(200px,24vw,300px)]` and the copy is below it at `px-7 py-6`, with the actions in a row.

**390 × 844:** stacked. The film is `aspect-[2/1]` (≈163 px at 326). The copy is `p-5`. The headline is
`text-h2`, and the actions stack full width (`w-full`): the outline first, the ghost under it. The progress
line wraps as text. Nothing is cut off and nothing sits side by side.

```
┌────────────────────────────┐
│   THE HALL FILM 326 × 163  │
├────────────────────────────┤
│                       ···  │
│     קודם כול: האולם שלכם   │  22/800, may take 2 lines
│ אם האולם כבר שורטט ב־Eve,   │
│     בוחרים אותו מהרשימה.    │
│ ┌────────────────────────┐ │
│ │     לתוכנית המתחם      │ │  outline lg, full width
│ └────────────────────────┘ │
│      פתיחת אירוע לדוגמה      │  ghost lg, full width
│ ────────────────────────── │
│ אולם · קטלוג · אירוע ·     │
│                 הצעת מחיר  │
└────────────────────────────┘
```

**`narrow` (/settings#help):** no film and not dismissible. The headline is `text-h2` at every width. The
column is otherwise the same as 390.

**Day / night:** tokens only, and nothing new to add to `check:theme`. The film already has its night
picture. Text uses `ink`, `ink-soft`, `muted`, `accent` and `success-ink`; the action uses the outline
button's ink line. Under reduced motion the film is the finished picture (unchanged).

### 3.3 Per kind

The studio, venue and supplier cards are identical in shape and differ only in the step strings (§6.1) and the
sample button (studio only). The supplier's card is on /orders, as today. In-place actions:
- The studio's `event` step opens the shell's dialog (unchanged).
- The studio's `venue` step, while the sample stands, picks or makes its own venue (unchanged).
- **New:** on the home, the venue owner's `booking` step calls `requestNewEvent()`. The venue dashboard already
  answers with its booking dialog (`useNewEventRequest`). In the settings' help it stays a `Link` to
  `/bookings`, because nothing there answers the request (DECIDE 12).

### 3.4 The settings' help panel (`SampleRow`, shown when the steps are done or gone)

The shape is unchanged: one sentence and its buttons. The copy changes (§6.3), "הסרת הדוגמה" becomes
"הסרת האירוע לדוגמה", and "פתיחת אירוע לדוגמה" becomes "לאירוע לדוגמה" once the sample exists.

## 4. Behaviour: under the card

### 4.1 The two-step reminder (`TwoStepNudge`)

- **When:** the same owner-with-a-password test as today AND `!nudgeWaits(firstSteps)`. While a new studio or
  venue owner has no real event, it does not show. The sample does not count, a read that failed
  (`firstSteps === null`) shows it, and a business past 60 days old with nothing done shows it, as today
  (DECIDE 1).
- **Shape:** no longer a card with an icon in a tinted square. It becomes one line on the page, following
  DESIGN.md's alert rule ("ink, a glyph and one tinted button"):
  - a `ShieldCheck` glyph (18 px, `text-ink-soft`);
  - the heading at 15/600 `text-ink` and the sentence at 13 `text-ink-soft`;
  - "הפעלה" as `buttonClass("soft","sm")`, then "לא עכשיו" as `ghost`.
  
  It sits under the card with `mb-6`. On a phone it wraps with the buttons under the text. `role="status"` stays.

### 4.2 The diary cards while the account is new (studio and venue dashboards)

- **When `quietDiary`** (§2), the row of `TodayFocus` cards (events hero, meetings, the week) is not drawn.
  One line takes its place: `flex flex-wrap items-center gap-3 mb-6`, the sentence at `text-sm text-ink-soft`,
  then a `Button variant="ghost" size="sm"` "קביעת פגישה" that calls the screen's existing `bookToday`. The
  calendar below is unchanged, quick-add "+" included.
- The cards come back as soon as anything is in them: the first real event (on any date, so the events card
  can say "האירוע הבא בעוד…"), a meeting this week, or a Google block this week. They also come back when the
  business stops being new. Nothing is stored.
- While the line stands, the flower window (`.hero-card`) is not on screen, so the film is the screen's one
  picture (DESIGN.md §1.3) (DECIDE 2).
- The pending skeleton (`DashboardPendingRegion`) is unchanged: it draws before `fresh` matters.

### 4.3 A supplier's /orders while the card stands

With no orders and the first-steps card on the page, the centred `EmptyState` is replaced by one line,
`text-sm text-ink-soft`: "עדיין אין הזמנות. הזמנה מסטודיו מגיעה לכאן." Once the card is gone, the `EmptyState`
is unchanged (DECIDE 16).

## 5. Behaviour: /welcome (`BusinessChooser`)

- The layout is unchanged: the form stays 400 px (`max-w-[400px]`) on the 496 px `.film-card`, and the film
  fills the rest.
- Each radio row is a label plus one short neutral line. The label is 15/600 (from `font-medium` to
  `font-semibold`, so the label and the line separate by weight) and the line is 13 `text-ink-soft`. The
  first-person sentences are gone.
- **Labels name the business, not the person.** "בעל אולם" and "מעצב אירועים" each assume a man; the question
  above them is "מה העסק?" (DECIDE 10).
- `CHOICE_LABEL` and `CHOICE_HINT` are typed to the three businesses (`Exclude<SignupChoice,"client">`): their
  `client` entries are never shown. `KIND_LABEL` and `KIND_HINT` are read by nothing and are deleted (DECIDE 11).
- The waiting card's `KIND_WORD` reuses `CHOICE_LABEL`, so a business is named the same way twice (DECIDE 10).
- The designer's placeholder "סטודיו לעיצוב אירועים" would now repeat the label of the row picked above it.
  It becomes "שם הסטודיו".

## 6. THE COPY TABLE (for Ravid's approval)

These are the rules the new copy was written to:
- No verb addressed to one person: infinitives, nouns, or the plural the app already uses ("שלכם", "נסו").
- No first person.
- No list of three.
- No reassurance.
- One sentence per line, each with a different shape.
- One accented word per headline.

### 6.1 The steps (`lib/onboarding/steps.ts`)

The headline shows as `lead()` + headline. The accent word is in **bold** here; on screen it is `text-accent`.

| Kind | Step | Progress name (was the title) | Headline (new) | Line (was the hint) | Button (new) | href |
| --- | --- | --- | --- | --- | --- | --- |
| studio | venue | "אולם ראשון" → **"אולם"** | "**האולם** שלכם" | "משרטטים קירות ופתחים, או מוסיפים מתחם שכבר קיים ב־Eve" → **"אם האולם כבר שורטט ב־Eve, בוחרים אותו מהרשימה."** | "לתוכנית המתחם" | /halls |
| studio | catalog | "הפריטים שלכם בקטלוג" → **"קטלוג"** | "**הקטלוג** שלכם" | "מוסיפים פריט משלכם, או מחיר לאחד מפריטי הבסיס" → **"פריטי הבסיס כבר שם. חסרים רק המחירים שלכם."** | "לקטלוג המוצרים" | /catalog |
| studio | event | "אירוע ראשון" → **"אירוע"** | "**האירוע** הראשון" | "שם הלקוח, התאריך והאולם. את השאר משלימים בהמשך" → **"מספיקים שם של לקוח ותאריך."** | "פתיחת אירוע" | in place (shell dialog) |
| studio | quote | "הצעת מחיר ראשונה" → **"הצעת מחיר"** | "**ההצעה** הראשונה ללקוח" | "נבנית מהסקיצה, ויוצאת ללקוח ממסך הפלטים" → **"ההצעה כבר בנויה מהסקיצה. נשאר לקבוע מחיר ולשלוח."** | "להצעת המחיר" | /outputs |
| venue | venue | "תוכנית המתחם" → **"תוכנית המתחם"** (unchanged) | "תוכנית **המתחם**" | "משרטטים את האולמות והשטחים פעם אחת, וכל מעצב עובד עליה" → **"על התוכנית הזו עובד כל סטודיו שמעצב אצלכם אירוע."** | "שרטוט התוכנית" | /halls |
| venue | menu | "חבילת תפריט" → **"תפריט"** | "חבילת **התפריט**" | "המנות והמחיר למנה, מוכנים לכל אירוע שנסגר" → **"המחיר למנה בכל אירוע נלקח מהחבילה."** | "לתפריטים" | /menus |
| venue | booking | "אירוע ראשון ביומן" → **"אירוע ביומן"** | "**הערב** הראשון ביומן" | "תאריך, אולם ולקוח. אפשר להזמין גם את המעצב שלהם" → **"תאריך ואולם מספיקים כדי לשריין."** | "פתיחת אירוע" | in place on the home; /bookings in help |
| supplier | items | "פריט ראשון בקטלוג" → **"פריט"** | "**הפריט** הראשון" | "שם, תמונה, מידות ומחיר" → **"המידות שלו הן מה שהמעצבים יראו בתוכנית."** | "לקטלוג המוצרים" | /catalog |
| supplier | publish | "פרסום פריט" → **"פרסום"** | "**פרסום** בשוק הספקים" | "רק מה שמפורסם מופיע בחיפוש של הסטודיואים" → **"עד הפרסום הפריט הוא טיוטה שרק אתם רואים."** | "לקטלוג המוצרים" | /catalog |
| supplier | details | "טלפון העסק" → **"טלפון"** | "**טלפון** העסק" | "מופיע בכרטיס שלכם, ליד הפריטים" → **"סטודיו שמזמין מכם צריך לדעת למי להתקשר."** | "לפרטי העסק" | /settings#business (was /settings) |

**The lead (`lead()`, new):**

| When | Text |
| --- | --- |
| nothing done yet | "קודם כול:" |
| one step left | "ולבסוף:" |
| otherwise | "עכשיו:" |

Seen whole: "קודם כול: האולם שלכם" · "עכשיו: הקטלוג שלכם" · "ולבסוף: ההצעה הראשונה ללקוח" ·
"קודם כול: תוכנית המתחם" · "ולבסוף: הערב הראשון ביומן" · "עכשיו: פרסום בשוק הספקים" · "ולבסוף: טלפון העסק".

### 6.2 The card's chrome (`components/first-steps.tsx`)

| Where | Today | New |
| --- | --- | --- |
| Card title (visible h2) | "צעדים ראשונים" | removed; the headline is the h2. "צעדים ראשונים" stays as the progress list's `aria-label` |
| Counter | "{count} מתוך {total}" | removed (the progress line shows it) |
| Hide | "הסתרה" (ghost button in the header) | "הסתרה במכשיר הזה" (a row in the "…" menu) |
| "…" trigger `label` | — | "אפשרויות" |
| Done step, screen-reader suffix | " - בוצע" | " - בוצע" (unchanged, now on the progress name) |
| Next step's chevron | (icon) | removed |
| Progress separator | — | " · " |

### 6.3 The sample (`components/sample-row.tsx`, and the card's sample button)

| Where | Today | New |
| --- | --- | --- |
| Card: sample button, before | (row sentence plus) "פתיחת אירוע לדוגמה" | "פתיחת אירוע לדוגמה" (ghost button, no sentence on the card) |
| Card: sample button, after it exists | "פתיחת אירוע לדוגמה" | "לאירוע לדוגמה" |
| Card "…" row / settings button: remove | "הסרת הדוגמה" | "הסרת האירוע לדוגמה" |
| Busy, opening | "פותח…" (a masculine participle) | "פותחים…" |
| Busy, removing | "מסיר…" (a masculine participle) | "מסירים…" |
| Settings panel sentence, before | "אפשר להתחיל מאירוע מוכן: אולם, גן, שולחנות ערוכים והצעת מחיר. משנים בו הכול, ומסירים בלחיצה." | "ערב שלם באולם לדוגמה, עם סקיצה והצעת מחיר. מה שמשנים בו לא נוגע בשום דבר אחר." |
| Settings panel sentence, after it exists | "האירוע לדוגמה מחכה בסטודיו: אולם, גן, שולחנות ערוכים והצעת מחיר. אפשר לשנות בו הכול." | "האירוע לדוגמה פתוח בסטודיו, עד שמסירים אותו." |
| Confirm title | "להסיר את האירוע לדוגמה?" | unchanged |
| Confirm body | "האירוע, הסקיצה שלו והאולם לדוגמה יימחקו, כולל מה ששיניתם בהם. האירועים והאולמות האחרים שלכם נשארים כמו שהם." | "האירוע לדוגמה והאולם שלו יימחקו. שום דבר אחר לא משתנה." |
| Confirm button | "הסרה" | unchanged |
| Errors | "לא ניתן לפתוח את האירוע לדוגמה כרגע. נסו שוב." / "לא ניתן להסיר את הדוגמה כרגע. נסו שוב." | first unchanged; second → "לא ניתן להסיר את האירוע לדוגמה כרגע. נסו שוב." |

### 6.4 The two-step reminder (`components/two-step-nudge.tsx`)

| Where | Today | New |
| --- | --- | --- |
| Heading | "החשבון של העסק מוגן בסיסמה בלבד" | unchanged |
| Sentence | "מסמכי החיוב ופרטי הלקוחות נפתחים מהחשבון הזה. אימות דו־שלבי לוקח דקה, עם אפליקציה בטלפון." | "מסמכי החיוב ופרטי הלקוחות נפתחים מהחשבון הזה. אימות דו־שלבי מוסיף לכניסה קוד מאפליקציה בטלפון." |
| Buttons | "הפעלה" (filled) · "לא עכשיו" | "הפעלה" (soft) · "לא עכשיו" (unchanged words) |
| When | from the first day | after the first real event (§4.1) |

### 6.5 The folded diary line and the supplier's quiet line

| Where | Today | New |
| --- | --- | --- |
| Studio and venue dashboards, new and empty | three cards: "אירועים היום" / "אין אירועים היום" / "אין אירועים נוספים מתוכננים במתחם הזה." · "פגישות היום" / "אין פגישות היום" / "אפשר לקבוע פגישה גם לפני שיש אירוע - היכרות ראשונה, סיור במתחם." / "קביעת פגישה" · "השבוע הקרוב" / "שבוע פנוי - אין אירועים ורשומות ביומן" | one line: **"היומן עוד ריק."** + button **"קביעת פגישה"** (the cards themselves are unchanged once they return) |
| /orders, card standing, no orders | `EmptyState` "עדיין אין הזמנות" / "כשמעצב מוסיף פריט שלכם לקטלוג שלו ומזמין אותו ממסך הרכש, ההזמנה מגיעה לכאן. ודאו שהפריטים שלכם מפורסמים בקטלוג." | one line: **"עדיין אין הזמנות. הזמנה מסטודיו מגיעה לכאן."** (the `EmptyState` is unchanged after the card goes) |

### 6.6 /welcome (`lib/auth/kinds.ts`, `app/welcome/welcome-screen.tsx`)

| Option | Label today → new | Line today → new |
| --- | --- | --- |
| venue | "בעל אולם / מתחם אירועים" → **"אולם או מתחם אירועים"** | "יש לי אולם או גן אירועים - היומן, ההזמנות, התפריטים והחשבונות של המקום מנוהלים כאן." → **"המקום שבו נערכים האירועים."** |
| designer | "מעצב אירועים" → **"סטודיו לעיצוב אירועים"** | "אני מעצב אירועים - הקטלוג, המתחמים והאירועים שלי מנוהלים כאן." → **"עיצוב האירוע ללקוח, מהסקיצה ועד יום ההקמה."** |
| supplier | "ספק" → **"ספק ציוד לאירועים"** | "אני מוכר או משכיר ציוד לאירועים - אני מפרסם קטלוג ומקבל הזמנות ממעצבים." → **"ציוד שסטודיואים מזמינים, למכירה או להשכרה."** |

| Other /welcome strings | Today | New |
| --- | --- | --- |
| Designer's name placeholder | "סטודיו לעיצוב אירועים" | "שם הסטודיו" |
| Waiting card's kind word (`KIND_WORD`) | "סטודיו לעיצוב אירועים" / "ספק" / "אולם או מתחם" | the three labels above (reused) |
| `CHOICE_LABEL.client`, `CHOICE_HINT.client` (never shown) | "בעל אירוע" / "יש לי אירוע קרוב - אני רוצה לראות…" | removed from these two maps |
| `KIND_LABEL`, `KIND_HINT` (read by nothing) | "מעצב, ספק או אולם" / "אני מעצב אירועים, ספק או בעל אולם - …" | deleted |
| Title "פרטי העסק", group "מה העסק?", fields, buttons, footer | — | **unchanged** (outside 1b; see DECIDE 10) |

## 7. Help articles that quote changed labels

**None to edit.** `lib/help/articles.ts` (2026-12-28) quotes none of the strings this round changes: "צעדים
ראשונים", "הסתרה", "הסרת הדוגמה", the step titles, the /welcome options, and the reminder's words are not in
any article. It does quote "+ יצירת אירוע חדש", "תוכנית המתחם", "הוספת אולם", "קטלוג מוצרים",
"פרסום בשוק הספקים" and "תפריטים", and all of them stay. `check:help` runs at every build step anyway, so a
rename that slips in fails it. The settings' search words for help (`settings-pending.tsx:90`, "צעדים ראשונים
אירוע לדוגמה") stay correct: both phrases are still in that section.

## 8. Checks

| Check | Change |
| --- | --- |
| `check:onboarding` (`lib/onboarding/onboarding.check.ts`) | Each step has `name`, `headline`, `accent` (a substring of `headline`, one word with no space), `line` (≤ 64 chars, ends with "."), `action` and `href`. `lead() + " " + headline` ≤ 30 chars. `lead(0,4)`, `lead(3,4)` and `lead(1,4)` give the three words. `nudgeWaits` is true for a studio with nothing done, false once `event` is done, true for a venue until `booking`, and false for null. **A new copy guard in the same file (no new script):** the onboarding strings fail on first person, a singular "you", a masculine imperative, or a person-shaped /welcome label (rules below). |
| `check:help` | No change. It runs in every step. |
| `check:event-film` | No change (`levelFor` and `levelBefore` untouched). |
| `check:theme` | No change: no new token or ground. The nudge and the diary line sit on `.page-ground`, which it already covers for `ink` and `ink-soft`. |
| `db:verify:onboarding` | Adds: after `openSample()`, `nudgeWaits(await steps())` is still true (the sample is not an event), and after the real `saveEvent` it is false. |
| `check:page-gutter`, `check:actions`, `isolation` | Untouched: no new page and no new action. |
| `check:context-budget` | `.claude/rules/first-run.md` gains about three lines and stays under 12 KB. |
| Headless (`headless-browser-check` skill) | 390×844, 1440×900 and 1920×1080, day and night, for studio, venue and supplier, at 0 steps and at 2 steps, plus the studio with the sample open and /welcome per option. Compared with the inventory's shots. |

**The copy guard's rules.** It scans the `STEPS` strings, `CHOICE_LABEL`, `CHOICE_HINT`, and the Hebrew string
literals of `first-steps.tsx`, `sample-row.tsx`, `two-step-nudge.tsx` and the `BusinessChooser` and
`PLACEHOLDER` parts of `welcome-screen.tsx`. Hebrew word edges are `(?<![\u0590-\u05FF])…(?![\u0590-\u05FF])`
(`\b` is ASCII only). A string fails on:
- **The first person:** `אני`, `שלי`, `לי`, `אצלי`.
- **A singular "you":** `אתה`, `שלך`, `לך`, `תוכל`, `הנך`, `הינך`.
- **A singular masculine imperative:** `הוסף`, `לחץ`, `בחר`, `צור`, `הזן`, `שמור`, `פתח`, `הקלד`, `ערוך`, `מחק`.
- **A /welcome label that names a person:** one starting with `בעל`, `בעלת`, `מעצב` or `מעצבת`.

A list of three is checked by review, not by pattern: in Hebrew, "A, B וC" cannot be told apart from
"A, מB ועד C" by a regex.

## 9. Build order: small steps, each its own PR (the `shipping-a-round` skill)

0. **Ravid approves §6.** Done, 2026-12-28.
1. **The /welcome options.** This changes `kinds.ts` (labels, lines, the types narrowed to three, `KIND_LABEL`
   and `KIND_HINT` deleted) and `welcome-screen.tsx` (label 600, placeholder, `KIND_WORD`). It also brings the
   copy guard into `check:onboarding`, covering the strings that exist so far. Visible on /welcome only.
2. **The steps' words and pure helpers.** `steps.ts` gets the new `Step` fields, `lead()` and `nudgeWaits()`.
   The old card reads `name` and `line` in place of `title` and `hint`, so this step ships alone. The guard
   extends to the steps, and the `check:onboarding` assertions are added.
3. **The card.** `first-steps.tsx` gets the anatomy and the 390, `md`, `xl` and `narrow` layouts, the "…"
   menu, the sample button and the progress line. `sample-row.tsx` gets its copy, its busy words and
   "לאירוע לדוגמה", and the venue's booking runs in place. Headless shots for all three kinds × day/night ×
   three widths.
4. **The two-step reminder.** `page.tsx` applies `nudgeWaits`; `two-step-nudge.tsx` gets its one-line shape
   and new sentence; `db:verify:onboarding` gets its addition.
5. **The diary line and the supplier's line.** `page.tsx` passes `fresh`; `dashboard-screen.tsx` and
   `venue-dashboard.tsx` get `quietDiary` and the line; `orders-screen.tsx` gets the quiet line while `notice`
   stands.
6. **The record.** `.claude/rules/first-run.md`:
   - "It carries no filled button: the shell's CTA and the two-step reminder have those" becomes "one OUTLINE
     action; the shell's CTA is the screen's one filled control".
   - Add: "the reminder waits for the first real event".
   - Add: "a new, empty diary is one line".
   
   Long form under the same titles in `docs/decisions/first-run.md`. The card's rule in `ui-design-system`
   needs nothing new. Jira per `jira-eve-workflow`.

Step 3 can ship before the rail collapse lands. It is right at every width ≥ 320 px, and on a phone it looks
right once the rail gives the content that room.

## 10. DECIDE list

1. **(Q4) The two-step reminder waits for the first real event**:
   - a studio's `event` step, a venue owner's `booking` step;
   - the sample does not count;
   - it shows as today when the read fails, when the business is past 60 days, or once every step is done.
   
   Why: on day one there is nothing in the account to protect, and two "do this" boxes stacked was the
   complaint. The sentence still holds for a business past 60 days with no events, because it names the
   account, not the event.
2. **(Q4) The three empty diary cards fold into "היומן עוד ריק." + "קביעת פגישה"** while the business is new
   and the diary is empty (no live event on any date, nothing in the week, Google included). The cards return
   with the first thing in them. The flower window goes with them for that time, so the film is the screen's
   one picture (DESIGN.md "One picture"). Why: the cards are the "icon · heading · sentence" grid PRODUCT.md
   names as an anti-reference, and three empty states say one fact three times.
3. **The card's action is an outline pill, not filled.** The shell's "+ יצירת אירוע חדש" stays the screen's one
   solid chocolate control (DESIGN.md §7, first-run rule). The display headline carries the emphasis. For a
   studio whose next step is the event, both buttons open the same dialog, which is harmless.
4. **No counter and no numbers.** The progress line's own words show how far the business has got. Screen
   readers get "בוצע" on the done names and `aria-current` on the next.
5. **The headline's lead word follows the count**: "קודם כול:" / "עכשיו:" / "ולבסוף:". It follows the count,
   not the list position, so a business that did step 3 first reads "עכשיו: האולם שלכם", not "קודם כול".
6. **"הסתרה" moves into a "…" menu, with the sample's removal.** This follows the ui-design-system rule (card
   actions behind "…", destructive rows through `ConfirmDialog`), and it is what removes the 1,300 px header
   gap.
7. **The sample is one ghost button beside the action, with no sentence on the card.** The label says what it
   is. The sentence lives only in the settings' panel (rewritten).
8. **The film:**
   - **`xl` and up:** side by side, the copy column `clamp(400px,34%,540px)`, the film `clamp(320px,22vw,440px)`
     tall.
   - **`md` to `xl`:** stacked, `clamp(200px,24vw,300px)`.
   - **Phone:** stacked, `aspect-[2/1]`.
   
   The film plays the same hall at the same four levels for all three kinds (unchanged). A per-kind film, like
   /welcome's, is not in this round.
9. **No "all done" state.** The card leaves with the last step (unchanged). The lit hall, one step before
   the end, is the reward. PRODUCT.md: no gamification.
10. **/welcome labels name the business** ("אולם או מתחם אירועים", "סטודיו לעיצוב אירועים", "ספק ציוד
    לאירועים"). Two of today's labels name a man. The title "פרטי העסק" and the footer
    "את שאר פרטי העסק (ח.פ., כתובת, לוגו) אפשר להשלים בהגדרות" stay, because they are outside 1b. If Ravid
    wants them, the proposals are the title "העסק שלכם" and the footer "את שאר הפרטים להצעת מחיר משלימים
    בהגדרות."
11. **Dead first-person copy is deleted, not rewritten.** `KIND_LABEL` and `KIND_HINT` are read by nothing,
    and the `client` entries of `CHOICE_LABEL` and `CHOICE_HINT` are never shown. A grep at build time
    confirms this before the delete.
12. **The venue owner's "פתיחת אירוע" opens the booking dialog in place on the home** (the dashboard already
    answers `requestNewEvent`). In the settings' help it remains a link to /bookings.
13. **The supplier's phone step opens `/settings#business`**, not the settings' first section.
14. **The copy guard is part of `check:onboarding`**: no new `check:*` script and no new `*.check.ts`. It
    covers this round's surfaces only, not the whole app. Widening it is a separate decision.
15. **The phone layout assumes the rail collapse** (Q6, another developer). Not specced here, and not blocking.
16. **The supplier's empty orders are one line while the card stands.** The full `EmptyState`, unchanged, takes
    over after.
17. **Out of scope, noted:** the rail's caption "אולפן עיצוב אירועים" shown to a supplier and a venue owner
    (`app-shell.tsx:239`); the sign-up form; the studio's own empty states.
18. **Type sizes:** headline `text-h2` (22) on a phone and in help, `text-h1` (32) from `md`, both at 800. Never
    `text-display` (46): the card must not outshout the screen's own name (`text-title`, 38).
19. **The reminder becomes a line, not a card** (glyph, ink, one soft button). DESIGN.md's alert rule; and the
    only filled button left on a new home is the shell's.
20. **The busy words become plural** ("פותחים…", "מסירים…"), as /welcome's "פותחים את הסטודיו…". A
    singular participle reads as masculine.
