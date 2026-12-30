import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { LandingFilm } from "@/components/landing-film";
import { HallChooser } from "@/components/marketing/home/hall-chooser";
import { SupplierRow } from "@/components/marketing/home/supplier-row";
import { SiteFooter, SiteHeader, inkCta, landCta, landMore, lineCta } from "@/components/marketing/parts";
import { Shot } from "@/components/marketing/shot";
import { FAQ } from "@/lib/marketing/faq";
import { PAGES, PAGE_LINKS } from "@/lib/marketing/pages";
import { supportFrom } from "@/lib/help/support";
import { waitlistArmed } from "@/lib/access/rules";
import { SITE_DESCRIPTION, SITE_TITLE, publicPage, siteOrigin } from "@/lib/seo/site";
import { jsonLd, structuredData } from "@/lib/seo/structured-data";

// THE LAYOUT (Alik, 2026-12-30; it replaced the page as wide as the window of 2026-12-28): the film is edge to
// edge, and every section after it stands in one centred column (`COLUMN`), so nothing is stretched. The
// visitor designs the film's own hall before anything is told to them; then each business has one picture of
// what it gets. The supplier's products are the one row that runs off the screen, because it moves.

/** While production is on the waitlist (ACCESS_WAITLIST, lib/access/) the sign-up buttons say what
 *  they lead to: a request, not an open door. Read at build time — the page stays static; once Eve
 *  is opened for good, removing ACCESS_WAITLIST and redeploying puts the old words back. */
const EARLY = waitlistArmed(process.env.ACCESS_WAITLIST);
const JOIN = EARLY ? "בקשת גישה" : "הרשמה";

export const metadata: Metadata = publicPage({ path: "/", title: { absolute: SITE_TITLE }, description: SITE_DESCRIPTION });

// The header's links stay on this page: each one is a section below, reached by its id.
const SECTIONS = [
  { id: "design", label: "עיצוב אולם" },
  { id: "features", label: "לסטודיו" },
  { id: "clients", label: "לבעלי אירוע" },
  { id: "venues", label: "לאולמות" },
  { id: "suppliers", label: "לספקים" },
  { id: "pricing", label: "מחירון" },
  { id: "faq", label: "שאלות נפוצות" },
];
const LINKS = SECTIONS.map((s) => ({ href: `#${s.id}`, label: s.label }));

const COLUMN = "mx-auto w-full max-w-[1160px] px-5 sm:px-8";
/** Between one section and the next. A link to a section stops under the page's own header. */
const SECTION = `${COLUMN} scroll-mt-[20px] pt-[clamp(72px,8vw,128px)]`;
const HEAD = "font-display text-[clamp(1.875rem,1.3rem+1.9vw,3.25rem)] leading-[1.1] font-extrabold text-ink text-balance";
const LEAD = "text-[1.125rem] leading-[1.6] text-ink-soft text-pretty";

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
          <a href="#design" className={`${inkCta} ${landCta}`}>
            לעצב את האולם הזה
          </a>
          <Link href="/signup" className={`${lineCta} ${landCta}`}>
            {JOIN}
          </Link>
        </div>
      </LandingFilm>

      {/* The film's hall, in the visitor's hands: no account, and nothing to load but pictures. */}
      <section id="design" className={SECTION}>
        <div className="mb-8 max-w-[38em] lg:mb-10">
          <h2 className={HEAD}>בוחרים, והאולם משתנה</h2>
          <p className={`${LEAD} mt-4`}>בד, תאורה ופרחים. אותו אולם, בעיצוב שלכם, בלי הרשמה.</p>
        </div>
        <HallChooser>
          <Link href="/signup" className={`${inkCta} h-12 px-7 text-[15px]`}>
            {JOIN}
          </Link>
        </HallChooser>
      </section>

      <section id="features" className={SECTION}>
        <div className="flex flex-col items-start gap-x-16 gap-y-6 md:flex-row md:items-end md:justify-between">
          <h2 className={`${HEAD} max-w-[13em]`}>לסטודיו: שרטוט אחד, וכל המסמכים ממנו</h2>
          <Link href={PAGES.designer.path} className={`${landMore} md:mb-2`}>
            {PAGES.designer.more}
          </Link>
        </div>
        <Shot
          name="studio"
          width={2880}
          height={1707}
          sizes="(min-width: 1160px) 1096px, 100vw"
          alt="מסך הסקיצה: תוכנית של אולם וגן עם 25 שולחנות ממוספרים, קטלוג הפריטים מימין וספירת המושבים משמאל"
          className="mt-8 overflow-hidden rounded-lg shadow-card max-md:aspect-[4/5] lg:mt-10"
        />
        <Example>מסך הסקיצה, עם אירוע לדוגמה</Example>
      </section>

      {/* What the client gets of the drawing: the quote's sheets, taller than the band that holds them. */}
      <section id="clients" className={SECTION}>
        <div className="hero-card grid overflow-hidden rounded-lg text-on-hero lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="p-7 sm:p-10 lg:self-center lg:p-14">
            <h2 className={`${HEAD} text-on-hero`}>בעלי האירוע מקבלים הצעת מחיר, ואת הסקיצה עצמה</h2>
            <p className={`${LEAD} mt-4 text-on-hero`}>
              ההצעה נבנית ממה שמצויר. הסקיצה נפתחת בהזמנה אישית, בלי מחירים, ומי שרוצה שינוי מסמן אותו עליה ומחכה לאישור הסטודיו.
            </p>
          </div>
          <div className="relative h-[84vw] sm:h-[420px] lg:h-auto lg:min-h-[480px]">
            <Shot
              name="quote-cover"
              night={false}
              width={1400}
              height={1980}
              sizes="(min-width: 1024px) 270px, 44vw"
              alt="שער של הצעת מחיר לעיצוב אירוע"
              className="absolute end-6 top-12 w-[44%] shadow-dialog"
            />
            <Shot
              name="quote"
              night={false}
              width={1400}
              height={1980}
              sizes="(min-width: 1024px) 330px, 54vw"
              alt="עמוד של הצעת מחיר: סידור האולם, 25 שולחנות ו־310 מקומות ישיבה"
              className="absolute start-6 top-6 w-[54%] shadow-dialog lg:start-0"
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="crew" className={`${SECTION} grid items-center gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-14`}>
        <div>
          <h2 id="crew" className={HEAD}>
            צוות ההקמה מקבל מפה, ורשימת ציוד שנספרה ממנה
          </h2>
          <p className={`${LEAD} mt-4`}>כל שולחן במקום שלו, במספר ובמידות. המפה והרשימה נקראות גם בשחור־לבן.</p>
        </div>
        <Shot
          name="map"
          night={false}
          width={2400}
          height={1590}
          sizes="(min-width: 1024px) 670px, 100vw"
          alt="דף של מפת ההצבה: אולם עם שולחנות ממוספרים, מרחקים במטרים, מקרא וקנה מידה"
          className="overflow-hidden rounded-field shadow-card"
        />
      </section>

      <section id="venues" className={`${SECTION} grid items-center gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:gap-14`}>
        <div className="lg:order-2">
          <h2 className={HEAD}>לאולם: כל ערב, מהאופציה ועד התפריט</h2>
          <p className={`${LEAD} mt-4`}>
            אופציה מסומנת בנפרד, עד היום שנקבע לה. הסטודיו שמעצב את הערב מקבל כל שינוי בתאריך ובמספר המוזמנים, והמחירים נשארים באולם.
          </p>
          <Link href={PAGES.venue.path} className={`${landMore} mt-6 inline-block`}>
            {PAGES.venue.more}
          </Link>
        </div>
        <div>
          <Shot
            name="calendar"
            width={2880}
            height={1538}
            sizes="(min-width: 1024px) 1000px, 160vw"
            alt="יומן תפוסה של חודש: ערבים מוזמנים לפי אולם וגן, ושתי אופציות בצבע נפרד"
            className="aspect-square overflow-hidden rounded-lg shadow-card md:aspect-[4/3]"
            position="object-right-top"
          />
          <Example>יומן התפוסה, עם אירועים לדוגמה</Example>
        </div>
      </section>

      {/* A supplier's real products, passing by: each opens in 3D. */}
      <section id="suppliers" className="scroll-mt-[20px] pt-[clamp(72px,8vw,128px)]">
        <div className={`${COLUMN} mb-8 grid items-end gap-x-14 gap-y-5 lg:mb-10 lg:grid-cols-2`}>
          <h2 className={HEAD}>לספק: הפריטים שלכם בתוכניות של סטודיואים</h2>
          <div>
            <p className={LEAD}>פריט שמתפרסם בשוק הספקים נכנס לתוכנית במידות שלו, וההזמנה חוזרת עם הפריטים, הכמויות והתאריכים.</p>
            <Link href={PAGES.supplier.path} className={`${landMore} mt-4 inline-block`}>
              {PAGES.supplier.more}
            </Link>
          </div>
        </div>
        <SupplierRow />
      </section>

      {/* What is not known yet beside what is asked: two unequal columns on one line. */}
      <div className={`${COLUMN} grid gap-x-14 gap-y-16 py-[clamp(72px,8vw,128px)] lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]`}>
        <section id="pricing" className="scroll-mt-[100px]">
          <h2 className={HEAD}>מחירון</h2>
          <p className={`${LEAD} mt-4 max-w-[30em]`}>
            לסטודיו יהיו שני מסלולים: לאדם אחד, ולצוות עם תפקידים והרשאות. המחירים, והמסלולים לאולמות ולספקים, עוד לא פורסמו.
          </p>
        </section>
        <section id="faq" className="scroll-mt-[100px]">
          <h2 className={HEAD}>שאלות נפוצות</h2>
          <div className="mt-6 divide-y divide-border">
            {FAQ.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[1.0625rem] font-semibold text-ink transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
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
        <section className={`${COLUMN} flex flex-col items-center gap-8 pt-[clamp(64px,8vw,120px)] pb-[clamp(80px,10vw,160px)] text-center`}>
          <h2 className={HEAD}>האירוע הבא מתחיל בסקיצה אחת</h2>
          <Link href="/signup" className={`${inkCta} ${landCta}`}>
            {JOIN}
          </Link>
        </section>
        <SiteFooter links={[...PAGE_LINKS, ...LINKS.filter((l) => l.href === "#pricing" || l.href === "#faq")]} />
      </div>
    </main>
  );
}

/** Under a picture of the app: the data in it is an example, and this says so. */
function Example({ children }: { children: string }) {
  return <p className="pt-3 text-[0.8125rem] text-muted">{children}</p>;
}
