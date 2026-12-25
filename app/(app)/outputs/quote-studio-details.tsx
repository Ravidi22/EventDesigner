"use client";

import { useCallback, useEffect, useRef } from "react";
import { saveSettings } from "@/lib/settings/actions";
import type { BusinessSettings } from "@/lib/settings/types";
import { useLetterheadImages } from "../settings/letterhead-images";
import { useViewOnly } from "@/components/view-only";
import { TextField } from "@/components/text-field";
import { ImageField } from "@/components/image-field";
import { SwitchRow } from "@/components/toggle";

// The studio's own details AS THE QUOTE PRINTS THEM — logo, phone, email, Instagram, the owner's
// name and signature, בס״ד — editable from the quote screen itself. They are the studio's settings
// (the same row /settings edits), so the owner who notices on the quote that the phone number is
// missing fixes it once, here, for every quote after this one. That row is the OWNER's alone
// (saveSettings, EVE-162): anyone else sees the same fields, inert, and nothing here ever saves.
//
// The logo and the signature are saved ALONE, at once (saveLetterheadImage, EVE-173), never as part of
// the debounced row: this panel holds its own copy of the row, read when the quote opened, and
// saveSettings ignores the pictures so that copy can never put an old one back.
//
// Under an Eve operator's read-only view (EVE-41) nothing changes and nothing is sent, the pictures
// included (useLetterheadImages holds them back too): the view's toast says why, and closing the panel
// flushes nothing, since nothing was ever pending.

/** Which of the details a client would miss on the quote. */
export function missingDetails(s: BusinessSettings | null): string[] {
  if (!s) return [];
  return [
    !s.logoUrl && "לוגו",
    !s.phone && "טלפון",
    !s.email && "דוא״ל",
    !s.instagram && "אינסטגרם",
    !s.ownerName && "שם לחתימה",
    !s.signatureUrl && "חתימה",
  ].filter((x): x is string => !!x);
}

/** The fields, as the end panel's "פרטי הסטודיו" group draws them (2026-11-11 — they were a
 *  popover off the quote's edit card, which is gone): one column, the panel is 264px inside. */
export function QuoteStudioDetails({
  settings,
  onChange,
  readOnly = false,
}: {
  settings: BusinessSettings;
  onChange: (next: BusinessSettings) => void;
  /** Not the owner: the fields are shown as the quote prints them, and never saved. */
  readOnly?: boolean;
}) {
  // Debounced like the settings screen: every field here autosaves (lib/settings/actions.ts).
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef<BusinessSettings | null>(null);
  const viewOnly = useViewOnly();
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (latest.current) void saveSettings(latest.current);
    },
    [],
  );
  const patch = (p: Partial<BusinessSettings>) => {
    if (readOnly) return;
    if (viewOnly.active) return viewOnly.refused();
    const next = { ...settings, ...p };
    onChange(next);
    latest.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      latest.current = null;
      void saveSettings(next);
    }, 600);
  };
  // The copy as it is now, for a picture's answer that lands after other fields changed.
  const current = useRef(settings);
  const change = useRef(onChange);
  useEffect(() => {
    current.current = settings;
    change.current = onChange;
  });
  // The pictures, each saved alone (app/(app)/settings/letterhead-images.ts, the settings screen's
  // own): the newest change wins, a refused one goes back to the picture stored and says so.
  const now = useCallback(() => current.current, []);
  const show = useCallback((field: "logoUrl" | "signatureUrl", value: string | undefined) => {
    const next = { ...current.current, [field]: value };
    current.current = next;
    change.current(next);
  }, []);
  const { save: setImage, error: imageError } = useLetterheadImages({ current: now, show, enabled: !readOnly });

  return (
    <fieldset disabled={readOnly} className={`m-0 min-w-0 space-y-3 border-0 p-0 ${readOnly ? "[&_input]:bg-bg" : ""}`}>
      <p className="text-xs leading-relaxed text-muted">
        {readOnly
          ? "נלקחים מפרטי העסק ומופיעים בכל הצעה. רק בעלי העסק יכולים לשנות אותם, בהגדרות."
          : "נשמרים בהגדרות הסטודיו ומופיעים בכל הצעה: הלוגו בראש, פרטי הקשר בתחתית כל עמוד, החתימה בסוף."}
      </p>
      <TextField label="טלפון" type="tel" dir="ltr" value={settings.phone} onChange={(phone) => patch({ phone })} className="text-end" />
      <TextField label="דוא״ל" type="email" dir="ltr" value={settings.email} onChange={(email) => patch({ email })} className="text-end" />
      <TextField label="אינסטגרם" dir="ltr" value={settings.instagram} onChange={(instagram) => patch({ instagram })} placeholder="iritdesign" className="text-end" />
      <TextField label="שם לחתימה" value={settings.ownerName} onChange={(ownerName) => patch({ ownerName })} />
      <div className="grid grid-cols-2 gap-3">
        <ImageField label="לוגו" value={settings.logoUrl} onChange={(url) => setImage("logo", url)} kind="logo" className="h-20 w-full" />
        <ImageField label="חתימה" value={settings.signatureUrl} onChange={(url) => setImage("signature", url)} kind="signature" className="h-20 w-full" />
      </div>
      {imageError && (
        <p role="alert" className="text-xs font-medium text-alert-ink">
          {imageError.message}
        </p>
      )}
      <SwitchRow checked={settings.showBsd} onChange={(showBsd) => patch({ showBsd })} label="בס״ד בראש כל עמוד" />
    </fieldset>
  );
}
