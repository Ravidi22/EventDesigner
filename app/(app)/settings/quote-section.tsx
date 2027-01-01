"use client";

import { SUGGESTED_QUOTE_TERMS, type BusinessSettings } from "@/lib/settings/types";
import { TextField } from "@/components/text-field";
import { NumberField } from "@/components/number-field";
import { SwitchRow } from "@/components/toggle";
import { FieldGroup, OwnerFields, Panel, SavedFlag, ViewOnlyFlag } from "./ui";

// הצעת מחיר — what every quote carries that is not the letterhead (2026-12-03, the "Settings" board:
// "VAT and quote terms move out of פרטי העסק"): how prices read, how long they hold, and the clauses
// at its foot. The settings row and its autosave are the screen's (useBusinessDraft); the row is the
// OWNER's (EVE-162), so anyone else reads these inert (./ui.tsx OwnerFields).
export function QuoteSection({ s, patch, saved, owner }: { s: BusinessSettings; patch: (p: Partial<BusinessSettings>) => void; saved: boolean; owner: boolean }) {
  return (
    <Panel
      className="min-w-0 flex-1"
      title="הצעת מחיר"
      hint="איך המחירים נקראים בהצעה, כמה זמן הם תקפים, והסעיפים שבתחתיתה."
      action={owner ? <SavedFlag shown={saved} /> : <ViewOnlyFlag />}
    >
      <OwnerFields owner={owner}>
        <div className="flex max-w-3xl flex-col gap-[18px]">
          <FieldGroup title="מחירים">
            <div className="flex flex-col gap-3.5">
              <SwitchRow
                checked={s.pricesIncludeVat}
                onChange={(pricesIncludeVat) => patch({ pricesIncludeVat })}
                label="המחירים כוללים מע״מ"
                hint="מחירי הקטלוג והמחיר הסופי שמוקלד בהצעה כבר כוללים מע״מ - ההצעה מציגה את המע״מ שבתוכם. כבוי: המע״מ מתווסף מעל הסכום."
              />
              <div className="w-48">
                <NumberField label="תוקף ההצעה (ימים)" min={0} max={365} decimals={0} value={s.quoteValidityDays} onChange={(v) => patch({ quoteValidityDays: v })} />
              </div>
            </div>
          </FieldGroup>

          <FieldGroup title="בראש ההצעה">
            <SwitchRow checked={s.showBsd} onChange={(showBsd) => patch({ showBsd })} label="בס״ד בראש ההצעה" hint="מודפס בפינת כל עמוד של הצעת המחיר." />
          </FieldGroup>

          <FieldGroup title="שורות ההצעה">
            <SwitchRow
              checked={s.quotePlaceSettings}
              onChange={(quotePlaceSettings) => patch({ quotePlaceSettings })}
              label="הצג סט כלי שולחן בהצעת המחיר"
              hint="לאירועים שכבר שורטטו. באירוע חדש המפיות מופיעות תמיד בשורה משלהן עם הצבע, ושאר הכלים נדלקים בהצעה עצמה."
            />
          </FieldGroup>

          <FieldGroup title="תנאי ההצעה">
            {/* Placeholder, never a stored default — a studio that skipped this screen must not send a
                client clauses it never agreed to. Editing a sensible draft is the point. */}
            <TextField multiline rows={7} aria-label="תנאי ההצעה" value={s.quoteTerms} onChange={(v) => patch({ quoteTerms: v })} placeholder={SUGGESTED_QUOTE_TERMS} />
            <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
              שורה אחת לכל סעיף. הסעיפים מודפסים בתחתית כל הצעת מחיר, מעל שורת האישור והחתימה. השאירו ריק ולא יודפס דבר - הצעה בלי לוח תשלומים
              ובלי סעיף ביטול היא הצעה שאי אפשר להישען עליה.
            </p>
          </FieldGroup>
        </div>
      </OwnerFields>
    </Panel>
  );
}
