import type { Metadata } from "next";
import { ItemSymbol } from "@/components/item-symbol";
import { AudiencePage, SignUpLink, audienceMetadata, pageHead } from "@/components/marketing/audience-page";
import { landHead, landLead } from "@/components/marketing/parts";
import { Caption, Shot } from "@/components/marketing/shot";
import { chandelierOf, chandelierTiers } from "@/lib/catalog/chandelier";
import { SHEET_HEAD, SHEET_ROWS } from "@/lib/marketing/sheet";

// The supplier's page (EVE-60): ONE item, from its measure to the order that asks for eight of it. The line of
// items and the order's own card are the landing page's.
export const metadata: Metadata = audienceMetadata("supplier");

const DIAMETER = 1100;
/** Beside the drawing, the measure a plan prints: a line as long as the item is wide. */
const FOOT = 110;
/** How far out the drawing reaches, as a share of the footprint: the outermost lights, as ItemSymbol sizes them. */
const ARMS = 12;
const RING = chandelierTiers(chandelierOf(undefined, undefined), ARMS)[0].r;
const REACH = RING + Math.min(0.1, ((Math.PI * RING) / ARMS) * 0.35);

/** An invented order, as the lines a supplier reads: how many, and of what. */
const ORDER = [
  { count: 300, name: "כיסא קרוסבק" },
  { count: 40, name: "פמוט חמישה קנים" },
  { count: 8, name: "נברשת 12 קנים" },
];

export default function EquipmentSuppliersPage() {
  return (
    <AudiencePage business="supplier" last="קטלוג חדש נפתח ריק, ומתמלא מפריט אחד או מקובץ שלם.">
      {/* The item as the plan draws it, at the size of the screen, with the measure that puts it there. */}
      <section className="plan-ground overflow-hidden bg-surface">
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-[4vw] px-(--gutter) pt-[clamp(40px,5vw,96px)] pb-[clamp(48px,5vw,96px)] lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)]">
          <div>
            <h1 className={`${pageHead} lg:text-[clamp(3.5rem,5.5vw,7.5rem)]`}>קטלוג ציוד לאירועים, במידות שנכנסות לתוכנית</h1>
            <p className={`${landLead} mt-7 max-w-[30em] text-ink-soft`}>
              לכל פריט יש מידות, גובה, מחיר וכמות במלאי. סטודיו שמוסיף אותו לקטלוג שלו מציב אותו באולם בגודל האמיתי.
            </p>
            <SignUpLink business="supplier" className="mt-9" />
          </div>
          <figure className="max-lg:mt-12">
            <svg viewBox={`${-DIAMETER / 2 - 30} ${-DIAMETER / 2 - 30} ${DIAMETER + 60} ${DIAMETER + 60 + FOOT}`} aria-hidden className="block w-full overflow-visible">
              <ItemSymbol kind="chandelier" footprint={{ kind: "circle", diameterMm: DIAMETER / REACH }} count={ARMS} />
              <g stroke="var(--color-ink)" strokeWidth={3}>
                <line x1={-DIAMETER / 2} x2={DIAMETER / 2} y1={DIAMETER / 2 + 80} y2={DIAMETER / 2 + 80} />
                {[-DIAMETER / 2, DIAMETER / 2].map((x) => (
                  <line key={x} x1={x} x2={x} y1={DIAMETER / 2 + 52} y2={DIAMETER / 2 + 108} />
                ))}
              </g>
            </svg>
            <figcaption className="mt-2 text-center text-[clamp(1rem,1.1vw,1.625rem)] text-ink-soft">
              נברשת 12 קנים, קוטר <span className="nums font-bold text-ink">110</span> ס״מ
            </figcaption>
          </figure>
        </div>
      </section>

      {/* The same item where a studio meets it: one card, large. */}
      <section className="hero-card text-on-hero">
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-[7vw] gap-y-12 px-(--gutter) lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Shot
            name="card"
            width={1160}
            height={1485}
            sizes="(min-width: 1024px) 36vw, 92vw"
            alt="נברשת 12 קנים בשוק הספקים: ציור מלמעלה, מידות, קטגוריה ומחיר ספק, וסימון שהיא כבר בקטלוג של הסטודיו"
            className="my-[clamp(40px,4vw,80px)] overflow-hidden rounded-[30px] shadow-dialog max-lg:order-last max-lg:mt-0"
          />
          <div className="max-lg:pt-[clamp(56px,7vw,128px)]">
            <h2 className={landHead}>כך סטודיו רואה פריט בשוק הספקים</h2>
            <p className={`${landLead} mt-6 max-w-[30em]`}>
              הפריטים שפורסמו עומדים יחד, עם השם, הלוגו והטלפון של העסק. פריט שלא פורסם נשאר טיוטה, ואף סטודיו לא רואה אותו.
            </p>
          </div>
        </div>
      </section>

      {/* A list that already exists: the file's own columns, from edge to edge. On a phone the sheet is
          wider than the screen and scrolls. */}
      <section className="pt-[clamp(88px,11vw,200px)]">
        <div className="grid gap-x-[6vw] gap-y-6 px-(--gutter) md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-end">
          <h2 className={landHead}>רשימה קיימת נכנסת מקובץ CSV</h2>
          <p className={`${landLead} text-ink-soft`}>
            כל שורה נעשית פריט, וכל פריט מחכה כטיוטה עד שמפרסמים אותו. שורה שלא נקלטה מוצגת עם הסיבה.
          </p>
        </div>
        <div role="region" aria-label="קובץ לדוגמה" tabIndex={0} className="mt-[clamp(32px,5vw,88px)] overflow-x-auto px-(--gutter)">
          <table className="w-full border-collapse text-[clamp(1rem,1.15vw,1.75rem)] whitespace-nowrap">
            <thead>
              <tr>
                {SHEET_HEAD.map((h) => (
                  <th key={h} scope="col" className="border-b-2 border-ink py-[0.7em] pe-[clamp(28px,3.4vw,72px)] text-start font-bold text-ink">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-ink-soft">
              {SHEET_ROWS.map((r) => (
                <tr key={r[0]}>
                  {r.map((c, i) => (
                    <td key={SHEET_HEAD[i]} className={`border-b border-border py-[0.75em] pe-[clamp(28px,3.4vw,72px)] ${i ? "nums" : "font-semibold text-ink"}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Caption>העמודות שהייבוא מזהה, עם פריטים לדוגמה</Caption>
      </section>

      {/* The order, as what it is: numbers. */}
      <section className="mt-[clamp(96px,12vw,220px)] bg-surface px-(--gutter) py-[clamp(72px,9vw,160px)]">
        <h2 className={`${landHead} max-w-[15em]`}>ההזמנה מגיעה עם כמויות שנספרו מהתוכנית</h2>
        <dl className="mt-[clamp(32px,5vw,88px)]">
          {ORDER.map((l) => (
            <div key={l.name} className="flex flex-row-reverse items-baseline justify-end gap-x-[4vw] border-t border-border py-[clamp(10px,1.4vw,28px)]">
              <dt className="text-[clamp(1.25rem,0.9rem+1.7vw,3.25rem)] font-bold text-ink">{l.name}</dt>
              <dd className="nums w-[2.1em] shrink-0 text-[clamp(4rem,11vw,15rem)] leading-[0.95] font-bold tracking-tight text-accent">{l.count}</dd>
            </div>
          ))}
        </dl>
        <p className={`${landLead} mt-[clamp(24px,3vw,56px)] max-w-[38em] text-ink-soft`}>
          עונים באישור מלא, באישור חלקי עם הערה או בדחייה, והתשובה מגיעה לסטודיו כהתראה. אחרי האספקה מסמנים שההזמנה סופקה.
        </p>
      </section>
    </AudiencePage>
  );
}
