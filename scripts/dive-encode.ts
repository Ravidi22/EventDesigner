// npm run dive:encode -- <target> [--placeholder] — turns what the dive tool rendered (.dive-out/) into
// what the landing page loads: AVIF + WebP files and a manifest.json inside <target> (the landing
// page's public/landing). See lib/showcase/encode-plan.ts for the layout, the budgets and the search.
//
//   dive/{wide,tall}/NNN.avif|webp   the films (quality searched: 55, down in 5s to 30, until the set fits)
//   dive/plan-{wide,tall}.svg        the pencil plans, copied as they are
//   dive/manifest.json               { version, placeholder, sets, hud } — written ONLY when every budget passes
//   welcome/*.avif|webp, docs/*.avif|webp
//
// The encoder's memory is .dive-out/encode-state.json (never in the target, which is the landing page's public
// folder): { target, inProgress, placeholder, sets: { quality, w, h, ok }, stills: { welcome, docs } }. A still
// quality other than the recorded one re-encodes those stills; a plan SVG with script in it stops the run.
//
// Safe to interrupt: manifest.json is deleted and the state marked in progress BEFORE the first output is
// written; every output is written to a .tmp name and renamed (a failed write removes its .tmp files, and a
// killed run's are swept at the next start); a run that finds the in-progress marker (or no record, another
// size, another target, a set that was over budget, or every frame of a set stale) encodes everything again
// from quality 55. A finished run re-encodes a frame only
// when its PNG is newer than its AVIF and WebP, so a re-render of frames 140–167 costs 28 encodes, at the
// quality the set already has; if the set then goes over budget it is encoded again one step lower.
// Exit code 1: a missing input (named), a source smaller than its target size (named, never upscaled), or a set
// over budget (the sizes are printed, no manifest).
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import sharp from "sharp";
import { FILM, diveAt, type FilmSet } from "../lib/showcase/dive-path";
import {
  STILL_QUALITY,
  buildManifest,
  docSize,
  filmSize,
  formatBytes,
  frameName,
  isStale,
  mustReencodeAll,
  mustReencodeStills,
  planSvgProblem,
  searchQuality,
  shouldWriteManifest,
  sourceSizeProblem,
  startQuality,
  webpQuality,
  type EncodeState,
  type HudTriple,
  type Manifest,
  type SetSizes,
} from "../lib/showcase/encode-plan";

const SETS: FilmSet[] = ["wide", "tall"];
const WELCOME = ["venue", "designer-1", "designer-2", "designer-3", "supplier"];
const DOCS = ["sketch", "map", "packing", "quote"];
const CONCURRENCY = 4;

const args = process.argv.slice(2);
const placeholder = args.includes("--placeholder");
const targetArg = args.find((a) => !a.startsWith("--"));
if (!targetArg) {
  console.error(
    "usage: npm run dive:encode -- <target folder, e.g. ../landing-dive/public/landing> [--placeholder]",
  );
  process.exit(1);
}
const target = resolve(targetArg);
// The repo's .dive-out whatever the cwd: the frame sink writes there (`next dev` runs in the repo) and so does
// dive:docs (anchored to its own file the same way).
const src = resolve(__dirname, "..", ".dive-out");

const mtime = (p: string): number | null =>
  existsSync(p) ? statSync(p).mtimeMs : null;
const size = (p: string): number => statSync(p).size;

/** Run `fn` over `items`, `CONCURRENCY` at a time. */
async function pool<T>(
  items: T[],
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}

async function encodePair(
  png: string,
  outBase: string,
  w: number | null,
  h: number | null,
  avifQ: number,
  webpQ: number,
): Promise<void> {
  mkdirSync(dirname(outBase), { recursive: true });
  const base = () => {
    const s = sharp(png);
    return w && h ? s.resize(w, h, { fit: "fill" }) : s;
  };
  // Written to a temp name and renamed: a run cut short never leaves a truncated file under a real name
  // (which, being newer than its PNG, would count as fresh for ever).
  const out: [string, () => Promise<unknown>][] = [
    [
      "avif",
      () => base().avif({ quality: avifQ }).toFile(`${outBase}.avif.tmp`),
    ],
    [
      "webp",
      () => base().webp({ quality: webpQ }).toFile(`${outBase}.webp.tmp`),
    ],
  ];
  try {
    await Promise.all(out.map(([, write]) => write()));
    for (const [ext] of out)
      renameSync(`${outBase}.${ext}.tmp`, `${outBase}.${ext}`);
  } catch (e) {
    for (const [ext] of out) rmSync(`${outBase}.${ext}.tmp`, { force: true });
    throw e;
  }
}

// --- 1. every input must exist --------------------------------------------------------------------

const wanted: string[] = [];
for (const set of SETS) {
  for (let i = 0; i < FILM[set].frames; i++)
    wanted.push(join(src, set, `${frameName(i)}.png`));
  wanted.push(join(src, "plan", `plan-${set}.svg`));
}
for (const n of WELCOME) wanted.push(join(src, "welcome", `${n}.png`));
for (const n of DOCS) wanted.push(join(src, "docs", `${n}.png`));
const missing = wanted.filter((p) => !existsSync(p));
if (missing.length) {
  console.error(
    `dive:encode: ${missing.length} input file(s) missing from .dive-out/ (render them with /dev/dive):`,
  );
  for (const p of missing.slice(0, 20)) console.error("  missing: " + p);
  if (missing.length > 20) console.error(`  … and ${missing.length - 20} more`);
  process.exit(1);
}
// The plans are copied into the landing page as they are: nothing that could run there.
const badPlans = SETS.map((set) =>
  planSvgProblem(
    `plan/plan-${set}.svg`,
    readFileSync(join(src, "plan", `plan-${set}.svg`), "utf8"),
  ),
).filter((p): p is string => p !== null);
if (badPlans.length) {
  for (const p of badPlans) console.error("dive:encode: " + p);
  process.exit(1);
}

// --- 2. the films ---------------------------------------------------------------------------------

async function main(): Promise<void> {
  const manifestPath = join(target, "dive", "manifest.json");
  const statePath = join(src, "encode-state.json");
  let previous: Partial<EncodeState> = {};
  try {
    previous = JSON.parse(
      readFileSync(statePath, "utf8"),
    ) as Partial<EncodeState>;
  } catch {
    /* first run */
  }
  // What another target holds is not what this one holds.
  if (previous.target !== target) previous = {};
  // A state file that is missing while outputs exist, or one marked in progress, is a run that never finished.
  const inProgress = previous.inProgress !== false;

  // Before the first output is touched: the landing page must never see a manifest over files in flux,
  // and a run cut short must be recognised by the next one.
  mkdirSync(join(target, "dive"), { recursive: true });
  rmSync(manifestPath, { force: true });
  const state: EncodeState = { target, inProgress: true, placeholder, sets: {} };
  const saveState = () =>
    writeFileSync(statePath, JSON.stringify(state) + "\n");
  saveState();

  // Leftovers of a run that was killed mid-write, in every folder the encoder writes into.
  for (const d of [
    join(target, "dive"),
    ...SETS.map((set) => join(target, "dive", set)),
    join(target, "welcome"),
    join(target, "docs"),
  ])
    if (existsSync(d))
      for (const f of readdirSync(d))
        if (f.endsWith(".tmp")) rmSync(join(d, f), { force: true });

  const t0 = Date.now();
  const results: { ok: boolean }[] = [];
  const setsOut = {} as Manifest["sets"];
  const hudOut = {} as Manifest["hud"];

  for (const set of SETS) {
    const f = FILM[set];
    const { w, h } = filmSize(set, placeholder);
    const dir = join(target, "dive", set);
    const planOut = join(target, "dive", `plan-${set}.svg`);
    mkdirSync(dir, { recursive: true });
    const planSrc = join(src, "plan", `plan-${set}.svg`);
    if (isStale(mtime(planSrc)!, [mtime(planOut)])) {
      copyFileSync(planSrc, `${planOut}.tmp`);
      renameSync(`${planOut}.tmp`, planOut);
    }

    const recorded = previous.sets?.[set];
    const frames = Array.from({ length: f.frames }, (_, i) => frameName(i));
    const stale = (n: string) =>
      isStale(mtime(join(src, set, `${n}.png`))!, [
        mtime(join(dir, `${n}.avif`)),
        mtime(join(dir, `${n}.webp`)),
      ]);
    const allStale = frames.every(stale);
    const forceAll = mustReencodeAll(recorded, { w, h }, inProgress, allStale);
    const start = startQuality(recorded, { w, h }, inProgress, allStale);

    const result = await searchQuality(
      set,
      start,
      forceAll,
      async (q, force) => {
        const todo = frames.filter((n) => force || stale(n));
        // Never upscale: every frame about to be encoded must be at least the size it is encoded at.
        const small: string[] = [];
        for (const n of todo) {
          const meta = await sharp(join(src, set, `${n}.png`)).metadata();
          const problem = sourceSizeProblem(
            `${set}/${n}.png`,
            { w: meta.width ?? 0, h: meta.height ?? 0 },
            { w, h },
          );
          if (problem) small.push(problem);
        }
        if (small.length) {
          console.error(
            `dive:encode: ${small.length} source frame(s) are the wrong size:`,
          );
          for (const m of small.slice(0, 20)) console.error("  " + m);
          if (small.length > 20)
            console.error(`  … and ${small.length - 20} more`);
          process.exit(1);
        }
        console.log(
          `${set}: quality ${q}, encoding ${todo.length} of ${frames.length} frame(s)${force && todo.length ? " (the whole set)" : ""}…`,
        );
        let done = 0;
        await pool(todo, async (n) => {
          await encodePair(
            join(src, set, `${n}.png`),
            join(dir, n),
            w,
            h,
            q,
            webpQuality(q),
          );
          if (++done % 24 === 0)
            process.stdout.write(`  ${done}/${todo.length}\n`);
        });
        const sizes: SetSizes = {
          sumBytes: frames.reduce(
            (s, n) => s + size(join(dir, `${n}.avif`)),
            0,
          ),
          firstBytes: size(join(dir, "000.avif")),
          planBytes: size(planOut),
        };
        console.log(
          `  AVIF ${formatBytes(sizes.sumBytes)} · frame 0 ${formatBytes(sizes.firstBytes)} + plan ${formatBytes(sizes.planBytes)}`,
        );
        return sizes;
      },
    );

    const webpTotal = frames.reduce(
      (s, n) => s + size(join(dir, `${n}.webp`)),
      0,
    );
    console.log(
      `${set}: ${result.ok ? "fits" : "OVER BUDGET"} at quality ${result.quality} — AVIF ${formatBytes(result.tries.at(-1)!.sumBytes)}, WebP ${formatBytes(webpTotal)} (not budgeted), frame 0 + plan ${formatBytes(result.tries.at(-1)!.firstBytes + result.tries.at(-1)!.planBytes)}`,
    );
    if (!result.ok) {
      console.error(`${set}: every quality down to the floor is over budget:`);
      for (const t of result.tries)
        console.error(
          `  quality ${t.quality}: AVIF ${formatBytes(t.sumBytes)}, frame 0 ${formatBytes(t.firstBytes)} + plan ${formatBytes(t.planBytes)}`,
        );
      for (const p of result.problems) console.error("  " + p);
    }
    results.push({ ok: result.ok });
    state.sets[set] = { quality: result.quality, w, h, ok: result.ok };
    setsOut[set] = { w, h, frames: f.frames, phaseStart: f.phaseStart };
    hudOut[set] = frames.map((_, i) => {
      const hud = diveAt(set, i).hud;
      return [hud.seats, hud.arrangements, hud.lights] as HudTriple;
    });
  }

  // --- 3. the stills (fixed qualities, not budgeted) ------------------------------------------------

  async function stills(
    folder: "welcome" | "docs",
    names: string[],
  ): Promise<void> {
    const q = STILL_QUALITY[folder];
    const force = mustReencodeStills(previous.stills?.[folder], q);
    const todo = names.filter(
      (n) =>
        force ||
        isStale(mtime(join(src, folder, `${n}.png`))!, [
          mtime(join(target, folder, `${n}.avif`)),
          mtime(join(target, folder, `${n}.webp`)),
        ]),
    );
    console.log(
      `${folder}: quality ${q}, encoding ${todo.length} of ${names.length}${force && todo.length ? " (their recorded quality is not this one)" : ""}…`,
    );
    await pool(todo, async (n) => {
      const png = join(src, folder, `${n}.png`);
      let w: number | null = null;
      let h: number | null = null;
      if (folder === "docs") {
        const meta = await sharp(png).metadata();
        const d = docSize(meta.width!, meta.height!);
        if (d.w !== meta.width) [w, h] = [d.w, d.h];
      }
      await encodePair(png, join(target, folder, n), w, h, q, webpQuality(q));
    });
    (state.stills ??= {})[folder] = q;
    const total = names.reduce(
      (s, n) => s + size(join(target, folder, `${n}.avif`)),
      0,
    );
    console.log(`  ${folder} AVIF ${formatBytes(total)}`);
  }
  await stills("welcome", WELCOME);
  await stills("docs", DOCS);

  // --- 4. the manifest ------------------------------------------------------------------------------

  // The finished state first (the files on disk now have the qualities recorded), then the manifest —
  // and the manifest only when every set is inside its budget: it is the landing page's "ready".
  state.inProgress = false;
  saveState();
  if (!shouldWriteManifest(results)) {
    console.error(
      "dive:encode: over budget — no manifest.json written (the film is not ready to ship).",
    );
    process.exit(1);
  }
  writeFileSync(
    manifestPath,
    JSON.stringify(buildManifest({ placeholder, sets: setsOut, hud: hudOut })) +
      "\n",
  );
  console.log(
    `dive:encode: done in ${((Date.now() - t0) / 1000).toFixed(1)} s → ${target}${placeholder ? " (placeholder)" : ""}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
