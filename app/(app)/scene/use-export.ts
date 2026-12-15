"use client";
// The export dialog's two lifecycles, kept out of its markup:
//
// THE RENDERER (`useExportRenderer`) — ONE ExportRenderer for the preview and the export (spec call
// 13): made when the dialog has the viewer's handle, at the preview's size, and disposed when the
// dialog goes (or the handle changes). Disposing it is what puts the live view's environment, level
// of detail and lights back (components/scene/export/renderer.ts) — Review Focus 1.
//
// THE RUN (`useExportRun`) — idle · running · done · refused · failed. A run OWNS the renderer while
// it lasts: `busy` is up from the press, so the preview neither plays nor redraws, and every render
// of the run puts the export size back first if anything resized it. An AbortController ends it:
// "ביטול הייצוא", closing the dialog, a new renderer, or unmounting. Every await is followed by a
// look at the signal, so a cancelled run never writes state or touches a renderer that was disposed
// under it.
//
// The renderer keeps no drawing buffer: every read of its canvas (the VideoFrame, the still's 2D
// copy, the thumbnail) is made in the task that rendered it. The renderer's own 1080×1920 canvas is
// never in the page during a run — the running and done views show a small 2D thumbnail, copied on
// the first frame and every THUMB_EVERY after. Progress reaches React about eight times a second.
//
// The arithmetic (frames, poses, the cap, the live pose) is lib/scene/export-run.ts.
//
// components/scene/export is loaded ONLY through `import()` — three.js' second renderer, fflate and
// mp4-muxer are never in /scene's first load (`npm run bundle:report`).
import { useCallback, useEffect, useRef, useState } from "react";
import type { ExportRenderer } from "@/components/scene/export";
import type { ViewerHandle } from "@/components/scene/viewer-handle";
import { exportFileName, exportSize, type ExportSetup } from "@/lib/scene/export-setup";
import { PROGRESS_EVERY_MS, THUMB_EVERY, frameCount, maxFrames, picturePoses, progressDue, thumbSize } from "@/lib/scene/export-run";
import { shotDurationMs, shotPoseAt, type ShotContext, type ShotPose } from "@/lib/scene/shots";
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
  | {
      kind: "running";
      done: number;
      total: number;
      /** How far into the picture being drawn now (0–1): a photo-quality still is many draws. */
      part?: number;
      /** The run's small 2D picture — never the renderer's own canvas. */
      thumb: HTMLCanvasElement;
    }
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
      thumb: HTMLCanvasElement;
    }
  | { kind: "refused" }
  | { kind: "failed"; message: string };

const IDLE: ExportRun = { kind: "idle" };
/** A still's draws between two breaths: about 50 ms of drawing on the RTX 3060 at 1080×1920. */
const STILL_DRAWS_PER_TASK = 8;
const FAILED = "הייצוא נכשל. אפשר לנסות שוב.";

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/** The next task, without a timer: Chrome holds a background tab's setTimeout to once a second (and
 *  to once a minute after five minutes hidden), which turned a still's 8-draw breaths into a crawl
 *  once the designer switched tabs. A message is not throttled. */
function nextTask(): Promise<void> {
  return new Promise((res) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      res();
    };
    ch.port2.postMessage(null);
  });
}

/** The live camera's aspect, read off the handle (a PerspectiveCamera has one; anything else none). */
export function liveAspectOf(handle: ViewerHandle | null): number | undefined {
  const aspect = handle ? (handle.camera as { aspect?: unknown }).aspect : undefined;
  return typeof aspect === "number" && aspect > 0 ? aspect : undefined;
}

export function useExportRun({
  renderer,
  ctx,
  currentPose,
  logoUrl,
  thumbBox,
}: {
  renderer: ExportRenderer | null;
  ctx: ShotContext;
  /** The live camera now — read when a picture of "the current view" is taken. */
  currentPose: () => ShotPose;
  /** The studio's logo, read when the watermark is on (null = none set). */
  logoUrl: () => Promise<string | null>;
  /** The running and done thumbnails' box (CSS px). */
  thumbBox: { w: number; h: number };
}) {
  const [run, setRun] = useState<ExportRun>(IDLE);
  const ctrl = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  /** Up from the press until the run ends: the preview leaves the renderer alone. */
  const busy = useRef(false);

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
      busy.current = true;
      const { signal } = ac;
      const size = exportSize(setup);
      const at = new Date();
      // The run's own 2D canvases: the thumbnail and (made on demand) the frame with the logo.
      const thumb = document.createElement("canvas");
      const ts = thumbSize(size, thumbBox, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
      thumb.width = ts.w;
      thumb.height = ts.h;
      // Whatever resized the renderer since (a preview frame that slipped in), the run's size first.
      const own = () => {
        if (r.width !== size.w || r.height !== size.h) r.resize(size.w, size.h);
      };
      try {
        const m = await loadExport();
        if (signal.aborted) return;
        const comp = m.createCompositor();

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
          setRun({ kind: "running", done: 0, total, thumb });
          const logo = setup.watermark ? await logoOf(m, logoUrl) : null;
          if (signal.aborted) return;
          const shot = setup.shot;
          let painted: number | null = null;
          const blob = await m.encodeVideo({
            width: size.w,
            height: size.h,
            fps,
            frameCount: total,
            draw: (i) => {
              own();
              // "final": the frame's draws spread across its open shutter (export/samples.ts). From the
              // second frame on, the light rig fades between frames (no cut at a doorway).
              const fade = i === 0 ? undefined : 1 / fps;
              if (setup.quality === "final") r.motion((share) => shotPoseAt(shot, ctx, ((i + share) * 1000) / fps), fade);
              else r.render(shotPoseAt(shot, ctx, (i * 1000) / fps), fade);
              // Read in this task: the renderer keeps no drawing buffer.
              if (i % THUMB_EVERY === 0) m.drawThumb(thumb, r.canvas);
              return comp.frame(r.canvas, logo);
            },
            // The encoder reports the last frame once more after a cancel has stopped its drain loop —
            // a cancelled run must not flip back to "running". About eight paints a second, the last always.
            onProgress: (done, t) => {
              if (signal.aborted) return;
              const now = performance.now();
              if (!progressDue(done, t, now, painted)) return;
              painted = now;
              setRun({ kind: "running", done, total: t, thumb });
            },
            signal,
          });
          if (signal.aborted) return;
          // The done thumbnail is the video's first frame.
          own();
          r.render(shotPoseAt(shot, ctx, 0));
          m.drawThumb(thumb, r.canvas);
          finish(blob, exportFileName("video", at, "mp4"), null, 1, shotDurationMs(shot, ctx));
          return;
        }

        const poses = picturePoses(setup, ctx, currentPose());
        const total = poses.length;
        setRun({ kind: "running", done: 0, total, thumb });
        const logo = setup.watermark ? await logoOf(m, logoUrl) : null;
        if (signal.aborted) return;
        const type = setup.format === "jpg" ? "image/jpeg" : "image/png";
        const ext = setup.format === "jpg" ? "jpg" : "png";
        const files: { name: string; blob: Blob }[] = [];
        for (let i = 0; i < total; i++) {
          own();
          // A photo-quality still: its draws a few at a time, a breath between, so the count is
          // painted and a cancel is heard (export/renderer.ts `still`). Nothing is read until finish().
          const still = r.still(poses[i]);
          let painted = performance.now();
          while (still.done < still.total) {
            own();
            still.step(STILL_DRAWS_PER_TASK);
            const now = performance.now();
            if (now - painted >= PROGRESS_EVERY_MS) {
              painted = now;
              setRun({ kind: "running", done: i, total, part: still.done / still.total, thumb });
            }
            await nextTask();
            if (signal.aborted) return;
          }
          own();
          still.finish();
          // Both copies in this task — the renderer's buffer is gone once it ends; toBlob reads the 2D copy.
          m.drawThumb(thumb, r.canvas);
          const picture = comp.frame(r.canvas, logo, { copy: true });
          const blob = await m.canvasBlob(picture, type);
          if (signal.aborted) return;
          files.push({ name: exportFileName("picture", at, ext, total > 1 ? i + 1 : undefined), blob });
          setRun({ kind: "running", done: i + 1, total, thumb });
          // A breath between pictures, so the thumbnail and the count are painted (a task, not an
          // animation frame — a tab put in the background must not stop the export).
          await nextTask();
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
        // A cancelled run's `busy` came down with the cancel; a newer run may own it since.
        if (!ctrl.current) busy.current = false;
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
        setRun({ kind: "done", blob, name, url: href, share, count, durationMs, thumb });
      }
    },
    [renderer, ctx, currentPose, logoUrl, thumbBox],
  );

  /** "ביטול הייצוא": the screen returns to the setup at once; the loop stops at its next frame. */
  const cancel = useCallback(() => {
    ctrl.current?.abort();
    ctrl.current = null;
    busy.current = false;
    setRun(IDLE);
  }, []);

  /** "ייצוא נוסף", "מעבר לתמונה", or dismissing a failure: back to the setup. */
  const reset = useCallback(() => {
    letGoOf(url);
    setRun(IDLE);
  }, []);

  return { run, start, cancel, reset, busy };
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
