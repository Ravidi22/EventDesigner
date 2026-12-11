"use client";
// The dive render tool (dev only — ./page.tsx 404s in production). One hidden SceneViewer holds the
// invented showcase hall (lib/showcase/event.ts); the app's own export renderer (components/scene/export,
// loaded only by `import()`) draws each frame of the dive (lib/showcase/dive-path.ts) from it, and
// every frame is POSTed to /api/dev/dive-frame, which writes .dive-out/<folder>/<name>.
//
// THE LOOP, per frame: the viewer is given the frame's scene and mood; the tool WAITS until the viewer
// has committed them (below); the export renderer draws the pose — "placeholder" one render(), "final"
// a still() stepped to its total — and the canvas is read in that same task (the renderer keeps no
// drawing buffer). A lights-on dissolve frame (0 < lights < 1) is drawn twice: as given (the OFF
// mood), then in LIGHTS_ON_MOOD, mixed over it at globalAlpha = lights — the one 2D operation the film
// has. The PNG is posted; a response that is not ok, or that was redirected (the proxy sends a
// signed-out request to /login), stops the run with the error on screen.
//
// WAITING FOR THE VIEWER (Review Focus 2). A new scene or mood is a React re-render of the hidden
// viewer, and fiber's own root commits it after ours; a frame drawn in the same tick draws the old
// room. So before handing the viewer a new state the tool takes a MARK of the live scene graph (every
// object's uuid, its geometry's uuid, an instanced mesh's count, a light's colour and intensity), and
// then polls until the mark has changed AND the renderer's exposure is the target mood's
// (scene-lights.tsx sets it in a passive effect, the last thing its commit runs) — then two animation
// frames more. A mood change alone changes the lights' colours (the hemisphere fill is a prop), so the
// mark moves for it too. Nothing else touches the graph meanwhile: the viewer is hidden (FrameGate holds
// its loop at "never") and the export renderer only draws between waits. A state whose BUILT scene is
// the same as the one shown (phases 1 and 4, phase 2's frames between two tables, the walls once they
// stand) is not handed over at all — no rebuild, no wait. A wait that never sees the change stops
// the run with an error rather than draw the old room.
//
// One run at a time, cancellable (an AbortController, as app/(app)/scene/use-export.ts): every await
// is followed by a look at the signal, and nothing writes state after a cancel. A new run starts only
// once the last one has unwound, and a state a cancelled run handed the viewer is waited for before
// anything is drawn — so Cancel then Render never draws the old room.
//
// THE RENDERER IS CACHED across runs (made at the first run, resized per job): making it compiles the
// whole hall again — ~12 s under SwiftShader, more for a final run's first still. It is disposed when a
// run is cancelled or fails, when the viewer's handle changes and when the page goes; and at the end of
// EVERY run the live viewer gets its own detail, lamps and light rig back (setDetail / relight / rig
// with null), so nothing of the export is left on it between runs.
import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { ExportRenderer } from "@/components/scene/export";
import type { ViewerHandle } from "@/components/scene/viewer-handle";
import type { SceneViewerProps } from "@/components/scene/scene-viewer";
import { LazySceneViewer } from "@/components/scene/lazy";
import { RIGS } from "@/components/scene/light-rig";
import { buildScene } from "@/lib/scene/build";
import { DEFAULT_SETTINGS, type Mood, type Scene, type SceneSettings } from "@/lib/scene/types";
import type { ResolvedZone } from "@/lib/venues/zone";
import { SHOWCASE_CEILING_MM, dressedIds, showcaseInput, type ShowcaseState } from "@/lib/showcase/event";
import { FILM, LIGHTS_OFF_MOOD, LIGHTS_ON_MOOD, WELCOME_SHOTS, diveAt, type DiveFrame, type FilmSet } from "@/lib/showcase/dive-path";
import { pencilPlan } from "@/lib/showcase/pencil";

type ExportModule = typeof import("@/components/scene/export");
const loadExport = (): Promise<ExportModule> => import("@/components/scene/export");

export type Job = FilmSet | "welcome";
export type Quality = "placeholder" | "final";
export interface DiveToolInitial {
  job?: Job;
  quality?: Quality;
  from?: number;
  to?: number;
  /** Press Render once the viewer and the renderer are up. */
  auto?: boolean;
}

type Status = { kind: "idle" | "running" | "done" | "failed"; text: string };

/** The welcome stills' size (WELCOME_ASPECT 4:5). */
const WELCOME_SIZE = { w: 1600, h: 2000 };
/** A still's draws between two breaths (use-export.ts STILL_DRAWS_PER_TASK). */
const STILL_DRAWS_PER_TASK = 8;
/** How long the viewer may take to show a new state before the run gives up. A large hall's
 *  remount under SwiftShader takes seconds; a minute means it never came. */
const VIEWER_WAIT_MS = 120_000;
const POLL_MS = 16;
/** A frame that never comes (a background tab holds requestAnimationFrame) is waited this long. */
const FRAME_FALLBACK_MS = 100;
/** The thumbnail's longer side (CSS px). */
const THUMB = 240;

const NO_VIEWPOINTS: SceneViewerProps["viewpoints"] = [];

/** The first state the viewer is mounted with: the bare plan, lights off. */
const BARE: ShowcaseState = { dressed: 0, wallsMm: 0, mood: LIGHTS_OFF_MOOD };

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/** The next task, without a timer (use-export.ts): a background tab's timers are throttled. */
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

/** One animation frame — or, in a background tab that holds them, FRAME_FALLBACK_MS. */
function nextFrame(): Promise<void> {
  return new Promise((res) => {
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      res();
    };
    requestAnimationFrame(go);
    window.setTimeout(go, FRAME_FALLBACK_MS);
  });
}

const sleep = (ms: number) => new Promise<void>((res) => window.setTimeout(res, ms));

/** What the built scene depends on in a state — the mood is the viewer's, never the builder's. */
function sceneKey(s: ShowcaseState): string {
  const walls = Math.max(1, Math.round(Math.min(SHOWCASE_CEILING_MM, s.wallsMm)));
  return `${dressedIds(s.dressed).size}|${walls}|${s.wallsMm >= SHOWCASE_CEILING_MM ? "hall" : "low"}`;
}

/** A fingerprint of the live scene graph (see the header). */
function markOf(handle: ViewerHandle): string {
  let h = 0x811c9dc5;
  let n = 0;
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
  };
  handle.scene.traverse((o) => {
    n++;
    mix(o.uuid);
    const x = o as unknown as {
      geometry?: { uuid?: string };
      isInstancedMesh?: boolean;
      count?: number;
      isLight?: boolean;
      intensity?: number;
      color?: { getHexString?: () => string };
    };
    if (x.geometry?.uuid) mix(x.geometry.uuid);
    if (x.isInstancedMesh) mix(`#${x.count}`);
    if (x.isLight) mix(`L${x.color?.getHexString?.() ?? ""}${x.intensity}`);
  });
  return `${n}:${h}`;
}

interface Pending {
  /** The graph's mark before the state was handed over. */
  before: string;
  mood: Mood;
}

/** Until the viewer has committed what was handed over after `p.before` was taken (see the header),
 *  then two frames. Returns early on abort; throws after VIEWER_WAIT_MS. */
async function waitFor(handle: ViewerHandle, p: Pending, signal: AbortSignal): Promise<void> {
  const exposure = RIGS[p.mood].exposure;
  const t0 = performance.now();
  while (!(handle.gl.toneMappingExposure === exposure && markOf(handle) !== p.before)) {
    if (performance.now() - t0 > VIEWER_WAIT_MS) throw new Error("the viewer never showed the new scene");
    await sleep(POLL_MS);
    if (signal.aborted) return;
  }
  await nextFrame();
  await nextFrame();
}

const pad3 = (i: number) => String(i).padStart(3, "0");

interface Item {
  name: string;
  frame: DiveFrame;
}

function itemsOf(job: Job, from: number, to: number): Item[] {
  if (job === "welcome") {
    return [
      { name: "venue.png", frame: WELCOME_SHOTS.venue },
      ...WELCOME_SHOTS.designer.map((frame, k) => ({ name: `designer-${k + 1}.png`, frame })),
      { name: "supplier.png", frame: WELCOME_SHOTS.supplier },
    ];
  }
  const out: Item[] = [];
  for (let i = from; i <= to; i++) out.push({ name: `${pad3(i)}.png`, frame: diveAt(job, i) });
  return out;
}

const sizeOf = (job: Job) => (job === "welcome" ? WELCOME_SIZE : { w: FILM[job].w, h: FILM[job].h });

interface View {
  scene: Scene;
  settings: SceneSettings;
  zones: ResolvedZone[];
}

interface Built {
  key: string;
  json: string;
  scene: Scene;
  zones: ResolvedZone[];
}

function build(state: ShowcaseState): Built {
  const input = showcaseInput(state);
  const scene = buildScene(input);
  return { key: sceneKey(state), json: JSON.stringify(scene), scene, zones: input.plan.all };
}

/** The hidden viewer behind a memo: the tool re-renders on every progress line, the viewer only when
 *  its state does. */
const HiddenViewer = memo(function HiddenViewer({ view, onHandle }: { view: View; onHandle: (h: ViewerHandle | null) => void }) {
  return (
    <LazySceneViewer
      scene={view.scene}
      settings={view.settings}
      mode="author"
      author={false}
      viewpoints={NO_VIEWPOINTS}
      zones={view.zones}
      activeId={null}
      tour={null}
      playing={false}
      onHandle={onHandle}
      hidden
      compact
      className="h-full w-full"
    />
  );
});

export function DiveTool({ initial }: { initial: DiveToolInitial }) {
  const [job, setJob] = useState<Job>(initial.job ?? "wide");
  const [quality, setQuality] = useState<Quality>(initial.quality ?? "placeholder");
  const [from, setFrom] = useState(initial.from ?? 0);
  const [to, setTo] = useState(initial.to ?? FILM[initial.job === "tall" ? "tall" : "wide"].frames - 1);
  const [status, setStatus] = useState<Status>({ kind: "idle", text: "" });
  const [handle, setHandle] = useState<ViewerHandle | null>(null);

  // The built scene the viewer shows (null until the first build, made on the client only: building
  // primes the catalog cache, which must never happen in the server's render), and the last one built.
  const [view, setView] = useState<View | null>(null);
  const shown = useRef<View | null>(null);
  const built = useRef<Built | null>(null);
  useEffect(() => {
    const b = build(BARE);
    built.current = b;
    const v: View = { scene: b.scene, settings: { ...DEFAULT_SETTINGS, mood: BARE.mood }, zones: b.zones };
    shown.current = v;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first room is built once, after mount, on the client
    setView(v);
  }, []);

  const renderer = useRef<{ handle: ViewerHandle; r: ExportRenderer } | null>(null);
  /** Settles when the last run has fully unwound (its finally ran). */
  const settled = useRef<Promise<void>>(Promise.resolve());
  /** A state handed to the viewer whose commit was not yet seen (its run was cancelled mid-wait). */
  const unsettled = useRef<Pending | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const thumb = useRef<HTMLCanvasElement>(null);
  const autoDone = useRef(false);

  // The renderer goes with the handle it was made for, and with the page.
  useEffect(
    () => () => {
      ctrl.current?.abort();
      renderer.current?.r.dispose();
      renderer.current = null;
    },
    [handle],
  );

  const start = useCallback(async () => {
    if (ctrl.current || !handle) return;
    const ac = new AbortController();
    ctrl.current = ac;
    const { signal } = ac;
    // A cancelled run may still be unwinding (its finally disposes the renderer): this one starts after.
    const prev = settled.current;
    let release = () => {};
    settled.current = new Promise<void>((res) => (release = res));
    let failed = false;
    const say = (kind: Status["kind"], text: string) => {
      if (!signal.aborted) setStatus({ kind, text });
    };
    const size = sizeOf(job);
    const folder = job;
    const set: FilmSet | null = job === "welcome" ? null : job;
    try {
      await prev;
      if (signal.aborted) return;
      if (set) {
        const last = FILM[set].frames - 1;
        if (!(Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to <= last && from <= to)) throw new Error(`frames run 0..${last}, from ≤ to`);
      }
      const items = itemsOf(job, from, to);
      say("running", "Loading the renderer…");
      const m = await loadExport();
      if (signal.aborted) return;
      if (!renderer.current || renderer.current.handle !== handle) {
        renderer.current?.r.dispose();
        renderer.current = null;
        const r = await m.createExportRenderer(handle, size.w, size.h);
        if (signal.aborted) {
          r.dispose();
          return;
        }
        renderer.current = { handle, r };
      }
      const r = renderer.current.r;
      const own = () => {
        if (r.width !== size.w || r.height !== size.h) r.resize(size.w, size.h);
      };
      const comp = m.createCompositor();

      /** Hands the viewer `state` in `mood`, and returns once it has drawn them into its graph. */
      const show = async (state: ShowcaseState, mood: Mood) => {
        // A state handed over by a cancelled run whose wait never ended: the viewer commits it anyway
        // (it was set), so its wait is finished first — else `shown` would claim a room not yet drawn.
        if (unsettled.current) {
          try {
            await waitFor(handle, unsettled.current, signal);
          } catch (e) {
            unsettled.current = null;
            throw e;
          }
          if (signal.aborted) return;
          unsettled.current = null;
        }
        const key = sceneKey(state);
        const was = built.current;
        const now = shown.current;
        if (!was || !now) throw new Error("the viewer has no room yet");
        let target = was;
        if (key !== was.key) {
          const next = build(state);
          // The same room by another key (the walls' last millimetre): kept, not handed over again.
          target = next.json === was.json ? { ...was, key } : next;
          built.current = target;
        }
        if (now.scene === target.scene && now.settings.mood === mood) return;
        const before = markOf(handle);
        const next: View = { scene: target.scene, settings: now.settings.mood === mood ? now.settings : { ...now.settings, mood }, zones: target.zones };
        shown.current = next;
        unsettled.current = { before, mood };
        setView(next);
        try {
          await waitFor(handle, unsettled.current, signal);
        } catch (e) {
          // A wait that timed out is over: the next run must not wait on it again.
          unsettled.current = null;
          throw e;
        }
        if (signal.aborted) return;
        unsettled.current = null;
      };

      /** Draws `pose` and calls `read` in the same task as the last draw. */
      const draw = async (frame: DiveFrame, read: () => void) => {
        own();
        if (quality === "placeholder") {
          r.render(frame.pose);
          read();
          return;
        }
        const still = r.still(frame.pose);
        while (still.done < still.total) {
          own();
          still.step(STILL_DRAWS_PER_TASK);
          await nextTask();
          if (signal.aborted) return;
        }
        own();
        still.finish();
        read();
      };

      const t0 = performance.now();
      for (let k = 0; k < items.length; k++) {
        const { name, frame } = items[k];
        const at = `${folder}/${name} (${k + 1}/${items.length}) · phase ${frame.phase}${frame.lights > 0 && frame.lights < 1 ? ` · lights ${frame.lights.toFixed(2)}` : ""}`;
        say("running", `${at} · building`);
        await show(frame.state, frame.state.mood);
        if (signal.aborted) return;
        say("running", `${at} · drawing`);
        let out: HTMLCanvasElement | null = null;
        await draw(frame, () => {
          out = comp.frame(r.canvas, null, { copy: true });
        });
        if (signal.aborted) return;
        if (!out) throw new Error("nothing was drawn");
        const picture: HTMLCanvasElement = out;
        if (frame.lights > 0 && frame.lights < 1) {
          // The dissolve: the same pose lit, over the unlit one at the share of the lights.
          say("running", `${at} · drawing lit`);
          await show(frame.state, LIGHTS_ON_MOOD);
          if (signal.aborted) return;
          await draw(frame, () => {
            const g = picture.getContext("2d");
            if (!g) throw new Error("no 2D context");
            g.globalAlpha = frame.lights;
            g.drawImage(r.canvas, 0, 0);
            g.globalAlpha = 1;
          });
          if (signal.aborted) return;
        }
        const tc = thumb.current;
        if (tc) m.drawThumb(tc, picture);
        const blob = await m.canvasBlob(picture, "image/png");
        if (signal.aborted) return;
        const res = await fetch(`/api/dev/dive-frame?folder=${encodeURIComponent(folder)}&name=${encodeURIComponent(name)}`, { method: "POST", body: blob, signal });
        // The proxy answers a signed-out request with a redirect to /login (200 after following it).
        if (!res.ok || res.redirected) throw new Error(res.redirected ? "the sink redirected (signed out?) — sign in and run again" : `the sink answered ${res.status}`);
        if (signal.aborted) return;
        const per = (performance.now() - t0) / 1000 / (k + 1);
        say("running", `${at} · saved · ${per.toFixed(1)} s a frame`);
        await nextTask();
        if (signal.aborted) return;
      }
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      say("done", `Done: ${items.length} frame${items.length === 1 ? "" : "s"} → .dive-out/${folder}/ in ${secs} s`);
    } catch (e) {
      if (signal.aborted || isAbort(e)) return;
      failed = true;
      console.error("[dive] the run failed", e);
      setStatus({ kind: "failed", text: `Failed: ${e instanceof Error ? e.message : String(e)}` });
    } finally {
      // The live viewer back to its own camera's detail, lamps and rig after EVERY run. A finished run
      // keeps the renderer for the next (cached, see the header); a cancelled or failed one disposes it,
      // which hands the viewer back as well.
      const held = renderer.current;
      if (held && (signal.aborted || failed)) {
        held.r.dispose();
        renderer.current = null;
      }
      handle.setDetail(null);
      handle.relight(null);
      handle.rig(null);
      if (ctrl.current === ac) ctrl.current = null;
      release();
    }
  }, [handle, job, quality, from, to]);

  const cancel = useCallback(() => {
    ctrl.current?.abort();
    ctrl.current = null;
    setStatus({ kind: "idle", text: "Cancelled." });
  }, []);

  // The viewer is up: the URL's auto=1 presses Render once (from a task: a run's first status line is
  // not written inside this effect; the latch is set there too, so StrictMode's re-run still starts it).
  useEffect(() => {
    if (!handle || !initial.auto || autoDone.current) return;
    const t = window.setTimeout(() => {
      autoDone.current = true;
      void start();
    }, 0);
    return () => window.clearTimeout(t);
  }, [handle, initial.auto, start]);

  // The pencil plan (lib/showcase/pencil.ts): two SVG files, the wide and the tall, written to .dive-out/plan/.
  const writePlans = useCallback(async () => {
    setStatus({ kind: "running", text: "Writing the pencil plans…" });
    try {
      for (const set of ["wide", "tall"] as const) {
        const res = await fetch(`/api/dev/dive-frame?folder=plan&name=plan-${set}.svg`, { method: "POST", body: new Blob([pencilPlan(set)], { type: "image/svg+xml" }) });
        if (!res.ok || res.redirected) throw new Error(res.redirected ? "the sink redirected (signed out?) — sign in and run again" : `the sink answered ${res.status}`);
      }
      setStatus({ kind: "done", text: "Done: plan-wide.svg, plan-tall.svg → .dive-out/plan/" });
    } catch (e) {
      console.error("[dive] the plan failed", e);
      setStatus({ kind: "failed", text: `Failed: ${e instanceof Error ? e.message : String(e)}` });
    }
  }, []);

  const running = status.kind === "running";
  const film = job !== "welcome";
  const last = film ? FILM[job].frames - 1 : 0;
  const js = sizeOf(job);
  const k = Math.min(THUMB / js.w, THUMB / js.h);
  const thumbSize = { w: Math.round(js.w * k), h: Math.round(js.h * k) };

  return (
    <main dir="ltr" className="mx-auto flex max-w-3xl flex-col gap-4 p-6 text-sm text-ink">
      <h1 className="text-lg font-bold">Dive render tool (dev)</h1>
      <p className="text-muted">
        Renders the landing film&apos;s frames with the 3D export renderer and writes them to <code>.dive-out/&lt;job&gt;/</code>. Films: <code>NNN.png</code>; welcome:{" "}
        <code>venue.png</code>, <code>designer-1..3.png</code>, <code>supplier.png</code>.
      </p>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          Job
          <select
            className="rounded-md border border-border bg-surface px-2 py-1"
            value={job}
            disabled={running}
            onChange={(e) => {
              const j = e.target.value as Job;
              setJob(j);
              if (j !== "welcome") {
                setFrom(0);
                setTo(FILM[j].frames - 1);
              }
            }}
          >
            <option value="wide">wide (1920×1080)</option>
            <option value="tall">tall (1080×1920)</option>
            <option value="welcome">welcome (1600×2000)</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Quality
          <select className="rounded-md border border-border bg-surface px-2 py-1" value={quality} disabled={running} onChange={(e) => setQuality(e.target.value as Quality)}>
            <option value="placeholder">placeholder (one draw)</option>
            <option value="final">final (photo still)</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          From
          <input
            type="number"
            className="w-24 rounded-md border border-border bg-surface px-2 py-1"
            min={0}
            max={last}
            value={from}
            disabled={running || !film}
            onChange={(e) => setFrom(Math.trunc(Number(e.target.value)))}
          />
        </label>
        <label className="flex flex-col gap-1">
          To
          <input
            type="number"
            className="w-24 rounded-md border border-border bg-surface px-2 py-1"
            min={0}
            max={last}
            value={to}
            disabled={running || !film}
            onChange={(e) => setTo(Math.trunc(Number(e.target.value)))}
          />
        </label>
        {running ? (
          <button type="button" className="rounded-md border border-border px-4 py-1.5 font-semibold" onClick={cancel}>
            Cancel
          </button>
        ) : (
          <button type="button" className="rounded-md bg-accent px-4 py-1.5 font-semibold text-white disabled:opacity-40" disabled={!handle} onClick={() => void start()}>
            Render
          </button>
        )}
        <button type="button" className="rounded-md border border-border px-4 py-1.5 font-semibold disabled:opacity-40" disabled={running} onClick={() => void writePlans()}>
          Plan SVG
        </button>
      </div>
      <p id="dive-status" data-status={status.kind} role="status" className={status.kind === "failed" ? "font-semibold text-alert-ink" : "text-ink-soft"}>
        {status.text || (handle ? "Ready." : "Loading the viewer…")}
      </p>
      <canvas ref={thumb} width={thumbSize.w} height={thumbSize.h} className="self-start rounded-md border border-border bg-inset" style={{ width: thumbSize.w, height: thumbSize.h }} />
      {/* The room the export renderer draws from: mounted, never shown. */}
      <div className="h-[180px] w-[320px] overflow-hidden opacity-0" aria-hidden>
        {view && <HiddenViewer view={view} onHandle={setHandle} />}
      </div>
    </main>
  );
}
