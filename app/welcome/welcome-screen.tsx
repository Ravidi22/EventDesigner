"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Hourglass, MailOpen } from "lucide-react";
import { Button } from "@/components/button";
import { AuthShell, Field, FormError } from "@/components/auth-shell";
import type { SceneName } from "@/components/event-film/director";
import { completeOnboarding, signOut } from "@/lib/auth/actions";
import { TermsLine } from "@/components/terms-line";
import { TERMS_REQUIRED } from "@/lib/legal/acceptance";
import { CHOICE_HINT, CHOICE_LABEL, CHOICE_OF, type BusinessChoice, type OrgKind } from "@/lib/auth/kinds";
import { setActiveVenueId } from "@/lib/venues/storage";

/** The three businesses a studio account can open (lib/auth/kinds.ts). A client is not one of them —
 *  an event owner comes in by their designer's invitation, never through sign-up. The hall owner
 *  leads (the user, 2026-10-30: "the owner option should be on the top"), and is the one selected. */
type Business = BusinessChoice;
const BUSINESSES: Business[] = ["venue", "designer", "supplier"];

const PLACEHOLDER: Record<Business, string> = {
  designer: "שם הסטודיו",
  supplier: "שם העסק",
  venue: "שם האולם או המתחם",
};
const NAME_LABEL: Record<Business, string> = {
  designer: "שם העסק",
  supplier: "שם העסק",
  venue: "שם האולם או המתחם",
};
/** What each business makes of an evening: the hall, the set table, the piece that is hung in it. */
const FILM: Record<Business, SceneName> = { designer: "table", supplier: "chandelier", venue: "hall" };
const FILMS = Object.values(FILM);
const ENTER: Record<Business, [string, string]> = {
  designer: ["כניסה לסטודיו", "פותחים את הסטודיו…"],
  supplier: ["כניסה לחשבון", "פותחים את החשבון…"],
  venue: ["כניסה לאולם", "פותחים את האולם…"],
};

// What the business is, and two questions, one required. Everything else a quote's letterhead needs
// (registration number, address, logo) lives in settings → פרטי העסק and is asked for when it is
// first needed, not here.
//
// While the waitlist holds (`held`, lib/access/) the same form sends a REQUEST: the button says so,
// and once sent the screen is the waiting card (`waiting`, read by the page on every visit).
export function WelcomeScreen({
  name,
  held = false,
  waiting: initialWaiting = null,
  askTerms = false,
  invitedBy = [],
  asked = null,
}: {
  name: string;
  held?: boolean;
  waiting?: WaitingRequest | null;
  /** No acceptance on record (a Google sign-up) and the legal texts are published. */
  askTerms?: boolean;
  /** The halls whose invitation waits on this address for a studio (EVE-45) — the studio leads. */
  invitedBy?: readonly string[];
  /** The business the page that led to sign-up was about (EVE-32): its card is the one chosen. An
   *  invitation still leads, because only a studio can answer it. */
  asked?: Business | null;
}) {
  const router = useRouter();
  const [waiting, setWaiting] = useState<WaitingRequest | null>(initialWaiting);
  const [business, setBusiness] = useState<Business>(invitedBy.length > 0 ? "designer" : (asked ?? BUSINESSES[0]));
  const [studioName, setStudioName] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    const next: Record<string, string> = {};
    if (!studioName.trim()) next.studioName = "יש להזין שם עסק";
    if (askTerms && !acceptTerms) next.terms = TERMS_REQUIRED;
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const result = await completeOnboarding({ studioName, phone, orgKind: CHOICE_OF[business].orgKind, acceptTerms });
      if (result.error) {
        if (result.field) setErrors({ [result.field]: result.error });
        else setFormError(result.error);
        setBusy(false);
        return;
      }
      if (result.waiting) {
        setWaiting({ studioName: studioName.trim(), orgKind: CHOICE_OF[business].orgKind ?? "studio" });
        setBusy(false);
        return;
      }
      // A hall opened its first venue under the name just typed: make it the switcher's.
      if (result.venueId) setActiveVenueId(result.venueId);
      router.replace(result.home ?? "/dashboard");
      router.refresh();
    } catch {
      setFormError("לא ניתן לשמור כרגע. נסו שוב.");
      setBusy(false);
    }
  };

  if (waiting) return <WaitingCard name={name} request={waiting} />;

  return (
    <AuthShell
      title="פרטי העסק"
      long
      film={FILM[business]}
      filmTurns={FILMS}
      footer={<span className="text-[13px] text-muted">את שאר פרטי העסק (ח.פ., כתובת, לוגו) אפשר להשלים בהגדרות</span>}
    >
      <form onSubmit={submit} className="mt-8 flex flex-col gap-5 short:mt-4 short:gap-3" noValidate>
        <FormError message={formError} />
        {invitedBy.length > 0 && <InvitationNote halls={invitedBy} forStudio={business === "designer"} />}
        <BusinessChooser value={business} onChange={setBusiness} />
        <Field
          id="studioName"
          label={NAME_LABEL[business]}
          type="text"
          autoComplete="organization"
          value={studioName}
          onChange={setStudioName}
          error={errors.studioName}
          placeholder={PLACEHOLDER[business]}
          autoFocus
        />
        <Field
          id="phone"
          label="טלפון (לא חובה)"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={setPhone}
          error={errors.phone}
        />
        {askTerms && (
          <TermsLine
            checked={acceptTerms}
            onChange={(v) => {
              setAcceptTerms(v);
              if (v) setErrors(({ terms: _, ...rest }) => rest);
            }}
            error={errors.terms}
          />
        )}
        <Button
          type="submit"
          size="lg"
          aria-busy={busy}
          className="mt-2 w-full"
        >
          {held ? (busy ? "שולחים…" : "שליחת בקשת גישה") : ENTER[business][busy ? 1 : 0]}
        </Button>
      </form>
    </AuthShell>
  );
}

export interface WaitingRequest {
  studioName: string;
  orgKind: OrgKind;
}

/** The business is named as /welcome named it: one name for one thing. */
const KIND_WORD: Record<OrgKind, string> = { studio: CHOICE_LABEL.designer, supplier: CHOICE_LABEL.supplier, venue: CHOICE_LABEL.venue };

/** Whose invitation brought this person here (EVE-45). The studio is chosen for them; if they pick
 *  another business the line says plainly that the invitation goes only to a studio. Hall names only —
 *  the evening itself is shown in the bell's sheet, where it is accepted. No gendered verb. */
function InvitationNote({ halls, forStudio }: { halls: readonly string[]; forStudio: boolean }) {
  const who = halls.join(", ");
  return (
    <div role="status" className="flex items-start gap-3 rounded-md border border-inset-border bg-inset px-4 py-3">
      <MailOpen className="mt-0.5 h-[18px] w-[18px] shrink-0 text-accent" strokeWidth={1.6} aria-hidden />
      <p className="min-w-0 text-[13px] leading-relaxed text-ink">
        {halls.length > 1 ? "הזמנות לעיצוב אירועים מחכות כאן מ־" : "הזמנה לעיצוב אירוע מחכה כאן מ־"}
        <span className="font-semibold">{who}</span>.{" "}
        <span className={forStudio ? "text-muted" : "font-semibold text-warn-ink"}>
          {forStudio
            ? `אחרי פתיחת הסטודיו אפשר לאשר ${halls.length > 1 ? "אותן" : "אותה"} מיד.`
            : "הזמנה כזו מגיעה רק לסטודיו לעיצוב אירועים."}
        </span>
      </p>
    </div>
  );
}

/** The waitlist's card: what was sent, that it waits, and the two things a person can do meanwhile —
 *  look again (an approval may have landed) or sign out. No form: corrections are not offered (spec
 *  DECIDE-5). */
function WaitingCard({ name, request }: { name: string; request: WaitingRequest }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"check" | "leave" | null>(null);
  const check = () => {
    setBusy("check");
    router.refresh();
    // A refresh that finds nothing new re-renders the same card; let the button come back.
    window.setTimeout(() => setBusy(null), 1200);
  };
  const leave = async () => {
    setBusy("leave");
    await signOut();
    router.replace("/login");
    router.refresh();
  };
  return (
    <AuthShell
      title="הבקשה התקבלה"
      lede={`${name ? `תודה, ${name.split(" ")[0]}. ` : "תודה. "}Eve עדיין בהרצה, ואנחנו פותחים חשבונות בהדרגה. ברגע שהחשבון ייפתח נעדכן אתכם, וההתחברות הבאה תוביל ישר פנימה.`}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span>אפשר לסגור את החלון בינתיים.</span>
          <button type="button" onClick={leave} disabled={busy === "leave"} className="font-semibold text-accent hover:underline disabled:opacity-50">
            יציאה
          </button>
        </div>
      }
    >
      <div className="mt-6 flex items-start gap-3 rounded-sm border border-inset-border bg-inset px-4 py-3">
        <Hourglass className="mt-0.5 h-[18px] w-[18px] shrink-0 text-accent" strokeWidth={1.6} aria-hidden />
        <div className="min-w-0 text-[13px] leading-relaxed">
          <div className="font-semibold text-ink">{request.studioName}</div>
          <div className="text-muted">{KIND_WORD[request.orgKind]}, ממתין לאישור</div>
        </div>
      </div>
      <Button type="button" variant="outline" size="lg" className="mt-4 w-full" onClick={check} aria-busy={busy === "check"}>
        {busy === "check" ? "בודקים…" : "בדיקה שוב"}
      </Button>
    </AuthShell>
  );
}

/** A designer's studio, a supplier or a venue — a radiogroup of cards: the business's name at 600 and one
 *  neutral line under it. The cards stand in a column: ↓ is the next one, ↑ the previous, and in RTL
 *  ← is the next and → the previous. Only the selected card is in the Tab order. */
function BusinessChooser({ value, onChange }: { value: Business; onChange: (b: Business) => void }) {
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowLeft" ? 1 : e.key === "ArrowUp" || e.key === "ArrowRight" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const at = BUSINESSES.indexOf(value);
    const next = BUSINESSES[(at + step + BUSINESSES.length) % BUSINESSES.length];
    onChange(next);
    document.getElementById(`business-${next}`)?.focus();
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span id="business-label" className="text-sm font-medium text-ink">
        מה העסק?
      </span>
      <div role="radiogroup" aria-labelledby="business-label" className="overflow-hidden rounded-sm border border-control-line bg-canvas">
        {BUSINESSES.map((b, i) => {
          const selected = value === b;
          return (
            <button
              key={b}
              id={`business-${b}`}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(b)}
              onKeyDown={onKeyDown}
              className={
                "flex w-full items-start gap-3 px-3.5 py-3 text-start transition-colors focus-visible:-outline-offset-2 short:py-2.5 " +
                (i ? "border-t border-border " : "") +
                (selected ? "bg-inset" : "hover:bg-inset")
              }
            >
              {/* The radio's mark: a ring, filled with ink when chosen. */}
              <span
                aria-hidden
                className={
                  "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border " +
                  (selected ? "border-ink" : "border-control-line-hover")
                }
              >
                {selected && <span className="h-2 w-2 rounded-full bg-ink" />}
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] leading-snug font-semibold text-ink">{CHOICE_LABEL[b]}</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-ink-soft">{CHOICE_HINT[b]}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
