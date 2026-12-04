// The export's MP4: frames from the export renderer through WebCodecs' H.264 encoder into mp4-muxer,
// all in the browser. Nothing here reaches a server, and nothing here is in a first-load chunk — the
// export dialog `import()`s components/scene/export, so mp4-muxer arrives with it.
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { VIDEO_BPS } from "@/lib/scene/export-setup";

/** H.264 High profile, level 4.0 — Chrome encodes this at 1080×1920 (the spike's answer). */
export const AVC_CODEC = "avc1.640028";

/** Encoded frames waiting in the encoder before the loop yields to let it drain. */
const MAX_QUEUE = 4;

/** A key frame every this many seconds, so a client can seek. */
const KEY_EVERY_S = 2;

function abortError(): DOMException {
  return new DOMException("The video export was cancelled", "AbortError");
}

export async function canEncodeVideo(w: number, h: number, fps: number): Promise<boolean> {
  if (typeof VideoEncoder === "undefined") return false;
  try {
    const { supported } = await VideoEncoder.isConfigSupported({
      codec: AVC_CODEC,
      width: w,
      height: h,
      bitrate: VIDEO_BPS,
      framerate: fps,
    });
    return supported === true;
  } catch {
    return false;
  }
}

export async function encodeVideo(opts: {
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  /** Renders frame `i` and returns the canvas to capture. */
  draw: (i: number) => HTMLCanvasElement;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}): Promise<Blob> {
  const { width, height, fps, frameCount, draw, onProgress, signal } = opts;
  if (signal?.aborted) throw abortError();

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width, height, frameRate: fps },
    fastStart: "in-memory",
  });

  // The encoder reports a failure through its callback, not by throwing at the call that caused it —
  // and a throw inside `output` (the muxer refusing a chunk) would vanish in the encoder's own task,
  // so it is kept here too. The first failure is the one reported.
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (e) {
        failure ??= e;
      }
    },
    error: (e) => {
      failure ??= e;
    },
  });

  try {
    encoder.configure({ codec: AVC_CODEC, width, height, bitrate: VIDEO_BPS, framerate: fps });

    const frameUs = 1e6 / fps;
    const keyEvery = KEY_EVERY_S * fps;
    for (let i = 0; i < frameCount; i++) {
      if (signal?.aborted) throw abortError();
      if (failure) throw failure;

      // In the task that drew it: the export renderer keeps no drawing buffer.
      const frame = new VideoFrame(draw(i), { timestamp: Math.round(i * frameUs), duration: Math.round(frameUs) });
      try {
        // A failure the callbacks kept is the reason; an encode on a closed encoder would only say
        // InvalidStateError.
        if (failure) throw failure;
        encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
      } catch (e) {
        throw failure ?? e;
      } finally {
        frame.close();
      }

      // Never let rendered frames pile up faster than the encoder takes them. A failed encoder stops
      // draining, so the failure ends the wait too.
      while (encoder.encodeQueueSize > MAX_QUEUE && !failure && !signal?.aborted) {
        await new Promise<void>((r) => setTimeout(r, 0));
      }
      onProgress?.(i + 1, frameCount);
    }

    if (signal?.aborted) throw abortError();
    try {
      await encoder.flush();
    } catch (e) {
      throw failure ?? e;
    }
    if (failure) throw failure;
    // A cancel that came while the encoder drained: no file.
    if (signal?.aborted) throw abortError();
    muxer.finalize();
    if (failure) throw failure;
    if (signal?.aborted) throw abortError();
    return new Blob([target.buffer], { type: "video/mp4" });
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
}
