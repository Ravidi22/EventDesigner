// npm run check:export-setup — the self-check of ./export-setup.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import {
  cleanExportSetup,
  DEFAULT_EXPORT,
  estimateVideoBytes,
  exportFileName,
  exportSize,
  MAX_VIDEO_MS,
  PRESETS,
  watermarkRect,
  WHATSAPP_MAX_BYTES,
  type ExportSetup,
} from "./export-setup";
import { NO_OFFSETS, OFFSET_LIMITS } from "./shots";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const withSetup = (p: Partial<ExportSetup>): ExportSetup => ({ ...DEFAULT_EXPORT, ...p });

// --- sizes -------------------------------------------------------------------------------------
assert(same(exportSize(DEFAULT_EXPORT), { w: 1080, h: 1920 }), "a story video is 1080×1920");
assert(same(exportSize(withSetup({ tab: "picture", preset: "wide" })), { w: 1920, h: 1080 }), "a wide picture is 1920×1080");
assert(PRESETS.square.w === 1080 && PRESETS.square.h === 1080 && PRESETS.tall.h === 1350, "the presets");
assert(same(exportSize(withSetup({ tab: "picture", preset: "custom", custom: { w: 5000, h: 3000 } })), { w: 4096, h: 2458 }), "a custom picture past 4096 holds its long side and its aspect");
assert(same(exportSize(withSetup({ tab: "video", preset: "custom", custom: { w: 2560, h: 1440 } })), { w: 1920, h: 1080 }), "a custom video is held to 1920 on its long side");
assert(same(exportSize(withSetup({ tab: "video", preset: "custom", custom: { w: 1081, h: 1921 } })), { w: 1080, h: 1920 }), "a video has even sides");
assert(same(exportSize(withSetup({ tab: "picture", preset: "custom", custom: { w: 100, h: 100 } })), { w: 320, h: 320 }), "a side is never under 320");

// --- the weight of a video ---------------------------------------------------------------------
assert(estimateVideoBytes(30_000) === 15_000_000, "30 s at 4 Mbit/s is 15 MB");
assert(estimateVideoBytes(30_000) < WHATSAPP_MAX_BYTES, "the longest video still fits WhatsApp");
assert(MAX_VIDEO_MS === 30_000, "the longest video is 30 s");

// --- the watermark -----------------------------------------------------------------------------
{
  const r = watermarkRect(1080, 1920, 400, 200);
  const short = 1080;
  assert(r.w <= 0.12 * short + 1e-6 && r.w > 0, "the mark is at most 12% of the short side wide");
  assert(Math.abs(r.h / r.w - 0.5) < 1e-9, "the logo's aspect is kept");
  assert(Math.abs(r.x - 0.03 * short) < 1e-6, "the left inset is 3% of the short side");
  assert(Math.abs(1920 - (r.y + r.h) - 0.03 * short) < 1e-6, "the bottom inset is 3% of the short side");
  const l = watermarkRect(1920, 1080, 200, 400);
  assert(Math.abs(l.w - 0.12 * 1080) < 1e-6 && Math.abs(l.h / l.w - 2) < 1e-9, "a landscape frame measures by its short side too");
}

// --- file names --------------------------------------------------------------------------------
const day = new Date("2026-12-03T10:00:00Z");
assert(exportFileName("video", day, "mp4") === "eve-3d-2026-12-03.mp4", "a video's name");
assert(exportFileName("picture", day, "png", 2) === "eve-3d-2026-12-03-2.png", "a numbered picture's name");
for (const n of [exportFileName("pictures", day, "zip"), exportFileName("picture", day, "jpg", 12), exportFileName("video", day, "mp4")]) {
  assert(/^[\x20-\x7e]+$/.test(n), `${n} is plain ASCII`);
}
// The designer's own day, never UTC's: half past midnight and half past eleven at night, local time,
// are both the 3rd (toISOString gave the 2nd east of Greenwich, the 4th west of it).
assert(exportFileName("video", new Date(2026, 11, 3, 0, 30), "mp4") === "eve-3d-2026-12-03.mp4", "just after local midnight is still the local day");
assert(exportFileName("video", new Date(2026, 11, 3, 23, 30), "mp4") === "eve-3d-2026-12-03.mp4", "just before local midnight is still the local day");
assert(exportFileName("picture", new Date(2026, 0, 5, 12, 0), "png", 1) === "eve-3d-2026-01-05-1.png", "month and day are two digits");

// --- cleaning ----------------------------------------------------------------------------------
{
  const round = cleanExportSetup(JSON.parse(JSON.stringify(DEFAULT_EXPORT)));
  assert(same(round, DEFAULT_EXPORT), "the default round-trips");
  // A video's quality: "final" is kept, anything else — and a setup saved before the field — is "standard".
  assert(cleanExportSetup({ ...DEFAULT_EXPORT, quality: "final" })?.quality === "final", "a final-quality video is kept");
  for (const q of [undefined, "best", 1, null]) assert(cleanExportSetup({ ...DEFAULT_EXPORT, quality: q })?.quality === "standard", `quality ${String(q)} reads as standard`);
  assert(DEFAULT_EXPORT.quality === "standard", "a video is standard quality by default — today's speed");
  const bad = (k: string, v: unknown) => cleanExportSetup({ ...DEFAULT_EXPORT, [k]: v });
  assert(bad("preset", "huge") === null, "an unknown preset is refused");
  assert(bad("tab", "gif") === null, "an unknown tab is refused");
  assert(bad("format", "webp") === null, "an unknown format is refused");
  assert(bad("fps", 60) === null, "an unknown fps is refused");
  assert(bad("what", "some") === null, "an unknown 'what' is refused");
  assert(cleanExportSetup(null) === null && cleanExportSetup("x") === null && cleanExportSetup([]) === null, "not an object is refused");

  const far = cleanExportSetup({
    ...DEFAULT_EXPORT,
    shot: { kind: "move", from: { id: "a" }, offsets: { truckMm: 1e9, liftMm: -1e9, dollyPct: 500, panDeg: -500, tiltDeg: 99, rollDeg: -99 }, durationMs: 99_000, ease: "linear" },
  });
  assert(!!far && far.shot.kind === "move", "a move is kept");
  if (far && far.shot.kind === "move") {
    const o = far.shot.offsets;
    assert(o.truckMm === OFFSET_LIMITS.truckMm.max && o.liftMm === OFFSET_LIMITS.liftMm.min && o.dollyPct === 100 && o.panDeg === -90 && o.tiltDeg === 45 && o.rollDeg === -15, "offsets out of range are clamped");
    assert(far.shot.durationMs === 30_000, "a duration past 30 s is 30 s");
    assert(far.shot.ease === "linear" && same(far.shot.from, { id: "a" }), "the rest of the move is kept");
  }
  const odd = cleanExportSetup({ ...DEFAULT_EXPORT, fps: 24, watermark: true, format: "jpg", shot: { kind: "dolly-zoom" } });
  assert(!!odd && same(odd.shot, DEFAULT_EXPORT.shot) && odd.fps === 24 && odd.watermark === true && odd.format === "jpg", "an unknown shot is the default shot, the rest kept");
  const holes = cleanExportSetup({ ...DEFAULT_EXPORT, shot: { kind: "move", offsets: { truckMm: "x" } } });
  assert(!!holes && holes.shot.kind === "move" && same(holes.shot.offsets, NO_OFFSETS) && holes.shot.durationMs === 8000, "a move with holes is filled from the defaults");
  const orbit = cleanExportSetup({ ...DEFAULT_EXPORT, shot: { kind: "orbit", from: { id: "" }, around: "look", arcDeg: 180, dir: -1, durationMs: 5000 } });
  assert(!!orbit && same(orbit.shot, { kind: "orbit", from: { id: "" }, around: "look", arcDeg: 180, dir: -1, durationMs: 5000 }), "an orbit round-trips");
  const tour = cleanExportSetup({ ...DEFAULT_EXPORT, shot: { kind: "tour" }, what: "one", viewpointId: "v1", custom: { w: 9, h: 99999 } });
  assert(!!tour && tour.shot.kind === "tour" && tour.viewpointId === "v1" && tour.custom.w === 320 && tour.custom.h === 4096, "a tour, a viewpoint, a custom size held to its range");

  // A start at a pose of its own ("המצלמה הנוכחית", spec call 15).
  const pose = { eye: { x: 1200, y: -300, z: 1600 }, look: { x: 5200, y: 800, z: 1100 }, fovDeg: 50 };
  const atPose = (from: unknown) => cleanExportSetup({ ...DEFAULT_EXPORT, shot: { kind: "move", from, offsets: NO_OFFSETS, durationMs: 5000, ease: "soft" } });
  const kept = atPose({ pose });
  assert(!!kept && kept.shot.kind === "move" && same(kept.shot.from, { pose }), "a start pose round-trips");
  const orbitAt = cleanExportSetup({ ...DEFAULT_EXPORT, shot: { kind: "orbit", from: { pose }, around: "room", arcDeg: 90, dir: 1, durationMs: 5000 } });
  assert(!!orbitAt && orbitAt.shot.kind === "orbit" && same(orbitAt.shot.from, { pose }), "…an orbit's too");
  const extra = atPose({ pose: { ...pose, rollDeg: 9, junk: "x", eye: { ...pose.eye, w: 1 } } });
  assert(!!extra && extra.shot.kind === "move" && same(extra.shot.from, { pose }), "a start pose keeps only eye, look and fov");
  const broken: unknown[] = [
    { pose: { ...pose, fovDeg: Number.NaN } },
    { pose: { ...pose, fovDeg: 0 } },
    { pose: { ...pose, fovDeg: 180 } },
    { pose: { ...pose, eye: { x: 1, y: 2 } } },
    { pose: { ...pose, look: { x: "1", y: 2, z: 3 } } },
    { pose: { ...pose, eye: { x: Infinity, y: 0, z: 0 } } },
    { pose: { ...pose, eye: { x: 1e12, y: 0, z: 0 } } },
    { pose: null },
    { pose: "here" },
  ];
  for (const b of broken) {
    const c = atPose(b);
    assert(!!c && c.shot.kind === "move" && same(c.shot.from, { id: "" }), `a broken start pose is the overview: ${JSON.stringify(b)}`);
  }
}
console.log("export setup ok");
