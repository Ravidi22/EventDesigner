"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, ImageOff } from "lucide-react";
import { ArrowButton, buttonClass } from "@/components/button";
import { BotCheck, type BotCheckHandle } from "@/components/bot-check";
import { fieldLabelClassName } from "@/components/control";
import { DateField } from "@/components/date-field";
import { FadeImg } from "@/components/fade-img";
import { NumberField } from "@/components/number-field";
import { Select } from "@/components/select";
import { TagToggle } from "@/components/tag-toggle";
import { TextField } from "@/components/text-field";
import { Wordmark } from "@/components/wordmark";
import { BOT_CHECK_WAITING } from "@/lib/bot-check/rules";
import { EVENT_TYPES } from "@/lib/events/types";
import { sendInquiry } from "@/lib/inquiries/actions";
import { MAX_PICKS, UNIT_LABEL, cleanInquiry, type FormItem, type InquiryField, type PublicForm } from "@/lib/inquiries/rules";
import { legalPublished } from "@/lib/legal/status";

// The couple's page: mark what you like, say who you are, send. ONE page and no steps, so nothing typed can be
// lost between them. It never asks "how many": a couple does not know how many chairs make a wedding, and a
// number they guessed would stand in the draft quote as if somebody had counted (spec DECIDE-2).

const FIELD_ID: Record<InquiryField, string> = { name: "inquiry-name", phone: "inquiry-phone", email: "inquiry-email", date: "inquiry-date" };
const ALL = "";

export function InquiryForm({ code, form, embedded, botCheckKey, today }: { code: string; form: PublicForm; embedded: boolean; botCheckKey: string | null; today: string }) {
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [group, setGroup] = useState(ALL);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [eventType, setEventType] = useState("");
  const [date, setDate] = useState("");
  const [guests, setGuests] = useState(0);
  const [place, setPlace] = useState("");
  const [message, setMessage] = useState("");
  const [trap, setTrap] = useState("");
  const [errors, setErrors] = useState<Partial<Record<InquiryField, string>>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [botToken, setBotToken] = useState<string | null>(null);
  const [atDetails, setAtDetails] = useState(false);
  const botCheck = useRef<BotCheckHandle>(null);
  const details = useRef<HTMLElement>(null);
  const thanks = useRef<HTMLHeadingElement>(null);

  // The page is replaced by the thank-you: say it, and bring it into view.
  useEffect(() => {
    if (sent) thanks.current?.focus();
  }, [sent]);

  // The bar of what is marked leads to the details, and stands over them no longer than that.
  useEffect(() => {
    const box = details.current;
    if (!box) return;
    const seen = new IntersectionObserver(([e]) => setAtDetails(e.isIntersecting), { rootMargin: "0px 0px -15% 0px" });
    seen.observe(box);
    return () => seen.disconnect();
  }, []);

  const groups = [...new Set(form.items.map((i) => i.group))];
  const shown = group === ALL ? form.items : form.items.filter((i) => i.group === group);
  const full = picked.length >= MAX_PICKS;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_PICKS ? p : [...p, id]));

  const showErrors = (found: Partial<Record<InquiryField, string>>) => {
    setErrors(found);
    const first = (Object.keys(FIELD_ID) as InquiryField[]).find((f) => found[f]);
    if (first) document.getElementById(FIELD_ID[first])?.focus();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFailed(null);
    const value = { name, phone, email, eventType, date, guests, place, message, productIds: picked };
    const checked = cleanInquiry(value, today);
    if ("errors" in checked) return showErrors(checked.errors);
    setErrors({});
    if (botCheckKey && !botToken) return setFailed(BOT_CHECK_WAITING);
    setBusy(true);
    try {
      const result = await sendInquiry(code, value, { botToken: botToken ?? undefined, trap });
      if ("ok" in result) return setSent(true);
      setFailed(result.error);
      if (result.errors) showErrors(result.errors);
    } catch {
      setFailed("הפנייה לא נשלחה. בדקו את החיבור ונסו שוב.");
    }
    // The server may have spent the token on its check.
    botCheck.current?.reset();
    setBusy(false);
  };

  if (sent) {
    return (
      <main dir="rtl" className={`flex items-center justify-center p-4 ${embedded ? "min-h-[420px]" : "page-ground min-h-dvh"}`}>
        <div className="flex max-w-md flex-col items-center gap-3 rounded-lg bg-surface p-8 text-center shadow-card">
          <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-full bg-cta text-on-cta">
            <Check className="h-6 w-6" strokeWidth={2} />
          </span>
          <h1 ref={thanks} tabIndex={-1} className="font-display text-h2 text-ink outline-none">
            הפנייה נשלחה
          </h1>
          <p className="text-sm leading-relaxed text-ink-soft">
            {form.studioName} יחזרו אליכם עם הצעה{picked.length ? " לפי הפריטים שסימנתם" : ""}.
          </p>
          {form.phone && (
            <p className="text-sm text-ink-soft">
              לא רוצים לחכות?{" "}
              <a href={`tel:${form.phone}`} dir="ltr" className="nums inline-flex min-h-6 items-center font-semibold text-ink underline underline-offset-4">
                {form.phone}
              </a>
            </p>
          )}
        </div>
      </main>
    );
  }

  return (
    <div dir="rtl" className={embedded ? "" : "page-ground min-h-dvh"}>
      <form onSubmit={submit} noValidate className="mx-auto w-full max-w-[1120px] px-4 pb-28 pt-5 sm:px-6">
        {!embedded && (
          <header className="mb-8 flex min-h-12 items-center gap-4">
            {form.logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- a file of the studio's, served with its own cache headers (components/photo.tsx)
              <img src={form.logo} alt={form.studioName} className="h-12 max-w-[200px] object-contain" />
            ) : (
              <span className="text-lg font-bold text-ink">{form.studioName}</span>
            )}
            {form.phone && (
              <a href={`tel:${form.phone}`} className="ms-auto inline-flex min-h-11 items-center text-sm text-ink-soft hover:text-accent">
                <span dir="ltr" className="nums">
                  {form.phone}
                </span>
              </a>
            )}
          </header>
        )}

        <main>
          <h1 className="font-display text-h1 text-ink">מה אהבתם?</h1>
          <p className="mt-2 max-w-2xl whitespace-pre-line text-[15px] leading-relaxed text-ink-soft">
            {form.intro || `סמנו פריטים שאתם אוהבים, השאירו פרטים, ו${form.studioName} יחזרו אליכם עם הצעה.`}
          </p>

          {groups.length > 1 && (
            <div role="group" aria-label="סינון הפריטים" className="mt-5 flex flex-wrap gap-2">
              {[ALL, ...groups].map((g) => (
                <TagToggle key={g} active={group === g} onClick={() => setGroup(g)}>
                  {g || "הכול"}
                </TagToggle>
              ))}
            </div>
          )}

          <ul aria-label="הפריטים" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((i) => (
              <li key={i.id}>
                <ItemCard item={i} picked={picked.includes(i.id)} full={full} onToggle={() => toggle(i.id)} />
              </li>
            ))}
          </ul>
          <p role="status" className="mt-3 min-h-5 text-[13px] text-muted">
            {full ? `סימנתם ${MAX_PICKS} פריטים, וזה המקסימום. אפשר להוריד אחד ולסמן אחר.` : ""}
          </p>

          <section ref={details} aria-labelledby="inquiry-details" className="mt-6 rounded-lg bg-surface p-5 shadow-card sm:p-7">
            <h2 id="inquiry-details" className="font-display text-h2 text-ink">
              הפרטים שלכם
            </h2>
            <div className="mt-4 grid gap-x-4 gap-y-4 sm:grid-cols-2">
              <TextField id={FIELD_ID.name} label="שמות" value={name} onChange={setName} required autoComplete="name" error={!!errors.name} errorMessage={errors.name} />
              <TextField id={FIELD_ID.phone} label="טלפון" type="tel" dir="ltr" className="nums text-end" value={phone} onChange={setPhone} required autoComplete="tel" error={!!errors.phone} errorMessage={errors.phone} />
              <TextField id={FIELD_ID.email} label="אימייל" type="email" dir="ltr" className="text-end" value={email} onChange={setEmail} autoComplete="email" error={!!errors.email} errorMessage={errors.email} />
              <div>
                <span aria-hidden className={fieldLabelClassName}>
                  סוג האירוע
                </span>
                <Select aria-label="סוג האירוע" className="w-full" value={eventType} onChange={setEventType} options={[{ value: "", label: "בחירה" }, ...EVENT_TYPES.map((t) => ({ value: t, label: t }))]} />
              </div>
              <DateField id={FIELD_ID.date} label="תאריך, אם כבר יש" value={date} onChange={setDate} min={today} error={!!errors.date} errorMessage={errors.date} className="w-full" />
              <NumberField label="כמה אורחים, בערך" value={guests} onChange={setGuests} min={0} max={20000} decimals={0} hideZero className="w-full" />
              <TextField label="איפה" value={place} onChange={setPlace} placeholder="אולם, גן או עיר" wrapperClassName="sm:col-span-2" />
              <TextField label="עוד משהו שכדאי לדעת" value={message} onChange={setMessage} multiline rows={3} wrapperClassName="sm:col-span-2" />
            </div>

            {/* A field no person sees or reaches; a script fills it, and its inquiry goes nowhere. */}
            <div aria-hidden className="absolute -z-10 h-0 w-0 overflow-hidden opacity-0">
              <label>
                Website
                <input type="text" name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
              </label>
            </div>

            <p className="mt-5 max-w-2xl text-[13px] leading-relaxed text-muted">
              הפרטים נשמרים אצל {form.studioName}, במערכת Eve, כדי לחזור אליכם עם הצעה. אין חובה למסור אותם, ואפשר לבקש מהסטודיו למחוק אותם.
              {legalPublished() && (
                <>
                  {" "}
                  <a href="/privacy" target="_blank" rel="noopener" className="inline-flex min-h-6 items-center underline underline-offset-4">
                    מדיניות הפרטיות
                  </a>
                </>
              )}
            </p>

            {botCheckKey && <BotCheck ref={botCheck} siteKey={botCheckKey} action="inquiry" onToken={setBotToken} />}
            {failed && (
              <p role="alert" className="mt-4 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink">
                {failed}
              </p>
            )}
            <ArrowButton type="submit" running={busy} disabled={busy} className="mt-5 w-full sm:w-auto sm:min-w-64">
              {busy ? "שולח…" : picked.length ? `שליחה עם ${picked.length === 1 ? "פריט אחד" : `${picked.length} פריטים`}` : "שליחת הפנייה"}
            </ArrowButton>
          </section>
        </main>

        {!embedded && (
          <footer className="mt-8 flex items-center justify-center gap-2 text-[13px] text-muted">
            נבנה עם <Wordmark tone="mono" className="text-[18px]" />
          </footer>
        )}
      </form>

      {/* What is marked, and the way down to the details. In a frame as tall as the page it would hang over
          the form itself, so it is the page's own only. */}
      {picked.length > 0 && !embedded && !atDetails && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center p-3">
          <div className="pointer-events-auto flex items-center gap-4 rounded-full bg-surface py-1.5 pe-1.5 ps-5 shadow-lifted">
            <span role="status" className="nums text-sm font-semibold text-ink">
              {picked.length === 1 ? "פריט אחד סומן" : `${picked.length} פריטים סומנו`}
            </span>
            <button
              type="button"
              className={buttonClass("primary", "md")}
              onClick={() => {
                details.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
                document.getElementById(FIELD_ID.name)?.focus({ preventScroll: true });
              }}
            >
              לפרטים
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ItemCard({ item, picked, full, onToggle }: { item: FormItem; picked: boolean; full: boolean; onToggle: () => void }) {
  const none = (
    <span className="flex h-full w-full items-center justify-center text-faint">
      <ImageOff aria-hidden className="h-7 w-7" strokeWidth={1.4} />
    </span>
  );
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onToggle}
      disabled={full && !picked}
      className={`group flex h-full w-full flex-col overflow-hidden rounded-lg bg-surface text-start shadow-card outline-offset-2 transition-shadow focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 ${picked ? "ring-2 ring-cta" : ""}`}
    >
      <span className="relative block aspect-square w-full bg-inset">
        {item.image ? <FadeImg src={item.image} alt="" className="absolute inset-0 h-full w-full object-contain" fallback={none} /> : none}
        <span
          aria-hidden
          className={`absolute start-2 top-2 flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${picked ? "border-cta bg-cta text-on-cta" : "border-control-line bg-surface text-transparent"}`}
        >
          <Check className="h-4 w-4" strokeWidth={2.4} />
        </span>
      </span>
      <span className="flex flex-1 flex-col gap-0.5 p-3">
        <span className="text-sm font-semibold leading-snug text-ink">{item.name}</span>
        {item.price !== undefined && (
          <span className="nums text-[13px] text-ink-soft">
            {item.from ? "החל מ־" : ""}
            {item.price.toLocaleString("he-IL")} ₪{item.unit && item.unit !== "unit" ? ` ${UNIT_LABEL[item.unit]}` : ""}
          </span>
        )}
      </span>
    </button>
  );
}
