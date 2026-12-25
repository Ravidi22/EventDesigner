"use client";

import { useEffect, useRef, useState } from "react";
import { Flag, RotateCcw, Truck } from "lucide-react";
import {
  CHECKPOINTS,
  CHECKPOINT_BY_ID,
  DEFAULT_OFFSETS,
  PRODUCTION_CHECKPOINTS,
  SALES_CHECKPOINTS,
  type CheckpointId,
  type CheckpointOffsets,
} from "@/lib/production/runway";
import { resetCheckpointOffsets, saveCheckpointOffsets } from "@/lib/settings/actions";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { Panel, SavedFlag, StudioFields, ViewOnlyFlag } from "./ui";
import { useViewOnly } from "@/components/view-only";

// The studio's backward plan: how long before an event each production checkpoint has to be true —
// drawn as a timeline you can read (2026-12-03, the user's "Settings" board 5b: "the offsets become a
// timeline you can read · the checkpoints drive the Production screen's alerts and checklist").
//
// This is the ONE screen that configures /production's clock, and the numbers here are the whole of
// what a designer can tune about it — everything else on that screen is derived (lib/production/
// runway.ts). A studio that books six months out and one that books six weeks out do not share a
// schedule. The hours of the setup day and when "למי לחזור" names somebody are יום ההקמה's.
//
// WHY EACH ROW SAYS WHAT MARKS THE CHECKPOINT DONE. A number here has no visible effect until an event
// crosses it — the classic setting nobody sets. "כשיצאה ללקוח הצעת מחיר" turns "30" into a sentence
// about the designer's own work, and says without a paragraph that these are not statuses anyone
// marks by hand. The copy lives HERE rather than on CheckpointDef: only this screen asks it.
const DONE_WHEN: Record<CheckpointId, string> = {
  zones: "כשנבחרו אזורי האירוע בטופס הפרטים",
  gallery: "אחרי מעבר גלריה - כשיש תמונות בתיק",
  design: "כשיש סקיצה לאירוע בסטודיו",
  quote: "כשיצאה ללקוח הצעת מחיר",
  confirm: "הלקוח אישר - האירוע עובר ל״בהפקה״",
  crew: "כשנבחר צוות הקמה לאירוע",
  orders: "כשכל הספקים אישרו - או שאין הזמנות",
  packing: "אחרי ייצוא ראשון של רשימת הציוד",
  map: "אחרי הדפסה ראשונה של מפות ההצבה",
};

/** The two plans, each in its own column — selling first, then producing. Which plan an event is
 *  measured against is its confirmation (checkpointSetFor in runway.ts); the drawing is on both and
 *  is listed once, under the first. */
const SALES = SALES_CHECKPOINTS;
const PRODUCTION = PRODUCTION_CHECKPOINTS.filter((id) => id !== "design");

export function CheckpointsSection({
  initialOffsets,
  onOffsets,
  onSetup,
  editable,
}: {
  /** The person's role changes the studio-wide settings (owners and designers; EVE-172). Crew sees the
   *  schedule inert, and nothing here writes for them (saveCheckpointOffsets refuses crew). */
  editable: boolean;
  initialOffsets: CheckpointOffsets;
  /** Hands the saved schedule back to the screen, so coming back to this section shows it. */
  onOffsets: (next: CheckpointOffsets) => void;
  /** Opens יום ההקמה — absent where the business has none. */
  onSetup?: () => void;
}) {
  const [offsets, setOffsets] = useState<CheckpointOffsets>(initialOffsets);
  const [saved, setSaved] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const viewOnly = useViewOnly(); // an operator's read-only view (EVE-41): not sent, no "נשמר" flash

  // Typing stays instant and the write follows 600ms later — NumberField reports every valid
  // keystroke, so "45" is two calls; against Postgres that is a request per digit.
  // The save still waiting out its 600ms is SENT when the section closes, never dropped (the quote
  // panel's rule, PR #128 review): leaving a moment after a change showed it saved and lost it. Under
  // a view nothing is ever pending (`set` stops first), so closing sends nothing.
  const pending = useRef<CheckpointOffsets | null>(null);
  useEffect(
    () => () => {
      clearTimeout(saveTimer.current);
      // Caught and let go: nobody is left to tell, the screen is gone. A refusal here (signed out,
      // the session over) leaves the row as stored, and the next visit reads it as stored.
      if (pending.current) saveCheckpointOffsets(pending.current).catch(() => {});
    },
    [],
  );

  const flash = () => {
    setSaved(true);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setSaved(false), 1600);
  };

  const set = (id: CheckpointId, days: number) => {
    if (!editable) return;
    const next = { ...offsets, [id]: days };
    setOffsets(next);
    if (viewOnly.active) return viewOnly.refused();
    onOffsets(next);
    clearTimeout(saveTimer.current);
    pending.current = next;
    saveTimer.current = setTimeout(() => {
      pending.current = null;
      void saveCheckpointOffsets(next);
    }, 600);
    flash();
  };

  // ⚠ CANCEL THE PENDING WRITE FIRST. Reset stores NULL, and a debounced save still in the air would
  // land after it and write the old schedule straight back.
  const reset = () => {
    if (!editable) return;
    if (viewOnly.active) return viewOnly.refused();
    clearTimeout(saveTimer.current);
    pending.current = null;
    flash();
    void resetCheckpointOffsets().then((next) => {
      setOffsets(next);
      onOffsets(next);
    });
  };

  const isDefault = CHECKPOINTS.every(({ id }) => offsets[id] === DEFAULT_OFFSETS[id]);

  return (
    <Panel
      className="min-w-0 flex-1"
      title="לוח זמנים להפקה"
      hint="כל נקודת בקרה נמדדת אחורה מתאריך האירוע. נקודה שעבר זמנה ולא סומנה נדלקת כהתראה במסך ההפקה."
      action={
        editable ? (
          <div className="flex items-center gap-3.5">
            <SavedFlag shown={saved} />
            <Button variant="ghost" size="sm" onClick={reset} disabled={isDefault}>
              <RotateCcw className="h-[15px] w-[15px]" strokeWidth={2} />
              ברירת מחדל
            </Button>
          </div>
        ) : (
          <ViewOnlyFlag />
        )
      }
    >
      <StudioFields editable={editable}>
        <Timeline offsets={offsets} />

        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Plan title="עד שהלקוח מאשר" hint="בעיצוב ובהצעה" ids={SALES} first={1} offsets={offsets} onSet={set} />
          <div>
            <Plan title="אחרי האישור" hint="בהפקה" ids={PRODUCTION} first={SALES.length + 1} offsets={offsets} onSet={set} />
            {onSetup && editable && (
              <div className="mt-3 flex gap-2.5 rounded-md border border-inset-border bg-inset px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-soft">
                <Truck className="mt-[3px] h-4 w-4 shrink-0 text-faint" strokeWidth={2} />
                <p>
                  שעות ההעמסה, ההגעה והפירוק, ומתי לסמן ספק או לקוח ב״למי לחזור״, נמצאים ב
                  <button type="button" onClick={onSetup} className="font-semibold text-accent hover:text-accent-hover">
                    יום ההקמה
                  </button>
                  .
                </p>
              </div>
            )}
          </div>
        </div>

        <p className="mt-5 max-w-2xl text-xs leading-relaxed text-muted">
          אף אחת מהנקודות אינה סטטוס שמסמנים ביד - כולן נגזרות ממה שכבר קיים באירוע. 0 פירושו ״ביום האירוע עצמו״. אירוע שכבר עבר לא נדלק בהתראות,
          ואירוע בלי תאריך אינו נמדד: אין ממה לספור אחורה.
        </p>
      </StudioFields>
    </Panel>
  );
}

function Plan({
  title,
  hint,
  ids,
  first,
  offsets,
  onSet,
}: {
  title: string;
  hint: string;
  ids: readonly CheckpointId[];
  first: number;
  offsets: CheckpointOffsets;
  onSet: (id: CheckpointId, days: number) => void;
}) {
  return (
    <section>
      <h3 className="flex items-baseline gap-2 py-1.5 text-sm font-bold text-ink">
        {title}
        <span className="text-xs font-normal text-muted">{hint}</span>
      </h3>
      {/* In runway order: each list is a plan, and reading it top to bottom reads as the work. */}
      <ol>
        {ids.map((id, i) => {
          const { label } = CHECKPOINT_BY_ID[id];
          const confirm = id === "confirm";
          return (
            <li key={id} className="flex items-center gap-2.5 border-b border-border-soft py-[9px] last:border-0">
              <span
                aria-hidden
                className={
                  "nums flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-sm text-[13px] font-bold " +
                  (confirm ? "bg-accent-deep text-canvas" : "bg-accent-tint text-accent")
                }
              >
                {first + i}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-ink">{label}</div>
                <div className="text-xs leading-snug text-muted">{DONE_WHEN[id]}</div>
              </div>
              <NumberField
                value={offsets[id]}
                onChange={(days) => onSet(id, days)}
                min={0}
                max={365}
                decimals={0}
                aria-label={`${label} - ימים לפני האירוע`}
                wrapperClassName="w-[60px] shrink-0"
                className="text-center"
              />
              <span className="w-7 shrink-0 text-xs text-muted">ימים</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ── The timeline ────────────────────────────────────────────────────────────────────────────────
//
// Days before the event on a SQUARE-ROOT axis: the last week is where most checkpoints crowd, and a
// linear axis from 60 days would squeeze six of them into its last tenth. The event sits at the
// line's end (the left, in Hebrew — later is further along the reading direction), the furthest
// checkpoint at its start; the stretch before the client's yes is tinted. A chart axis, so its
// positions are `left` percentages, not flow-relative spacing.

const PAD = 4; // % kept clear at each end of the line
const LABEL_GAP = 6.5; // % two labels on one side of the line need between them

/** Furthest first; a label goes above the line unless the last one above is too close, then below. */
function sides<T extends { at: number }>(points: T[]): (T & { up: boolean })[] {
  const out: (T & { up: boolean })[] = [];
  let lastUp = Infinity;
  let lastDown = Infinity;
  for (const p of [...points].sort((a, b) => b.at - a.at)) {
    const up = lastUp - p.at >= LABEL_GAP || lastDown - p.at < LABEL_GAP;
    if (up) lastUp = p.at;
    else lastDown = p.at;
    out.push({ ...p, up });
  }
  return out;
}

function Timeline({ offsets }: { offsets: CheckpointOffsets }) {
  const ids = [...SALES, ...PRODUCTION];
  const most = Math.max(1, ...ids.map((id) => offsets[id]));
  const x = (days: number) => PAD + (100 - 2 * PAD) * Math.sqrt(Math.max(0, days) / most);
  const confirmX = x(offsets.confirm);

  const placed = sides(ids.map((id) => ({ id, days: offsets[id], at: x(offsets[id]) })));

  return (
    <div className="relative h-[136px] overflow-hidden rounded-md border border-inset-border bg-inset" role="img" aria-label="ציר נקודות הבקרה לפני האירוע">
      <div className="absolute inset-y-0 bg-accent-tint" style={{ left: `${confirmX}%`, right: `${PAD}%` }} />
      <span className="absolute top-2 whitespace-nowrap text-[11px] font-bold text-accent-deep" style={{ right: `calc(${PAD}% + 4px)` }}>
        עד שהלקוח מאשר
      </span>
      <span className="absolute top-2 whitespace-nowrap text-[11px] font-bold text-accent-deep" style={{ left: `calc(${PAD}% + 20px)` }}>
        אחרי האישור
      </span>
      <div className="absolute top-[69px] h-0.5 bg-accent-line" style={{ left: `${PAD}%`, right: `${PAD}%` }} />

      {placed.map((p) => {
        const sales = (SALES as readonly CheckpointId[]).includes(p.id);
        const confirm = p.id === "confirm";
        const dot = confirm ? (
          <span className="h-3.5 w-3.5 rounded-full border-2 border-surface bg-accent-deep shadow-[0_0_0_1.5px_var(--color-accent-deep)]" />
        ) : sales ? (
          <span className="h-3 w-3 rounded-full border-2 border-accent bg-surface" />
        ) : (
          <span className="h-3 w-3 rounded-full bg-accent" />
        );
        const text = (
          <>
            <span className="whitespace-nowrap text-xs font-bold leading-4 text-ink">{CHECKPOINT_BY_ID[p.id].label}</span>
            <span className="nums text-[11px] leading-[14px] text-muted">{p.days}</span>
          </>
        );
        return (
          <div
            key={p.id}
            className="absolute flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${p.at}%`, top: p.up ? 32 : confirm ? 63 : 64 }}
          >
            {p.up ? (
              <>
                {text}
                <span className="mt-0.5 flex">{dot}</span>
              </>
            ) : (
              <>
                <span className="flex">{dot}</span>
                <span className="mt-0.5 flex flex-col items-center">{text}</span>
              </>
            )}
          </div>
        );
      })}

      <div className="absolute top-[61px] flex -translate-x-1/2 flex-col items-center" style={{ left: `${PAD}%` }}>
        <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-ink text-canvas">
          <Flag className="h-2.5 w-2.5" strokeWidth={2.25} />
        </span>
        <span className="mt-0.5 whitespace-nowrap text-xs font-bold text-ink">האירוע</span>
      </div>
      <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] text-muted">ימים לפני האירוע ←</span>
    </div>
  );
}
