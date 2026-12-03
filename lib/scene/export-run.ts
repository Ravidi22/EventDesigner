// The 3D export's run, the arithmetic half: how many frames a video has, which poses a picture
// export takes, which viewpoint "נקודה אחת" means, whether a tour is past the cap, and the live
// camera as a shot pose. Plain — no React, no three — so `npm run check:export-run` holds it under
// Node; the dialog's hook (app/(app)/scene/use-export.ts) only calls it.
import { unfitFov } from "@/components/scene/camera-rules";
import { MAX_VIDEO_MS, type ExportSetup } from "./export-setup";
import { shotDurationMs, startPose, type ShotContext, type ShotPose, type StartAt } from "./shots";

/** The live camera as a shot pose (the live viewer has no roll). The viewer reports its camera's
 *  `fov`, which is already `fitFov`-widened for the live canvas (`liveAspect`); the export renderer
 *  fits for the export's own aspect, so the live widening is undone first — never widened twice.
 *  No live pose = the overview. */
export function livePose(pose: StartAt | null, ctx: ShotContext, liveAspect?: number): ShotPose {
  if (!pose) return startPose({ id: "" }, ctx);
  const fovDeg = liveAspect ? unfitFov(pose.fovDeg, liveAspect) : pose.fovDeg;
  return { eye: pose.eye, look: pose.look, fovDeg, rollDeg: 0 };
}

/** The most frames a video may have (spec DECIDE 8: 30 s). */
export const maxFrames = (fps: number) => Math.floor((MAX_VIDEO_MS * fps) / 1000);

/** Whether this setup's video is past the 30 s cap — only the saved tour can be (a move or orbit's
 *  duration is one of the dialog's, and clean.ts clamps a stored one). */
export const tooLong = (setup: ExportSetup, ctx: ShotContext) => setup.tab === "video" && shotDurationMs(setup.shot, ctx) > MAX_VIDEO_MS;

/** The viewpoint "נקודה אחת" photographs: the chosen one, else the first (a setup may carry no id). */
export function chosenViewpointId(setup: ExportSetup, ctx: ShotContext): string | null {
  const id = setup.viewpointId;
  if (id && ctx.viewpoints.some((v) => v.id === id)) return id;
  return ctx.viewpoints[0]?.id ?? null;
}

/** The poses a picture export renders, in order. */
export function picturePoses(setup: ExportSetup, ctx: ShotContext, current: ShotPose): ShotPose[] {
  if (setup.what === "all") return ctx.viewpoints.length ? ctx.viewpoints.map((v) => startPose({ id: v.id }, ctx)) : [current];
  if (setup.what === "one") {
    const id = chosenViewpointId(setup, ctx);
    return [id ? startPose({ id }, ctx) : current];
  }
  return [current];
}

/** A frame of the video's whole length, rounded: `round(duration · fps / 1000)`. */
export function frameCount(setup: ExportSetup, ctx: ShotContext): number {
  return Math.round((shotDurationMs(setup.shot, ctx) * setup.fps) / 1000);
}

/** A setup whose move or orbit starts from "המצלמה הנוכחית" starts from the camera as it stands NOW
 *  (`live`), not as it stood when the setup was saved; any other setup is returned as it is. */
export function withLiveStart(setup: ExportSetup, live: ShotPose): ExportSetup {
  const shot = setup.shot;
  if (shot.kind === "tour" || !("pose" in shot.from)) return setup;
  return { ...setup, shot: { ...shot, from: { pose: { eye: live.eye, look: live.look, fovDeg: live.fovDeg } } } };
}

/** How often a run's progress reaches the screen (ms): about eight times a second — the last frame
 *  always does. */
export const PROGRESS_EVERY_MS = 125;

/** Whether a progress report at `now` is painted: the first, the last, and one per PROGRESS_EVERY_MS. */
export function progressDue(done: number, total: number, now: number, last: number | null): boolean {
  return last === null || done >= total || now - last >= PROGRESS_EVERY_MS;
}

/** A video's thumbnail is copied from the renderer on the first frame and every this many after. */
export const THUMB_EVERY = 10;

/** The thumbnail's pixels: the export's aspect inside `box` (CSS px), times the device's pixels. */
export function thumbSize(exportSize: { w: number; h: number }, box: { w: number; h: number }, dpr: number): { w: number; h: number } {
  const aspect = exportSize.w / exportSize.h;
  const css = aspect >= box.w / box.h ? { w: box.w, h: box.w / aspect } : { w: box.h * aspect, h: box.h };
  const k = Math.min(2, Math.max(1, dpr));
  return { w: Math.max(1, Math.round(css.w * k)), h: Math.max(1, Math.round(css.h * k)) };
}
