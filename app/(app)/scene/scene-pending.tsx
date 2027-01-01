"use client";

import { GuideWait, GuideWaits } from "@/components/guide/guide-wait";
import { Moon, Rotate3d, SlidersHorizontal, Sun, Sunset } from "lucide-react";
import { MOODS, MOOD_LABEL, type Mood } from "@/lib/scene/types";
import { PendingSurface } from "@/components/event-surface";
import { CanvasPendingCard, PendingEndPanel } from "@/components/canvas-pending";
import type { SheetTab } from "@/components/panel-sheet";
import { ClientChip, FloatStrip, PanelFoot, StripDivider } from "@/components/doc-shell";

// /scene before its page has arrived (spec 2026-11-29 §6), and the parts the loaded screen shares
// with it: the viewer as one quiet inset plane, the strip over it real (the camera it opens in, the
// client view's chip), and the end panel with its heading over bars — put away, its column keeps the
// three moods, none pressed until the event's own is read.

export const MOOD_ICON = { day: Sun, evening: Sunset, night: Moon, studio: Moon } as const;

/** The room's one sheet on a phone. */
export const SCENE_SHEETS: SheetTab[] = [{ id: "panel", label: "הגדרות התצוגה", icon: SlidersHorizontal }];

/** The put-away end panel's three moods. `mood` absent: none pressed (the pending view). */
export function MoodColumn({ mood, onMood }: { mood?: Mood; onMood?: (m: Mood) => void }) {
  return (
    <div className="flex flex-col gap-[3px]" role="radiogroup" aria-label="תאורה">
      {MOODS.map((m) => {
        const Icon = MOOD_ICON[m];
        const active = m === mood;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={MOOD_LABEL[m]}
            title={MOOD_LABEL[m]}
            onClick={() => onMood?.(m)}
            className={"flex h-10 w-9 items-center justify-center rounded-md transition-colors " + (active ? "bg-accent-tint text-accent" : "text-muted hover:bg-accent-tint hover:text-accent-hover")}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.4} />
          </button>
        );
      })}
    </div>
  );
}

/** Which camera the viewer is in — the strip's first item; its title carries the controls. Both views
 *  have the free camera (2026-12-24, EVE-47): the client view's title says the client can reach every
 *  corner of the room, so the designer does not take a corner left undressed for out of sight. */
export function CameraLabel({ client }: { client: boolean }) {
  return (
    <span
      title={client ? "הלקוח מסתובב בחופשיות ויכול להגיע לכל פינה בחלל · נקודות המבט והסיור הם קיצורי דרך" : "גרירה: סיבוב · לחצן ימני: הזזה · גלגלת: זום לנקודה · לחיצה כפולה: מיקוד · W A S D: תנועה"}
      className="inline-flex cursor-help items-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] font-semibold text-muted"
    >
      <Rotate3d className="h-3.5 w-3.5" strokeWidth={1.75} />
      מצלמה חופשית
    </span>
  );
}

/** The viewer before the room is built: a quiet plane, no bars on it (spec §6, "Canvas screens"). */
export function ViewerPlane() {
  return (
    <div className="relative h-full w-full bg-inset">
      <GuideWait />
    </div>
  );
}

const noop = () => {};

export function ScenePending() {
  return (
    <PendingSurface active="scene">
      <CanvasPendingCard
        label="טוען את התלת־ממד…"
        sheets={SCENE_SHEETS}
        endPanel={<PendingEndPanel screen="scene" title="תצוגת תלת-ממד" sub="מה שהלקוח יראה" foot={<PanelFoot info="טוען…" />} collapsedTools={<MoodColumn />} />}
      >
        <GuideWaits>
          <ViewerPlane />
        </GuideWaits>
        <FloatStrip>
          <CameraLabel client={false} />
          <StripDivider />
          <ClientChip on={false} onChange={noop} />
        </FloatStrip>
      </CanvasPendingCard>
    </PendingSurface>
  );
}
