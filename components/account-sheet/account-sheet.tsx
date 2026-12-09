"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  ACTS,
  OPEN_ACT,
  POSES,
  REST_ACT,
  TOUR_MS,
  VIEW_H,
  VIEW_W,
  drawPose,
  mixPose,
  sheetColours,
  tourAt,
  type Frame,
  type Pose,
} from "./figure";
import { markSheetSeen, sheetSeen } from "./seen";

// The account screens' brand moment: a drawing sheet whose one table goes from the blueprint to the
// side view to the standing product to its details, through one camera (./figure.ts), and whose
// title strip names each sheet as it comes. The strip's sheet numbers are also the control: four
// buttons that turn the drawing to a view.
//
// Motion (DESIGN.md — Motion): the tour plays ONCE per tab (~10s), then the sheet rests on the
// standing table and the pointer turns it a little on a spring. A second account screen in the same
// tab opens on the plan and only lets the table stand up. Nothing loops. Under reduced motion there
// is no tour and no spring: the sheet rests, and the buttons switch views at once. The server draws
// the plan, so the sheet is whole before any script runs.
//
// React draws the figure ONCE (FigureSvg is memo with no changing props); after that every frame is
// written to the DOM directly — path data, paint order, colours as CSS variables — so a frame costs
// no render. That is the canvas's rule too (.claude/rules/plan-canvas.md): never put a moving view
// in React state.

const first: Frame = drawPose(POSES[OPEN_ACT]);
const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;

export function AccountSheet() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [act, setAct] = useState(OPEN_ACT);
  // The engine lives in the effect; the buttons reach it through this ref.
  const goRef = useRef<(n: number) => void>(() => {});
  // Whether this tab saw the tour, decided ONCE: React runs a development effect twice, and the
  // second run must not read the mark the first one wrote.
  const replayRef = useRef<boolean | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const svg = root.querySelector<SVGSVGElement>("svg[data-figure]");
    const fig = svg?.querySelector<SVGGElement>("g[data-parts]");
    if (!svg || !fig) return;
    const nodes = new Map<string, SVGPathElement>();
    fig.querySelectorAll<SVGPathElement>("path[data-id]").forEach((p) => nodes.set(p.dataset.id!, p));
    const dimNodes = [...root.querySelectorAll<SVGGElement>("g[data-dim]")];
    const dimFigures = [...root.querySelectorAll<HTMLElement>("[data-dim-figure]")];
    const leaders = [...root.querySelectorAll<SVGPathElement>("path[data-leader]")];
    const labels = [...root.querySelectorAll<HTMLElement>("[data-callout]")];

    let order = "";
    let shownAct = OPEN_ACT;
    const paint = (pose: Pose, a: number) => {
      const frame = drawPose(pose);
      // Paint order: re-append only when it changed.
      const key = frame.parts.map((p) => p.id).join(",");
      for (const part of frame.parts) {
        const el = nodes.get(part.id);
        if (!el) continue;
        el.setAttribute("d", part.d);
        if (el.dataset.c !== part.cls) el.dataset.c = part.cls;
      }
      if (key !== order) {
        order = key;
        for (const part of frame.parts) {
          const el = nodes.get(part.id);
          if (el) fig.appendChild(el);
        }
      }
      const c = sheetColours(pose.ink);
      root.style.setProperty("--sh-ground", c.ground);
      root.style.setProperty("--sh-line", c.line);
      root.style.setProperty("--sh-hi", c.hi);
      root.style.setProperty("--sh-frame", c.frame);
      root.style.setProperty("--sh-soft", String(c.soft));
      root.style.setProperty("--sh-dim", String(c.dim));
      frame.dims.forEach((d, i) => {
        const g = dimNodes[i];
        const f = dimFigures[i];
        if (!g || !f) return;
        g.querySelector("[data-line]")?.setAttribute("d", `M${d.a[0]} ${d.a[1]}L${d.b[0]} ${d.b[1]}`);
        g.querySelector("[data-ext]")?.setAttribute(
          "d",
          d.vertical
            ? `M${d.fromA[0]} ${d.fromA[1]}L${d.a[0] - 6} ${d.a[1]}M${d.fromB[0]} ${d.fromB[1]}L${d.b[0] - 6} ${d.b[1]}`
            : `M${d.fromA[0]} ${d.fromA[1]}L${d.a[0]} ${d.a[1] - 6}M${d.fromB[0]} ${d.fromB[1]}L${d.b[0]} ${d.b[1] - 6}`,
        );
        g.querySelector("[data-ticks]")?.setAttribute(
          "d",
          [d.a, d.b].map((q) => `M${q[0] - 5} ${q[1] + 5}L${q[0] + 5} ${q[1] - 5}`).join(""),
        );
        g.style.opacity = String(d.shown);
        f.style.opacity = String(d.shown);
        f.style.left = pct(d.figure[0], VIEW_W);
        f.style.top = pct(d.figure[1], VIEW_H);
      });
      frame.callouts.forEach((co, i) => {
        const line = leaders[i];
        const label = labels[i];
        if (!line || !label) return;
        const end = co.text[0] + (co.side === "left" ? -18 : 18);
        line.setAttribute("d", `M${co.at[0]} ${co.at[1]}L${co.text[0]} ${co.text[1]}L${end} ${co.text[1]}`);
        line.style.opacity = String(pose.detail);
        label.style.opacity = String(pose.detail);
        label.style.left = pct(end, VIEW_W);
        label.style.top = pct(co.text[1], VIEW_H);
      });
      if (a !== shownAct) {
        shownAct = a;
        setAct(a);
      }
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (replayRef.current === null) {
      replayRef.current = sheetSeen();
      markSheetSeen();
    }
    const replay = replayRef.current;

    // Where the drawing is: a tour, a move to a chosen act, or at rest under the pointer's turn.
    let mode: "tour" | "move" | "rest" = "rest";
    let started = 0;
    let from: Pose = POSES[OPEN_ACT];
    let target = OPEN_ACT;
    let base: Pose = POSES[OPEN_ACT];
    const MOVE_MS = 1300;
    // The pointer's turn: a spring on the azimuth (k 100, c 18).
    let turn = 0;
    let turnV = 0;
    let turnTo = 0;
    let raf = 0;
    let last = 0;

    const current = (now: number): { pose: Pose; act: number } => {
      if (mode === "tour") {
        const r = tourAt(now - started);
        return r;
      }
      if (mode === "move") {
        const f = Math.min(1, (now - started) / MOVE_MS);
        return { pose: mixPose(from, POSES[target], f), act: f < 0.5 ? shownAct : target };
      }
      return { pose: base, act: target };
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      let moving = false;
      const { pose, act: a } = current(now);
      if (mode === "tour") {
        if (now - started >= TOUR_MS) {
          mode = "rest";
          base = POSES[REST_ACT];
          target = REST_ACT;
        } else moving = true;
      } else if (mode === "move") {
        if (now - started >= MOVE_MS) {
          mode = "rest";
          base = POSES[target];
        } else moving = true;
      }
      // The spring only answers once the drawing has come to rest.
      const want = mode === "rest" ? turnTo : 0;
      const acc = 100 * (want - turn) - 18 * turnV;
      turnV += acc * dt;
      turn += turnV * dt;
      if (Math.abs(want - turn) > 0.01 || Math.abs(turnV) > 0.01) moving = true;
      else turn = want;
      paint(turn ? { ...pose, az: pose.az + turn } : pose, a);
      if (moving) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    goRef.current = (n: number) => {
      const now = performance.now();
      if (reduced) {
        mode = "rest";
        target = n;
        base = POSES[n];
        paint(base, n);
        return;
      }
      from = current(now).pose;
      target = n;
      mode = "move";
      started = now;
      wake();
    };

    const onMove = (e: PointerEvent) => {
      if (reduced || e.pointerType === "touch") return;
      const r = root.getBoundingClientRect();
      turnTo = ((e.clientX - r.left) / r.width - 0.5) * 16;
      wake();
    };
    const onLeave = () => {
      turnTo = 0;
      wake();
    };
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave);

    if (reduced) {
      target = REST_ACT;
      base = POSES[REST_ACT];
      paint(base, REST_ACT);
    } else if (replay) {
      // Seen in this tab already: the table only stands up, from the plan the server drew.
      window.setTimeout(() => goRef.current(REST_ACT), 300);
    } else {
      mode = "tour";
      started = performance.now();
      wake();
    }

    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      goRef.current = () => {};
    };
  }, []);

  const info = ACTS[act];
  return (
    <div ref={rootRef} className="acct-sheet flex h-full flex-col p-4" style={sheetVars(POSES[OPEN_ACT].ink)}>
      <div className="flex min-h-0 flex-1 flex-col border border-[var(--sh-frame)]">
        <div className="relative min-h-0 flex-1 overflow-hidden" style={{ containerType: "size" }}>
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ width: `min(100cqw, calc(100cqh * ${VIEW_W} / ${VIEW_H}))`, aspectRatio: `${VIEW_W} / ${VIEW_H}` }}
          >
            <svg
              data-figure
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              className="absolute inset-0 h-full w-full overflow-visible"
              role="img"
              aria-label="שולחן עגול ערוך לעשרה, בשרטוט קו: תוכנית, חזית, תלת־ממד ופרטים"
            >
              <FigureSvg />
              {first.dims.map((d) => (
                <g key={d.id} data-dim style={{ opacity: d.shown }}>
                  <path data-ext data-c="guide" />
                  <path data-line data-c="cr" d={`M${d.a[0]} ${d.a[1]}L${d.b[0]} ${d.b[1]}`} />
                  <path data-ticks data-c="sil" />
                </g>
              ))}
              {first.callouts.map((c) => (
                <path key={c.id} data-leader data-c="cr" style={{ opacity: 0 }} />
              ))}
            </svg>
            {first.dims.map((d) => (
              <span
                key={d.id}
                data-dim-figure
                dir="ltr"
                className={`absolute -translate-x-1/2 -translate-y-1/2 bg-[var(--sh-ground)] px-1.5 font-mono text-xs text-[var(--sh-line)] ${
                  d.vertical ? "-rotate-90" : ""
                }`}
                style={{ left: pct(d.figure[0], VIEW_W), top: pct(d.figure[1], VIEW_H), opacity: d.shown }}
              >
                {d.value}
              </span>
            ))}
            {first.callouts.map((c) => (
              <span
                key={c.id}
                data-callout
                className={`absolute -translate-y-1/2 bg-[var(--sh-ground)] px-1.5 py-0.5 text-[13px] whitespace-nowrap text-[var(--sh-line)] ${
                  c.side === "left" ? "-translate-x-full" : ""
                }`}
                style={{ opacity: 0 }}
              >
                {c.label}
              </span>
            ))}
          </div>
        </div>

        {/* The title strip, as on the product's printed sheet (app/(app)/outputs/sheet-frame.tsx). */}
        <div className="grid grid-cols-[0.8fr_2fr_1fr_1.6fr] border-t border-[var(--sh-frame)] text-[var(--sh-line)]">
          <Cell label="סטודיו">
            <span dir="ltr" className="wordmark text-[17px]">
              Eve.
            </span>
          </Cell>
          <Cell label="גיליון">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium whitespace-nowrap" aria-live="polite">
                {info.name}
              </span>
              <div className="flex gap-1" role="group" aria-label="מעבר בין הגיליונות">
                {ACTS.map((a, i) => (
                  <button
                    key={a.name}
                    type="button"
                    aria-pressed={act === i}
                    aria-label={`גיליון ${i + 1}: ${a.name}`}
                    title={a.name}
                    onClick={() => goRef.current(i)}
                    className={`h-7 w-7 rounded-[2px] border font-mono text-xs transition-colors focus-visible:outline-offset-1 ${
                      act === i
                        ? "border-[var(--sh-line)] bg-[var(--sh-line)] text-[var(--sh-ground)]"
                        : "border-[var(--sh-frame)] text-[var(--sh-line)] hover:border-[var(--sh-line)]"
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            </div>
          </Cell>
          <Cell label="קנה מידה">
            <span className="font-mono text-sm" dir="ltr">
              {info.scale}
            </span>
          </Cell>
          <Cell label="שולחן 7">
            <span className="text-sm font-medium">{info.fact}</span>
            <span className="text-xs opacity-75">{info.sub}</span>
          </Cell>
        </div>
      </div>
    </div>
  );
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col justify-center gap-0.5 border-s border-[var(--sh-frame)] px-4 py-2.5 first:border-s-0">
      <span className="text-[11px] font-medium opacity-75">{label}</span>
      {children}
    </div>
  );
}

function sheetVars(ink: number): React.CSSProperties {
  const c = sheetColours(ink);
  return {
    "--sh-ground": c.ground,
    "--sh-line": c.line,
    "--sh-hi": c.hi,
    "--sh-frame": c.frame,
    "--sh-soft": c.soft,
    "--sh-dim": c.dim,
    background: "var(--sh-ground)",
  } as React.CSSProperties;
}

/** The figure's paths, drawn once at the opening pose. After mount the sheet's engine owns them. */
const FigureSvg = memo(function FigureSvg() {
  return (
    <g data-parts>
      {first.parts.map((p) => (
        <path key={p.id} data-id={p.id} data-c={p.cls} data-fill={p.fill ? "" : undefined} d={p.d} />
      ))}
    </g>
  );
});
