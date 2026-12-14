// The pure half of scripts/dive-encode.ts (npm run dive:encode): budget arithmetic, the quality search,
// file names and the manifest's shape. No file system, no sharp — so the self-check runs anywhere.
//
// The landing page (built on another branch) reads only what the encoder writes into its target folder:
//   dive/{wide,tall}/NNN.avif|webp, dive/plan-{wide,tall}.svg, dive/manifest.json,
//   welcome/{venue,designer-1..3,supplier}.avif|webp, docs/{sketch,map,packing,quote}.avif|webp.
import { FILM, type FilmSet } from "./dive-path";

export const KB = 1000;
export const MB = 1000 * KB;

/** AVIF budgets (decimal MB, the stricter reading): the whole film of each set, and frame 0 + its plan SVG
 *  (the rest of the 1 MB critical path is the page's own text). */
export const BUDGET = {
  wideBytes: 12 * MB,
  tallBytes: 6 * MB,
  firstFrameBytes: 700 * KB,
} as const;

/** AVIF quality: start at 55, lower in steps of 5 until the set fits, never under 30. */
export const QUALITY = { start: 55, step: 5, floor: 30 } as const;

/** The next quality down the ladder, or null at the floor. */
export const nextQuality = (q: number): number | null =>
  q - QUALITY.step >= QUALITY.floor ? q - QUALITY.step : null;

/** WebP is the fallback and is not budgeted. Its scale reads lower for the same look, so it gets AVIF's number + 15. */
export const webpQuality = (avifQuality: number): number =>
  Math.min(100, avifQuality + 15);

/** Welcome stills and docs are not budgeted: fixed qualities (documents carry text, so higher). */
export const STILL_QUALITY = { welcome: 60, docs: 70 } as const;
/** A document's long side, in pixels. */
export const DOC_LONG_SIDE = 2400;

export const frameName = (i: number): string => String(i).padStart(3, "0");

/** The encoded film size of a set; `--placeholder` halves it. */
export function filmSize(
  set: FilmSet,
  placeholder: boolean,
): { w: number; h: number } {
  const { w, h } = FILM[set];
  return placeholder ? { w: w / 2, h: h / 2 } : { w, h };
}

/** A document's size with its long side capped (never enlarged), the ratio kept. */
export function docSize(
  w: number,
  h: number,
  cap = DOC_LONG_SIDE,
): { w: number; h: number } {
  const long = Math.max(w, h);
  if (long <= cap) return { w, h };
  const k = cap / long;
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

/** Re-encode a frame only when an output is missing or older than its PNG (`null` = no such file). */
export const isStale = (
  srcMtimeMs: number,
  outMtimesMs: (number | null)[],
): boolean => outMtimesMs.some((m) => m === null || m < srcMtimeMs);

export interface SetSizes {
  /** The AVIFs of the whole set, summed. */
  sumBytes: number;
  /** Frame 000's AVIF. */
  firstBytes: number;
  /** The set's plan SVG. */
  planBytes: number;
}

export function formatBytes(n: number): string {
  if (n >= MB) return `${(n / MB).toFixed(2)} MB`;
  if (n >= KB) return `${Math.round(n / KB)} KB`;
  return `${n} B`;
}

export function checkBudget(
  set: FilmSet,
  s: SetSizes,
): { ok: boolean; problems: string[] } {
  const limit = set === "wide" ? BUDGET.wideBytes : BUDGET.tallBytes;
  const problems: string[] = [];
  if (s.sumBytes > limit)
    problems.push(
      `${set}: the AVIFs add up to ${formatBytes(s.sumBytes)}, over ${formatBytes(limit)}`,
    );
  if (s.firstBytes + s.planBytes > BUDGET.firstFrameBytes)
    problems.push(
      `${set}: frame 0 (${formatBytes(s.firstBytes)}) + its plan SVG (${formatBytes(s.planBytes)}) = ${formatBytes(s.firstBytes + s.planBytes)}, over ${formatBytes(BUDGET.firstFrameBytes)}`,
    );
  return { ok: problems.length === 0, problems };
}

export interface RecordedEncode {
  /** The AVIF quality every frame of the set was last encoded at. */
  quality: number;
  w: number;
  h: number;
  /** False when that run ended with the set over budget (its files are the floor's, not a fit). */
  ok?: boolean;
}

/** The encoder's memory, `.dive-out/encode-state.json` (never the manifest, which the landing page trusts as "ready"):
 *  written `inProgress: true` before the first output is touched and rewritten finished at the end. */
export interface EncodeState {
  /** The target folder this memory is about: another target's files are not these. */
  target?: string;
  inProgress: boolean;
  placeholder: boolean;
  sets: Partial<Record<FilmSet, RecordedEncode>>;
  /** The quality the welcome and docs stills were last encoded at (absent before it was recorded). */
  stills?: Partial<Record<keyof typeof STILL_QUALITY, number>>;
}

/** The stills are encoded again, every one of them, when the quality they were made at is not the one asked
 *  for now — mtimes alone never notice a change to STILL_QUALITY. */
export const mustReencodeStills = (
  recorded: number | undefined,
  quality: number,
): boolean => recorded !== quality;

/** dive:encode copies the pencil plan into the landing page as it is, so it refuses one that could run
 *  anything there. pencil.ts never writes script, an event handler, a link or foreign HTML; null when clean. */
export function planSvgProblem(name: string, svg: string): string | null {
  if (/<script|<foreignObject|\bon[a-z]+\s*=|\bhref\s*=|javascript:/i.test(svg))
    return `${name} carries script, an event handler or a link — the pencil plan never does; render it again from /dev/dive`;
  return null;
}

/** A set is encoded again from its first frame when nothing usable is recorded: no record, another size,
 *  a run that never finished (its files may be half-written or of mixed quality), a run that ended over
 *  budget, or every frame stale anyway (then nothing is lost by starting from the top, and the quality
 *  can climb back after a lower one was needed). */
export function mustReencodeAll(
  recorded: RecordedEncode | undefined,
  size: { w: number; h: number },
  inProgress: boolean,
  allStale = false,
): boolean {
  return (
    inProgress ||
    allStale ||
    !recorded ||
    recorded.ok === false ||
    recorded.w !== size.w ||
    recorded.h !== size.h ||
    recorded.quality < QUALITY.floor ||
    recorded.quality > QUALITY.start
  );
}

/** Where the search starts: from 55 whenever the whole set is encoded anyway (so the quality can climb back),
 *  else at the quality the set's files already have. */
export function startQuality(
  recorded: RecordedEncode | undefined,
  size: { w: number; h: number },
  inProgress = false,
  allStale = false,
): number {
  return mustReencodeAll(recorded, size, inProgress, allStale)
    ? QUALITY.start
    : recorded!.quality;
}

/** The manifest is the landing page's "this film is ready": written only when every set is inside its budget. */
export const shouldWriteManifest = (results: { ok: boolean }[]): boolean =>
  results.length > 0 && results.every((r) => r.ok);

/** A source frame must be at least the size it is encoded at (and the same shape): never upscale, never distort.
 *  `--placeholder` passes the halved size as `target`, so any source from half size up is accepted. Null when fine. */
export function sourceSizeProblem(
  name: string,
  src: { w: number; h: number },
  target: { w: number; h: number },
): string | null {
  if (src.w < target.w || src.h < target.h)
    return `${name} is ${src.w}×${src.h}, smaller than the ${target.w}×${target.h} it is encoded at (it would be upscaled) — render it again`;
  if (Math.abs(src.w / src.h - target.w / target.h) > 0.01)
    return `${name} is ${src.w}×${src.h}, not the ${target.w}×${target.h} shape — render it again`;
  return null;
}

export interface Try extends SetSizes {
  quality: number;
}

/** Step down from `start` until the set fits. `measure(quality, forceAll)` encodes (every frame when `forceAll`,
 *  else only the stale ones) and returns the sizes on disk. Only the first try may reuse fresh frames: every
 *  later quality re-encodes the whole set, so no set ever mixes two qualities. */
export async function searchQuality(
  set: FilmSet,
  start: number,
  forceAll: boolean,
  measure: (quality: number, forceAll: boolean) => Promise<SetSizes>,
): Promise<{ ok: boolean; quality: number; tries: Try[]; problems: string[] }> {
  const tries: Try[] = [];
  let q = start;
  let force = forceAll;
  for (;;) {
    const sizes = await measure(q, force);
    tries.push({ quality: q, ...sizes });
    const verdict = checkBudget(set, sizes);
    if (verdict.ok) return { ok: true, quality: q, tries, problems: [] };
    const next = nextQuality(q);
    if (next === null)
      return { ok: false, quality: q, tries, problems: verdict.problems };
    q = next;
    force = true;
  }
}

export type HudTriple = [seats: number, arrangements: number, lights: number];

export interface Manifest {
  version: 1;
  /** True when made with `--placeholder`: half-size films from a quick render. */
  placeholder: boolean;
  sets: Record<
    FilmSet,
    {
      w: number;
      h: number;
      frames: number;
      phaseStart: [0, number, number, number];
    }
  >;
  hud: Record<FilmSet, HudTriple[]>;
}

export function buildManifest(a: {
  placeholder: boolean;
  sets: Manifest["sets"];
  hud: Manifest["hud"];
}): Manifest {
  return {
    version: 1,
    placeholder: a.placeholder,
    sets: a.sets,
    hud: a.hud,
  };
}
