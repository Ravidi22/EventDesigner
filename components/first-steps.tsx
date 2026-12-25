"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, buttonClass } from "@/components/button";
import { requestNewEvent } from "@/components/new-event-request";
import { PUT_AWAY_COOKIE, type FirstStep } from "@/lib/onboarding/first-steps";
import type { FirstStepsList } from "@/lib/onboarding/reads";
import { useVenues } from "@/lib/venues/use-venues";

const YEAR = 60 * 60 * 24 * 365;

/** A new business's first steps, over its first dashboard (a supplier's: over its orders). One sheet
 *  ruled into cells like the title block /welcome just filled in, in the order a business is set up;
 *  what exists is ticked by existing (lib/onboarding). The first open step carries the sheet's one
 *  filled button, the others a link — any of them may be done first.
 *
 *  It stands in the two-step reminder's place while it shows, and carries that reminder as its last
 *  cell: one thing above the screen, never two. */
export function FirstSteps({ list }: { list: FirstStepsList }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const { steps, businessName, organizationId } = list;
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done)?.id;

  const putAway = () => {
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${PUT_AWAY_COOKIE}=${organizationId}; path=/; max-age=${YEAR}; samesite=lax${secure}`;
    setHidden(true);
  };

  return (
    <section aria-labelledby="first-steps" className="hero-rise mb-6 overflow-hidden rounded-md bg-surface shadow-floating">
      <div className="flex items-center gap-4 px-5 pt-4 pb-3.5">
        <h2 id="first-steps" className="min-w-0 flex-1 truncate font-display text-h2 text-ink">
          הצעדים הראשונים של {businessName}
        </h2>
        <p className="nums shrink-0 text-[13px] text-muted">
          {done} מתוך {steps.length}
        </p>
        <Button size="sm" variant="ghost" onClick={putAway}>
          לא עכשיו
        </Button>
      </div>
      {/* The rule fills in ink as the steps are done, from the reading edge. */}
      <div className="h-[1.5px] bg-border">
        <div className="h-full origin-right bg-ink transition-transform duration-[720ms] ease-fluid" style={{ transform: `scaleX(${done / steps.length})` }} />
      </div>
      <ol className="grid gap-px bg-border-soft lg:auto-cols-fr lg:grid-flow-col">
        {steps.map((step, i) => (
          <li key={step.id} className="flex items-center gap-4 bg-surface px-5 py-3.5 lg:flex-col lg:items-stretch lg:gap-0 lg:py-4">
            <span className="flex h-5 w-6 shrink-0 items-center lg:mb-3">
              {step.done ? (
                <Check className="h-[18px] w-[18px] text-accent" strokeWidth={2} aria-label="בוצע" />
              ) : (
                <span aria-hidden className={`font-mono text-[13px] font-medium tracking-[1px] ${step.id === next ? "text-accent" : "text-muted"}`}>
                  0{i + 1}
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block text-[15px] leading-snug font-bold ${step.done ? "text-muted" : "text-ink"}`}>{step.title}</span>
              {!step.done && <span className="mt-1 block text-[13px] leading-normal text-ink-soft">{step.hint}</span>}
            </span>
            {!step.done && (
              <span className="shrink-0 lg:mt-4">
                <StepAction step={step} next={step.id === next} />
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function StepAction({ step, next }: { step: FirstStep; next: boolean }) {
  const router = useRouter();
  const { venues, add } = useVenues();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Every action stands on one line whatever its weight: the link takes the button's height.
  const look = next ? buttonClass("primary", "sm") : "inline-flex h-9 items-center text-[13px] font-bold text-accent transition-colors hover:text-ink";

  // A studio is born with no property, and the plan editor has nothing to save to without one: the
  // first hall is added on the way there, exactly as the sidebar's "add" does.
  if (step.id === "hall" && venues.length === 0) {
    const open = async () => {
      if (busy) return;
      setBusy(true);
      setFailed(false);
      try {
        await add();
        router.push("/halls");
      } catch {
        setBusy(false);
        setFailed(true);
      }
    };
    return (
      <button type="button" onClick={open} aria-busy={busy} className={look}>
        {busy ? "פותחים…" : failed ? "לא נוסף, לנסות שוב?" : step.action}
      </button>
    );
  }
  return step.href ? (
    <Link href={step.href} className={look}>
      {step.action}
    </Link>
  ) : (
    <button type="button" onClick={requestNewEvent} className={look}>
      {step.action}
    </button>
  );
}
