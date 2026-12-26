"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft } from "lucide-react";
import { Button } from "@/components/button";
import { requestNewEvent } from "@/components/new-event-request";
import { SampleRow } from "@/components/sample-row";
import { StepsFilm } from "@/components/event-film/steps-film";
import { usePref } from "@/components/use-pref";
import { useMounted } from "@/lib/use-mounted";
import { setActiveVenueId } from "@/lib/venues/storage";
import { useVenues } from "@/lib/venues/use-venues";
import { levelFor } from "@/lib/event-film/rotation";
import { STEPS, progress, type FirstSteps, type Step, type StepId } from "@/lib/onboarding/steps";

// צעדים ראשונים (EVE-37): what a business that has just signed up does first, on its home page and in
// the settings' help. The steps tick themselves (lib/onboarding/reads.ts); nothing here marks one done.
//
// ONE CARD, NO SATURATED CONTROL: the header's "+ יצירת אירוע חדש" and the two-step reminder already hold
// the screen's filled buttons. The next step is said by weight and tint, and by its number, so it reads
// in black and white too.
//
// "הסתרה" puts it away on this device (as the two-step reminder does); the settings' help keeps it.
// `narrow` is that panel: the nav beside it leaves no room for four columns.
export function FirstStepsCard({ steps, dismissible, narrow }: { steps: FirstSteps; dismissible?: boolean; narrow?: boolean }) {
  const mounted = useMounted();
  const router = useRouter();
  const { venues, add } = useVenues();
  const [shown, setShown] = usePref("first-steps", "shown", ["shown", "hidden"]);
  // Read after mount: the server cannot know what this browser put away.
  if (dismissible && (!mounted || shown === "hidden")) return null;

  const { kind, done, sample, sampleVenueId } = steps;
  // The two steps a link alone would get wrong. The first event is the shell's own dialog, opened in place
  // as the header's button does. And with the sample made, /halls opens on ITS hall: a studio would draw
  // its own over the sample and the step would never tick, so its own venue is made, or picked, first.
  const inPlace: Partial<Record<StepId, () => void>> =
    kind !== "studio"
      ? {}
      : {
          event: requestNewEvent,
          ...(sampleVenueId && {
            venue: () => {
              const own = venues.find((v) => v.id !== sampleVenueId);
              if (own) setActiveVenueId(own.id);
              void (own ? Promise.resolve() : add()).catch(() => undefined).then(() => router.push("/halls"));
            },
          }),
        };
  const { count, total, next } = progress(kind, done);
  return (
    <section aria-labelledby="first-steps-title" className={"overflow-hidden rounded-lg card " + (narrow ? "" : "mb-6")}>
      {/* The hall these steps build, one picture further with each. On the home alone: the settings' help is read. */}
      {!narrow && <StepsFilm level={levelFor(count, total)} className="h-[clamp(132px,20vw,272px)]" />}
      <header className="flex items-center gap-3 px-[18px] pt-3.5 pb-3">
        <h2 id="first-steps-title" className="text-[15px] font-bold text-ink">
          צעדים ראשונים
        </h2>
        <span className="nums text-[13px] text-muted">
          {count} מתוך {total}
        </span>
        {dismissible && (
          <Button size="sm" variant="ghost" className="ms-auto -me-2" onClick={() => setShown("hidden")}>
            הסתרה
          </Button>
        )}
      </header>
      {/* The lines between the steps are the grid's own gaps, so they hold at one, two and four columns. */}
      <ol className={`grid gap-px border-t border-border-soft bg-border-soft ${total === 4 ? (narrow ? "md:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-4") : "md:grid-cols-3"}`}>
        {STEPS[kind].map((step, i) => (
          <StepCell key={step.id} step={step} n={i + 1} done={!!done[step.id]} next={step.id === next} onPress={done[step.id] ? undefined : inPlace[step.id]} />
        ))}
      </ol>
      {kind === "studio" && (
        <div className="border-t border-border-soft px-[18px] py-3">
          <SampleRow sample={sample} />
        </div>
      )}
    </section>
  );
}

function StepCell({ step, n, done, next, onPress }: { step: Step; n: number; done: boolean; next: boolean; onPress?: () => void }) {
  const className =
    "group flex h-full w-full items-start gap-3 px-[18px] py-3.5 text-start transition-colors hover:bg-accent-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent " +
    (next ? "bg-inset" : "bg-surface");
  const inside = (
    <>
      <span
        className={
          "nums mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[13px] font-bold " +
          (done ? "bg-success-tint text-success-ink" : next ? "bg-cta text-on-cta" : "border border-border text-muted")
        }
      >
        {done ? <Check className="h-3.5 w-3.5" strokeWidth={2.75} aria-hidden /> : n}
      </span>
      <span className="min-w-0 flex-1">
        <span className={"block text-sm " + (next ? "font-bold text-ink" : done ? "font-medium text-muted" : "font-semibold text-ink-soft")}>
          {step.title}
          {done && <span className="sr-only"> - בוצע</span>}
        </span>
        <span className="mt-0.5 block text-[13px] leading-normal text-muted">{step.hint}</span>
      </span>
      {next && <ChevronLeft className="mt-1 h-4 w-4 shrink-0 text-accent transition-transform group-hover:-translate-x-0.5" strokeWidth={2} aria-hidden />}
    </>
  );
  return (
    <li aria-current={next ? "step" : undefined}>
      {onPress ? (
        <button type="button" onClick={onPress} className={className}>
          {inside}
        </button>
      ) : (
        <Link href={step.href} className={className}>
          {inside}
        </Link>
      )}
    </li>
  );
}
