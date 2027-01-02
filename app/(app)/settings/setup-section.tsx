"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { saveSetupRules } from "@/lib/settings/actions";
import { DEFAULT_SETUP_RULES, SETUP_WAITS, isDefaultSetupRules, type SetupDefaults, type SetupRules, type SetupWaitId } from "@/lib/production/setup-rules";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { TextField } from "@/components/text-field";
import { TimeField } from "@/components/time-field";
import { FieldGroup, Panel, SavedFlag, StudioFields, ViewOnlyFlag } from "./ui";
import { useViewOnly } from "@/components/view-only";

// יום ההקמה — the studio's setup-day habits (2026-12-03, the user's "Settings" board: "שעות ההעמסה,
// ההגעה והפירוק, ומתי לסמן ספק או לקוח ב״למי לחזור״"; lib/production/setup-rules.ts).
//
//   השעות הרגילות  what a new event's setup day starts from in /production's panel — each event still
//                  types its own, and changing these never rewrites one already typed.
//   בוקר וערב      where the calendar's evening starts (lib/events/day-part.ts): two events in one zone, or
//                  one item in two events, meet only inside the same part of a day.
//   למי לחזור      when "למי לחזור היום" on /production names a client, a supplier or an event, and
//                  when /suppliers calls an unsent order late.
//
// `editable`: the person's role changes the studio-wide settings (owners and designers; EVE-172). Crew
// sees the day inert, and nothing here writes for them (saveSetupRules refuses crew).
export function SetupSection({ initialRules, onRules, editable }: { initialRules: SetupRules; onRules: (next: SetupRules) => void; editable: boolean }) {
  const [rules, setRules] = useState<SetupRules>(initialRules);
  const [saved, setSaved] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const viewOnly = useViewOnly(); // an operator's read-only view (EVE-41): not sent, no "נשמר" flash
  // The save still waiting out its 600ms is SENT when the section closes, never dropped (the quote
  // panel's rule, PR #128 review): leaving a moment after a change showed it saved and lost it. Under
  // a view nothing is ever pending (`write` stops first), so closing sends nothing.
  const pending = useRef<SetupRules | null>(null);
  useEffect(
    () => () => {
      clearTimeout(saveTimer.current);
      // Caught and let go: nobody is left to tell, the screen is gone. A refusal here (signed out,
      // the session over) leaves the row as stored, and the next visit reads it as stored.
      if (pending.current) saveSetupRules(pending.current).catch(() => {});
    },
    [],
  );

  const write = (next: SetupRules, at = 600) => {
    if (!editable) return;
    setRules(next);
    if (viewOnly.active) return viewOnly.refused();
    onRules(next);
    clearTimeout(saveTimer.current);
    pending.current = next;
    saveTimer.current = setTimeout(() => {
      pending.current = null;
      void saveSetupRules(next);
    }, at);
    setSaved(true);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setSaved(false), 1600);
  };
  const day = (p: Partial<SetupDefaults>) => {
    const defaults = { ...rules.defaults, ...p };
    for (const k of Object.keys(defaults) as (keyof SetupDefaults)[]) if (!defaults[k]) delete defaults[k];
    write({ ...rules, defaults });
  };
  const wait = (id: SetupWaitId, days: number) => write({ ...rules, [id]: days });
  const d = rules.defaults;

  return (
    <Panel
      className="min-w-0 flex-1"
      title="יום ההקמה"
      hint="השעות שבהן אירוע חדש מתחיל, ומתי מסך ההפקה מציע לחזור ללקוח, לספק או לצוות."
      action={
        editable ? (
          <div className="flex items-center gap-3.5">
            <SavedFlag shown={saved} />
            <Button variant="ghost" size="sm" onClick={() => write({ ...DEFAULT_SETUP_RULES }, 0)} disabled={isDefaultSetupRules(rules)}>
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
        <div className="flex max-w-3xl flex-col gap-[18px]">
          <FieldGroup title="השעות הרגילות">
            <p className="-mt-1 mb-3 text-[13px] leading-relaxed text-ink-soft">
              יום הקמה שעוד לא הוקלד לאירוע נפתח מהן בפאנל של מסך ההפקה. כל אירוע שומר את שלו - שינוי כאן לא משנה אירוע שכבר מולא.
            </p>
            <div className="grid grid-cols-3 gap-x-4 gap-y-3.5">
              <TimeField label="העמסה" value={d.loadTime ?? ""} onChange={(t) => day({ loadTime: t })} placeholder="—" />
              <TimeField label="הגעה למתחם" value={d.arrivalTime ?? ""} onChange={(t) => day({ arrivalTime: t })} placeholder="—" />
              <TimeField label="פירוק" value={d.teardownTime ?? ""} onChange={(t) => day({ teardownTime: t })} placeholder="—" />
              <TextField label="מאיפה מעמיסים" value={d.loadFrom ?? ""} onChange={(t) => day({ loadFrom: t })} placeholder="מחסן" />
              <TextField label="הובלה" value={d.transport ?? ""} onChange={(t) => day({ transport: t })} placeholder="משאית 12 טון, דני הובלות" wrapperClassName="col-span-2" />
            </div>
          </FieldGroup>

          <FieldGroup title="בוקר וערב">
            <p className="-mt-1 mb-3 text-[13px] leading-relaxed text-ink-soft">
              אירוע שמתחיל לפני השעה הזו נחשב לאירוע בוקר. אותו אזור במתחם יכול לקבל אירוע בבוקר ואירוע בערב, ופריט שיצא בבוקר פנוי שוב לערב.
            </p>
            <div className="grid grid-cols-3 gap-x-4">
              <TimeField label="הערב מתחיל ב־" value={rules.eveningFrom} onChange={(t) => write({ ...rules, eveningFrom: t || DEFAULT_SETUP_RULES.eveningFrom })} />
            </div>
          </FieldGroup>

          <FieldGroup title="למי לחזור">
            <p className="-mt-1 mb-1 text-[13px] leading-relaxed text-ink-soft">אחרי כמה ימים של שקט מישהו עולה ב״למי לחזור היום״ במסך ההפקה.</p>
            <ul>
              {SETUP_WAITS.map((w) => (
                <li key={w.id} className="flex items-center gap-2.5 border-b border-border-soft py-[9px] last:border-0">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-ink">{w.label}</div>
                    <div className="text-xs leading-snug text-muted">{w.hint}</div>
                  </div>
                  <NumberField
                    value={rules[w.id]}
                    onChange={(n) => wait(w.id, n)}
                    min={w.min}
                    max={w.max}
                    decimals={0}
                    aria-label={`${w.label} - ${w.hint}`}
                    wrapperClassName="w-[60px] shrink-0"
                    className="text-center"
                  />
                  <span className="w-7 shrink-0 text-xs text-muted">ימים</span>
                </li>
              ))}
            </ul>
          </FieldGroup>
        </div>
      </StudioFields>
    </Panel>
  );
}
