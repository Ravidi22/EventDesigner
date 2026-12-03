"use client";
// The export dialog's camera: the shot it follows (ExportCamera — the setup column's video half)
// and the picture the setup is judged on (ExportPreview — the end column).
//
// THE PREVIEW is the export's own renderer (spec call 13: one ExportRenderer for the preview and the
// export, never the live viewer moved or resized). Its canvas is put INTO the preview box, drawn at
// the box's size × the device's pixels, and redrawn only when what it shows changes — the start
// pose, the size, the mood — never on a slider tick that leaves the first frame where it was.
//
// A MOVE's end framing is drawn by the DOM over that picture (spec call 14): the dimmed start, three
// ghost frames on the way, and the end frame from `frameOf` — four white handles centred ON its line
// (8 × 28 px pills, Ravid's one correction to the artboard) and a camera in the middle. Dragging the
// frame moves it (truck / lift), dragging a handle scales it (dolly); pan, tilt and roll are the
// sliders' alone. Both drags hold their value locally and write it once, on release, through
// `startPointerGesture` — never one setup write per pointermove.
//
// THE SCRUB BAR plays the shot on the same renderer with requestAnimationFrame (`shotPoseAt` at the
// elapsed time). Its thumb, fill and time are written to the DOM by ref: a frame of the play writes
// no React state.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { Camera, Pause, Play, TriangleAlert } from "lucide-react";
import type { ExportRenderer } from "@/components/scene/export";
import { Select } from "@/components/select";
import { fieldLabelClassName } from "@/components/control";
import { segmentClass, segmentFrameClass } from "@/components/segmented";
import { startPointerGesture } from "@/lib/studio/gesture";
import { VIDEO_DURATIONS, type ExportSetup } from "@/lib/scene/export-setup";
import {
  NO_OFFSETS,
  OFFSET_LIMITS,
  frameOf,
  moveCrossesWall,
  offsetsFromFrame,
  shotDurationMs,
  type MoveOffsets,
  type Shot,
  type ShotContext,
  type ShotPose,
  type ShotStart,
} from "@/lib/scene/shots";
import { SHOT_LABEL, ltr, seconds } from "./export-words";

// --- a segmented choice that may hold a disabled option ----------------------------------------

/** `Segmented`'s look (components/segmented.tsx) for a choice whose options may be refused — the
 *  tour with no stops, "every viewpoint" with none saved — or whose values are numbers. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode; disabled?: boolean; title?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <span className={fieldLabelClassName}>{label}</span>
      <div role="group" aria-label={label} className={segmentFrameClass(false)}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={o.value === value}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={segmentClass(o.value === value, false) + " nums disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink-soft"}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// --- the shot ---------------------------------------------------------------------------------

const NO_TOUR = "אין סיור שמור — בונים אותו ב״סיור מודרך״";
const DEFAULT_SHOT_MS = 8000;

/** A slider's value as it reads: the signed number (with a sign that is a symbol, ° or %, glued to
 *  it) and, for metres, the Hebrew unit after it. */
const SLIDERS: readonly { key: keyof MoveOffsets; label: string; num: (v: number) => string; unit: string }[] = [
  // Two columns, read row by row from the start side: אופקי | פאן · אנכי | הטיה · זום | סיבוב.
  { key: "truckMm", label: "אופקי", num: (v) => (v / 1000).toFixed(1), unit: " מ׳" },
  { key: "panDeg", label: "פאן", num: (v) => `${v.toFixed(0)}°`, unit: "" },
  { key: "liftMm", label: "אנכי", num: (v) => (v / 1000).toFixed(1), unit: " מ׳" },
  { key: "tiltDeg", label: "הטיה", num: (v) => `${v.toFixed(0)}°`, unit: "" },
  { key: "dollyPct", label: "זום", num: (v) => `${v.toFixed(0)}%`, unit: "" },
  { key: "rollDeg", label: "סיבוב", num: (v) => `${v.toFixed(0)}°`, unit: "" },
];

const signed = (v: number, text: string) => (v > 0 ? `+${text}` : text);

/** "+2.5 מ׳" in a Hebrew line: ONLY the signed number is a left-to-right isolate (its sign stays in
 *  front of it), the Hebrew unit is outside — never the whole label under dir="ltr", which put the
 *  unit before the number. */
const sliderText = (s: (typeof SLIDERS)[number], v: number) => `${ltr(signed(v, s.num(v)))}${s.unit}`;
/** The same for a screen reader, without the isolate's invisible marks. */
const sliderSpoken = (s: (typeof SLIDERS)[number], v: number) => `${signed(v, s.num(v))}${s.unit}`;

/** The range input's look (the artboard's): a 6px accent-tint track, a 4 × 18 accent thumb. */
const RANGE_CLASS =
  "h-5 w-full cursor-pointer appearance-none bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
  "[&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-pill [&::-webkit-slider-runnable-track]:bg-accent-tint " +
  "[&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:h-[18px] [&::-webkit-slider-thumb]:w-1 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-[2px] [&::-webkit-slider-thumb]:bg-accent " +
  "[&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-pill [&::-moz-range-track]:bg-accent-tint " +
  "[&::-moz-range-thumb]:h-[18px] [&::-moz-range-thumb]:w-1 [&::-moz-range-thumb]:rounded-[2px] [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-accent";

/** The setup column's video half: what the camera does, and how long it takes. */
export function ExportCamera({
  setup,
  onSetup,
  ctx,
  current,
}: {
  setup: ExportSetup;
  onSetup: (next: ExportSetup) => void;
  ctx: ShotContext;
  /** The live camera as the dialog opened on it, un-fitted (the "המבט הנוכחי" picture's pose). */
  current: ShotPose;
}) {
  const shot = setup.shot;
  const setShot = (next: Shot) => onSetup({ ...setup, shot: next });
  const tourMs = useMemo(() => shotDurationMs({ kind: "tour" }, ctx), [ctx]);
  const hasTour = tourMs > 0;
  // The last move and orbit of this sitting, so trying the other kind and coming back keeps them.
  const kept = useRef<{ move?: Shot; orbit?: Shot }>({});

  const pickKind = (kind: Shot["kind"]) => {
    if (kind === shot.kind) return;
    if (shot.kind !== "tour") kept.current[shot.kind] = shot;
    const from = shot.kind === "tour" ? { id: "" } : shot.from;
    const durationMs = shot.kind === "tour" ? DEFAULT_SHOT_MS : shot.durationMs;
    const next: Shot =
      kind === "tour"
        ? { kind: "tour" }
        : (kept.current[kind] ??
          (kind === "move"
            ? { kind: "move", from, offsets: { ...NO_OFFSETS }, durationMs, ease: "soft" }
            : { kind: "orbit", from, around: "room", arcDeg: 360, dir: 1, durationMs }));
    setShot(next);
  };

  const crosses = useMemo(() => shot.kind !== "tour" && moveCrossesWall(shot, ctx), [shot, ctx]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Choice
          label="מה המצלמה עושה"
          value={shot.kind}
          options={[
            { value: "tour", label: SHOT_LABEL.tour, disabled: !hasTour && shot.kind !== "tour", title: hasTour ? undefined : NO_TOUR },
            { value: "move", label: SHOT_LABEL.move },
            { value: "orbit", label: SHOT_LABEL.orbit },
          ]}
          onChange={pickKind}
        />
        {!hasTour && <p className="mt-1.5 text-xs text-muted">{NO_TOUR}</p>}
      </div>

      {shot.kind === "tour" && hasTour && <TourWell ctx={ctx} durationMs={tourMs} />}

      {shot.kind !== "tour" && <StartField from={shot.from} ctx={ctx} current={current} onFrom={(from) => setShot({ ...shot, from })} />}

      {shot.kind === "move" && <MoveSliders offsets={shot.offsets} onOffsets={(offsets) => setShot({ ...shot, offsets })} />}

      {shot.kind === "orbit" && (
        <div className="flex flex-col gap-3.5">
          <Choice
            label="סביב"
            value={shot.around}
            options={[
              { value: "room", label: "מרכז האולם" },
              { value: "look", label: "מה שהמצלמה מסתכלת עליו" },
            ]}
            onChange={(around) => setShot({ ...shot, around })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Choice
              label="קשת"
              value={shot.arcDeg}
              options={[90, 180, 360].map((a) => ({ value: a as 90 | 180 | 360, label: `${a}°` }))}
              onChange={(arcDeg) => setShot({ ...shot, arcDeg })}
            />
            {/* `dir` 1 turns +x toward +y. The plan's y points DOWN the page (frame.ts calls a positive
                plan rotation clockwise), and the room seen from above is the plan — so 1 is clockwise. */}
            <Choice
              label="כיוון"
              value={shot.dir}
              options={[
                { value: 1 as const, label: "עם השעון" },
                { value: -1 as const, label: "נגד" },
              ]}
              onChange={(dir) => setShot({ ...shot, dir })}
            />
          </div>
        </div>
      )}

      {crosses && (
        <div className="flex items-start gap-2 rounded-md bg-warn-tint px-3 py-2.5 text-[13px] leading-[18px] text-warn-ink">
          <TriangleAlert className="mt-px h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
          <span>{shot.kind === "orbit" ? "המסלול עובר דרך קיר. אפשר לייצא כך, או לבחור סיבוב קטן יותר." : "המסלול עובר דרך קיר. אפשר לייצא כך, או להקטין את התזוזה."}</span>
        </div>
      )}

      {shot.kind !== "tour" && (
        <div className="grid grid-cols-2 gap-3">
          <Choice
            label="משך"
            value={shot.durationMs}
            options={VIDEO_DURATIONS.map((d) => ({ value: d as number, label: seconds(d) }))}
            onChange={(durationMs) => setShot({ ...shot, durationMs })}
          />
          {/* An orbit always eases in and out (shotPoseAt) — the pace is a move's question only. */}
          {shot.kind === "move" && (
            <Choice
              label="קצב"
              value={shot.ease}
              options={[
                { value: "soft", label: "רך" },
                { value: "linear", label: "קבוע" },
              ]}
              onChange={(ease) => setShot({ ...shot, ease })}
            />
          )}
        </div>
      )}
    </div>
  );
}

function TourWell({ ctx, durationMs }: { ctx: ShotContext; durationMs: number }) {
  const stops = (ctx.tour?.stops ?? []).map((s) => ctx.viewpoints.find((v) => v.id === s.viewpointId)).filter((v) => !!v);
  return (
    <div className="flex flex-col gap-2.5 rounded-md border border-inset-border bg-inset p-3.5">
      <span className="text-sm font-bold text-ink">{SHOT_LABEL.tour}</span>
      <span className="nums text-xs text-muted">{`${stops.length} עצירות · ${seconds(durationMs)}`}</span>
      <div className="flex flex-wrap gap-1.5">
        {stops.map((v, i) => (
          <span key={`${v.id}-${i}`} className="rounded-pill border border-border bg-surface px-2.5 py-0.5 text-xs text-ink-soft">
            {v.name}
          </span>
        ))}
      </div>
      <span className="text-xs text-muted">העצירות נערכות ב״סיור מודרך״ שבחלונית.</span>
    </div>
  );
}

/** The Select's value for "המצלמה הנוכחית" — no viewpoint id has this shape. */
const CURRENT = "::current";

function StartField({ from, ctx, current, onFrom }: { from: ShotStart; ctx: ShotContext; current: ShotPose; onFrom: (from: ShotStart) => void }) {
  const atPose = "pose" in from;
  const known = atPose || !from.id || ctx.viewpoints.some((v) => v.id === from.id);
  // Spec call 15: the live camera first (as the "המבט הנוכחי" picture takes it), then the overview
  // and the viewpoints.
  const options = [{ value: CURRENT, label: "המצלמה הנוכחית" }, { value: "", label: "מבט על" }, ...ctx.viewpoints.map((v) => ({ value: v.id, label: v.name }))];
  const value = atPose ? CURRENT : known ? from.id : "";
  return (
    <div>
      <span className={fieldLabelClassName}>מתחילים מ־</span>
      <Select
        aria-label="מתחילים מ־"
        className="w-full"
        value={value}
        options={options}
        onChange={(id) => onFrom(id === CURRENT ? { pose: { eye: current.eye, look: current.look, fovDeg: current.fovDeg } } : { id })}
      />
      {/* Spec call 15: a start whose viewpoint was deleted falls back to the overview — and says so. */}
      {!known && <p className="mt-1.5 text-xs text-muted">נקודת המבט שנבחרה נמחקה — מתחילים ממבט על.</p>}
    </div>
  );
}

function MoveSliders({ offsets, onOffsets }: { offsets: MoveOffsets; onOffsets: (o: MoveOffsets) => void }) {
  const still = SLIDERS.every((s) => offsets[s.key] === 0);
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-3 rounded-md border border-inset-border bg-inset p-3.5">
      {SLIDERS.map((s) => {
        const lim = OFFSET_LIMITS[s.key];
        const v = offsets[s.key];
        return (
          <label key={s.key} className="flex flex-col gap-1">
            <span className="flex justify-between text-xs">
              <span className="font-medium text-ink-soft">{s.label}</span>
              <span className="nums font-semibold text-ink">{sliderText(s, v)}</span>
            </span>
            <input
              type="range"
              dir="ltr"
              min={lim.min}
              max={lim.max}
              step={lim.step}
              value={v}
              aria-label={`${s.label} — כמה המצלמה זזה עד הסוף`}
              aria-valuetext={sliderSpoken(s, v)}
              onChange={(e) => onOffsets({ ...offsets, [s.key]: Number(e.target.value) })}
              onDoubleClick={() => onOffsets({ ...offsets, [s.key]: 0 })}
              className={RANGE_CLASS}
            />
          </label>
        );
      })}
      <div className="col-span-2 flex items-center justify-between gap-3 text-xs text-muted">
        <span>גוררים את המסגרת בתמונה, או מזיזים כאן. לחיצה כפולה מאפסת.</span>
        <button
          type="button"
          disabled={still}
          onClick={() => onOffsets({ ...NO_OFFSETS })}
          className="inline-flex h-7 shrink-0 items-center rounded-pill px-2.5 text-xs font-bold text-ink-soft transition-colors hover:bg-accent-tint hover:text-accent-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        >
          איפוס
        </button>
      </div>
    </div>
  );
}

// --- the preview --------------------------------------------------------------------------------

/** A canvas made outside React, put into this box while it is mounted (one box at a time holds it):
 *  the renderer's own in the preview, a run's 2D thumbnail in the running and done views. */
export function MountedCanvas({ canvas, className = "" }: { canvas: HTMLCanvasElement; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    canvas.setAttribute("aria-hidden", "true");
    canvas.setAttribute("style", "display:block;width:100%;height:100%");
    el.appendChild(canvas);
    return () => {
      if (canvas.parentNode === el) el.removeChild(canvas);
    };
  }, [canvas]);
  return <div ref={host} className={className} />;
}

const poseKey = (p: ShotPose) => [p.eye.x, p.eye.y, p.eye.z, p.look.x, p.look.y, p.look.z, p.fovDeg, p.rollDeg].map((n) => Math.round(n)).join(",");

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Two animation frames: what the screen just set (a mood's exposure and lights, in the viewer's own
 *  root) is on the shared scene by then. */
function afterPaint(fn: () => void): () => void {
  let second = 0;
  const first = requestAnimationFrame(() => {
    second = requestAnimationFrame(fn);
  });
  return () => {
    cancelAnimationFrame(first);
    cancelAnimationFrame(second);
  };
}

export function ExportPreview({
  renderer,
  failed,
  box,
  px,
  start,
  poseAt,
  durationMs,
  move,
  redraw,
  busy,
}: {
  renderer: ExportRenderer | null;
  failed: boolean;
  /** The preview's box on screen (CSS px) — the export's aspect. */
  box: { w: number; h: number };
  /** The renderer's size while previewing: the box × the device's pixels. */
  px: { w: number; h: number };
  /** What the picture shows at rest: the first frame, or the picture to be taken. */
  start: ShotPose;
  /** A video's pose at a time — with `durationMs` > 0, the scrub bar is drawn. */
  poseAt?: (tMs: number) => ShotPose;
  durationMs: number;
  /** A move's end frame over the picture. */
  move?: { offsets: MoveOffsets; onOffsets: (o: MoveOffsets) => void };
  /** Anything else the picture depends on (the mood). */
  redraw: string;
  /** Up while an export runs on the same renderer: the preview neither plays nor redraws (a frame of
   *  its would resize the renderer back to the preview's size under the run). */
  busy: RefObject<boolean>;
}) {
  const t = useRef(0);
  const loop = useRef(0);
  const [playing, setPlaying] = useState(false);
  const fill = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  // This render's values, for the loop and the gestures (which outlive the render that began them).
  const latest = useRef({ renderer, start, poseAt, px, durationMs });
  useLayoutEffect(() => {
    latest.current = { renderer, start, poseAt, px, durationMs };
  });

  const drawAt = (tMs: number) => {
    const { renderer: r, start: s, poseAt: at, px: size } = latest.current;
    if (!r || busy.current) return;
    if (r.width !== size.w || r.height !== size.h) r.resize(size.w, size.h);
    r.render(tMs > 0 && at ? at(tMs) : s);
  };
  const writeUi = (tMs: number) => {
    const dur = latest.current.durationMs;
    const share = dur > 0 ? Math.min(1, tMs / dur) : 0;
    if (fill.current) fill.current.style.width = `${share * 100}%`;
    if (thumb.current) thumb.current.style.left = `${share * 100}%`;
    if (track.current) {
      track.current.setAttribute("aria-valuenow", String(Math.round(tMs / 100) / 10));
      track.current.setAttribute("aria-valuetext", `${clock(tMs)} מתוך ${clock(dur)}`);
    }
    if (time.current) time.current.textContent = `${clock(tMs)} / ${clock(dur)}`;
  };
  const stopLoop = () => {
    if (loop.current) cancelAnimationFrame(loop.current);
    loop.current = 0;
  };
  const rewind = () => {
    stopLoop();
    setPlaying(false);
    t.current = 0;
    drawAt(0);
    writeUi(0);
  };

  const key = `${poseKey(start)}|${px.w}x${px.h}|${redraw}`;
  // What the first frame shows changed (or the renderer arrived, or the size, or the mood): back to
  // the start, drawn once the screen has settled.
  useEffect(() => {
    if (!renderer) return;
    return afterPaint(rewind);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names everything the picture shows; rewind reads `latest`
  }, [renderer, key]);
  // The shot changed past its first frame (a slider, the duration): a preview left mid-way would show
  // the old move — back to the start. Nothing to redraw when it already stands there.
  useEffect(() => {
    if (t.current === 0 && !loop.current) return;
    return afterPaint(rewind);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rewind reads `latest`
  }, [poseAt, durationMs]);
  useEffect(() => {
    const running = loop;
    return () => cancelAnimationFrame(running.current);
  }, []);

  const togglePlay = () => {
    if (loop.current) {
      stopLoop();
      setPlaying(false);
      return;
    }
    const dur = latest.current.durationMs;
    if (!latest.current.renderer || dur <= 0 || busy.current) return;
    if (t.current >= dur) t.current = 0;
    const t0 = performance.now() - t.current;
    setPlaying(true);
    const step = (now: number) => {
      // An export took the renderer: the play stops where it is.
      if (busy.current) {
        loop.current = 0;
        setPlaying(false);
        return;
      }
      const at = Math.min(dur, Math.max(0, now - t0));
      t.current = at;
      drawAt(at);
      writeUi(at);
      if (at >= dur) {
        loop.current = 0;
        setPlaying(false);
        return;
      }
      loop.current = requestAnimationFrame(step);
    };
    loop.current = requestAnimationFrame(step);
  };

  const seek = (tMs: number) => {
    const at = Math.min(latest.current.durationMs, Math.max(0, tMs));
    t.current = at;
    drawAt(at);
    writeUi(at);
  };
  const seekFromX = (clientX: number) => {
    const el = track.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    seek(((clientX - rect.left) / Math.max(1, rect.width)) * latest.current.durationMs);
  };
  const onTrackDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (loop.current) {
      stopLoop();
      setPlaying(false);
    }
    seekFromX(e.clientX);
    startPointerGesture(e, { onMove: (ev) => seekFromX(ev.clientX) }, { thresholdPx: 0 });
  };
  const onTrackKey = (e: KeyboardEvent<HTMLDivElement>) => {
    // The track runs left to right (dir="ltr", like the time it shows), so → is later on any page.
    const step = e.shiftKey ? 2000 : 500;
    const to = e.key === "ArrowRight" ? t.current + step : e.key === "ArrowLeft" ? t.current - step : e.key === "Home" ? 0 : e.key === "End" ? latest.current.durationMs : null;
    if (to === null) return;
    e.preventDefault();
    if (loop.current) {
      stopLoop();
      setPlaying(false);
    }
    seek(to);
  };

  // The time line's text is the DOM's (written by ref); set it when the length changes.
  useEffect(() => {
    if (time.current) time.current.textContent = `${clock(t.current)} / ${clock(durationMs)}`;
  }, [durationMs]);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex min-h-[520px] items-center justify-center overflow-hidden rounded-md border border-inset-border bg-inset">
        <div className="relative overflow-hidden rounded-sm bg-inset-border shadow-lifted" style={{ width: box.w, height: box.h }}>
          {renderer && <MountedCanvas canvas={renderer.canvas} className="absolute inset-0" />}
          {!renderer && (
            <div className="absolute inset-0 flex items-center justify-center p-4 text-center">
              <span className={"rounded-pill bg-surface/90 px-3 py-1 text-xs shadow-lifted " + (failed ? "text-alert-ink" : "text-muted")}>
                {failed ? "לא ניתן להכין את התלת־ממד לייצוא בדפדפן הזה" : "מכין את החלל…"}
              </span>
            </div>
          )}
          {renderer && move && <MoveFrame box={box} offsets={move.offsets} onOffsets={move.onOffsets} />}
        </div>
      </div>

      {durationMs > 0 && (
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!renderer}
            aria-label={playing ? "עצירת התנועה" : "ניגון התנועה"}
            title={playing ? "עצירת התנועה" : "ניגון התנועה"}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-accent-tint text-accent transition-colors hover:bg-accent-wash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            {playing ? <Pause className="h-4 w-4" fill="currentColor" strokeWidth={0} /> : <Play className="h-4 w-4" fill="currentColor" strokeWidth={0} />}
          </button>
          <div
            ref={track}
            dir="ltr"
            role="slider"
            tabIndex={0}
            aria-label="מיקום בתנועה (שניות)"
            aria-valuemin={0}
            aria-valuemax={Math.round(durationMs / 100) / 10}
            // Written by ref as the shot plays (writeUi); React never sees it change, so never resets it.
            aria-valuenow={0}
            aria-valuetext={`0:00 מתוך ${clock(durationMs)}`}
            onPointerDown={onTrackDown}
            onKeyDown={onTrackKey}
            className="relative h-1.5 flex-1 cursor-pointer touch-none rounded-pill bg-accent-tint focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            <div ref={fill} className="absolute inset-y-0 left-0 w-0 rounded-pill bg-accent-line" />
            <div ref={thumb} className="absolute -top-1.5 left-0 h-[18px] w-1 -translate-x-1/2 rounded-[2px] bg-accent" />
          </div>
          <span ref={time} dir="ltr" className="nums min-w-[78px] text-end text-xs text-muted" />
        </div>
      )}
    </div>
  );
}

// --- a move's end frame ---------------------------------------------------------------------------

type Frame = ReturnType<typeof frameOf>;

/** The frame at `t` of the way from the whole picture to the end frame. */
function frameAt(f: Frame, t: number, box: { w: number; h: number }): CSSProperties {
  const size = 1 + (f.size - 1) * t;
  const cx = 0.5 + (f.cx - 0.5) * t;
  const cy = 0.5 + (f.cy - 0.5) * t;
  // Picture coordinates, not text flow: a frame further right IS further right on a Hebrew page.
  return {
    left: (cx - size / 2) * box.w,
    top: (cy - size / 2) * box.h,
    width: size * box.w,
    height: size * box.h,
    transform: `rotate(${(f.rollDeg * t).toFixed(1)}deg)`,
  };
}

const GHOSTS = [
  { t: 0.25, className: "border-canvas/40" },
  { t: 0.5, className: "border-canvas/50" },
  { t: 0.75, className: "border-canvas/60" },
] as const;

const HANDLE_PILL = "block rounded-pill bg-canvas shadow-floating ring-1 ring-ink/25";
/** How far inside the picture a handle is held (px): half its 28 px pill, so the whole pill shows. */
const GRIP_INSET = 14;

function MoveFrame({ box, offsets, onOffsets }: { box: { w: number; h: number }; offsets: MoveOffsets; onOffsets: (o: MoveOffsets) => void }) {
  // The frame while it is held — the one value a drag writes per move; the setup is written on release.
  const [held, setHeld] = useState<MoveOffsets | null>(null);
  const shown = held ?? offsets;
  const f = frameOf(shown);
  const end = frameAt(f, 1, box);

  const drag = (e: ReactPointerEvent<HTMLElement>, next: (ev: PointerEvent, f0: Frame, rect: DOMRect) => { cx: number; cy: number; size: number }) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const surface = e.currentTarget.closest("[data-move-box]");
    if (!surface) return;
    const rect = surface.getBoundingClientRect();
    const f0 = frameOf(offsets);
    const from = offsets;
    let last: MoveOffsets | null = null;
    startPointerGesture(e, {
      onMove: (ev) => {
        last = offsetsFromFrame(next(ev, f0, rect), from);
        setHeld(last);
      },
      onEnd: (_ev, moved) => {
        setHeld(null);
        if (moved && last) onOffsets(last);
      },
    });
  };
  const onBody = (e: ReactPointerEvent<HTMLElement>) => {
    const sx = e.clientX;
    const sy = e.clientY;
    drag(e, (ev, f0) => ({ cx: f0.cx + (ev.clientX - sx) / box.w, cy: f0.cy + (ev.clientY - sy) / box.h, size: f0.size }));
  };
  // A handle scales the frame about its centre: the pointer's travel on the handle's own axis, away
  // from the centre (`out` = which way is away for this handle), grows each side by as much. By the
  // travel, not by where the pointer is — a handle held inside the picture (below) stands nearer the
  // centre than the frame's own line, and a press on it must not snap the frame to it.
  const onHandle = (axis: "x" | "y", out: 1 | -1) => (e: ReactPointerEvent<HTMLElement>) => {
    const s0 = axis === "x" ? e.clientX : e.clientY;
    drag(e, (ev, f0) => {
      const travel = ((axis === "x" ? ev.clientX : ev.clientY) - s0) * out;
      return { cx: f0.cx, cy: f0.cy, size: f0.size + (2 * travel) / (axis === "x" ? box.w : box.h) };
    });
  };

  // A frame pushed past the picture would take its handles with it, out of reach (the preview box
  // clips): each handle is held GRIP_INSET px inside the picture, on its line where it can be, and
  // carried back into the frame's own (rolled) coordinates.
  const ex = Number(end.left);
  const ey = Number(end.top);
  const ew = Number(end.width);
  const eh = Number(end.height);
  const roll = (f.rollDeg * Math.PI) / 180;
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  const grip = (lx: number, ly: number): CSSProperties => {
    const cx = ex + ew / 2;
    const cy = ey + eh / 2;
    const wx = Math.min(box.w - GRIP_INSET, Math.max(GRIP_INSET, cx + lx * cos - ly * sin));
    const wy = Math.min(box.h - GRIP_INSET, Math.max(GRIP_INSET, cy + lx * sin + ly * cos));
    const dx = wx - cx;
    const dy = wy - cy;
    return { left: ew / 2 + dx * cos + dy * sin, top: eh / 2 - dx * sin + dy * cos };
  };

  // Pointer-only: the sliders are the keyboard's way to the same numbers.
  const handle = (axis: "x" | "y", out: 1 | -1, at: CSSProperties) => (
    <span
      aria-hidden
      onPointerDown={onHandle(axis, out)}
      // Centred ON the frame's line (Ravid's correction): the hit area is padded, the pill is 8 × 28.
      className={"absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center p-2 touch-none " + (axis === "x" ? "cursor-ew-resize" : "cursor-ns-resize")}
      style={at}
    >
      <span className={HANDLE_PILL + (axis === "x" ? " h-7 w-2" : " h-2 w-7")} />
    </span>
  );

  return (
    <div data-move-box className="absolute inset-0">
      <div className="pointer-events-none absolute inset-0 bg-ink/30" />
      {GHOSTS.map((g) => (
        <div key={g.t} className={"pointer-events-none absolute rounded-[2px] border " + g.className} style={frameAt(f, g.t, box)} />
      ))}
      <div
        onPointerDown={onBody}
        title="גוררים כדי להזיז את סוף התנועה; הידיות משנות את הזום"
        className="absolute cursor-move touch-none outline-2 -outline-offset-1 outline-canvas shadow-lifted ring-2 ring-ink/35"
        style={end}
      >
        {handle("y", -1, grip(0, -eh / 2))}
        {handle("y", 1, grip(0, eh / 2))}
        {handle("x", -1, grip(-ew / 2, 0))}
        {handle("x", 1, grip(ew / 2, 0))}
        <span className="pointer-events-none absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-sm bg-ink/70 text-canvas">
          <Camera className="h-[15px] w-[15px]" strokeWidth={2} aria-hidden />
        </span>
      </div>
      <span className="pointer-events-none absolute start-2.5 top-2.5 rounded-pill bg-ink/65 px-2 py-0.5 text-[11px] leading-4 text-canvas">התחלה</span>
      <span
        className="pointer-events-none absolute rounded-pill bg-accent px-2 py-0.5 text-[11px] leading-4 text-canvas"
        // In the frame's corner, kept inside the picture like the handles.
        style={{ left: Math.min(box.w - 44, Math.max(4, (f.cx - f.size / 2) * box.w + 8)), top: Math.min(box.h - 24, Math.max(4, (f.cy - f.size / 2) * box.h + 8)) }}
      >
        סוף
      </span>
    </div>
  );
}
