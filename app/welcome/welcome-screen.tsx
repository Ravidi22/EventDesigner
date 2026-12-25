"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { ArrowButton, Button, RoundButton } from "@/components/button";
import { AuthShell, Field, FormError } from "@/components/auth-shell";
import { WelcomeBand, WelcomeSheet, type SheetState } from "@/components/auth-art/welcome-sheet";
import { ThemePicker } from "@/components/theme-picker";
import { completeOnboarding, signOut } from "@/lib/auth/actions";
import { TermsLine } from "@/components/terms-line";
import { TERMS_REQUIRED } from "@/lib/legal/acceptance";
import { CHOICE_HINT, CHOICE_LABEL, CHOICE_OF, type OrgKind } from "@/lib/auth/kinds";
import { setActiveVenueId } from "@/lib/venues/storage";
import { STEPS, stepShown, type Step } from "./steps";

/** The three businesses a studio account can open (lib/auth/kinds.ts). A client is not one of them —
 *  an event owner comes in by their designer's invitation, never through sign-up. The hall owner
 *  leads (the user, 2026-10-30: "the owner option should be on the top"), and is the one selected. */
type Business = "designer" | "supplier" | "venue";
const BUSINESSES: Business[] = ["venue", "designer", "supplier"];
const kindOf = (b: Business): OrgKind => CHOICE_OF[b].orgKind ?? "studio";

const STEP_WORD: Record<Step, string> = { business: "העסק", name: "השם", light: "האור" };

/** What each business is asked and told. `ask` and `opened` are a headline and its plum word. */
const WORDS: Record<Business, { ask: [string, string]; label: string; enter: string; opened: [string, string] }> = {
  venue: { ask: ["איך קוראים", "למקום?"], label: "שם האולם או המתחם", enter: "פתיחת האולם", opened: ["האולם", "פתוח."] },
  designer: { ask: ["איך קוראים", "לסטודיו?"], label: "שם הסטודיו", enter: "פתיחת הסטודיו", opened: ["הסטודיו", "פתוח."] },
  supplier: { ask: ["איך קוראים", "לעסק?"], label: "שם העסק", enter: "פתיחת החשבון", opened: ["החשבון", "פתוח."] },
};

/** Every step takes the room of the tallest, so the headline above and the button below stay where they
 *  were while the question between them changes. A low window has none to give, and
 *  on a phone the button matters more. */
const STEP_ROOM = "lg:min-h-[270px] short:min-h-0";

/** How long the opened doors are looked at before the way in — the one pause here, once in the life of
 *  a business. Nobody waits it out under reduced motion, where nothing moves. */
const OPENING_MS = 1300;

// Opening the business, one question at a time beside a sheet that answers each of them
// (components/auth-art/welcome-sheet.tsx): what it is redraws the hall, its name is lettered into the
// title block, and the last question is the light to work in — the theme, chosen by looking at it.
// Two answers are required to exist and only one is typed; the light has an answer already. Everything
// else a quote's letterhead needs (registration number, address, logo) is asked for on the first
// dashboard (components/first-steps.tsx), not here.
//
// The step is in the address (`?step=`), so the browser's own Back is the way back. What was typed is
// not: a reload starts over (./steps.ts).
//
// While the waitlist holds (`held`, lib/access/) the same form sends a REQUEST: the button says so,
// and once sent the screen is the waiting card (`waiting`, read by the page on every visit).
export function WelcomeScreen({
  name,
  today,
  held = false,
  waiting: initialWaiting = null,
  askTerms = false,
}: {
  name: string;
  /** The date on the sheet, from the server's calendar ("25.12.2026"). */
  today: string;
  held?: boolean;
  waiting?: WaitingRequest | null;
  /** No acceptance on record (a Google sign-up) and the legal texts are published. */
  askTerms?: boolean;
}) {
  const router = useRouter();
  const asked = useSearchParams().get("step");
  const [waiting, setWaiting] = useState<WaitingRequest | null>(initialWaiting);
  const [business, setBusiness] = useState<Business>(BUSINESSES[0]);
  const [studioName, setStudioName] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  // Has this visit answered the first question? An address that names a later step before that is a
  // reload or an old link, and starts from the beginning.
  const [started, setStarted] = useState(false);

  const step = stepShown(asked, { started, named: studioName.trim() !== "" });
  const at = STEPS.indexOf(step);
  const form = useRef<HTMLFormElement>(null);

  // A later step in the address of a fresh visit is dropped, so Back and the steps count from here.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("step")) window.history.replaceState(null, "", "/welcome");
  }, []);

  // A new step is a new question: focus goes to what answers it. Not on arrival — nobody has pressed anything yet. The direction it
  // slides in from is the way the person is going.
  const shown = useRef(at);
  const [walk, setWalk] = useState({ at, back: false });
  if (walk.at !== at) setWalk({ at, back: at < walk.at });
  useEffect(() => {
    if (shown.current === at) return;
    shown.current = at;
    form.current?.closest("section")?.scrollTo({ top: 0 });
    const answer = 'input:not([type="checkbox"]), [role="radio"][aria-checked="true"]';
    form.current?.querySelector<HTMLElement>(answer)?.focus({ preventScroll: true });
  }, [at]);

  const goTo = (next: Step) => window.history.pushState(null, "", `/welcome?step=${next}`);
  const backTo = (target: number) => {
    if (!busy && target < at) window.history.go(target - at);
  };

  // Enter on the chosen row goes on, as it does from a field: the rows are buttons, and a button's
  // own Enter would only choose again what is already chosen.
  const onEnter = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== "Enter" || !(e.target as Element).matches('[role="radio"][aria-checked="true"]')) return;
    e.preventDefault();
    e.currentTarget.requestSubmit();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    if (step === "business") {
      setStarted(true);
      return goTo("name");
    }
    if (step === "name") {
      if (!studioName.trim()) return setErrors({ studioName: business === "venue" ? "יש להזין את שם המקום" : "יש להזין שם עסק" });
      setErrors({});
      return goTo("light");
    }

    if (askTerms && !acceptTerms) return setErrors({ terms: TERMS_REQUIRED });
    setErrors({});
    setBusy(true);
    try {
      const result = await completeOnboarding({ studioName, phone, orgKind: kindOf(business), acceptTerms });
      if (result.error) {
        setBusy(false);
        if (!result.field) return setFormError(result.error);
        setErrors({ [result.field]: result.error });
        // The refused answer is on the step before this one: show it there.
        if (result.field !== "terms") window.history.back();
        return;
      }
      if (result.waiting) {
        window.history.replaceState(null, "", "/welcome");
        setWaiting({ studioName: studioName.trim(), orgKind: kindOf(business) });
        setBusy(false);
        return;
      }
      // A hall opened its first venue under the name just typed: make it the switcher's.
      if (result.venueId) setActiveVenueId(result.venueId);
      const home = result.home ?? "/dashboard";
      setOpened(true);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.setTimeout(
        () => {
          router.replace(home);
          router.refresh();
        },
        still ? 0 : OPENING_MS,
      );
    } catch {
      setFormError("לא ניתן לשמור כרגע. נסו שוב.");
      setBusy(false);
    }
  };

  if (waiting) return <WaitingCard name={name} today={today} request={waiting} />;

  const words = WORDS[business];
  const sheet: SheetState = {
    kind: kindOf(business),
    name: studioName,
    date: today,
    lit: step === "light",
    open: opened,
    status: opened ? "פתוח" : "בהכנה",
  };
  const firstName = name.trim().split(/\s+/)[0];
  const heading: Record<Step, { title: string; accent: string; lede: string }> = {
    business: {
      title: firstName ? `שלום ${firstName},` : "שלום,",
      accent: "נעים להכיר.",
      lede: held ? "שלוש שאלות קצרות, ובקשת הגישה בדרך." : "שלוש שאלות קצרות, ואפשר להתחיל לעבוד.",
    },
    name: { title: words.ask[0], accent: words.ask[1], lede: "כך הוא יופיע על המסמכים שלכם. אפשר לשנות בהגדרות." },
    light: { title: "באיזה אור", accent: "נוח לעבוד?", lede: "אפשר להחליף בכל רגע, בלחיצה אחת." },
  };
  const head = opened ? { title: words.opened[0], accent: words.opened[1], lede: `נכנסים אל ${studioName.trim()}…` } : heading[step];

  return (
    <AuthShell
      title={head.title}
      accent={head.accent}
      lede={head.lede}
      art={<WelcomeSheet {...sheet} />}
      band={<WelcomeBand {...sheet} />}
      footer={<Steps at={at} done={opened} onBack={backTo} />}
    >
      {opened ? (
        // The form's own room, so the headline stays where the question stood.
        <div className="mt-8 short:mt-4">
          <p role="status" className="sr-only">
            {head.title} {head.accent} {head.lede}
          </p>
          <div className={STEP_ROOM} />
          <div className="mt-6 h-14 sm:mt-8 short:mt-5" />
        </div>
      ) : (
        <form ref={form} onSubmit={submit} onKeyDown={onEnter} className="mt-6 sm:mt-8 short:mt-4" noValidate>
          <div key={step} className={`step-in flex flex-col gap-6 short:gap-4 ${STEP_ROOM}`} style={{ "--step-from": walk.back ? "14px" : "-14px" } as CSSProperties}>
            <FormError message={formError} />
            {step === "business" && <BusinessChooser value={business} onChange={setBusiness} />}
            {step === "name" && (
              <>
                <Field
                  id="studioName"
                  label={words.label}
                  type="text"
                  autoComplete="organization"
                  value={studioName}
                  onChange={(v) => {
                    setStudioName(v);
                    if (errors.studioName) setErrors({});
                  }}
                  error={errors.studioName}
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
              </>
            )}
            {step === "light" && (
              <>
                <ThemePicker label="באיזה אור נוח לעבוד?" />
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
              </>
            )}
          </div>
          <div className="mt-6 flex items-center gap-3 sm:mt-8 short:mt-5">
            {/* The way back stands at the start, where its arrow points. */}
            {at > 0 && (
              <RoundButton onClick={() => backTo(at - 1)} disabled={busy} title="חזרה" aria-label="חזרה לשאלה הקודמת">
                <ArrowRight className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </RoundButton>
            )}
            <ArrowButton type="submit" running={busy} aria-busy={busy} className="flex-1">
              {step !== "light" ? "המשך" : held ? (busy ? "שולחים…" : "שליחת בקשת גישה") : busy ? "פותחים…" : words.enter}
            </ArrowButton>
          </div>
        </form>
      )}
    </AuthShell>
  );
}

/** The three questions along the foot of the column, and an ink rule that fills as they are answered —
 *  the sign-in hall's own caption (סקיצה · תכנית · מרחב). An answered one is a way back to it. */
function Steps({ at, done, onBack }: { at: number; done: boolean; onBack: (step: number) => void }) {
  return (
    <div className="max-w-[400px]">
      <ol aria-label="שלבי ההרשמה" className="flex gap-7">
        {STEPS.map((s, i) => {
          const word = (
            <>
              <span aria-hidden className="font-mono text-[11px] font-medium tracking-[2px] text-accent">
                0{i + 1}
              </span>
              {STEP_WORD[s]}
            </>
          );
          const look = "flex items-baseline gap-2 text-[15px] font-bold";
          return (
            <li key={s} aria-current={i === at && !done ? "step" : undefined}>
              {i < at && !done ? (
                <button type="button" onClick={() => onBack(i)} aria-label={`חזרה אל ${STEP_WORD[s]}`} className={`${look} text-ink-soft transition-colors hover:text-ink`}>
                  {word}
                </button>
              ) : (
                <span className={`${look} ${i === at || done ? "text-ink" : "text-muted"}`}>{word}</span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="mt-3 h-[1.5px] bg-border">
        <div
          className="h-full origin-right bg-ink transition-transform duration-[720ms] ease-fluid"
          style={{ transform: `scaleX(${done ? 1 : (at + 1) / (STEPS.length + 1)})` }}
        />
      </div>
    </div>
  );
}

export interface WaitingRequest {
  studioName: string;
  orgKind: OrgKind;
}

/** The waitlist's card: what was sent, that it waits — on the sheet too — and the two things a person
 *  can do meanwhile: look again (an approval may have landed) or sign out. No form: corrections are not
 *  offered (spec DECIDE-5). */
function WaitingCard({ name, today, request }: { name: string; today: string; request: WaitingRequest }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"check" | "leave" | null>(null);
  const [checked, setChecked] = useState(false);
  const check = () => {
    setBusy("check");
    router.refresh();
    // A refresh that finds nothing new re-renders the same card; let the button come back, and say so.
    window.setTimeout(() => {
      setBusy(null);
      setChecked(true);
    }, 1200);
  };
  const leave = async () => {
    setBusy("leave");
    await signOut();
    router.replace("/login");
    router.refresh();
  };
  const sheet: SheetState = { kind: request.orgKind, name: request.studioName, date: today, lit: true, status: "ממתין לאישור" };
  const firstName = name.trim().split(/\s+/)[0];
  return (
    <AuthShell
      title="הבקשה"
      accent="התקבלה."
      art={<WelcomeSheet {...sheet} />}
      band={<WelcomeBand {...sheet} />}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span>אפשר לסגור את החלון בינתיים.</span>
          <button type="button" onClick={leave} disabled={busy === "leave"} className="font-semibold text-accent hover:underline disabled:opacity-50">
            יציאה
          </button>
        </div>
      }
    >
      <p className="mt-4 text-lede text-ink-soft">
        {firstName ? `תודה, ${firstName}. ` : "תודה. "}
        <span className="font-semibold text-ink">{request.studioName}</span> ממתין לאישור. Eve עדיין בהרצה, ואנחנו פותחים חשבונות
        בהדרגה. ברגע שהחשבון ייפתח נעדכן אתכם, וההתחברות הבאה תוביל ישר פנימה.
      </p>
      <Button type="button" variant="outline" size="lg" className="mt-8 w-full" onClick={check} aria-busy={busy === "check"}>
        {busy === "check" ? "בודקים…" : "בדיקה שוב"}
      </Button>
      <p role="status" className="mt-3 min-h-5 text-center text-[13px] text-muted">
        {checked && busy !== "check" && "עוד לא. נעדכן ברגע שייפתח."}
      </p>
    </AuthShell>
  );
}

/** A venue, a designer's studio or a supplier — a radiogroup of rows, because the difference is a
 *  sentence, not a word. ↓ is the next one, ↑ the previous, and in RTL ← is the next and → the
 *  previous. Only the selected row is in the Tab order. */
function BusinessChooser({ value, onChange }: { value: Business; onChange: (b: Business) => void }) {
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowLeft" ? 1 : e.key === "ArrowUp" || e.key === "ArrowRight" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = BUSINESSES[(BUSINESSES.indexOf(value) + step + BUSINESSES.length) % BUSINESSES.length];
    onChange(next);
    document.getElementById(`business-${next}`)?.focus();
  };
  return (
    <div className="flex flex-col gap-2">
      <span id="business-label" className="text-[13px] font-semibold text-ink-soft">
        מה פותחים?
      </span>
      <div role="radiogroup" aria-labelledby="business-label" className="border-t-[1.5px] border-ink">
        {BUSINESSES.map((b) => {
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
                "flex w-full items-center gap-4 border-b border-border px-3 py-3.5 text-start transition-colors focus-visible:-outline-offset-2 short:py-2 " +
                (selected ? "bg-accent-wash" : "hover:bg-tray")
              }
            >
              <span className="min-w-0 flex-1">
                <span className={`block text-[17px] leading-snug font-bold ${selected ? "text-accent-deep" : "text-ink"}`}>{CHOICE_LABEL[b]}</span>
                <span className={`mt-0.5 block text-[13px] leading-relaxed ${selected ? "text-ink" : "text-ink-soft"}`}>{CHOICE_HINT[b]}</span>
              </span>
              {/* The radio's mark: a ring, filled with ink when chosen. */}
              <span
                aria-hidden
                className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] ${selected ? "border-ink" : "border-control-line-hover"}`}
              >
                {selected && <span className="h-2 w-2 rounded-full bg-ink" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
