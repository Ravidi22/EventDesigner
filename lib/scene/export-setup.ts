// The 3D export's setup: what the dialog asks and what is saved with the scene. Pure — the sizes, the
// weight of a video, the watermark's place and the file names are arithmetic, held by
// `npm run check:export-setup`; `cleanExportSetup` is what `cleanSceneSettings` runs a stored or sent
// setup through, so a field not read here never reaches the database.
import { clampOffsets, NO_OFFSETS, type MoveOffsets, type Shot, type ShotStart } from "./shots";
import type { Vec3 } from "./types";

export type ExportPreset = "story" | "square" | "tall" | "wide" | "custom";

export const PRESETS: Record<Exclude<ExportPreset, "custom">, { label: string; w: number; h: number }> = {
  story: { label: "סטורי", w: 1080, h: 1920 },
  square: { label: "פוסט 1:1", w: 1080, h: 1080 },
  tall: { label: "פוסט 4:5", w: 1080, h: 1350 },
  wide: { label: "וואטסאפ", w: 1920, h: 1080 },
};

export interface ExportSetup {
  tab: "picture" | "video";
  preset: ExportPreset;
  custom: { w: number; h: number };
  format: "png" | "jpg";
  what: "current" | "all" | "one";
  viewpointId?: string;
  fps: 24 | 30;
  watermark: boolean;
  /** A video's quality (round 3 of the 3D realism plan, EVE-112): "standard" draws each frame once, as
   *  fast as the machine goes; "final" draws it MOTION_SAMPLES times across its open shutter (smooth
   *  edges, motion blur on a moving camera) and takes about that many times as long. A picture is
   *  always drawn at photo quality. A setup saved before this field is "standard". */
  quality: "standard" | "final";
  shot: Shot;
}

export const DEFAULT_EXPORT: ExportSetup = {
  tab: "video",
  preset: "story",
  custom: { w: 1600, h: 1200 },
  format: "png",
  what: "current",
  fps: 30,
  watermark: false,
  quality: "standard",
  shot: { kind: "move", from: { id: "" }, offsets: NO_OFFSETS, durationMs: 8000, ease: "soft" },
};

export const MAX_STILL_PX = 4096;
export const MAX_VIDEO_LONG_PX = 1920;
export const MIN_SIDE_PX = 320;
export const MAX_VIDEO_MS = 30_000;
export const MIN_VIDEO_MS = 1000;
export const VIDEO_BPS = 4_000_000;
export const WHATSAPP_MAX_BYTES = 16_000_000;
export const VIDEO_DURATIONS = [5000, 8000, 15000, 30000] as const;

const MAX_ID = 64;
/** A stored start pose's field of view is kept strictly between these (degrees). */
const MIN_FOV_DEG = 1;
const MAX_FOV_DEG = 179;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The pixels asked for: the preset's, or the typed size; held to 4096 (a picture) or 1920 (a video)
 *  on its long side with its aspect, never under 320 a side, and even for a video (H.264). */
export function exportSize(setup: ExportSetup): { w: number; h: number } {
  const video = setup.tab === "video";
  const want = setup.preset === "custom" ? setup.custom : PRESETS[setup.preset];
  const cap = video ? MAX_VIDEO_LONG_PX : MAX_STILL_PX;
  const long = Math.max(want.w, want.h);
  const k = long > cap ? cap / long : 1;
  let w = clamp(Math.round(want.w * k), MIN_SIDE_PX, cap);
  let h = clamp(Math.round(want.h * k), MIN_SIDE_PX, cap);
  if (video) {
    w -= w % 2;
    h -= h % 2;
  }
  return { w, h };
}

/** What a video of this length weighs at the export's bitrate. */
export function estimateVideoBytes(durationMs: number): number {
  return Math.round((VIDEO_BPS / 8) * (durationMs / 1000));
}

const MARK_SHARE = 0.12;
const MARK_INSET = 0.03;

/** The logo's box on a w×h frame: at most 12% of the short side wide, its aspect kept, the bottom-start
 *  corner inset 3% of the short side. Canvas coordinates (y down). */
export function watermarkRect(w: number, h: number, logoW: number, logoH: number): { x: number; y: number; w: number; h: number } {
  const short = Math.min(w, h);
  const mw = MARK_SHARE * short;
  const mh = logoW > 0 ? (mw * logoH) / logoW : mw;
  const inset = MARK_INSET * short;
  return { x: inset, y: h - inset - mh, w: mw, h: mh };
}

/** An ASCII name — WhatsApp on Windows reads a Hebrew one as Latin-1. `index` numbers a picture in a set.
 *  The day is the designer's own (local), never UTC's — at 01:00 in Israel UTC is still yesterday. */
export function exportFileName(kind: "video" | "picture" | "pictures", date: Date, ext: "mp4" | "png" | "jpg" | "zip", index?: number): string {
  void kind;
  const two = (n: number) => String(n).padStart(2, "0");
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `eve-3d-${day}${index ? `-${index}` : ""}.${ext}`;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** The largest coordinate a stored pose may carry (mm) — a kilometre past any hall. */
const MAX_POSE_MM = 1_000_000;

function cleanPoint(v: unknown): Vec3 | null {
  if (!isObj(v)) return null;
  const { x, y, z } = v;
  if (!finite(x) || !finite(y) || !finite(z)) return null;
  if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > MAX_POSE_MM) return null;
  return { x, y, z };
}

/** A start: a viewpoint id, or a pose of finite numbers (a field of view a camera can have). Anything
 *  else starts from the overview (id ""). */
function cleanFrom(v: unknown): ShotStart {
  const overview = { id: "" };
  if (!isObj(v)) return overview;
  if ("pose" in v) {
    const p = v.pose;
    if (!isObj(p)) return overview;
    const eye = cleanPoint(p.eye);
    const look = cleanPoint(p.look);
    const fovDeg = p.fovDeg;
    if (!eye || !look || !finite(fovDeg) || fovDeg <= MIN_FOV_DEG || fovDeg >= MAX_FOV_DEG) return overview;
    return { pose: { eye, look, fovDeg } };
  }
  return { id: typeof v.id === "string" && v.id.length <= MAX_ID ? v.id : "" };
}

function cleanDuration(v: unknown, fallback: number): number {
  return finite(v) ? Math.round(clamp(v, MIN_VIDEO_MS, MAX_VIDEO_MS)) : fallback;
}

function cleanShot(v: unknown): Shot {
  const fallback = DEFAULT_EXPORT.shot;
  if (!isObj(v)) return fallback;
  if (v.kind === "tour") return { kind: "tour" };
  if (v.kind === "move") {
    const raw = isObj(v.offsets) ? v.offsets : {};
    const offsets = { ...NO_OFFSETS } as MoveOffsets;
    for (const k of Object.keys(NO_OFFSETS) as (keyof MoveOffsets)[]) if (finite(raw[k])) offsets[k] = raw[k] as number;
    return { kind: "move", from: cleanFrom(v.from), offsets: clampOffsets(offsets), durationMs: cleanDuration(v.durationMs, 8000), ease: v.ease === "linear" ? "linear" : "soft" };
  }
  if (v.kind === "orbit") {
    return {
      kind: "orbit",
      from: cleanFrom(v.from),
      around: v.around === "look" ? "look" : "room",
      arcDeg: v.arcDeg === 90 || v.arcDeg === 180 || v.arcDeg === 360 ? v.arcDeg : 360,
      dir: v.dir === -1 ? -1 : 1,
      durationMs: cleanDuration(v.durationMs, 8000),
    };
  }
  return fallback;
}

function cleanCustom(v: unknown): { w: number; h: number } {
  const side = (n: unknown, d: number) => (finite(n) ? Math.round(clamp(n, MIN_SIDE_PX, MAX_STILL_PX)) : d);
  const o = isObj(v) ? v : {};
  return { w: side(o.w, DEFAULT_EXPORT.custom.w), h: side(o.h, DEFAULT_EXPORT.custom.h) };
}

const PRESET_IDS: readonly ExportPreset[] = ["story", "square", "tall", "wide", "custom"];

/** A stored or sent setup as an ExportSetup, or null when a choice is none of the dialog's (a tab,
 *  preset, format, fps or "what" it does not offer). A shot of an unknown kind becomes the default
 *  shot; its numbers are clamped. */
export function cleanExportSetup(input: unknown): ExportSetup | null {
  if (!isObj(input)) return null;
  if (input.tab !== "picture" && input.tab !== "video") return null;
  if (!PRESET_IDS.includes(input.preset as ExportPreset)) return null;
  if (input.format !== "png" && input.format !== "jpg") return null;
  if (input.what !== "current" && input.what !== "all" && input.what !== "one") return null;
  if (input.fps !== 24 && input.fps !== 30) return null;
  const out: ExportSetup = {
    tab: input.tab,
    preset: input.preset as ExportPreset,
    custom: cleanCustom(input.custom),
    format: input.format,
    what: input.what,
    fps: input.fps,
    watermark: input.watermark === true,
    quality: input.quality === "final" ? "final" : "standard",
    shot: cleanShot(input.shot),
  };
  if (typeof input.viewpointId === "string" && input.viewpointId && input.viewpointId.length <= MAX_ID) out.viewpointId = input.viewpointId;
  return out;
}
