import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, CalendarRange, ChevronDown, PackageCheck, Presentation, ReceiptText, type LucideIcon } from "lucide-react";
import { Wordmark } from "@/components/wordmark";
import { LandingFilm } from "@/components/landing-film";
import { CatalogItems, TableDetail } from "@/components/landing-plan";
import { Points, SectionHead, SiteFooter, inkCta, lineCta, quietLink } from "@/components/marketing/parts";
import { Shot } from "@/components/marketing/shot";
import { AUDIENCES, CLIENT, SUPPLIER_POINTS, VENUE_POINTS, signUpOf } from "@/lib/marketing/audiences";
import { FAQ } from "@/lib/marketing/faq";
import { waitlistArmed } from "@/lib/access/rules";
import { SITE_DESCRIPTION, SITE_TITLE, publicPage } from "@/lib/seo/site";

/** While production is on the waitlist (ACCESS_WAITLIST, lib/access/) the sign-up buttons say what
 *  they lead to: a request, not an open door. Read at build time — the page stays static; once Eve
 *  is opened for good, removing ACCESS_WAITLIST and redeploying puts the old words back. */
const EARLY = waitlistArmed(process.env.ACCESS_WAITLIST);

export const metadata: Metadata = publicPage({ path: "/", title: { absolute: SITE_TITLE }, description: SITE_DESCRIPTION });

// The header's links stay on this page: each one is a section below, reached by its id.
const SECTIONS = [
  { id: "audience", label: "למי זה מתאים" },
  { id: "features", label: "לסטודיו" },
  { id: "venues", label: "לאולמות" },
  { id: "suppliers", label: "לספקים" },
  { id: "pricing", label: "מחירון" },
  { id: "faq", label: "שאלות נפוצות" },
];

// What the three drawn tiles do not already show.
const MORE_FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: ReceiptText,
    title: "הצעת מחיר מהשרטוט",
    body: "ההצעה נבנית ממה שצויר. משנים את העיצוב, והפריטים והכמויות מתעדכנים איתו.",
  },
  {
    icon: PackageCheck,
    title: "רשימת ציוד ורכש",
    body: "כל פריט נספר מתוך העיצוב, וההזמנות לספקים נגזרות ממנו.",
  },
  {
    icon: CalendarRange,
    title: "לוח הפקה",
    body: "כל אירוע מתוכנן לאחור מהתאריך שלו, ואירועים שמתנגשים נראים מראש.",
  },
  {
    icon: Presentation,
    title: "מצגת ללקוח",
    body: "מציגים לבעלי האירוע את האולם שלהם, בלי עלויות, מלאי או נתונים פנימיים.",
  },
  {
    icon: CalendarCheck,
    title: "יומן פגישות",
    body: "פגישות הלקוחות ביומן אחד, ומסתנכרנות ל־Google Calendar של מי שחיבר אותו.",
  },
];

// ⚠ The split into plans and what each includes is a draft, and no price is set yet — the rows
// say so rather than show a number nobody decided on.
const PLANS: { name: string; who: string; includes: string }[] = [
  {
    name: "סטודיו",
    who: "לסטודיו של אדם אחד",
    includes: "סקיצות, קטלוג והצעות מחיר, סט הפקה מלא להדפסה, רשימת ציוד, רכש ולוח הפקה.",
  },
  {
    name: "סטודיו וצוות",
    who: "לסטודיו עם כמה אנשי צוות ומתחמים",
    includes: "כל מה שבמסלול סטודיו, ועוד חברי צוות עם תפקידים והרשאות נפרדות לכל מתחם.",
  },
];

export default function Home() {
  return (
    <main className="landing flex min-h-dvh flex-col bg-bg">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[68px] w-full max-w-6xl items-center gap-3 px-4 sm:px-6 md:gap-8">
          <a href="#top" aria-label="Eve, לראש הדף" className="shrink-0">
            <Wordmark tone="solid" className="text-[26px]" />
          </a>
          <nav aria-label="בדף זה" className="hidden items-center gap-6 md:flex">
            {SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="text-sm whitespace-nowrap text-ink-soft transition-colors hover:text-ink">
                {s.label}
              </a>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <Link href="/login" className={`${lineCta} h-10 px-4`}>
              כניסה
            </Link>
            <Link href="/signup" className={`${inkCta} h-10 px-4`}>
              {EARLY ? "בקשת גישה" : "הרשמה"}
            </Link>
          </div>
        </div>
      </header>

      {/* The first screen: the event being made, and the promise on a card over it. The same film and the
          same card meet the visitor again at sign-in (components/event-film). */}
      <LandingFilm>
        <h1 className="font-display text-display font-extrabold text-ink text-balance lg:text-display-xl short:text-display">
          <span className="block">מהסקיצה,</span>
          <span className="block">
            אל <span className="text-accent">האירוע.</span>
          </span>
        </h1>
        <p className="mt-4 max-w-md text-lede text-ink-soft text-pretty lg:mt-6">
          מעצבים את האולם פעם אחת, והצעת המחיר, מפת ההצבה ורשימת הציוד נגזרות מאותו שרטוט. בלי לספור ביד.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3 lg:mt-9">
          <Link href="/signup" className={`${inkCta} h-12 px-7 text-[15px]`}>
            {EARLY ? "בקשת גישה מוקדמת" : "הרשמה למערכת"}
          </Link>
          <a href="#features" className={`${lineCta} h-12 px-6 text-[15px]`}>
            מה בפלטפורמה
          </a>
        </div>
      </LandingFilm>

      {/* Four kinds of account, each a row that names it: three businesses with their own sign-up, and the
          event owner, who comes in by invitation. */}
      <section id="audience" className="scroll-mt-[68px] border-t border-border bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 pt-20 pb-16 sm:px-6 sm:pt-24 sm:pb-20">
          <SectionHead title="למי זה מתאים" body="סטודיו, אולם וספק עובדים על אותו אירוע, כל אחד מהחשבון שלו. בעלי האירוע מצטרפים בהזמנה." />
          <ul className="mt-10 divide-y divide-border border-y border-border">
            {AUDIENCES.map((a) => {
              const signUp = signUpOf(a.id, EARLY);
              return (
                <AudienceRow key={a.id} label={a.label} line={a.line}>
                  <a href={`#${a.section}`} className={quietLink} aria-label={`לפרטים: ${a.label}`}>
                    לפרטים
                  </a>
                  <Link href={signUp.href} className={lineCta}>
                    {signUp.label}
                  </Link>
                </AudienceRow>
              );
            })}
            <AudienceRow label={CLIENT.label} line={CLIENT.line}>
              <Link href={CLIENT.href} className={`${lineCta} ms-auto`}>
                {CLIENT.cta}
              </Link>
            </AudienceRow>
          </ul>
        </div>
      </section>

      <section id="features" className="scroll-mt-[68px] border-t border-border">
        <div className="mx-auto w-full max-w-6xl px-4 pt-20 pb-16 sm:px-6 sm:pt-24 sm:pb-20">
          <SectionHead
            title="לסטודיו: שרטוט אחד, וכל המסמכים ממנו"
            body="מה שמצויר על תוכנית האולם הוא מה שנספר, מוצע ללקוח ונשלח לצוות ההקמה."
          />

          {/* The studio itself: the page's one wide picture. */}
          <Shot
            name="studio"
            width={2400}
            height={1500}
            alt="מסך הסקיצה: תוכנית של אולם וגן עם 25 שולחנות ממוספרים, קטלוג הפריטים מימין וספירת המושבים משמאל"
            caption="מסך הסקיצה, עם אירוע לדוגמה"
            className="mt-10"
          />

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <Tile title="סקיצה חיה של האולם" body="משרטטים את המתחם במידות אמת ומציבים עליו שולחנות, במות ועיצוב. כל שולחן מולבש: מפה, כיסאות, פרחים ופמוטים.">
              <TableDetail className="block h-full w-auto max-w-full" />
            </Tile>
            <Tile title="הקטלוג שלכם" body="כל פריט עם הגוונים, המלאי והמחיר שלו, ומצויר על התוכנית כמו שהוא נראה מלמעלה.">
              <CatalogItems className="block h-auto w-full" />
            </Tile>
            <Tile title="סט הפקה להדפסה" body="מפת הצבה לכל אזור, תוכנית במה ופירוט שולחנות. כל שולחן נושא מספר ואות עיצוב, וקריא גם בשחור־לבן.">
              <TableDetail print className="block h-[150px] w-auto max-w-full" />
            </Tile>
          </div>

          <ul className="mt-14 grid gap-x-10 gap-y-8 border-t border-border pt-10 sm:grid-cols-2 lg:grid-cols-3">
            {MORE_FEATURES.map((f) => (
              <li key={f.title} className="flex items-start gap-3.5">
                <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-ink-soft" strokeWidth={1.5} />
                <div>
                  <h3 className="text-[15px] font-medium text-ink">{f.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted text-pretty">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* The hall's own section (EVE-46): its calendar beside what it does with it. */}
      <section id="venues" className="scroll-mt-[68px] border-t border-border bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 pt-20 pb-16 sm:px-6 sm:pt-24 sm:pb-20">
          <SectionHead
            title="לאולם: כל ערב, מהאופציה ועד התפריט"
            body="התאריכים, האירועים והתפריטים של המקום מנוהלים יחד, והסטודיו של כל אירוע עובד על התוכנית שהאולם שרטט."
          />
          <div className="mt-10 grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              <Points points={VENUE_POINTS} />
              <Link href={signUpOf("venue", EARLY).href} className={`${inkCta} mt-8`}>
                {signUpOf("venue", EARLY).label}
              </Link>
            </div>
            <Shot
              name="calendar"
              phone="object-right-top"
              width={2000}
              height={1523}
              sizes="(min-width: 1024px) 620px, 100vw"
              alt="יומן תפוסה של חודש: ערבים מוזמנים לפי אולם וגן, ושתי אופציות בצבע נפרד"
              caption="יומן התפוסה, עם אירועים לדוגמה"
            />
          </div>
        </div>
      </section>

      <section id="suppliers" className="scroll-mt-[68px] border-t border-border">
        <div className="mx-auto w-full max-w-6xl px-4 pt-20 pb-16 sm:px-6 sm:pt-24 sm:pb-20">
          <SectionHead
            title="לספק: הפריטים שלכם בתוכניות של סטודיואים"
            body="פריט שמתפרסם בשוק הספקים נכנס לקטלוג של סטודיו במידות שלו, ומשם אל תוכנית האירוע."
          />
          <div className="mt-10 grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <Shot
              name="catalog"
              phone="object-right-top"
              width={2000}
              height={1379}
              sizes="(min-width: 1024px) 620px, 100vw"
              alt="קטלוג של ספק: כרטיסי פריטים עם ציור מלמעלה, מידות, קטגוריה ומחיר, וסימון של פריט ציבורי"
              caption="קטלוג של ספק, עם פריטים ומחירים לדוגמה"
              className="max-lg:order-last"
            />
            <div>
              <Points points={SUPPLIER_POINTS} />
              <Link href={signUpOf("supplier", EARLY).href} className={`${inkCta} mt-8`}>
                {signUpOf("supplier", EARLY).label}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="pricing" className="scroll-mt-[68px] border-t border-border bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 pt-20 pb-16 sm:px-6 sm:pt-24 sm:pb-20">
          <SectionHead title="מחירון" body="אלה המסלולים של סטודיו. המחירים, והמסלולים לאולמות ולספקים, עוד לא פורסמו." />
          <div className="mt-10 divide-y divide-border border-y border-border">
            {PLANS.map((p) => (
              <article key={p.name} className="grid items-center gap-x-8 gap-y-3 py-6 md:grid-cols-[minmax(0,3fr)_minmax(0,6fr)_auto]">
                <div>
                  <h3 className="text-h2 font-medium text-ink">{p.name}</h3>
                  <p className="mt-0.5 text-sm text-muted">{p.who}</p>
                </div>
                <p className="leading-relaxed text-ink-soft text-pretty">{p.includes}</p>
                <Link href={signUpOf("designer", EARLY).href} className={`${lineCta} justify-self-start md:justify-self-end`}>
                  {signUpOf("designer", EARLY).label}
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="scroll-mt-[68px] border-t border-border">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-20 pb-16 sm:px-6 sm:pt-24 sm:pb-20 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <SectionHead title="שאלות נפוצות" className="lg:sticky lg:top-28 lg:self-start" />
          <div className="divide-y divide-border border-y border-border">
            {FAQ.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lede font-medium text-ink transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" strokeWidth={1.6} />
                </summary>
                <p className="max-w-[68ch] pb-5 leading-relaxed text-ink-soft text-pretty">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 sm:py-20 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-h1 text-ink text-balance">האירוע הבא שלכם מתחיל בסקיצה אחת</h2>
            <p className="mt-3 max-w-xl leading-relaxed text-ink-soft text-pretty">פותחים חשבון, משרטטים את האולם, והמסמכים כבר נגזרים ממנו.</p>
          </div>
          <Link href="/signup" className={`${inkCta} h-12 px-7 text-[15px]`}>
            {EARLY ? "בקשת גישה מוקדמת" : "הרשמה למערכת"}
          </Link>
        </div>
      </section>

      <SiteFooter links={SECTIONS.map((s) => ({ href: `#${s.id}`, label: s.label }))} />
    </main>
  );
}

/** A feature with its picture: the drawing above, the words under it. */
function Tile({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <article className="flex flex-col rounded-md border border-border bg-canvas">
      {/* The drawing is paper in both themes (the product's pictures are coloured for a sheet). */}
      <div className="paper flex h-[220px] items-center justify-center rounded-t-md border-b border-border bg-canvas p-6">{children}</div>
      <div className="p-6">
        <h3 className="text-[17px] font-bold text-ink">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft text-pretty">{body}</p>
      </div>
    </article>
  );
}

/** One kind of account: its name, one sentence, and its way in at the row's end. */
function AudienceRow({ label, line, children }: { label: string; line: string; children: React.ReactNode }) {
  return (
    <li className="grid items-center gap-x-8 gap-y-3 py-6 md:grid-cols-[minmax(0,4fr)_minmax(0,6fr)_auto]">
      <h3 className="text-h2 font-medium text-ink">{label}</h3>
      <p className="leading-relaxed text-ink-soft text-pretty">{line}</p>
      <div className="flex items-center justify-between gap-x-5 md:min-w-[250px]">{children}</div>
    </li>
  );
}
