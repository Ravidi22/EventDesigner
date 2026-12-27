// The key contract every point-by-point drawing tool follows (spec 2026-11-20 §6, EVE-156): the
// /halls walls and trace, the shape editor's תוכנית and חזית (all through PlanCanvas), the studio's
// stage area tool, and the rod / LED / canopy / sail / swag pane. Each tool asks `drawKey` what a key
// means for it, so the table is decided in ONE place and checked (check:draw-keys).
//
//   Escape     the typed digits first, then the drawing in progress, then the tool
//   Backspace  the last point (while digits are typed, a character of them: the entry's)
//   Ctrl+Z     the last point while the drawing is open (by the physical key, lib/keyboard.ts);
//              with digits typed, the digits. Redo keys stay the host's.
//   digits     the length box; Tab moves between the length and the angle; Enter lays the point
//
// A click within CLOSE_PX of an area's first point closes it, in every tool.
import { isShortcut } from "@/lib/keyboard";

/** How close (screen px) a click must land on an area's first point to close it. */
export const CLOSE_PX = 16;

export type DrawKeyAction = "removeLast" | "dropDigits" | "dropDrawing" | "dropTool" | null;

export interface DrawKeyState {
  /** Digits are typed (a length or an angle). */
  typed: boolean;
  /** The points of the drawing in progress (a wall run counts its corners). */
  points: number;
  /** A tool is in hand that Escape would put down (default true). */
  armed?: boolean;
}

type KeyLike = { key: string; code?: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean };

/** What a key means to a drawing tool — null when it is not the contract's (the tool's own keys,
 *  the entry's characters, the page's). */
export function drawKey(e: KeyLike, s: DrawKeyState): DrawKeyAction {
  const mod = !!(e.ctrlKey || e.metaKey);
  if (e.key === "Escape") {
    if (s.typed) return "dropDigits";
    if (s.points > 0) return "dropDrawing";
    return s.armed === false ? null : "dropTool";
  }
  if (e.key === "Backspace") return !mod && !e.altKey && !s.typed && s.points > 0 ? "removeLast" : null;
  if (mod && !e.shiftKey && !e.altKey && isShortcut(e, "z")) {
    if (s.typed) return "dropDigits";
    return s.points > 0 ? "removeLast" : null;
  }
  return null;
}

/** What one click of a burst means to a point tool that finishes on a double-click (`detail` is the
 *  click's count in its burst, MouseEvent.detail): the second click finishes the drawing that is
 *  open, and every later click of the SAME burst (a triple-click's third) does nothing. That one
 *  found the drawing just finished and started a new one on the very spot (EVE-204). A click after a
 *  pause counts from 1 again and lays a point. */
export type DrawClick = "point" | "finish" | "none";
export function drawClick(detail: number, open: boolean): DrawClick {
  if (detail >= 2 && open) return "finish";
  return detail >= 3 ? "none" : "point";
}

/** A length and an angle being typed, and which of the two the digits go into. */
export interface TypedEntry {
  length: string;
  angle: string;
  field: "length" | "angle";
}
export const EMPTY_ENTRY: TypedEntry = { length: "", angle: "", field: "length" };

/** Something is typed, or the angle field is in hand. */
export const entryOpen = (t: TypedEntry): boolean => t.length !== "" || t.angle !== "" || t.field === "angle";

/** A key on the typed entry: the entry after it, or null when the key is not the entry's. Digits
 *  (six characters at most) go into the field in hand, a minus starts an angle, Tab moves between the
 *  two fields (only once something is typed: before that Tab is the tool's or the page's), and
 *  Backspace takes a character, handing an emptied field over to the other. */
export function entryKey(t: TypedEntry, key: string): TypedEntry | null {
  const cur = t[t.field];
  if (/^[0-9.]$/.test(key)) return cur.length < 6 ? { ...t, [t.field]: cur + key } : t;
  if (key === "-" && t.field === "angle" && t.angle === "") return { ...t, angle: "-" };
  if (!entryOpen(t)) return null;
  if (key === "Tab") return { ...t, field: t.field === "length" ? "angle" : "length" };
  if (key === "Backspace") {
    if (cur) return { ...t, [t.field]: cur.slice(0, -1) };
    return t.field === "angle" ? { ...t, field: "length" } : t.angle ? { ...t, field: "angle" } : EMPTY_ENTRY;
  }
  return null;
}

/** The typed angle in degrees (the canvas's convention, lib/studio/geometry.ts wallAngleDeg), or null. */
export function entryAngle(t: TypedEntry): number | null {
  if (!/\d/.test(t.angle)) return null;
  const v = Number(t.angle);
  return Number.isFinite(v) ? v : null;
}
