import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { ItemShelf } from "@/components/item-shelf";
import { LandingFilm } from "@/components/landing-film";
import { SiteFooter, SiteHeader, inkCta, landCta, landHead, landLead, landMore, lineCta, wordLink } from "@/components/marketing/parts";
import { Caption, Shot } from "@/components/marketing/shot";
import { CLIENT, signUpOf } from "@/lib/marketing/audiences";
import { FAQ } from "@/lib/marketing/faq";
import { PAGES, PAGE_LINKS } from "@/lib/marketing/pages";
import { supportFrom } from "@/lib/help/support";
import { waitlistArmed } from "@/lib/access/rules";
import { SITE_DESCRIPTION, SITE_TITLE, publicPage, siteOrigin } from "@/lib/seo/site";
import { jsonLd, structuredData } from "@/lib/seo/structured-data";

// THE LAYOUT (Ravid, 2026-12-28): the page is as wide as the window. Every section stands on `--gutter`
// (app/globals.css), never in a centred column, and its pictures run to an edge of the screen or off it. No
// cards and no icon grid: one drawing is followed from the sketch to the client and to the crew, then each
// business has a composition of its own. Only running text keeps a readable line.

/** While production is on the waitlist (ACCESS_WAITLIST, lib/access/) the sign-up buttons say what
 *  they lead to: a request, not an open door. Read at build time — the page stays static; once Eve
 *  is opened for good, removing ACCESS_WAITLIST and redeploying puts the old words back. */
const EARLY = waitlistArmed(process.env.ACCESS_WAITLIST);
const JOIN = EARLY ? "בקשת גישה" : "הרשמה";

export const metadata: Metadata = publicPage({ path: "/", title: { absolute: SITE_TITLE }, description: SITE_DESCRIPTION });

// The header's links stay on this page: each one is a section below, reached by its id.
const SECTIONS = [
  { id: "features", label: "לסטודיו" },
  { id: "clients", label: "לבעלי אירוע" },
  { id: "venues", label: "לאולמות" },
  { id: "suppliers", label: "לספקים" },
  { id: "pricing", label: "מחירון" },
  { id: "faq", label: "שאלות נפוצות" },
];
const LINKS = SECTIONS.map((s) => ({ href: `#${s.id}`, label: s.label }));

export default function Home() {
  return (
    <main className="landing flex min-h-dvh flex-col bg-bg">
      {/* What the page tells a machine (EVE-61). React escapes nothing inside a script, so jsonLd does. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData(siteOrigin(), FAQ, supportFrom(process.env).email)) }} />
      <SiteHeader links={LINKS} signUp="/signup" signUpLabel={JOIN} />

      {/* The first screen: the event being made, and the promise on a card over it. The same film and the
          same card meet the visitor again at sign-in (components/event-film). */}
      <LandingFilm>
        <h1 className="font-display text-display font-extrabold text-ink text-balance lg:text-[clamp(4.25rem,3.7vw,6.25rem)] lg:leading-[0.98] short:text-display">
          <span className="block">מהסקיצה,</span>
          <span className="block">
            אל <span className="text-accent">האירוע.</span>
          </span>
        </h1>
        <p className="mt-4 max-w-[27em] text-lede text-ink-soft text-pretty lg:mt-6 lg:text-[clamp(1.0625rem,0.95vw,1.5rem)]">
          מעצבים את האולם פעם אחת, והצעת המחיר, מפת ההצבה ורשימת הציוד נגזרות מאותו שרטוט.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3 lg:mt-9">
          <Link href="/signup" className={`${inkCta} ${landCta}`}>
            {JOIN}
          </Link>
          <a href="#features" className={`${lineCta} ${landCta}`}>
            מה בפלטפורמה
          </a>
        </div>
      </LandingFilm>

      {/* Who it is for, as one sentence. Each of the four is the way to its own part of the page. */}
      <section id="audience" className="scroll-mt-[68px] px-(--gutter) py-[clamp(72px,11vw,200px)]">
        <h2 className={`${landHead} text-pretty`}>
          על אותו אירוע עובדים{" "}
          <a href="#features" className={wordLink}>
            הסטודיו
          </a>
          ,{" "}
          <a href="#venues" className={wordLink}>
            האולם
          </a>
          ,{" "}
          <a href="#suppliers" className={wordLink}>
            ספק הציוד
          </a>{" "}
          <a href="#clients" className={wordLink}>
            ובעלי האירוע
          </a>
          . כל אחד מהחשבון שלו.
        </h2>
      </section>

      {/* ── One drawing, followed ─────────────────────────────────────────────────────────────────────
          The sketch, edge to edge. */}
      <section id="features" className="scroll-mt-[68px]">
        <div className="flex flex-col items-start gap-x-16 gap-y-7 px-(--gutter) md:flex-row md:items-end md:justify-between">
          <h2 className={`${landHead} max-w-[13em]`}>לסטודיו: שרטוט אחד, וכל המסמכים ממנו</h2>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-4 md:mb-3 md:flex-row-reverse">
            <Link href={signUpOf("designer", EARLY).href} className={`${inkCta} ${landCta}`}>
              {signUpOf("designer", EARLY).label}
            </Link>
            <Link href={PAGES.designer.path} className={landMore}>
              {PAGES.designer.more}
            </Link>
          </div>
        </div>
        <Shot
          name="studio"
          width={2880}
          height={1707}
          sizes="100vw"
          alt="מסך הסקיצה: תוכנית של אולם וגן עם 25 שולחנות ממוספרים, קטלוג הפריטים מימין וספירת המושבים משמאל"
          className="mt-[clamp(32px,5vw,88px)] max-md:aspect-[4/5]"
          position="object-center"
        />
        <Caption>מסך הסקיצה, עם אירוע לדוגמה</Caption>
      </section>

      {/* …what the client gets of it: the quote's sheets, standing in the page's one
          lit band and leaving it at the foot. */}
      <section id="clients" className="hero-card mt-[clamp(72px,9vw,160px)] scroll-mt-[68px] overflow-hidden text-on-hero">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-[6vw] gap-y-12 pt-[clamp(56px,7vw,128px)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="px-(--gutter) lg:pe-0 lg:pb-[clamp(56px,7vw,128px)]">
            <h2 className={landHead}>בעלי האירוע מקבלים הצעת מחיר, ואת הסקיצה עצמה</h2>
            <p className={`${landLead} mt-6 max-w-[34em]`}>
              ההצעה נבנית ממה שמצויר. הסקיצה נפתחת בהזמנה אישית, בלי מחירים, ומי שרוצה שינוי מסמן אותו עליה ומחכה לאישור הסטודיו.
            </p>
            <Link href={CLIENT.href} className={`${lineCta} ${landCta} mt-9 border-current text-on-hero hover:bg-transparent hover:underline`}>
              {CLIENT.cta}
            </Link>
          </div>
          {/* The two sheets are taller than the band: its foot cuts them. */}
          <div className="relative h-[76vw] md:h-[56vw] lg:h-auto lg:min-h-[36vw]">
            <Shot
              name="quote-cover"
              night={false}
              width={1400}
              height={1980}
              sizes="(min-width: 1024px) 28vw, 56vw"
              alt="שער של הצעת מחיר לעיצוב אירוע"
              className="absolute end-(--gutter) top-[7vw] w-[52vw] shadow-dialog lg:w-[27vw]"
            />
            <Shot
              name="quote"
              night={false}
              width={1400}
              height={1980}
              sizes="(min-width: 1024px) 32vw, 64vw"
              alt="עמוד של הצעת מחיר: סידור האולם, 25 שולחנות ו־310 מקומות ישיבה"
              className="absolute start-(--gutter) top-0 w-[62vw] shadow-dialog lg:start-0 lg:w-[33vw]"
            />
          </div>
        </div>
      </section>

      {/* …and what the crew gets: the map as it is printed, running off the page. */}
      <section aria-labelledby="crew" className="overflow-hidden pt-[clamp(72px,9vw,160px)]">
        <h2 id="crew" className={`${landHead} max-w-[15em] px-(--gutter)`}>
          צוות ההקמה מקבל מפה, ורשימת ציוד שנספרה ממנה
        </h2>
        <p className={`${landLead} mt-6 max-w-[34em] px-(--gutter) text-ink-soft`}>
          כל שולחן במקום שלו, במספר ובמידות. המפה והרשימה נקראות גם בשחור־לבן.
        </p>
        {/* Two sheets of one booklet at their own sizes: the list beside the map, the map leaving the screen. */}
        <div className="mt-[clamp(32px,5vw,88px)] flex flex-col-reverse gap-[4vw] md:flex-row md:items-start md:ps-(--gutter)">
          <Shot
            name="pack"
            night={false}
            width={1200}
            height={1600}
            sizes="(min-width: 768px) 24vw, 70vw"
            alt="רשימת ציוד: שולחנות, כיסאות, מפיות וברים, עם כמות, רזרבה וסימון לכל שורה"
            className="ms-(--gutter) w-[68vw] shrink-0 overflow-hidden shadow-card max-md:aspect-square md:ms-0 md:mt-[8vw] md:w-[24vw]"
            position="object-top"
          />
          <Shot
            name="map"
            night={false}
            width={2400}
            height={1590}
            sizes="(min-width: 768px) 74vw, 100vw"
            alt="דף של מפת ההצבה: אולם עם שולחנות ממוספרים, מרחקים במטרים, מקרא וקנה מידה"
            className="w-full shrink-0 shadow-card md:w-[74vw]"
          />
        </div>
      </section>

      {/* ── The hall (EVE-46): its month, as wide as the window. ────────────────────────────────────── */}
      <section id="venues" className="mt-[clamp(88px,11vw,200px)] scroll-mt-[68px] bg-surface pt-[clamp(64px,8vw,144px)]">
        <h2 className={`${landHead} px-(--gutter)`}>לאולם: כל ערב, מהאופציה ועד התפריט</h2>
        <Shot
          name="calendar"
          width={2880}
          height={1538}
          sizes="100vw"
          alt="יומן תפוסה של חודש: ערבים מוזמנים לפי אולם וגן, ושתי אופציות בצבע נפרד"
          className="mt-[clamp(28px,4vw,72px)] max-md:aspect-square"
          position="object-right-top"
        />
        <Caption>יומן התפוסה, עם אירועים לדוגמה</Caption>
        <div className="flex flex-col items-start gap-x-[8vw] gap-y-8 px-(--gutter) pt-[clamp(28px,4vw,72px)] pb-[clamp(64px,8vw,144px)] md:flex-row md:items-end md:justify-between">
          <p className={`${landLead} max-w-[38em]`}>
            אופציה מסומנת בנפרד, עד היום שנקבע לה. כרטיס האירוע מחזיק את המוזמנים, המנות המיוחדות, התפריט ולוח הערב. הסטודיו שמעצב את הערב מקבל כל שינוי בתאריך ובמספר המוזמנים, והמחירים נשארים באולם.
          </p>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-4 md:flex-row-reverse">
            <Link href={signUpOf("venue", EARLY).href} className={`${inkCta} ${landCta}`}>
              {signUpOf("venue", EARLY).label}
            </Link>
            <Link href={PAGES.venue.path} className={landMore}>
              {PAGES.venue.more}
            </Link>
          </div>
        </div>
      </section>

      {/* ── The supplier: the items themselves, at one scale, and the order that comes back. ─────────── */}
      <section id="suppliers" className="plan-ground scroll-mt-[68px] overflow-hidden bg-bg pt-[clamp(72px,9vw,160px)]">
        <ItemShelf className="ps-(--gutter)" />
        <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-x-[5vw] gap-y-12 pt-[clamp(56px,8vw,144px)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="px-(--gutter) lg:self-start lg:pe-0 lg:pb-[clamp(72px,9vw,160px)]">
            <h2 className={landHead}>לספק: הפריטים שלכם בתוכניות של סטודיואים</h2>
            <p className={`${landLead} mt-6 max-w-[34em] text-ink-soft`}>
              פריט שמתפרסם בשוק הספקים נכנס לתוכנית במידות שלו. ההזמנה חוזרת עם הפריטים, הכמויות והתאריכים, ועונים עליה באישור מלא, חלקי או בדחייה.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Link href={signUpOf("supplier", EARLY).href} className={`${inkCta} ${landCta}`}>
                {signUpOf("supplier", EARLY).label}
              </Link>
              <Link href={PAGES.supplier.path} className={landMore}>
                {PAGES.supplier.more}
              </Link>
            </div>
          </div>
          <Shot
            name="orders"
            width={2100}
            height={920}
            sizes="(min-width: 1024px) 60vw, 160vw"
            alt="הזמנה של סטודיו במסך של ספק: פריטים, כמויות ותאריכים, וכפתורי אישור, אישור חלקי ודחייה"
            className="mb-[clamp(56px,9vw,160px)] w-[150vw] overflow-hidden rounded-s-lg shadow-card max-lg:ms-(--gutter) lg:w-[56vw]"
          />
        </div>
      </section>

      {/* What is not known yet beside what is asked: two unequal columns on one line. */}
      <div className="grid gap-x-[8vw] gap-y-[clamp(72px,14vw,120px)] bg-surface px-(--gutter) py-[clamp(72px,9vw,160px)] lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
        <section id="pricing" className="scroll-mt-[140px]">
          <h2 className={landHead}>מחירון</h2>
          <p className={`${landLead} mt-6 max-w-[30em] text-ink-soft`}>
            לסטודיו יהיו שני מסלולים: לאדם אחד, ולצוות עם תפקידים והרשאות. המחירים, והמסלולים לאולמות ולספקים, עוד לא פורסמו.
          </p>
        </section>
        <section id="faq" className="scroll-mt-[140px]">
          <h2 className={landHead}>שאלות נפוצות</h2>
          <div className="mt-[clamp(20px,2.4vw,40px)] divide-y divide-border">
            {FAQ.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[clamp(1.0625rem,0.9rem+0.45vw,1.5rem)] font-semibold text-ink transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" strokeWidth={1.6} />
                </summary>
                <p className="max-w-[62ch] pb-6 leading-relaxed text-ink-soft text-pretty">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>

      {/* The page's light turns blue at its foot, as every page of the app does (.page-ground). */}
      <div className="page-ground">
        <section className="flex flex-col items-start gap-9 px-(--gutter) pt-[clamp(72px,10vw,180px)] pb-[clamp(88px,14vw,260px)]">
          <h2 className={`${landHead} max-w-[11em]`}>האירוע הבא מתחיל בסקיצה אחת</h2>
          <Link href="/signup" className={`${inkCta} ${landCta}`}>
            {JOIN}
          </Link>
        </section>
        <SiteFooter links={[...PAGE_LINKS, ...LINKS.filter((l) => l.href === "#pricing" || l.href === "#faq")]} />
      </div>
    </main>
  );
}
