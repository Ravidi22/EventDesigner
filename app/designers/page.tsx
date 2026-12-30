import type { Metadata } from "next";
import Link from "next/link";
import { AudiencePage, SignUpLink, audienceMetadata, pageHead } from "@/components/marketing/audience-page";
import { billingOpen } from "@/lib/billing/billing-open";
import { landHead, landLead, wordLink } from "@/components/marketing/parts";
import { Shot } from "@/components/marketing/shot";

// The studio's page (EVE-60): the event's own road, from the first meeting to the setup day. What the
// DRAWING turns into (the quote, the map, the list) is the landing page's story and is not told twice.
export const metadata: Metadata = audienceMetadata("designer");

export default function DesignersPage() {
  return (
    <AudiencePage business="designer" last="חשבון חדש נפתח עם שולחנות, כיסאות ובמות, ואפשר לפתוח בו אירוע לדוגמה.">
      {/* The headline, and under it the first thing a client is shown: a photograph, as wide as the screen. */}
      <section className="pt-[clamp(40px,5vw,96px)]">
        <h1 className={`${pageHead} max-w-[15em] px-(--gutter)`}>
          תוכנה למעצבי אירועים, מהפגישה הראשונה ועד יום ההקמה
        </h1>
        <div className="flex flex-col items-start gap-x-[8vw] gap-y-8 px-(--gutter) pt-[clamp(24px,2.6vw,48px)] pb-[clamp(40px,4.5vw,88px)] md:flex-row md:items-end md:justify-between">
          <p className={`${landLead} max-w-[32em] text-ink-soft`}>
            הפגישה, הסקיצה, הצעת המחיר ויום ההקמה עומדים על אותו אירוע. מה שסוכם בשלב אחד כבר נמצא בשלב הבא.
          </p>
          <SignUpLink business="designer" />
        </div>
        <Shot
          name="slide"
          night={false}
          width={2404}
          height={1340}
          sizes="100vw"
          alt="מצגת במסך מלא: תמונה של שולחן עם פרחים לבנים, נרות וכלים, ושם התמונה בפינה"
          className="aspect-[4/5] md:aspect-[21/10]"
          position="object-bottom"
          first
        />
      </section>
      <section className="grid gap-x-[6vw] gap-y-6 px-(--gutter) pt-[clamp(32px,4vw,72px)] md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start">
        <h2 className={landHead}>מצגת במסך מלא, בלי מחירים</h2>
        <p className={`${landLead} text-ink-soft md:pt-[0.4em]`}>
          המצגת נבנית מתמונות של הסטודיו. בפגישה מסמנים בה את מה שאהבו, והתמונות נשמרות בתיק האירוע.
        </p>
      </section>

      {/* The meeting: the screen comes in from the reader's side and leaves room for the words at its end. */}
      <section className="mt-[clamp(96px,12vw,220px)] grid items-end gap-x-[5vw] gap-y-10 lg:grid-cols-[minmax(0,17fr)_minmax(0,8fr)]">
        <Shot
          name="meeting"
          width={2880}
          height={1800}
          sizes="(min-width: 1024px) 68vw, 100vw"
          alt="מצב פגישה: שורת השלבים מפרטי האירוע ועד הצעת המחיר, ומתחתיה הסקיצה העיצובית של האולם"
          className="overflow-hidden shadow-dialog max-lg:order-last max-md:aspect-square lg:rounded-e-lg"
          position="object-right-top"
        />
        <div className="px-(--gutter) lg:ps-0 lg:pb-[2vw]">
          <h2 className={`${landHead} lg:text-[clamp(2.5rem,3.6vw,5.5rem)]`}>פגישה שמתקדמת שלב אחרי שלב</h2>
          <p className={`${landLead} mt-6 text-ink-soft`}>
            הסטודיו קובע אילו שלבים יש ובאיזה סדר. המחירים מופיעים רק בשלב של הצעת המחיר, ופגישה שנקטעה ממשיכה מהשלב שאליו הגיעה.
          </p>
        </div>
      </section>

      {/* The road to the setup day: the board's own list for one event, at a size that can be read. */}
      <section className="mt-[clamp(96px,12vw,220px)] grid bg-surface lg:grid-cols-2">
        <div className="flex flex-col justify-center px-(--gutter) py-[clamp(64px,8vw,144px)]">
          <h2 className={landHead}>לוח ההפקה סופר לאחור מתאריך האירוע</h2>
          <p className={`${landLead} mt-6 max-w-[30em] text-ink-soft`}>
            לסקיצה, לצוות, להזמנות, לציוד ולמפות יש תאריך יעד, ומה שנעשה מסומן מעצמו. ליום ההקמה נרשמות שעות ההעמסה, ההגעה והפירוק.
          </p>
        </div>
        <div className="hero-card flex justify-center px-(--gutter) pt-[clamp(40px,5vw,96px)]">
          <Shot
            name="road"
            width={1120}
            height={1603}
            sizes="(min-width: 1024px) 34vw, 90vw"
            alt="לוח ההפקה של אירוע אחד: סקיצה, צוות והזמנות מסומנים, לציוד ולמפות תאריך יעד, ומתחת פרטי יום ההקמה"
            className="w-full max-w-[34vw] overflow-hidden rounded-t-[30px] shadow-dialog max-lg:max-w-[440px]"
            position="object-top"
          />
        </div>
      </section>

      <section className="px-(--gutter) pt-[clamp(88px,11vw,200px)]">
        <p className="max-w-[30em] font-display text-[clamp(1.5rem,1rem+1.9vw,3.25rem)] leading-[1.25] font-bold text-pretty">
          על אותו אירוע נמצאים גם התלת־ממד, {billingOpen() ? "ההזמנות מספקים והחשבונות" : "וההזמנות מספקים"}.{" "}
          <Link href="/#features" className={wordLink}>
            ומהסקיצה יוצאים כל המסמכים
          </Link>
          .
        </p>
      </section>
    </AudiencePage>
  );
}
