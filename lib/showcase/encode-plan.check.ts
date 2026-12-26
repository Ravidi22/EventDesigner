// npm run check:encode-plan — the self-check of ./encode-plan.ts (the pure half of scripts/dive-encode.ts).
import {
  BUDGET,
  QUALITY,
  buildManifest,
  checkBudget,
  docSize,
  filmSize,
  formatBytes,
  frameName,
  isStale,
  nextQuality,
  searchQuality,
  mustReencodeAll,
  mustReencodeStills,
  planSvgProblem,
  shouldWriteManifest,
  sourceSizeProblem,
  startQuality,
  webpQuality,
  type SetSizes,
} from "./encode-plan";
import { FILM } from "./dive-path";
import { pencilPlan } from "./pencil";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

// the quality ladder: 55 → 50 → … → 30, then nothing
assert(
  nextQuality(55) === 50 && nextQuality(35) === 30,
  "the ladder steps down by 5",
);
assert(nextQuality(30) === null, "30 is the floor");
assert(QUALITY.start === 55 && QUALITY.floor === 30, "55 down to 30");
assert(
  webpQuality(55) > 55 && webpQuality(100) <= 100,
  "WebP gets a matching (higher-numbered) quality, capped",
);

// names and sizes
assert(
  frameName(0) === "000" && frameName(167) === "167",
  "frames are zero-padded to three",
);
assert(
  same(filmSize("wide", false), { w: 1920, h: 1080 }) &&
    same(filmSize("wide", true), { w: 960, h: 540 }),
  "wide, placeholder halves it",
);
assert(
  same(filmSize("tall", false), { w: 1080, h: 1920 }) &&
    same(filmSize("tall", true), { w: 540, h: 960 }),
  "tall, placeholder halves it",
);
assert(
  same(docSize(1800, 2400), { w: 1800, h: 2400 }) &&
    same(docSize(3600, 4800), { w: 1800, h: 2400 }),
  "a doc's long side is capped at 2400 and the ratio kept",
);
assert(
  same(docSize(5000, 1000), { w: 2400, h: 480 }),
  "a wide doc is capped on its width",
);

// "only when the PNG is newer than its output"
assert(isStale(100, [null]), "no output → stale");
assert(isStale(100, [200, null]), "one of two outputs missing → stale");
assert(isStale(300, [200, 400]), "an output older than the PNG → stale");
assert(
  !isStale(300, [300, 400]) && !isStale(100, [200, 400]),
  "outputs as new as the PNG → fresh",
);

// budgets: wide 12 MB, tall 6 MB, frame 0 + plan 700 KB
const fits: SetSizes = {
  sumBytes: 11_900_000,
  firstBytes: 80_000,
  planBytes: 60_000,
};
assert(checkBudget("wide", fits).ok, "wide under 12 MB fits");
assert(
  !checkBudget("wide", { ...fits, sumBytes: 12_000_001 }).ok,
  "wide over 12 MB fails",
);
assert(
  checkBudget("tall", { ...fits, sumBytes: 5_999_999 }).ok &&
    !checkBudget("tall", { ...fits, sumBytes: 6_000_001 }).ok,
  "tall's line is 6 MB",
);
assert(
  checkBudget("wide", { ...fits, firstBytes: 640_000, planBytes: 60_000 }).ok,
  "frame 0 + plan = 700 KB fits",
);
const tooFirst = checkBudget("wide", {
  ...fits,
  firstBytes: 650_000,
  planBytes: 60_001,
});
assert(
  !tooFirst.ok && tooFirst.problems.some((p) => p.includes("frame 0")),
  "frame 0 + plan over 700 KB fails and says so",
);
assert(
  formatBytes(12_345_678) === "12.35 MB" &&
    formatBytes(640_000) === "640 KB" &&
    formatBytes(12) === "12 B",
  "sizes print readably",
);

// where the search starts: the recorded quality only when the size it was made at is the size now
assert(
  startQuality({ quality: 40, w: 1920, h: 1080 }, { w: 1920, h: 1080 }) === 40,
  "reuse the recorded quality",
);
assert(
  startQuality({ quality: 40, w: 960, h: 540 }, { w: 1920, h: 1080 }) === 55,
  "a different size starts over",
);
assert(
  startQuality(undefined, { w: 1920, h: 1080 }) === 55,
  "nothing recorded starts at 55",
);
assert(
  startQuality({ quality: 40, w: 1920, h: 1080 }, { w: 1920, h: 1080 }, false, true) === 55 &&
    mustReencodeAll({ quality: 40, w: 1920, h: 1080 }, { w: 1920, h: 1080 }, false, true),
  "every frame stale: the quality starts over from 55 (it can climb back)",
);
assert(
  startQuality({ quality: 30, w: 1920, h: 1080, ok: false }, { w: 1920, h: 1080 }) === 55 &&
    mustReencodeAll({ quality: 30, w: 1920, h: 1080, ok: false }, { w: 1920, h: 1080 }, false),
  "a run that ended over budget starts over from 55",
);
assert(
  startQuality({ quality: 40, w: 1920, h: 1080, ok: true }, { w: 1920, h: 1080 }, false, false) === 40,
  "a good run with some fresh frames keeps its quality",
);
assert(
  same(filmSize("wide", false), { w: FILM.wide.w, h: FILM.wide.h }) &&
    same(filmSize("tall", false), { w: FILM.tall.w, h: FILM.tall.h }),
  "the encoded size is the film's own",
);

// the search: step down until it fits; the first try respects `forceAll`, the later ones re-encode the whole set
void (async () => {
  const calls: [number, boolean][] = [];
  const sizeAt = (q: number): SetSizes => ({
    sumBytes: q * 250_000,
    firstBytes: 100_000,
    planBytes: 50_000,
  });
  const found = await searchQuality(
    "wide",
    55,
    false,
    async (q, force) => (calls.push([q, force]), sizeAt(q)),
  );
  assert(
    found.ok && found.quality === 45,
    `55 → 50 → 45 fits 12 MB (got ${found.quality})`,
  );
  assert(
    same(calls, [
      [55, false],
      [50, true],
      [45, true],
    ]),
    "only the first try may reuse fresh frames: " + JSON.stringify(calls),
  );
  assert(found.tries.length === 3, "every try is kept for the printout");

  const hopeless = await searchQuality("wide", 55, true, async () => ({
    sumBytes: 20_000_000,
    firstBytes: 1,
    planBytes: 1,
  }));
  assert(
    !hopeless.ok && hopeless.quality === 30 && hopeless.tries.length === 6,
    "never under 30, then fail with every try listed",
  );
  assert(
    BUDGET.wideBytes === 12_000_000 &&
      BUDGET.tallBytes === 6_000_000 &&
      BUDGET.firstFrameBytes === 700_000,
    "the budgets",
  );

  // the manifest
  const m = buildManifest({
    placeholder: true,
    sets: {
      wide: { w: 960, h: 540, frames: 168, phaseStart: [0, 24, 72, 132] },
      tall: { w: 540, h: 960, frames: 120, phaseStart: [0, 16, 52, 94] },
    },
    hud: { wide: [[0, 0, 0]], tall: [[1, 2, 3]] },
  });
  assert(
    m.version === 1 && m.placeholder === true,
    "version 1 and the placeholder flag",
  );
  assert(
    m.sets.wide.frames === 168 &&
      m.sets.tall.phaseStart[3] === 94 &&
      m.sets.wide.w === 960,
    "sets carry w, h, frames, phaseStart",
  );
  assert(
    same(m.hud.tall[0], [1, 2, 3]),
    "hud is [seats, arrangements, lights]",
  );
  assert(
    !("encode" in m) &&
      same(Object.keys(m).sort(), ["hud", "placeholder", "sets", "version"]),
    "the manifest carries nothing of the encoder's memory",
  );

  // the rules of the fix round
  assert(
    shouldWriteManifest([{ ok: true }, { ok: true }]),
    "every set fits: the manifest is written",
  );
  assert(
    !shouldWriteManifest([{ ok: true }, { ok: false }]),
    "one set over budget: no manifest",
  );
  assert(!shouldWriteManifest([]), "no sets: no manifest");
  const size = { w: 1920, h: 1080 };
  assert(
    startQuality({ quality: 40, w: 1920, h: 1080 }, size, true) === 55,
    "an unfinished run starts over from 55",
  );
  assert(
    mustReencodeAll({ quality: 40, w: 1920, h: 1080 }, size, true) &&
      !mustReencodeAll({ quality: 40, w: 1920, h: 1080 }, size, false),
    "in-progress forces a full re-encode; a clean record does not",
  );
  assert(
    mustReencodeAll(undefined, size, false) &&
      mustReencodeAll({ quality: 40, w: 960, h: 540 }, size, false),
    "no record or another size: full re-encode",
  );
  assert(
    sourceSizeProblem(
      "wide/003.png",
      { w: 1920, h: 1080 },
      { w: 1920, h: 1080 },
    ) === null,
    "a source of the target size is fine",
  );
  assert(
    sourceSizeProblem(
      "wide/003.png",
      { w: 1920, h: 1080 },
      { w: 960, h: 540 },
    ) === null,
    "placeholder accepts a full-size source",
  );
  assert(
    sourceSizeProblem(
      "wide/003.png",
      { w: 960, h: 540 },
      { w: 960, h: 540 },
    ) === null,
    "placeholder accepts a half-size source",
  );
  const up = sourceSizeProblem(
    "wide/003.png",
    { w: 960, h: 540 },
    { w: 1920, h: 1080 },
  );
  assert(
    up !== null && up.includes("wide/003.png") && up.includes("upscaled"),
    "an undersized source is named",
  );
  assert(
    sourceSizeProblem(
      "tall/000.png",
      { w: 1920, h: 1080 },
      { w: 540, h: 960 },
    ) !== null,
    "the wrong shape is named too",
  );
  assert(mustReencodeStills(undefined, 70), "stills with no recorded quality are encoded again");
  assert(mustReencodeStills(70, 80), "a changed still quality re-encodes");
  assert(!mustReencodeStills(70, 70), "the same still quality keeps fresh stills");

  for (const set of ["wide", "tall"] as const) {
    assert(
      planSvgProblem(`plan-${set}.svg`, pencilPlan(set)) === null,
      `the real pencil plan (${set}) passes`,
    );
  }
  for (const bad of [
    '<svg><script>alert(1)</script></svg>',
    '<svg onload="x()"></svg>',
    '<svg><rect ONCLICK = "x()"/></svg>',
    '<svg><a href="https://x">a</a></svg>',
    '<svg><use xlink:href="#x"/></svg>',
    '<svg><foreignObject><div/></foreignObject></svg>',
  ]) {
    assert(planSvgProblem("plan-wide.svg", bad) !== null, `refuses ${bad}`);
  }
  console.log("encode-plan: all checks passed");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
