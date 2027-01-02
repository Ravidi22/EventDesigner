"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, ImageOff } from "lucide-react";
import { Button, buttonClass } from "@/components/button";
import { FadeImg } from "@/components/fade-img";
import { SearchInput } from "@/components/search-input";
import { Skeleton } from "@/components/skeleton";
import { TextField } from "@/components/text-field";
import { SwitchRow } from "@/components/toggle";
import { useViewOnly } from "@/components/view-only";
import { CATEGORY_BY_ID, CATEGORY_GROUPS } from "@/lib/catalog/categories";
import { formatPrice } from "@/lib/catalog/format";
import { useCatalog } from "@/lib/catalog/use-catalog";
import { fetchInquiryForm, saveInquiryForm, type FormView } from "@/lib/inquiries/actions";
import { INTRO_MAX, MAX_FORM_ITEMS, type InquiryFormSettings } from "@/lib/inquiries/rules";
import { holdLeaving } from "@/lib/ui/leave-guard";
import { Note, Panel, ViewOnlyFlag } from "./ui";

// טופס פניות לאתר: the public form (lib/inquiries), and the way to every inquiry it brought. SAVED BY A BUTTON, unlike the rest of the app: this is a public page, and half a
// change (the prices on, the items not yet chosen) must not be in front of couples while the owner thinks.

const TITLE = "טופס פניות לאתר";
const UNSAVED = "יש שינויים בטופס שלא נשמרו. לחצו שוב כדי לצאת בלי לשמור.";

export function InquiryFormSection({ owner }: { owner: boolean }) {
  const [view, setView] = useState<FormView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    fetchInquiryForm().then(
      (v) => live && setView(v),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);
  if (view) return <FormSettings view={view} owner={owner} onSaved={(form) => setView({ ...view, form })} />;
  return <Panel title={TITLE}>{failed ? <Note>לא הצלחנו לטעון את הטופס. נסו לרענן את הדף.</Note> : <Skeleton className="h-40 w-full" />}</Panel>;
}

function FormSettings({ view, owner, onSaved }: { view: FormView; owner: boolean; onSaved: (f: InquiryFormSettings) => void }) {
  const { products, ready, error } = useCatalog();
  const viewOnly = useViewOnly();
  const [draft, setDraft] = useState(view.form);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const heading = useId();
  const held = new Set(view.photosHeld);
  const live = products.filter((p) => !p.archived);
  // A row archived since is not on the public form, and is not counted here.
  const chosen = ready ? draft.productIds.filter((id) => live.some((p) => p.id === id)) : draft.productIds;
  const dirty = JSON.stringify({ ...draft, url: "" }) !== JSON.stringify({ ...view.form, url: "" });
  const patch = (p: Partial<InquiryFormSettings>) => {
    setNote(null);
    setDraft((d) => ({ ...d, ...p }));
  };

  useEffect(() => (dirty ? holdLeaving(() => setNote({ text: UNSAVED, bad: true })) : undefined), [dirty]);

  const save = async () => {
    if (viewOnly.active) return viewOnly.refused();
    setBusy(true);
    try {
      const result = await saveInquiryForm({ ...draft, productIds: chosen });
      if ("error" in result) setNote({ text: result.error, bad: true });
      else {
        setDraft(result);
        onSaved(result);
        setNote({ text: result.enabled ? "נשמר. הטופס פעיל." : "נשמר. הטופס כבוי." });
      }
    } catch {
      setNote({ text: "הטופס לא נשמר. נסו שוב.", bad: true });
    }
    setBusy(false);
  };

  const words = query.trim().toLowerCase();
  const found = words ? live.filter((p) => p.name.toLowerCase().includes(words) || CATEGORY_BY_ID[p.category]?.label.toLowerCase().includes(words)) : live;
  const shelves = [...CATEGORY_GROUPS.map((g) => ({ id: g.id as string, label: g.label as string })), { id: "other", label: "עוד" }]
    .map((g) => ({ ...g, rows: found.filter((p) => (CATEGORY_BY_ID[p.category]?.group ?? "other") === g.id) }))
    .filter((g) => g.rows.length);
  const on = new Set(draft.productIds);
  const toggle = (id: string) => patch({ productIds: on.has(id) ? draft.productIds.filter((x) => x !== id) : [...chosen, id] });
  const full = chosen.length >= MAX_FORM_ITEMS;

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title={TITLE}
        hint="זוגות מסמנים באתר שלכם פריטים שאהבו ומשאירים פרטים. הפנייה מופיעה בלוח הבקרה, עם טיוטת מחיר מהקטלוג."
        action={
          <div className="flex items-center gap-3">
            {!owner && <ViewOnlyFlag />}
            <Link href="/inquiries" className={buttonClass("outline", "sm")}>
              לכל הפניות
            </Link>
          </div>
        }
      >
        <fieldset disabled={!owner || busy} className="m-0 grid min-w-0 gap-3 border-0 p-0 lg:grid-cols-2">
          <SwitchRow checked={draft.enabled} onChange={(enabled) => patch({ enabled })} label="הטופס פעיל" hint="כבוי: מי שפותח את הקישור רואה שהטופס אינו פעיל." />
          <SwitchRow checked={draft.showPrices} onChange={(showPrices) => patch({ showPrices })} label="להציג מחירים לזוגות" hint="מחיר הלקוח שבקטלוג. עלות ומלאי לא מוצגים אף פעם." />
          <TextField
            label="כמה מילים בראש הטופס"
            value={draft.intro}
            onChange={(intro) => patch({ intro: intro.slice(0, INTRO_MAX) })}
            multiline
            rows={2}
            placeholder="ריק: יופיע משפט קצר שמסביר מה לעשות"
            wrapperClassName="lg:col-span-2"
          />
        </fieldset>
      </Panel>

      {view.form.url && <Share url={view.form.url} enabled={view.form.enabled} />}

      <section aria-labelledby={`${heading}-items`} className="rounded-lg card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id={`${heading}-items`} className="font-display text-h2 text-ink">
            הפריטים בטופס
          </h2>
          <span className="nums text-sm text-muted">
            {chosen.length} מתוך {MAX_FORM_ITEMS} לכל היותר
          </span>
          <SearchInput value={query} onChange={setQuery} placeholder="חיפוש בקטלוג" aria-label="חיפוש בקטלוג" className="ms-auto w-full sm:w-64" />
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-alert-ink">
            {error}
          </p>
        )}
        {!ready && !error ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-40 rounded-md" />
            ))}
          </div>
        ) : shelves.length === 0 ? (
          <p className="mt-4 text-sm text-ink-soft">{words ? "אין פריט כזה בקטלוג." : "הקטלוג ריק. הוסיפו בו פריטים, והם יופיעו כאן לבחירה."}</p>
        ) : (
          <fieldset disabled={!owner || busy} className="m-0 min-w-0 border-0 p-0">
            {shelves.map((s) => (
              <div key={s.id} role="group" aria-label={s.label} className="mt-5">
                <h3 className="mb-2 text-sm font-bold text-ink">{s.label}</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
                  {s.rows.map((p) => {
                    const active = on.has(p.id);
                    const photo = p.imageUrl ?? p.variants?.find((v) => v.imageUrl)?.imageUrl;
                    const price = p.variants?.[0]?.unitPrice ?? p.unitPrice;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={active}
                        disabled={full && !active}
                        onClick={() => toggle(p.id)}
                        className={`relative flex flex-col overflow-hidden rounded-md border bg-canvas text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed ${active ? "border-cta ring-1 ring-cta" : "border-border hover:border-accent-line disabled:opacity-50"}`}
                      >
                        <span className="flex h-28 w-full items-center justify-center bg-inset text-faint">
                          {photo ? <FadeImg src={photo} alt="" className="h-full w-full object-contain" fallback={<ImageOff aria-hidden className="h-5 w-5" />} /> : <ImageOff aria-hidden className="h-5 w-5" strokeWidth={1.5} />}
                        </span>
                        <span aria-hidden className={`absolute start-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border ${active ? "border-cta bg-cta text-on-cta" : "border-control-line bg-surface text-transparent"}`}>
                          <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
                        </span>
                        <span className="flex flex-1 flex-col p-2.5">
                          <span className="text-[13px] font-semibold leading-snug text-ink">{p.name}</span>
                          <span className="nums text-xs text-muted">{price === undefined ? "ללא מחיר" : formatPrice(price)}</span>
                          {photo && held.has(p.id) && <span className="mt-1 text-xs leading-snug text-ink-soft">בטופס בלי תמונה, עד שהספק יאשר</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </fieldset>
        )}
      </section>

      {owner && (
        <div className="sticky bottom-0 z-10 max-md:bottom-7 flex min-h-14 flex-wrap items-center gap-3 rounded-lg bg-surface px-5 py-2.5 shadow-lifted">
          <p role={note?.bad ? "alert" : "status"} className={`min-w-0 flex-1 text-sm ${note?.bad ? "font-semibold text-alert-ink" : "text-ink-soft"}`}>
            {note?.text ?? (dirty ? "יש שינויים שלא נשמרו." : view.form.enabled ? "הטופס פעיל." : "הטופס כבוי.")}
          </p>
          <Button disabled={!dirty || busy} onClick={() => void save()}>
            {busy ? "שומר…" : "שמירה"}
          </Button>
        </div>
      )}
    </div>
  );
}

function Share({ url, enabled }: { url: string; enabled: boolean }) {
  const code = `<iframe src="${url}?embed=1" title="טופס פנייה" style="width:100%;height:900px;border:0"></iframe>`;
  return (
    <section aria-label="הקישור לטופס" className="grid gap-4 rounded-lg card p-5 lg:grid-cols-2">
      <CopyField label="קישור" hint="לכפתור באתר, לאינסטגרם או לוואטסאפ." value={url}>
        {enabled && (
          <a href={url} target="_blank" rel="noopener" className={buttonClass("outline", "sm")}>
            <ExternalLink aria-hidden className="h-4 w-4" strokeWidth={1.8} />
            פתיחה
          </a>
        )}
      </CopyField>
      <CopyField label="קוד להטמעה בתוך האתר" hint="מי שבונה לכם את האתר מדביק אותו בעמוד." value={code} />
    </section>
  );
}

function CopyField({ label, hint, value, children }: { label: string; hint: string; value: string; children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Refused by the browser: the field is selectable text.
    }
  };
  return (
    <div className="min-w-0">
      <TextField label={label} value={value} onChange={() => {}} readOnly dir="ltr" className="text-start" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => void copy()} icon={copied ? <Check className="h-4 w-4" strokeWidth={2} /> : <Copy className="h-4 w-4" strokeWidth={1.8} />}>
          <span aria-live="polite">{copied ? "הועתק" : "העתקה"}</span>
        </Button>
        {children}
        <span className="text-[13px] text-muted">{hint}</span>
      </div>
    </div>
  );
}
