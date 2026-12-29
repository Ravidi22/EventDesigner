// A picture from outside, DRAWN AGAIN on the server before it is stored (EVE-117 step 5) — what
// ./shrink.ts does in the browser for an upload, for bytes that never passed through one:
//
//   · Decoded only as one of the allowed formats. sharp's build reads SVG, TIFF, GIF, PDF and more;
//     the bytes were sniffed by ./remote-image.ts first, and the decoder's own answer is checked
//     again here, so nothing else is ever decoded into the catalog.
//   · At most MAX_INPUT_PIXELS (a decompression bomb — a tiny file that claims 100 000 × 100 000 — is
//     refused from its header, before any pixel is allocated); the first frame of an animation only.
//     Memory is budgeted from the header too, not pixels alone: what the decode will hold is
//     pixels × channels × bytes per sample (a 16-bit RGBA picture is eight times an 8-bit grey one),
//     and must fit DECODE_BUDGET_BYTES. A picture the decoder holds WHOLE rather than streaming — AVIF,
//     an interlaced PNG, a progressive JPEG — may have at most HELD_WHOLE_MAX_PIXELS.
//   · One redraw at a time in the process (`oneAtATime`, a short queue with a capped wait, then "busy"), and sharp's
//     own timeout: a slow decode holds nothing past REDRAW_TIMEOUT_SECONDS, and twenty of them at
//     once cannot take the server's memory together.
//   · Turned upright by its EXIF orientation, then EVERY piece of metadata dropped — EXIF, GPS, XMP,
//     IPTC, comments (sharp writes none unless asked; check:remote-image reads the output back).
//   · Long side capped at LONG_SIDE[kind] (./shrink-rules.ts — the same rules as an upload), never
//     enlarged; PNG stays PNG, a transparent WebP/AVIF becomes PNG, everything else JPEG.
import sharp, { type Metadata } from "sharp";
import { onWorkers } from "@/lib/platform/workers";
import type { FileKind } from "./keys";
import { MAX_BYTES } from "./keys";
import { JPEG_QUALITY, LONG_SIDE, outputType, type OutputType } from "./shrink-rules";

/** 60 megapixels — a 50 MP phone photograph fits, a bomb does not. */
export const MAX_INPUT_PIXELS = 60_000_000;
/** What one decode may hold: a 60 MP 8-bit RGBA picture (240 MB) fits, a 60 MP 16-bit one does not. */
export const DECODE_BUDGET_BYTES = 256 * 1024 * 1024;
/** AVIF, interlaced PNG, progressive JPEG: decoded whole, with the decoder's own working copy beside. */
export const HELD_WHOLE_MAX_PIXELS = 24_000_000;
export const REDRAW_TIMEOUT_SECONDS = 15;
/** Redraws that may wait while one runs; past them the caller is told "busy". */
export const REDRAW_QUEUE = 4;
/** How long one may wait for its turn before it is told "busy" (PR #54 review): the queue's worst
 *  case was 4 × REDRAW_TIMEOUT_SECONDS, and the whole call must fit /api/mcp's maxDuration. */
export const REDRAW_WAIT_MS = 20_000;

export const CLEAN_IMAGE_ERRORS = {
  broken: "לא הצלחנו לקרוא את התמונה - ייתכן שהקובץ פגום.",
  huge: "התמונה גדולה מדי בפיקסלים - נסו קישור לגרסה קטנה יותר שלה.",
  busy: "כרגע מעבדים תמונות אחרות. נסו שוב בעוד כמה שניות.",
  /** Cloudflare Workers, for the trial (EVE-101): sharp is native code and does not load there. */
  off: "עיבוד תמונות בשרת לא זמין כרגע. אפשר להעלות את התמונה מכרטיס המוצר בקטלוג.",
  format: "סוג התמונה לא נתמך - רק JPEG, PNG, WebP או AVIF.",
} as const;

/** What sharp may report for each allowed type. */
const DECODED_AS: Record<string, (meta: Metadata) => boolean> = {
  "image/jpeg": (m) => m.format === "jpeg",
  "image/png": (m) => m.format === "png",
  "image/webp": (m) => m.format === "webp",
  "image/avif": (m) => m.format === "heif" && m.compression === "av1",
};

const BYTES_PER_SAMPLE: Record<string, number> = { uchar: 1, char: 1, ushort: 2, short: 2, uint: 4, int: 4, float: 4, double: 8, complex: 8, dpcomplex: 16 };

/** Too much for this process to decode, judged from the header alone. */
export function tooHeavy(meta: Pick<Metadata, "width" | "height" | "channels" | "depth" | "format" | "isProgressive">, maxPixels: number): boolean {
  const pixels = (meta.width ?? 0) * (meta.height ?? 0);
  if (pixels > maxPixels) return true;
  const heldWhole = meta.format === "heif" || !!meta.isProgressive;
  if (heldWhole && pixels > Math.min(maxPixels, HELD_WHOLE_MAX_PIXELS)) return true;
  // An unknown sample size counts as the largest there is.
  const sample = BYTES_PER_SAMPLE[meta.depth ?? ""] ?? 16;
  return pixels * Math.max(meta.channels ?? 4, 1) * sample > DECODE_BUDGET_BYTES;
}

let running = false;
const waiting: (() => void)[] = [];

/** Run `work` when no other redraw is running; "busy" when too many already wait, or when the turn
 *  does not come within `waitMs`. Per INSTANCE: on serverless, many instances each run their own —
 *  what bounds the memory of them all together is attach_photo's per-business rate limit. */
async function oneAtATime<T>(work: () => Promise<T>, waitMs = REDRAW_WAIT_MS): Promise<T | "busy"> {
  if (running) {
    if (waiting.length >= REDRAW_QUEUE) return "busy";
    const turn = await new Promise<boolean>((answer) => {
      const wake = () => {
        clearTimeout(timer);
        answer(true);
      };
      // Gave up: leave the line, so the turn is never handed to someone who has gone.
      const timer = setTimeout(() => {
        const at = waiting.indexOf(wake);
        if (at >= 0) waiting.splice(at, 1);
        answer(false);
      }, waitMs);
      waiting.push(wake);
    });
    if (!turn) return "busy";
  }
  running = true;
  try {
    return await work();
  } finally {
    // Hand the turn straight to the next in line, so nobody slips in between.
    const next = waiting.shift();
    if (next) next();
    else running = false;
  }
}

/** sharp's own refusal of a picture past limitInputPixels — read off the header, before decoding. */
const tooManyPixels = (error: unknown) => /pixel limit/i.test(String((error as Error)?.message));

export type CleanImage = { bytes: Buffer; contentType: OutputType; width: number; height: number } | { error: string };

export async function cleanImage(bytes: Buffer, sniffedType: string, kind: FileKind, opts: { maxPixels?: number; waitMs?: number } = {}): Promise<CleanImage> {
  // Never "store it as it came": the redraw is what drops the metadata and proves it is a picture.
  if (onWorkers()) return { error: CLEAN_IMAGE_ERRORS.off };
  const answer = await oneAtATime(() => redraw(bytes, sniffedType, kind, opts), opts.waitMs);
  return answer === "busy" ? { error: CLEAN_IMAGE_ERRORS.busy } : answer;
}

async function redraw(bytes: Buffer, sniffedType: string, kind: FileKind, opts: { maxPixels?: number }): Promise<CleanImage> {
  const matches = DECODED_AS[sniffedType];
  if (!matches) return { error: CLEAN_IMAGE_ERRORS.format };
  const maxPixels = opts.maxPixels ?? MAX_INPUT_PIXELS;
  const open = () => sharp(bytes, { limitInputPixels: maxPixels, failOn: "error", animated: false, pages: 1 });

  let meta: Metadata;
  try {
    meta = await open().metadata();
  } catch (error) {
    return { error: tooManyPixels(error) ? CLEAN_IMAGE_ERRORS.huge : CLEAN_IMAGE_ERRORS.broken };
  }
  if (!matches(meta)) return { error: CLEAN_IMAGE_ERRORS.format };
  if (!meta.width || !meta.height) return { error: CLEAN_IMAGE_ERRORS.broken };
  if (tooHeavy(meta, maxPixels)) return { error: CLEAN_IMAGE_ERRORS.huge };

  const type = outputType(sniffedType, !!meta.hasAlpha);
  const side = LONG_SIDE[kind];
  try {
    const drawn = open()
      .timeout({ seconds: REDRAW_TIMEOUT_SECONDS })
      .rotate() // upright by EXIF orientation — before the metadata goes
      .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true });
    const { data, info } = await (type === "image/png" ? drawn.png({ compressionLevel: 9 }) : drawn.flatten({ background: "#ffffff" }).jpeg({ quality: Math.round(JPEG_QUALITY * 100), mozjpeg: true })).toBuffer({
      resolveWithObject: true,
    });
    if (data.length > MAX_BYTES) return { error: CLEAN_IMAGE_ERRORS.huge };
    return { bytes: data, contentType: type, width: info.width, height: info.height };
  } catch (error) {
    return { error: tooManyPixels(error) ? CLEAN_IMAGE_ERRORS.huge : CLEAN_IMAGE_ERRORS.broken };
  }
}
