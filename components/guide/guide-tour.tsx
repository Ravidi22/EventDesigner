"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { clearActiveEventId, loadActiveEventId, setActiveEventId } from "@/lib/events/storage";
import { GUIDE_FEET, guideMoving } from "@/lib/guide/guide";
import { placeCard, type Box } from "@/lib/guide/place";
import { tourSteps } from "@/lib/guide/tour";
import { openSample } from "@/lib/onboarding/actions";
import { loadActiveVenueId, setActiveVenueId } from "@/lib/venues/storage";
import { useVenues } from "@/lib/venues/use-venues";
import { GuideFigure } from "./guide-figure";
import { useTourSeen } from "./tour-start";

// The guided tour (lib/guide/tour.ts has its stops and words). One transparent <dialog> over the whole
// window: the page under it is inert, so nothing of the sample is changed by a stray press, and the tour
// itself moves from screen to screen. The thing it talks about is measured again and again while its stop is
// open, because the screens arrive in pieces (the 3D's bar last of all).
const WIDTH = 340;
const TICK_MS = 200;
/** How long the card waits where it stood for the thing it is about; after that it takes the middle. */
const PATIENCE_MS = 2500;
const PAD = 8;

const pathOf = (href: string) => href.split("?")[0];

/** The anchor as it is on the screen now: the first one that can be seen (a phone and a computer each have
 *  their own copy of some). */
function seen(anchor: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-guide="${anchor}"]`)) {
    const r = el.getBoundingClientRect();
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    if (r.width > 0 && r.height > 0 && x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight) return el;
  }
  return null;
}

const same = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) < 2);

interface View {
  lit: Box | null;
  at: { x: number; y: number } | null;
}

export function GuideTour({ money, onClose }: { money: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const before = useRef<{ event: string | null; venue: string | null } | null>(null);
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const { reload } = useVenues();
  const [, setSeen] = useTourSeen();
  const [steps] = useState(() => tourSteps({ money }));
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ lit: null, at: null });
  const titleId = useId();
  const lineId = useId();
  const step = steps[index];
  const last = index === steps.length - 1;

  // Remembered as it starts, like the films: a tour closed by a reload does not open itself again.
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    setSeen("seen");
  }, [setSeen]);

  useEffect(() => {
    if (window.location.pathname !== pathOf(step.path)) router.push(step.path);
    const next = steps[index + 1];
    if (next) new Image().src = guideMoving(next.moment);
  }, [step, steps, index, router]);

  const here = pathname === pathOf(step.path);
  useEffect(() => {
    const from = performance.now();
    let pressed = false;
    const look = () => {
      const el = here && step.anchor ? seen(step.anchor) : null;
      if (el && step.press && !pressed) {
        pressed = true;
        el.click();
      }
      const r = el?.getBoundingClientRect();
      const lit = r ? { x: r.x - PAD, y: r.y - PAD, w: r.width + 2 * PAD, h: r.height + 2 * PAD } : null;
      const size = { w: card.current?.offsetWidth ?? WIDTH, h: card.current?.offsetHeight ?? 0 };
      const win = { w: window.innerWidth, h: window.innerHeight };
      const settle = !!lit || !step.anchor || performance.now() - from > PATIENCE_MS;
      setView((v) => {
        const at = settle || !v.at ? placeCard(lit, size, win) : v.at;
        return same(v.lit, lit) && v.at && Math.abs(v.at.x - at.x) + Math.abs(v.at.y - at.y) < 2 ? v : { lit, at };
      });
    };
    const first = requestAnimationFrame(look);
    const timer = setInterval(look, TICK_MS);
    window.addEventListener("resize", look);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(timer);
      window.removeEventListener("resize", look);
    };
  }, [step, here]);

  /** Back to what was open on this device before the sample was. */
  const leave = () => {
    const was = before.current;
    if (was) {
      if (was.venue) setActiveVenueId(was.venue);
      if (was.event) setActiveEventId(was.event);
      else clearActiveEventId();
      if (window.location.pathname !== "/dashboard") router.push("/dashboard");
    }
    onClose();
  };

  const next = async () => {
    if (busy) return;
    if (last) return leave();
    if (!before.current) {
      setBusy(true);
      setError(null);
      try {
        const was = { event: loadActiveEventId(), venue: loadActiveVenueId() };
        const { eventId, venueId } = await openSample();
        await reload();
        setActiveVenueId(venueId);
        setActiveEventId(eventId);
        before.current = was;
      } catch {
        setError("לא ניתן לפתוח את האירוע לדוגמה כרגע. נסו שוב.");
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    setIndex(index + 1);
  };

  const { lit, at } = view;
  return (
    <dialog
      ref={ref}
      dir="rtl"
      aria-labelledby={titleId}
      aria-describedby={lineId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) leave();
      }}
      className="guide-tour no-print fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0"
    >
      {/* Physical places: both are measured in the window's own pixels. */}
      {lit ? (
        <div aria-hidden onClick={() => void next()} className="guide-lit absolute cursor-pointer rounded-lg" style={{ left: 0, top: 0, width: lit.w, height: lit.h, transform: `translate(${lit.x}px, ${lit.y}px)` }} />
      ) : (
        <div aria-hidden className="guide-dim absolute inset-0" />
      )}
      <div ref={card} className="guide-card absolute flex flex-col items-start" style={{ left: 0, top: 0, width: `min(${WIDTH}px, calc(100vw - 24px))`, transform: at ? `translate(${at.x}px, ${at.y}px)` : undefined, visibility: at ? undefined : "hidden" }}>
        <GuideFigure moment={step.moment} height={150} className="relative z-10 ms-4" />
        <div className="w-full rounded-lg bg-surface px-6 py-5 shadow-dialog" style={{ marginTop: -150 * GUIDE_FEET }}>
          <div aria-live="polite">
            <h2 id={titleId} className="font-display text-h2 text-ink">
              {step.title}
            </h2>
            <p id={lineId} className="mt-1 text-body text-ink-soft">
              {step.line}
            </p>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-[13px] text-alert-ink">
              {error}
            </p>
          )}
          <div className="mt-5 flex items-center gap-3">
            <Button autoFocus size="sm" disabled={busy} onClick={() => void next()}>
              {busy ? "פותחים…" : last ? "סיום" : index === 0 ? "מתחילים" : "הבא"}
            </Button>
            {!last && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={leave}>
                דילוג על הסיור
              </Button>
            )}
            <span role="img" aria-label={`שלב ${index + 1} מתוך ${steps.length}`} className="ms-auto flex items-center gap-1">
              {steps.map((s, i) => (
                <span key={s.id} className={"h-1.5 rounded-full " + (i === index ? "w-4 bg-cta" : "w-1.5 bg-border")} />
              ))}
            </span>
          </div>
        </div>
      </div>
    </dialog>
  );
}
