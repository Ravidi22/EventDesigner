"use client";

import Link from "next/link";
import { useState } from "react";
import { Info } from "lucide-react";
import type { BusinessSettings } from "@/lib/settings/types";
import { fetchCounters, setCounterStart, type SeriesCounter } from "@/lib/billing/actions";
import { KIND_LABEL, VAT_STATUSES, VAT_STATUS_LABEL, type VatStatus } from "@/lib/billing/types";
import type { LegalEntity } from "@/lib/billing/entities";
import { BILLING_CLOSED, billingOpen } from "@/lib/billing/billing-open";
import { kindsFor } from "@/lib/billing/rules";
import { Segmented } from "@/components/segmented";
import { TextField } from "@/components/text-field";
import { NumberField } from "@/components/number-field";
import { Button } from "@/components/button";
import { Note, OwnerFields, Panel, Row, SavedFlag, ViewOnlyFlag } from "./ui";
import { EntitiesPanels } from "./entities-panel";

// חיוב ומסמכים — what the billing documents (lib/billing) read off the studio, and nothing else:
//
//   מעמד מע״מ   which documents the studio may issue at all. A עוסק פטור never prints "חשבונית מס".
//   פרטי בנק    printed on a payment request, so the client can transfer.
//   ישויות        the legal entities other than the business's own, and which venue bills under which
//                (EVE-136, ./entities-panel.tsx).
//   מספור        where each series starts — typed ONCE, while the series is still empty. After the
//                first document the counter is the law's (no gaps, no reuse) and the field locks. One
//                group per issuer: the business's own, then each entity — every taxpayer numbers alone.
//
// The letterhead and ע.מ/ח.פ stay in פרטי העסק: a document prints the same letterhead the quote does.
// The VAT rate is here (2026-12-03, the "Settings" board). The settings row and its autosave are the
// screen's (useBusinessDraft), shared with the business and quote sections.
//
// WHO (EVE-162, Ravid 2026-12-25): every change here is the OWNER's — the VAT standing and rate and
// the bank (saveSettings), the entities (./entities-panel.tsx), where each series starts
// (setCounterStart). A designer reads it all, inert. Crew never reads the billing (no bank reaches it:
// fetchSettings), so crew gets one line in its place.
const STATUSES: readonly (readonly [VatStatus, string])[] = VAT_STATUSES.map((s) => [s, VAT_STATUS_LABEL[s]] as const);

/** What the billing changed, back to the screen (EVE-173): the section is seeded from the screen's
 *  read each time it opens, so without it a second visit showed the first read (an entity added
 *  missing, an edited one under its old name, and saved so from its dialog). */
type OnLists = (p: { counters?: SeriesCounter[]; entities?: LegalEntity[] }) => void;

export function BillingSection({
  s,
  patch,
  saved,
  initialCounters,
  initialEntities,
  onLists,
  owner,
  money,
}: {
  s: BusinessSettings;
  patch: (p: Partial<BusinessSettings>) => void;
  saved: boolean;
  initialCounters: SeriesCounter[];
  initialEntities: LegalEntity[];
  onLists: OnLists;
  /** Only the owner changes anything here — the settings, the entities, a series' start (the server
   *  enforces each). */
  owner: boolean;
  /** The person's role sees the money (ROLE_CAPABILITIES) — crew does not, and reads none of this. */
  money: boolean;
}) {
  if (!money)
    return (
      <div className="min-w-0 flex-1">
        <Panel title="חיוב ומספור" hint="מעמד העסק מול מע״מ, פרטי הבנק ומספור המסמכים.">
          <p className="max-w-3xl text-[13px] leading-relaxed text-ink-soft">החיוב והמספור פתוחים לבעלי העסק ולמעצבים בלבד.</p>
        </Panel>
      </div>
    );
  return <BillingPanels s={s} patch={patch} saved={saved} initialCounters={initialCounters} initialEntities={initialEntities} onLists={onLists} owner={owner} />;
}

function BillingPanels({
  s,
  patch,
  saved,
  initialCounters,
  initialEntities,
  onLists,
  owner,
}: {
  s: BusinessSettings;
  patch: (p: Partial<BusinessSettings>) => void;
  saved: boolean;
  initialCounters: SeriesCounter[];
  initialEntities: LegalEntity[];
  onLists: OnLists;
  owner: boolean;
}) {
  const [counters, setCountersHere] = useState<SeriesCounter[]>(initialCounters);
  const [entities, setEntitiesHere] = useState<LegalEntity[]>(initialEntities);
  const setCounters = (next: SeriesCounter[]) => {
    setCountersHere(next);
    onLists({ counters: next });
  };
  const setEntities = (next: LegalEntity[]) => {
    setEntitiesHere(next);
    onLists({ entities: next });
  };
  const [error, setError] = useState<string | null>(null);
  // Closed (lib/billing/billing-open.ts): what is left is what the QUOTE reads - the VAT and the entities.
  const open = billingOpen();

  // One group of series per issuer, each showing the kinds THAT issuer may issue (a פטור entity has
  // no invoice series). An entity just added has no counters until they are read again.
  const issuers = [
    { id: undefined as string | undefined, name: s.businessName || "פרטי העסק", status: s.vatStatus },
    ...entities.map((e) => ({ id: e.id as string | undefined, name: e.name, status: e.vatStatus })),
  ];
  const onEntities = async (next: LegalEntity[]) => {
    setEntities(next);
    // New entities bring new series; a removed one takes its own away.
    setCounters(await fetchCounters().catch(() => counters));
  };

  return (
    <div className="min-w-0 flex-1 space-y-4">
      <Panel
        title="חיוב ומספור"
        hint={open ? "מעמד העסק מול מע״מ קובע אילו מסמכים אפשר להפיק. הכותרת וע.מ/ח.פ נלקחים מפרטי העסק." : `המע״מ שלפיו מחושבת הצעת המחיר. ${BILLING_CLOSED}`}
        action={owner ? <SavedFlag shown={saved} /> : <ViewOnlyFlag />}
      >
        <OwnerFields owner={owner}>
          <div className="grid max-w-3xl grid-cols-2 gap-x-4 gap-y-5">
            <div className="col-span-2">
              <Segmented<VatStatus> label="מעמד מול מע״מ" value={s.vatStatus} options={STATUSES} onChange={(vatStatus) => patch({ vatStatus })} />
              {open && (
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
                  {s.vatStatus === "exempt"
                    ? "עוסק פטור אינו גובה מע״מ ואינו מפיק חשבונית מס - על כל תשלום מופקת קבלה."
                    : "על כל תשלום מופקת חשבונית מס / קבלה; ללקוח עסקי שמשלם בתנאי אשראי - חשבונית מס ואחריה קבלה."}
                </p>
              )}
            </div>
            {/* Moved here from פרטי העסק (the "Settings" board): the rate a document computes by sits
                beside the standing that says whether it charges VAT at all. */}
            <NumberField label="שיעור מע״מ (%)" min={0} max={50} decimals={0} value={Math.round(s.vatRate * 100)} onChange={(v) => patch({ vatRate: v / 100 })} />
            <TextField label="מטבע" value={s.currency} onChange={() => {}} readOnly className="bg-bg text-muted" />
            {open && (
              <TextField
                label="פרטי חשבון בנק"
                multiline
                rows={2}
                value={s.bankDetails}
                onChange={(v) => patch({ bankDetails: v })}
                placeholder="בנק · סניף · מספר חשבון · שם המוטב"
                wrapperClassName="col-span-2"
              />
            )}
          </div>
          {open && (
            <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-ink-soft">מודפס על דרישת תשלום, כדי שהלקוח יוכל להעביר. לא מופיע על חשבונית או קבלה.</p>
          )}
        </OwnerFields>
        {/* The sidebar has no row while billing is closed, so the books of a business that issued before are reached from here. */}
        {!open && (
          <Link href="/billing" className="mt-4 inline-block text-[13px] font-semibold text-accent hover:text-accent-hover">
            למסמכים שכבר הופקו ←
          </Link>
        )}
      </Panel>

      <EntitiesPanels entities={entities} onEntities={onEntities} owner={owner} />

      {open && (
        <Panel
          title="מספור המסמכים"
          hint={`לכל סוג מסמך סדרה משלו, רצופה וללא דילוגים. אפשר לקבוע מאיפה היא מתחילה רק כל עוד לא הופק בה מסמך - סטודיו שעבר מתוכנה אחרת ממשיך את המספור שלו.${owner ? "" : " את נקודת ההתחלה קובעים בעלי העסק."}`}
        >
          <div className="max-w-3xl space-y-4">
            {issuers.map((issuer) => {
              const allowed = new Set(kindsFor(issuer.status));
              const rows = counters.filter((c) => c.entityId === issuer.id && allowed.has(c.kind));
              if (!rows.length) return null;
              return (
                <div key={issuer.id ?? "own"}>
                  {issuers.length > 1 && <p className="mb-1 text-xs font-semibold text-muted">{issuer.name}</p>}
                  {rows.map((c) => (
                    <CounterRow
                      key={c.series}
                      counter={c}
                      // Every series' books start where the OWNER says (setCounterStart refuses anyone else).
                      readOnly={!owner}
                      onSave={async (next) => {
                        setError(null);
                        const out = await setCounterStart(c.series, next);
                        if ("error" in out) setError(out.error);
                        else setCounters(out);
                      }}
                    />
                  ))}
                </div>
              );
            })}
            {error && (
              <p role="status" className="mt-3 text-xs font-medium text-alert-ink">
                {error}
              </p>
            )}
          </div>
        </Panel>
      )}

      {open && (
        <Panel title="מה החוק מבקש" hint="הכללים שהמסמכים כבר מקיימים, כדי שתדעו למה המסך מתנהג כך.">
          <div className="max-w-3xl space-y-3">
            <Note icon={<Info className="h-4 w-4" strokeWidth={1.75} />}>
              <strong>מסמך שהופק אינו ניתן לעריכה.</strong> טעות מתקנים במסמך חדש: חשבונית זיכוי מול חשבונית, הזמנה מתוקנת מול הזמנה. ביטול במקום אפשרי רק למסמך שהמקור שלו עוד לא הופק ולא נשלח, בתוך החודש שבו הופק.
            </Note>
            <Note icon={<Info className="h-4 w-4" strokeWidth={1.75} />}>
              <strong>מקור והעתק.</strong> חשבונית, קבלה וזיכוי מודפסים פעם אחת כ״מקור״ - זה העותק שנמסר ללקוח. כל הדפסה נוספת היא ״העתק״. קובץ PDF שנשלח בלי חתימה אלקטרונית מאושרת הוא העתק, לא מקור.
            </Note>
            <Note icon={<Info className="h-4 w-4" strokeWidth={1.75} />}>
              <strong>מספר הקצאה.</strong> חשבונית מס מעל 5,000 ₪ לפני מע״מ צריכה מספר הקצאה מרשות המסים (״חשבוניות ישראל״). עד שהחיבור האוטומטי יוקם, מקלידים אותו על המסמך מתוך האזור האישי ברשות.
            </Note>
            <Note icon={<Info className="h-4 w-4" strokeWidth={1.75} />}>
              <strong>מזומן.</strong> עד 6,000 ₪ לעסקה, ומעל 6,000 ₪ - הנמוך מבין 6,000 ₪ ו-10% מסכום העסקה. קבלה על שיק מציינת את מספרו; על כרטיס - את ארבע הספרות האחרונות.
            </Note>
            <Note icon={<Info className="h-4 w-4" strokeWidth={1.75} />}>
              <strong>שמירה.</strong> המסמכים נשמרים שבע שנים ואינם נמחקים לעולם; אירוע שיש לו מסמכים עובר לארכיון ולא נמחק.
            </Note>
          </div>
        </Panel>
      )}
    </div>
  );
}

function CounterRow({ counter, readOnly, onSave }: { counter: SeriesCounter; readOnly: boolean; onSave: (next: number) => Promise<void> }) {
  const [next, setNext] = useState(counter.next);
  const [busy, setBusy] = useState(false);
  const dirty = next !== counter.next;
  return (
    <Row>
      <span className="min-w-0 flex-1 font-medium text-ink">{KIND_LABEL[counter.kind]}</span>
      {counter.used || readOnly ? (
        <span className="nums text-sm text-muted">המספר הבא: {counter.next}</span>
      ) : (
        <>
          <NumberField aria-label={`המספר הראשון - ${KIND_LABEL[counter.kind]}`} min={1} decimals={0} value={next} onChange={setNext} className="w-28" />
          <Button
            variant="outline"
            size="sm"
            disabled={!dirty || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSave(next);
              } finally {
                setBusy(false);
              }
            }}
          >
            קביעה
          </Button>
        </>
      )}
    </Row>
  );
}
