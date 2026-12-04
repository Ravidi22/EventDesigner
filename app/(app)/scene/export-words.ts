// The export's words, shared by the end panel's "ייצוא" group (scene-screen.tsx, in the page's first
// load) and the dialog (export-dialog.tsx, its own lazy chunk). Plain — no React, no three — so the
// group can read the setup back without pulling the dialog in.
import { PRESETS, type ExportPreset, type ExportSetup } from "@/lib/scene/export-setup";
import type { Shot } from "@/lib/scene/shots";

export const PRESET_LABEL: Record<ExportPreset, string> = {
  story: PRESETS.story.label,
  square: PRESETS.square.label,
  tall: PRESETS.tall.label,
  wide: PRESETS.wide.label,
  custom: "מותאם",
};

export const SHOT_LABEL: Record<Shot["kind"], string> = { tour: "הסיור השמור", move: "תנועה", orbit: "סיבוב" };

export const TAB_LABEL: Record<ExportSetup["tab"], string> = { picture: "תמונה", video: "וידאו" };

/** "8 שנ׳" — a whole number of seconds (the dialog's durations are 5 · 8 · 15 · 30). */
export const seconds = (ms: number) => `${Math.round(ms / 1000)} שנ׳`;

/** A run of digits that must read left to right inside a Hebrew line — "1080×1920" would otherwise
 *  be laid out by the bidi algorithm as "1920×1080". LRI … PDI, the way `formatTables` isolates. */
export const ltr = (s: string) => `⁦${s}⁩`;

/** `seconds` for a line of mixed facts ("2.4 MB · 5 שנ׳"): the number its own isolate, the Hebrew
 *  unit outside it. */
export const secondsFact = (ms: number) => `${ltr(String(Math.round(ms / 1000)))} שנ׳`;

/** The end panel group's summary: "סטורי · תנועה · 8 שנ׳", "פוסט 1:1 · תמונה · PNG". */
export function exportSummary(setup: ExportSetup): string {
  const preset = PRESET_LABEL[setup.preset];
  if (setup.tab === "picture") return `${preset} · ${TAB_LABEL.picture} · ${setup.format.toUpperCase()}`;
  const shot = setup.shot;
  return shot.kind === "tour" ? `${preset} · ${SHOT_LABEL.tour}` : `${preset} · ${SHOT_LABEL[shot.kind]} · ${seconds(shot.durationMs)}`;
}
