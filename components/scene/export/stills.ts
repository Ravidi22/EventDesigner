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

/** `src` with the logo at `watermarkRect`; `src` itself when there is no logo. */
export function composite(src: HTMLCanvasElement, logo: HTMLImageElement | null): HTMLCanvasElement {
  if (!logo || !logo.naturalWidth || !logo.naturalHeight) return src;
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d");
  if (!ctx) return src;
  ctx.drawImage(src, 0, 0);
  const m = watermarkRect(out.width, out.height, logo.naturalWidth, logo.naturalHeight);
  ctx.drawImage(logo, m.x, m.y, m.w, m.h);
  return out;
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
