"use client";

import { useId } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, buttonClass } from "@/components/button";
import { Menu, type MenuItem } from "@/components/menu";
import { requestNewEvent } from "@/components/new-event-request";
import { useSample } from "@/components/sample-row";
import { StepsFilm } from "@/components/event-film/steps-film";
import { usePref } from "@/components/use-pref";
import { useMounted } from "@/lib/use-mounted";
import { setActiveVenueId } from "@/lib/venues/storage";
import { useVenues } from "@/lib/venues/use-venues";
import { levelFor } from "@/lib/event-film/rotation";
import { STEPS, lead, progress, type FirstSteps, type Step, type StepId } from "@/lib/onboarding/steps";

// The first steps (EVE-37), as the card a new business meets on its home and in the settings' help
// (EVE-209, spec docs/superpowers/specs/2026-12-28-onboarding-redesign-design.md). The steps tick themselves
// (lib/onboarding/reads.ts); nothing here marks one done.
//
// ONE THING IS ASKED: the next step, named in display type, one sentence, ONE outline button. The film of the
// hall being built stands beside it (and grows with the screen). The other steps are a quiet line of short
// names at the column's foot: no numbered circles, no counter, no "צעדים ראשונים" heading — the stock
// checklist those made is what read as generated. The shell's "+ יצירת אירוע חדש" stays the screen's one
// filled control, so the action is an outline.
//
// "הסתרה במכשיר הזה" (this device only) and the sample's removal are rows of the "…": the settings' help
// keeps the card and has no hide. `narrow` is that panel: no film, a smaller headline.
export function FirstStepsCard({ steps, dismissible, narrow }: { steps: FirstSteps; dismissible?: boolean; narrow?: boolean }) {
  const mounted = useMounted();
  const router = useRouter();
  const headingId = useId();
  const { venues, add } = useVenues();
  const [shown, setShown] = usePref("first-steps", "shown", ["shown", "hidden"]);
  const { kind, done, sample, sampleVenueId } = steps;
  const studio = kind === "studio";
  const s = useSample(sample);
  // Read after mount: the server cannot know what this browser put away.
  if (dismissible && (!mounted || shown === "hidden")) return null;

  // The steps a link alone would get wrong. The studio's first event is the shell's own dialog, opened in
  // place as the header's button does. With the sample made, /halls opens on ITS hall: a studio would draw
  // its own over the sample and the step would never tick, so its own venue is made, or picked, first. A
  // venue's first evening is its home's booking dialog (venue-dashboard answers the request); in the
  // settings' help nothing answers, so there it stays the link to /bookings.
  const inPlace: Partial<Record<StepId, () => void>> = studio
    ? {
        event: requestNewEvent,
        ...(sampleVenueId && {
          venue: () => {
            const own = venues.find((v) => v.id !== sampleVenueId);
            if (own) setActiveVenueId(own.id);
            void (own ? Promise.resolve() : add()).catch(() => undefined).then(() => router.push("/halls"));
          },
        }),
      }
    : kind === "venue" && dismissible
      ? { booking: requestNewEvent }
      : {};
  const { count, total, next } = progress(kind, done);
  const all = STEPS[kind];
  const step = all.find((x) => x.id === next) ?? all[all.length - 1];
  const press = (x: Step) => (done[x.id] ? undefined : inPlace[x.id]);

  const menu: MenuItem[] = [
    ...(dismissible ? [{ label: "הסתרה במכשיר הזה", onSelect: () => setShown("hidden") }] : []),
    ...(studio && sample ? [{ label: "הסרת האירוע לדוגמה", danger: true, onSelect: s.ask }] : []),
  ];
  const [before, after] = step.headline.split(step.accent);

  return (
    <section aria-labelledby={headingId} className={"flex flex-col overflow-hidden rounded-lg card " + (narrow ? "" : "mb-6 xl:flex-row-reverse")}>
      {/* The hall these steps build, one picture further with each. Beside the words from xl (on the END
          side), over them below it. On the home alone: the settings' help is read. The box is sized here and
          the film fills it absolutely: a canvas sized to its box would otherwise push the row taller. */}
      {!narrow && (
        <div className="relative aspect-[2/1] w-full md:aspect-auto md:h-[clamp(200px,24vw,300px)] xl:h-auto xl:min-h-[clamp(320px,22vw,440px)] xl:w-auto xl:min-w-0 xl:flex-1">
          <StepsFilm level={levelFor(count, total)} className="absolute inset-0" />
        </div>
      )}
      <div className={"flex min-w-0 flex-col " + (narrow ? "px-6 py-5" : "p-5 md:px-7 md:py-6 xl:w-[clamp(400px,34%,540px)] xl:shrink-0 xl:p-9")}>
        <div className="flex items-start gap-3">
          <h2 id={headingId} className={"min-w-0 flex-1 font-display font-extrabold text-ink " + (narrow ? "text-h2" : "text-h2 md:text-h1")}>
            {/* One line where it fits. Where it does not (a long headline in the 400px column, a phone), it
                breaks after the lead and nowhere else: the headline is one unbroken piece. */}
            {lead(count, total)}{" "}
            <span className="inline-block">
              {before}
              <span className="text-accent">{step.accent}</span>
              {after}
            </span>
          </h2>
          {menu.length > 0 && <Menu label="אפשרויות" items={menu} className="-me-2 -mt-0.5 shrink-0" />}
        </div>
        <p className="mt-3 max-w-[46ch] text-body text-ink-soft">{step.line}</p>
        <div className={"mt-6 flex flex-col gap-2 " + (narrow ? "sm:flex-row sm:flex-wrap sm:items-center" : "md:flex-row md:flex-wrap md:items-center")}>
          <StepAction step={step} onPress={press(step)} className={narrow ? "w-full sm:w-auto" : "w-full md:w-auto"} />
          {studio && (
            <Button variant="ghost" size="lg" disabled={s.busy !== null} onClick={s.open} className={(narrow ? "w-full sm:w-auto" : "w-full md:w-auto") + " px-4"}>
              {s.busy === "remove" ? s.removeLabel : s.openLabel}
            </Button>
          )}
        </div>
        {s.error && (
          <p role="alert" className="mt-2 text-[13px] text-alert-ink">
            {s.error}
          </p>
        )}
        {/* How far the business has got, in its own words: done, next, still to come. Every name is a way
            in, a done one too (EVE-37). At the FOOT: DESIGN.md has no eyebrows. */}
        <div className="mt-auto pt-7">
          <ol aria-label="צעדים ראשונים" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-border-soft pt-4 text-[13px] leading-6">
            {all.map((x, i) => (
              <li key={x.id} className="inline-flex items-center gap-x-1.5">
                <StepName step={x} done={!!done[x.id]} next={x.id === next} onPress={press(x)} />
                {/* After the name, so a line that wraps ends on the dot and never starts with one. */}
                {i < all.length - 1 && (
                  <span aria-hidden className="text-muted">
                    ·
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
      {studio && s.confirm}
    </section>
  );
}

/** The next step's one button: a link to where it is done, or the thing itself opened in place. */
function StepAction({ step, onPress, className }: { step: Step; onPress?: () => void; className: string }) {
  if (onPress)
    return (
      <Button variant="outline" size="lg" onClick={onPress} className={className}>
        {step.action}
      </Button>
    );
  return (
    <Link href={step.href} className={buttonClass("outline", "lg", className)}>
      {step.action}
    </Link>
  );
}

function StepName({ step, done, next, onPress }: { step: Step; done: boolean; next: boolean; onPress?: () => void }) {
  const className =
    "inline-flex items-center gap-1 rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
    (next ? "font-bold text-ink" : done ? "text-muted" : "text-ink-soft");
  const inside = (
    <>
      {done && <Check className="h-3 w-3 shrink-0 text-success-ink" strokeWidth={2.75} aria-hidden />}
      {step.name}
      {done && <span className="sr-only"> - בוצע</span>}
    </>
  );
  const current = next ? ("step" as const) : undefined;
  return onPress ? (
    <button type="button" onClick={onPress} aria-current={current} className={className}>
      {inside}
    </button>
  ) : (
    <Link href={step.href} aria-current={current} className={className}>
      {inside}
    </Link>
  );
}
