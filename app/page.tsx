import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarRange,
  Check,
  ChevronDown,
  Mail,
  PackageCheck,
  Palette,
  PartyPopper,
  Presentation,
  ReceiptText,
  type LucideIcon,
} from "lucide-react";
import { Wordmark } from "@/components/wordmark";
import { AuthArt } from "@/components/auth-art/auth-art";
import { CatalogItems, HallPlan, TableDetail } from "@/components/landing-plan";
import type { AccountKind } from "@/lib/auth/kinds";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import { legalPublished } from "@/lib/legal/status";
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
  { id: "features", label: "מה בפלטפורמה" },
  { id: "pricing", label: "מחירון" },
  { id: "faq", label: "שאלות נפוצות" },
];

/** A real screenshot of the studio, under /public (e.g. "/landing/studio.png"). Until one is
 *  there, the hero shows a hall drawn by the studio's own drawing code (components/landing-plan). */
const HERO_SHOT: string | null = null;

// A client does not sign up on their own: they come in through their designer's invitation, which
// is what attaches them to their event (event_clients). An open sign-up would land them on an
// empty portal. So the client card carries no sign-up button, only how they get in.
const AUDIENCES: Record<AccountKind, { icon: LucideIcon; title: string; body: string; points: string[]; cta?: string }> = {
  studio: {
    icon: Palette,
    title: "מעצבי אירועים וספקים",
    body: "הסטודיו שלכם במקום אחד: הקטלוג, המתחמים והאירועים, מהפגישה הראשונה עם הלקוח ועד שהצוות פורק את המשאית.",
    points: [
      "משרטטים את האולם פעם אחת, במידות אמת",
      "הצעת מחיר, מפת הצבה ורשימת ציוד מאותו שרטוט",
      "צוות עם הרשאות, לפי תפקיד ולפי מתחם",
    ],
    cta: "הרשמה לספקים ומעצבים",
  },
  client: {
    icon: PartyPopper,
    title: "בעלי אירוע",
    body: "יש לכם אירוע קרוב? המעצב שלכם שולח לכם הזמנה אישית, ומשם רואים את הסקיצה והתוכנית שהוא הכין לכם.",
    points: [
      "האולם שלכם, מולבש, עוד לפני שהוזמן פריט אחד",
      "מסמנים מה אהבתם בגלריית ההשראה",
      "כל מה שסוכם עם המעצב, במקום אחד",
    ],
  },
};

// What the three drawn tiles do not already show.
const MORE_FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: ReceiptText,
    title: "הצעת מחיר מהשרטוט",
    body: "ההצעה נגזרת ממה שצויר. משנים את העיצוב, והמספרים מתעדכנים איתו.",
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
    body: "פגישות הלקוחות ביומן אחד, מסונכרנות ל־Google Calendar של כל חבר צוות.",
  },
];

// ⚠ The split into plans and what each includes is a draft, and no price is set yet — the rows
// say so rather than show a number nobody decided on.
const PLANS: { name: string; who: string; includes: string }[] = [
  {
    name: "סטודיו",
    who: "למעצב או לספק עצמאי",
    includes: "סקיצות, קטלוג והצעות מחיר, סט הפקה מלא להדפסה, רשימת ציוד, רכש ולוח הפקה.",
  },
  {
    name: "סטודיו וצוות",
    who: "לסטודיו עם כמה אנשי צוות ומתחמים",
    includes: "כל מה שבמסלול סטודיו, ועוד חברי צוות עם תפקידים והרשאות נפרדות לכל מתחם.",
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "צריך להתקין משהו?",
    a: "לא. Eve עובדת בדפדפן. את העריכה נוח לעשות ממחשב, והצפייה וההפקות זמינות גם מטאבלט בשטח.",
  },
  {
    q: "אפשר לעבוד עם הקטלוג שלי?",
    a: "כן. מעלים את הפריטים שלכם עם הגוונים, המלאי והמחירים, והם אלה שמוצבים על הסקיצה. ספריית שולחנות בסיסית מותקנת בחשבון כבר בהרשמה, והיא שלכם לעריכה.",
  },
  {
    q: "איך בעלי אירוע נכנסים?",
    a: "בהזמנה מהמעצב. המעצב שולח קישור אישי לאירוע, בעלי האירוע יוצרים חשבון דרכו ורואים את הסקיצה והתוכנית שלהם.",
  },
  {
    q: "מה הלקוח שלי רואה?",
    a: "את העיצוב בלבד. מחירי עלות, מלאי ונתונים פנימיים של הסטודיו לא מוצגים במצגת או באזור הלקוח.",
  },
  {
    q: "אפשר לצרף אנשי צוות?",
    a: "כן. לכל חבר צוות יש תפקיד, וההרשאה למתחמים ניתנת לכל אחד בנפרד. מי שלא קיבל גישה למתחם לא רואה אותו.",
  },
  {
    q: "המפות קריאות בהדפסה?",
    a: "כן. מפת ההצבה ורשימת הציוד בנויות להדפסה בשחור־לבן: ההבחנות נשענות על צורה, משקל וכיתוב, לא על צבע.",
  },
  {
    q: "זה מתחבר ליומן Google?",
    a: "כן. הפגישות נכתבות ליומן ייעודי בחשבון Google שלכם, והאירועים מהיומנים שלכם מופיעים ב־Eve כזמן תפוס.",
  },
];

// The drawing sheet's two link-buttons (components/button.tsx's primary and outline, as links).
const inkCta =
  "press inline-flex h-11 items-center justify-center rounded-full bg-cta shadow-cta px-5 text-sm font-bold whitespace-nowrap text-on-cta transition-colors hover:bg-cta-hover";
const lineCta =
  "press inline-flex h-11 items-center justify-center rounded-full border-[1.5px] border-ink px-5 text-sm font-bold whitespace-nowrap text-ink transition-colors hover:bg-tray";

const rise = (ms: number) => ({ animationDelay: `${ms}ms` });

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

      {/* The first screen: the promise beside the drawing the account screens open on
          (components/auth-art) — the sketch that becomes the event on paper, the live hall in the
          dark. The same drawing greets the visitor again at sign-in. */}
      <section id="top" className="page-ground scroll-mt-[68px]">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:min-h-[calc(100dvh-68px)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-10">
          <div className="flex flex-col items-start">
            <h1 className="font-display text-display font-extrabold text-ink text-balance lg:text-display-xl">
              <span className="hero-rise block" style={rise(60)}>
                מהסקיצה,
              </span>
              <span className="hero-rise block" style={rise(160)}>
                אל <span className="text-accent">האירוע.</span>
              </span>
            </h1>
            <p className="hero-rise mt-6 max-w-md text-lede text-ink-soft text-pretty" style={rise(280)}>
              מעצבים את האולם פעם אחת, והצעת המחיר, מפת ההצבה ורשימת הציוד נגזרות מאותו שרטוט. בלי לספור ביד.
            </p>
            <div className="hero-rise mt-9 flex flex-wrap items-center gap-3" style={rise(380)}>
              <Link href="/signup" className={`${inkCta} h-12 px-7 text-[15px]`}>
                {EARLY ? "בקשת גישה מוקדמת" : "הרשמה למערכת"}
              </Link>
              <a href="#features" className={`${lineCta} h-12 px-6 text-[15px]`}>
                מה בפלטפורמה
              </a>
            </div>
          </div>

          <div className="hero-rise h-[min(640px,72dvh)] min-h-[420px]" style={rise(200)}>
            <AuthArt />
          </div>
        </div>
      </section>

      {/* Two doors, weighted as the product is: the studio's is the wide one. */}
      <section id="audience" className="scroll-mt-[68px] border-t border-border bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 pt-20 pb-16 sm:px-6 sm:pt-24 sm:pb-20">
          <SectionHead title="למי זה מתאים" body="שני סוגי חשבון, כניסה אחת. כל אחד רואה את מה ששלו." />
          <div className="mt-10 grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <Audience kind="studio" className="bg-bg" />
            <Audience kind="client" className="bg-bg" />
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-[68px] border-t border-border">
        <div className="mx-auto w-full max-w-6xl px-4 pt-20 pb-16 sm:px-6 sm:pt-24 sm:pb-20">
          <SectionHead
            title="מה מחכה לכם בפלטפורמה"
            body="מעצבים פעם אחת על מפת האולם. מאותו מסמך המערכת מפיקה את כל מה שהאירוע רץ עליו."
          />

          {/* The hall, drawn by the studio's own drawing code: the page's one wide picture. */}
          <figure className="paper mt-10 overflow-hidden rounded-md border border-border bg-canvas">
            {HERO_SHOT ? (
              <Image
                src={HERO_SHOT}
                alt="מסך הסקיצה של Eve: אולם עם שולחנות, במה ועיצוב"
                width={1600}
                height={1000}
                className="block h-auto w-full"
              />
            ) : (
              <HallPlan className="mx-auto block h-auto w-full max-w-4xl p-4 sm:p-8" />
            )}
            {!HERO_SHOT && (
              <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-border px-5 py-3 text-caption text-muted">
                <span>אולם של 220 מקומות, משורטט באותו קוד שמצייר את הסקיצה בסטודיו</span>
                <span dir="ltr" className="nums font-mono">
                  26.00 × 16.00 m
                </span>
              </figcaption>
            )}
          </figure>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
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

      <section id="pricing" className="scroll-mt-[68px] border-t border-border bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 pt-20 pb-16 sm:px-6 sm:pt-24 sm:pb-20">
          <SectionHead title="מחירון" body="המסלולים הם של הסטודיו. בעלי אירוע נכנסים בהזמנת המעצב. המחירים יפורסמו בקרוב, וההרשמה פתוחה כבר עכשיו." />
          <div className="mt-10 divide-y divide-border border-y border-border">
            {PLANS.map((p) => (
              <article key={p.name} className="grid items-center gap-x-8 gap-y-3 py-6 md:grid-cols-[minmax(0,3fr)_minmax(0,6fr)_auto]">
                <div>
                  <h3 className="text-h2 font-medium text-ink">{p.name}</h3>
                  <p className="mt-0.5 text-sm text-muted">{p.who}</p>
                </div>
                <p className="leading-relaxed text-ink-soft text-pretty">{p.includes}</p>
                <Link href="/signup" className={`${lineCta} justify-self-start md:justify-self-end`}>
                  {EARLY ? "בקשת גישה" : "הרשמה"}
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

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted sm:px-6">
          <span className="flex items-center gap-3">
            <Wordmark tone="mono" className="text-[18px]" />
            עיצוב אירועים, ממקור אמת אחד
          </span>
          <nav aria-label="תחתית הדף" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="transition-colors hover:text-ink">
                {s.label}
              </a>
            ))}
            {/* The legal documents (EVE-8/9/10) — linked from here only once a lawyer has approved
                them; until then they are drafts nothing points at (lib/legal/status.ts). */}
            {legalPublished() &&
              LEGAL_DOCS.map((d) => (
                <Link key={d.slug} href={d.path} className="transition-colors hover:text-ink">
                  {d.title}
                </Link>
              ))}
            <Link href="/login" className="transition-colors hover:text-ink">
              כניסה
            </Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}

function SectionHead({ title, body, className = "" }: { title: string; body?: string; className?: string }) {
  return (
    <div className={`max-w-2xl ${className}`}>
      <h2 className="font-display text-h1 text-ink text-balance">{title}</h2>
      {body && <p className="mt-3 leading-relaxed text-ink-soft text-pretty">{body}</p>}
    </div>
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

function Audience({ kind, className }: { kind: AccountKind; className: string }) {
  const a = AUDIENCES[kind];
  return (
    <article className={`flex flex-col rounded-md border border-border p-6 sm:p-8 ${className}`}>
      <div className="flex items-center gap-3">
        <a.icon className="h-5 w-5 shrink-0 text-ink-soft" strokeWidth={1.5} />
        <h3 className="text-h2 font-medium text-ink">{a.title}</h3>
      </div>
      <p className="mt-3 max-w-[60ch] leading-relaxed text-ink-soft text-pretty">{a.body}</p>
      <ul className="mt-6 flex flex-1 flex-col gap-2.5">
        {a.points.map((item) => (
          <li key={item} className="flex items-start gap-2.5 text-sm text-ink-soft">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={2} />
            {item}
          </li>
        ))}
      </ul>
      {a.cta ? (
        <Link href="/signup" className={`${lineCta} mt-8 self-start`}>
          {EARLY ? "בקשת גישה לספקים ומעצבים" : a.cta}
        </Link>
      ) : (
        <p className="mt-8 flex items-center gap-2.5 text-sm font-medium text-ink">
          <Mail className="h-[18px] w-[18px] shrink-0 text-ink-soft" strokeWidth={1.5} />
          הכניסה בהזמנה מהמעצב שלכם
        </p>
      )}
    </article>
  );
}
