import type { Metadata } from "next";
import { AudiencePage, SignUpLink, audienceMetadata, pageHead } from "@/components/marketing/audience-page";
import { EveningLine } from "@/components/marketing/evening-line";
import { landHead, landLead } from "@/components/marketing/parts";
import { Caption, Shot } from "@/components/marketing/shot";

// The venue's page (EVE-60): ONE evening and everything its card holds. The month is the landing page's.
export const metadata: Metadata = audienceMetadata("venue");

export default function VenuesPage() {
  return (
    <AudiencePage business="venue" last="חשבון חדש נפתח עם המתחם הראשון, בשם של העסק.">
      {/* The card of an evening stands in the page's light beside the headline and goes on under the fold. */}
      <section className="hero-card text-on-hero">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-[5vw] gap-y-12 px-(--gutter) pt-[clamp(40px,5vw,96px)] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="lg:pb-[clamp(56px,6vw,120px)]">
            <h1 className={`${pageHead} text-on-hero lg:text-[clamp(3.5rem,5.5vw,7.5rem)]`}>תוכנה לניהול אולם אירועים: כל ערב בכרטיס אחד</h1>
            <p className={`${landLead} mt-7 max-w-[30em]`}>
              התאריך, כמות המוזמנים, המינימום, המנות המיוחדות ואנשי הקשר כתובים במקום אחד, מהאופציה הראשונה ועד סגירת הכמות.
            </p>
            <SignUpLink business="venue" className="mt-9" />
          </div>
          <Shot
            name="evening"
            width={1612}
            height={1280}
            sizes="(min-width: 1024px) 40vw, 92vw"
            alt="כרטיס של אירוע באולם: תאריך ושעה, אולם וגן, 280 מוזמנים, מינימום, מנות ספקים ומנות מיוחדות"
            className="self-end overflow-hidden rounded-t-[30px] shadow-dialog"
            position="object-top"
          />
        </div>
      </section>

      {/* The evening's hours, on a line whose distances are the hours' own. */}
      <section className="pt-[clamp(72px,9vw,160px)]">
        <div className="grid gap-x-[6vw] gap-y-6 px-(--gutter) md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-end">
          <h2 className={landHead}>לו״ז הערב, מקבלת הפנים ועד הקינוחים</h2>
          <p className={`${landLead} text-ink-soft`}>
            השעות כתובות בכרטיס, ולכל ספק שעת הגעה. הסטודיו שמקושר לאירוע רואה אותן, בלי המחירים ובלי ההערות למטבח.
          </p>
        </div>
        <EveningLine />
        <Caption>הלו״ז ש־Eve מציעה לאירוע חדש. אפשר לשנות כל שעה.</Caption>
      </section>

      {/* The menu: the sheet first, the words after it. */}
      <section className="mt-[clamp(96px,12vw,220px)] grid items-center gap-x-[7vw] gap-y-10 bg-surface px-(--gutter) py-[clamp(64px,8vw,144px)] lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)]">
        <Shot
          name="menu"
          width={1612}
          height={1344}
          sizes="(min-width: 1024px) 44vw, 92vw"
          alt="התפריט של אירוע: המנות שנבחרו מהחבילה, וחישוב לפי מבוגרים, ילדים ומנות ספקים"
          className="overflow-hidden rounded-[30px] shadow-card max-lg:order-last"
        />
        <div>
          <h2 className={landHead}>מהחבילה אל התפריט של הערב</h2>
          <p className={`${landLead} mt-6 max-w-[30em] text-ink-soft`}>
            חבילה קובעת כמה מנות בוחרים מכל סוג, מחיר למבוגר ולילד ומינימום. בכל אירוע בוחרים מתוכה, והסכום מחושב לפי הכמות.
          </p>
        </div>
      </section>

      {/* What comes back from the studio, close: the hall alone, wall to wall, by its table numbers. */}
      <section>
        <Shot
          name="hall"
          width={2880}
          height={1758}
          sizes="100vw"
          alt="סקיצת האולם שהסטודיו שיתף: שלוש שורות של שולחנות ארוכים ממוספרים ושני ברים"
          className="max-md:aspect-[4/5]"
        />
        <div className="grid gap-x-[6vw] gap-y-6 px-(--gutter) pt-[clamp(32px,4vw,72px)] md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
          <h2 className={landHead}>האולם רואה איך הסטודיו סידר את השולחנות</h2>
          <p className={`${landLead} text-ink-soft md:pt-[0.4em]`}>
            האולם מזמין את הסטודיו לאירוע, והסטודיו מעצב על התוכנית של האולם. לאולם מוצגים השולחנות, הכיסאות, הבמות והברים, בלי העיצוב ובלי המחירים של הסטודיו.
          </p>
        </div>
      </section>
    </AudiencePage>
  );
}
