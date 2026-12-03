"use client";
// The export dialog's two lifecycles, kept out of its markup:
//
// THE RENDERER (`useExportRenderer`) — ONE ExportRenderer for the preview and the export (spec call
// 13): made when the dialog has the viewer's handle, at the preview's size, and disposed when the
// dialog goes (or the handle changes). Disposing it is what puts the live view's environment, level
// of detail and lights back (components/scene/export/renderer.ts) — Review Focus 1.
//
// THE RUN (`useExportRun`) — idle · running · done · refused · failed. A run renders at the export
// size on the same renderer, then hands the renderer back at the preview's size. An AbortController
// ends it: "ביטול הייצוא", closing the dialog, a new renderer, or unmounting. Every await is
// followed by a look at the signal, so a cancelled run never writes state or touches a renderer
// that was disposed under it.
//
// components/scene/export is loaded ONLY through `import()` — three.js' second renderer, fflate and
// mp4-muxer are never in /scene's first load (`npm run bundle:report`).
import { useCallback, useEffect, useRef, useState } from "react";
import type { ExportRenderer } from "@/components/scene/export";
import type { ViewerHandle } from "@/components/scene/viewer-handle";
import { unfitFov } from "@/components/scene/camera-rules";
import { MAX_VIDEO_MS, exportFileName, exportSize, type ExportSetup } from "@/lib/scene/export-setup";
import { shotDurationMs, shotPoseAt, startPose, type ShotContext, type ShotPose } from "@/lib/scene/shots";
import { sameOriginUrl } from "@/lib/files/keys";

type ExportModule = typeof import("@/components/scene/export");
const loadExport = (): Promise<ExportModule> => import("@/components/scene/export");

/** The renderer for this handle, or null while it is being made (or could not be). */
export function useExportRenderer(handle: ViewerHandle | null, initial: { w: number; h: number }): { renderer: ExportRenderer | null; failed: boolean } {
  // Keyed by the handle it was made for, so a new handle shows "not ready" at once, with no reset
  // written from an effect.
  const [made, setMade] = useState<{ handle: ViewerHandle; renderer: ExportRenderer | null; failed: boolean } | null>(null);
  // The size it is made at is the preview's when the dialog opens; later sizes go through resize().
  const size = useRef(initial);
  useEffect(() => {
    size.current = initial;
  });

  useEffect(() => {
    if (!handle) return;
    let live = true;
    let renderer: ExportRenderer | null = null;
    const { w, h } = size.current;
    loadExport()
      .then((m) => m.createExportRenderer(handle, w, h))
      .then((r) => {
        if (!live) {
          r.dispose();
          return;
        }
        renderer = r;
        setMade({ handle, renderer: r, failed: false });
      })
      .catch((e) => {
        console.error("[export] the export renderer could not be made", e);
        if (live) setMade({ handle, renderer: null, failed: true });
      });
    return () => {
      live = false;
      renderer?.dispose();
    };
  }, [handle]);

  return made && made.handle === handle ? { renderer: made.renderer, failed: made.failed } : { renderer: null, failed: false };
}

export type ExportRun =
  | { kind: "idle" }
  | { kind: "running"; done: number; total: number }
  | {
      kind: "done";
      blob: Blob;
      name: string;
      /** An object URL for the <a download>; revoked when the run is left or the dialog goes. */
      url: string;
      /** The file `navigator.share` is handed — null when this browser cannot share files. */
      share: File | null;
      count: number;
      durationMs: number;
    }
  | { kind: "refused" }
  | { kind: "failed"; message: string };

const IDLE: ExportRun = { kind: "idle" };
const FAILED = "הייצוא נכשל. אפשר לנסות שוב.";

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/** The live camera as a shot pose (the live viewer has no roll). The viewer reports its camera's
 *  `fov`, which is already `fitFov`-widened for the live canvas (`liveAspect`); the export renderer
 *  fits for the export's own aspect, so the live widening is undone first — never widened twice. */
export function livePose(pose: { eye: ShotPose["eye"]; look: ShotPose["look"]; fovDeg: number } | null, ctx: ShotContext, liveAspect?: number): ShotPose {
  if (!pose) return startPose({ id: "" }, ctx);
  const fovDeg = liveAspect ? unfitFov(pose.fovDeg, liveAspect) : pose.fovDeg;
  return { eye: pose.eye, look: pose.look, fovDeg, rollDeg: 0 };
}

/** The live camera's aspect, read off the handle (a PerspectiveCamera has one; anything else none). */
export function liveAspectOf(handle: ViewerHandle | null): number | undefined {
  const aspect = handle ? (handle.camera as { aspect?: unknown }).aspect : undefined;
  return typeof aspect === "number" && aspect > 0 ? aspect : undefined;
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

export function useExportRun({
  renderer,
  ctx,
  currentPose,
  logoUrl,
}: {
  renderer: ExportRenderer | null;
  ctx: ShotContext;
  /** The live camera now — read when a picture of "the current view" is taken. */
  currentPose: () => ShotPose;
  /** The studio's logo, read when the watermark is on (null = none set). */
  logoUrl: () => Promise<string | null>;
}) {
  const [run, setRun] = useState<ExportRun>(IDLE);
  const ctrl = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);

  // A run belongs to the renderer it started on: a new renderer (or none) ends it. And the dialog
  // going ends it, and lets go of the file's URL.
  useEffect(() => () => ctrl.current?.abort(), [renderer]);
  useEffect(
    () => () => {
      ctrl.current?.abort();
      letGoOf(url);
    },
    [],
  );

  const start = useCallback(
    async (setup: ExportSetup) => {
      if (!renderer || ctrl.current) return;
      const r = renderer;
      const ac = new AbortController();
      ctrl.current = ac;
      const { signal } = ac;
      const size = exportSize(setup);
      const at = new Date();
      try {
        const m = await loadExport();
        if (signal.aborted) return;

        if (setup.tab === "video") {
          const fps = setup.fps;
          if (!(await m.canEncodeVideo(size.w, size.h, fps))) {
            if (!signal.aborted) setRun({ kind: "refused" });
            return;
          }
          const total = frameCount(setup, ctx);
          if (total < 1) throw new Error("the shot has no length");
          // The dialog refuses a tour past 30 s; this is the run's own guard against an encode past the cap.
          if (total > maxFrames(fps)) throw new Error("the shot is longer than the video cap");
          setRun({ kind: "running", done: 0, total });
          const logo = setup.watermark ? await logoOf(m, logoUrl) : null;
          if (signal.aborted) return;
          r.resize(size.w, size.h);
          const shot = setup.shot;
          const blob = await m.encodeVideo({
            width: size.w,
            height: size.h,
            fps,
            frameCount: total,
            draw: (i) => {
              r.render(shotPoseAt(shot, ctx, (i * 1000) / fps));
              return m.composite(r.canvas, logo);
            },
            // The encoder reports the last frame once more after a cancel has stopped its drain loop —
            // a cancelled run must not flip back to "running".
            onProgress: (done, t) => {
              if (!signal.aborted) setRun({ kind: "running", done, total: t });
            },
            signal,
          });
          if (signal.aborted) return;
          // The done thumbnail is the video's first frame (the renderer keeps what it drew last).
          r.render(shotPoseAt(shot, ctx, 0));
          finish(blob, exportFileName("video", at, "mp4"), null, 1, shotDurationMs(shot, ctx));
          return;
        }

        const poses = picturePoses(setup, ctx, currentPose());
        const total = poses.length;
        setRun({ kind: "running", done: 0, total });
        const logo = setup.watermark ? await logoOf(m, logoUrl) : null;
        if (signal.aborted) return;
        r.resize(size.w, size.h);
        const type = setup.format === "jpg" ? "image/jpeg" : "image/png";
        const ext = setup.format === "jpg" ? "jpg" : "png";
        const files: { name: string; blob: Blob }[] = [];
        for (let i = 0; i < total; i++) {
          r.render(poses[i]);
          const blob = await m.canvasBlob(m.composite(r.canvas, logo), type);
          if (signal.aborted) return;
          files.push({ name: exportFileName("picture", at, ext, total > 1 ? i + 1 : undefined), blob });
          setRun({ kind: "running", done: i + 1, total });
          // A breath between pictures, so the thumbnail and the count are painted (a task, not an
          // animation frame — a tab put in the background must not stop the export).
          await new Promise<void>((res) => setTimeout(res, 0));
          if (signal.aborted) return;
        }
        if (total === 1) {
          finish(files[0].blob, files[0].name, type, 1, 0);
          return;
        }
        const zip = await m.zipFiles(files);
        if (signal.aborted) return;
        finish(zip, exportFileName("pictures", at, "zip"), "application/zip", total, 0);
      } catch (e) {
        if (signal.aborted || isAbort(e)) return;
        console.error("[export] the export failed", e);
        setRun({ kind: "failed", message: FAILED });
      } finally {
        if (ctrl.current === ac) ctrl.current = null;
      }

      function finish(blob: Blob, name: string, type: string | null, count: number, durationMs: number) {
        letGoOf(url);
        const href = URL.createObjectURL(blob);
        url.current = href;
        const file = new File([blob], name, { type: type ?? blob.type });
        let share: File | null = null;
        try {
          share = typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }) ? file : null;
        } catch {
          share = null;
        }
        setRun({ kind: "done", blob, name, url: href, share, count, durationMs });
      }
    },
    [renderer, ctx, currentPose, logoUrl],
  );

  /** "ביטול הייצוא": the screen returns to the setup at once; the loop stops at its next frame. */
  const cancel = useCallback(() => {
    ctrl.current?.abort();
    ctrl.current = null;
    setRun(IDLE);
  }, []);

  /** "ייצוא נוסף", "מעבר לתמונה", or dismissing a failure: back to the setup. */
  const reset = useCallback(() => {
    letGoOf(url);
    setRun(IDLE);
  }, []);

  return { run, start, cancel, reset };
}

function letGoOf(url: { current: string | null }) {
  if (url.current) URL.revokeObjectURL(url.current);
  url.current = null;
}

async function logoOf(m: ExportModule, logoUrl: () => Promise<string | null>): Promise<HTMLImageElement | null> {
  try {
    const url = await logoUrl();
    // Through our own origin: the bucket's public domain sends no CORS header, and a cross-origin
    // image would taint the canvas the frames are read from (the quote's PDF learned this).
    return url ? await m.loadLogo(sameOriginUrl(url)) : null;
  } catch {
    return null;
  }
}
