"use client";

import { useState, type ReactNode } from "react";
import type { BusinessSettings, LetterheadImage } from "@/lib/settings/types";
import { TextField } from "@/components/text-field";
import { ImageField } from "@/components/image-field";
import { useIsSupplier } from "@/components/org-kind-context";
import { FieldGroup, OwnerFields, Panel, SavedFlag, ViewOnlyFlag } from "./ui";
import { PhotoConsentPanel } from "./photo-consent-panel";
import type { LetterheadImageError } from "./letterhead-images";

// F-8.1 פרטי העסק — the letterhead and nothing else (2026-12-03, the user's "Settings" board 5a:
// "three short groups instead of one 20-field form · the preview shows where each field prints").
// VAT moved to חיוב ומספור and the quote's terms to הצעת מחיר; what is left is who the business is,
// how to reach it, and its logo and signature — beside a sketch of the quote's head that follows the
// typing and lights the field being typed.
//
// Studio-level, not venue-level: a designer working three properties still has one letterhead.
// The settings row and its autosave are the screen's (settings-screen.tsx useBusinessDraft), so the
// three sections that edit it never write each other's stale copy back. The row is the OWNER's
// (EVE-162): anyone else reads the fields, inert (./ui.tsx OwnerFields).

type Spot = "name" | "owner" | "number" | "phone" | "email" | "address" | "instagram" | "logo" | "signature";

export function BusinessSection({
  s,
  patch,
  onImage,
  imageError,
  saved,
  owner,
  onBranding,
}: {
  s: BusinessSettings;
  patch: (p: Partial<BusinessSettings>) => void;
  /** The logo or the signature, saved alone (the screen's draft, saveLetterheadImage — EVE-173). */
  onImage: (which: LetterheadImage, url: string | undefined) => void;
  /** The picture just refused, if one was (./letterhead-images.ts). */
  imageError?: LetterheadImageError | null;
  saved: boolean;
  /** Only the owner changes the business settings (lib/settings/actions.ts saveSettings). */
  owner: boolean;
  /** Opens מיתוג מסמכים — absent where the business has no documents to brand. */
  onBranding?: () => void;
}) {
  // Which field has the focus — the preview marks where it prints.
  const [spot, setSpot] = useState<Spot | null>(null);
  const supplier = useIsSupplier();
  const at = (k: Spot) => ({ onFocus: () => setSpot(k), onBlur: () => setSpot((v) => (v === k ? null : v)) });

  return (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-3">
      <Panel title="פרטי העסק" hint="מופיעים בכותרת הצעת המחיר ובכל הפלטים." action={owner ? <SavedFlag shown={saved} /> : <ViewOnlyFlag />}>
        <OwnerFields owner={owner}>
          <div className="flex flex-col gap-[18px]">
            <FieldGroup title="זהות">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
                <div className="col-span-2" {...at("name")}>
                  <TextField label="שם העסק" value={s.businessName} onChange={(v) => patch({ businessName: v })} />
                </div>
                <div {...at("owner")}>
                  <TextField label="שם בעל/ת העסק" value={s.ownerName} onChange={(v) => patch({ ownerName: v })} />
                </div>
                {/* The field a client's accountant looks for first, and the one an Instagram-era quote
                    almost always leaves off. */}
                <div {...at("number")}>
                  <TextField label="ע.מ / ח.פ" dir="ltr" value={s.businessNumber} onChange={(v) => patch({ businessNumber: v })} className="nums text-end" />
                </div>
              </div>
            </FieldGroup>

            <FieldGroup title="יצירת קשר">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
                <div {...at("phone")}>
                  <TextField label="טלפון" type="tel" dir="ltr" value={s.phone} onChange={(v) => patch({ phone: v })} className="nums text-end" />
                </div>
                <div {...at("email")}>
                  <TextField label="דוא״ל" type="email" dir="ltr" value={s.email} onChange={(v) => patch({ email: v })} className="text-end" />
                </div>
                <div {...at("address")}>
                  <TextField label="כתובת" value={s.address} onChange={(v) => patch({ address: v })} />
                </div>
                <div {...at("instagram")}>
                  <TextField label="אינסטגרם" dir="ltr" value={s.instagram} onChange={(v) => patch({ instagram: v })} placeholder="iritdesign" className="text-end" />
                </div>
              </div>
            </FieldGroup>

            <FieldGroup title="לוגו וחתימה">
              <div className="grid grid-cols-2 gap-4">
                {/* Wider than square on purpose — a letterhead is a wordmark far more often than a badge. */}
                <div {...at("logo")}>
                  <ImageField label="לוגו" hint="רחב, לא ריבועי." value={s.logoUrl} onChange={(url) => onImage("logo", url)} kind="logo" className="h-16 w-[104px]" />
                </div>
                {/* The studio's own mark, printed over its line beside the client's. */}
                <div {...at("signature")}>
                  <ImageField
                    label="חתימת הסטודיו"
                    hint="PNG על רקע שקוף."
                    value={s.signatureUrl}
                    onChange={(url) => onImage("signature", url)}
                    kind="signature"
                    className="h-16 w-[104px]"
                  />
                </div>
              </div>
              {imageError && (
                <p role="alert" className="mt-2 text-xs font-medium text-alert-ink">
                  {imageError.message}
                </p>
              )}
            </FieldGroup>
          </div>
        </OwnerFields>
      </Panel>
      {supplier && <PhotoConsentPanel owner={owner} />}
      </div>

      <aside className="hidden w-[320px] shrink-0 flex-col gap-2.5 xl:flex" aria-label="תצוגה מקדימה של כותרת ההצעה">
        <div className="flex items-baseline gap-2 px-1">
          <h3 className="text-sm font-bold text-ink">כך זה מופיע בהצעה</h3>
          <span className="text-xs text-muted">מתעדכן תוך כדי הקלדה</span>
        </div>
        <div className="paper rounded-md border border-inset-border bg-canvas p-4">
          <Letterhead s={s} spot={spot} />
        </div>
        {onBranding && (
          <button type="button" onClick={onBranding} className="self-start px-1 text-[13px] font-semibold text-accent hover:text-accent-hover">
            לעיצוב המסמכים (מיתוג) ←
          </button>
        )}
      </aside>
    </div>
  );
}

const HATCH = "bg-[repeating-linear-gradient(135deg,var(--color-accent-tint)_0_6px,var(--color-accent-wash)_6px_12px)]";

/** A sketch of the quote's first page head — not the document itself (that is מיתוג מסמכים' real
 *  preview), only where each of these fields lands, with the focused one marked. */
function Letterhead({ s, spot }: { s: BusinessSettings; spot: Spot | null }) {
  const mark = (k: Spot, children: ReactNode) => (
    <span className={spot === k ? "rounded-[3px] bg-accent-tint px-[3px] text-accent-deep" : ""}>{children}</span>
  );
  const today = new Date().toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "numeric" });
  const contact = [
    s.ownerName && mark("owner", s.ownerName),
    s.phone && mark("phone", <bdi dir="ltr">{s.phone}</bdi>),
  ].filter(Boolean);
  const online = [s.email && mark("email", <bdi dir="ltr">{s.email}</bdi>), s.instagram && mark("instagram", <bdi dir="ltr">@{s.instagram}</bdi>)].filter(Boolean);
  const place = [s.address && mark("address", s.address), s.businessNumber && mark("number", <>ע.מ <bdi dir="ltr">{s.businessNumber}</bdi></>)].filter(Boolean);
  const line = (parts: ReactNode[]) =>
    parts.length > 0 && (
      <span className="block">
        {parts.map((p, i) => (
          <span key={i}>
            {i > 0 && " · "}
            {p}
          </span>
        ))}
      </span>
    );

  return (
    <div className="flex aspect-[1/1.3] flex-col rounded-[4px] border border-border bg-surface px-[18px] pb-4 pt-[18px]">
      <div className="flex items-start gap-2.5">
        <div className={`flex h-[38px] w-[84px] items-center justify-center overflow-hidden rounded-[4px] ${s.logoUrl ? "" : HATCH} ${spot === "logo" ? "ring-2 ring-accent-tint ring-offset-1" : ""}`}>
          {s.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the studio's own upload, any host
            <img src={s.logoUrl} alt="" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-[9px] text-muted">לוגו</span>
          )}
        </div>
        <div className="ms-auto text-end">
          <div className="text-[13px] font-bold text-ink">הצעת מחיר</div>
          <div className="nums text-[10px] text-muted">{today}</div>
        </div>
      </div>
      <div className="mt-3 text-sm font-bold text-ink">{mark("name", s.businessName || "שם העסק")}</div>
      <div className="nums mt-[3px] text-[10px] leading-relaxed text-ink-soft">
        {line(contact)}
        {line(online)}
        {line(place)}
      </div>
      <div className="mb-2.5 mt-3 border-t border-border" />
      <div className="flex flex-col gap-[7px]" aria-hidden>
        {[100, 70, 60, 76].map((w, i) => (
          <div key={i} className="flex gap-2">
            <span className="h-1.5 rounded-[3px] bg-bg" style={{ width: `${w}%` }} />
            <span className="ms-auto h-1.5 w-9 shrink-0 rounded-[3px] bg-bg" />
          </div>
        ))}
      </div>
      <div className="mt-auto flex gap-5">
        <div className="flex-1">
          <div className={`flex h-[26px] items-end justify-center overflow-hidden rounded-[3px] ${s.signatureUrl ? "" : HATCH} ${spot === "signature" ? "ring-2 ring-accent-tint ring-offset-1" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the studio's own upload */}
            {s.signatureUrl && <img src={s.signatureUrl} alt="" className="max-h-full object-contain" />}
          </div>
          <div className="mt-1 border-t border-quiet pt-[3px] text-[9px] text-muted">חתימת הסטודיו</div>
        </div>
        <div className="flex-1">
          <div className="h-[26px]" />
          <div className="mt-1 border-t border-quiet pt-[3px] text-[9px] text-muted">חתימת הלקוח</div>
        </div>
      </div>
    </div>
  );
}
