// Stills: the export renderer's canvas as a picture, with the studio's logo laid on it, and a zip of
// several. No three.js, no React.
import { zipSync } from "fflate";
import { watermarkRect } from "@/lib/scene/export-setup";

/** The studio's logo, loaded so a canvas may read it back (crossOrigin); null when it will not load. */
export function loadLogo(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** A run's one 2D canvas: the frame with the logo laid on it, reused for every frame of the run. */
export interface Compositor {
  /** `src` with the logo at `watermarkRect`, drawn into the run's 2D canvas — or `src` itself when
   *  there is no logo and `copy` is not asked. Call it in the SAME task as the render: the export
   *  renderer keeps no drawing buffer, so its canvas reads back blank once the task is over.
   *  `copy` = always into the 2D canvas (a still, whose toBlob is awaited). */
  frame(src: HTMLCanvasElement, logo: HTMLImageElement | null, opts?: { copy?: boolean }): HTMLCanvasElement;
}

export function createCompositor(): Compositor {
  let out: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  return {
    frame(src, logo, opts) {
      const mark = !!logo && logo.naturalWidth > 0 && logo.naturalHeight > 0;
      if (!mark && !opts?.copy) return src;
      if (!out) {
        out = document.createElement("canvas");
        ctx = out.getContext("2d");
      }
      if (!ctx) return src;
      if (out.width !== src.width || out.height !== src.height) {
        out.width = src.width;
        out.height = src.height;
      } else ctx.clearRect(0, 0, out.width, out.height);
      ctx.drawImage(src, 0, 0);
      if (mark && logo) {
        const m = watermarkRect(out.width, out.height, logo.naturalWidth, logo.naturalHeight);
        ctx.drawImage(logo, m.x, m.y, m.w, m.h);
      }
      return out;
    },
  };
}

/** A small picture of `src` in `thumb` (its own size), in the same task as the render. */
export function drawThumb(thumb: HTMLCanvasElement, src: HTMLCanvasElement): void {
  const ctx = thumb.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, thumb.width, thumb.height);
  ctx.drawImage(src, 0, 0, thumb.width, thumb.height);
}

export function canvasBlob(c: HTMLCanvasElement, type: "image/png" | "image/jpeg"): Promise<Blob> {
  return new Promise((resolve, reject) => {
    c.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("canvas.toBlob returned null"))),
      type,
      type === "image/jpeg" ? 0.92 : undefined,
    );
  });
}

/** A zip of the pictures, stored — a png or a jpg has nothing left to deflate. */
export async function zipFiles(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const f of files) entries[f.name] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
  const zipped = zipSync(entries);
  return new Blob([zipped as BlobPart], { type: "application/zip" });
}
