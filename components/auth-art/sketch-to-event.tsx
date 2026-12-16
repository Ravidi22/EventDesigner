import type { CSSProperties, ReactNode } from "react";

// Board 1b of the sign-in redesign (claude.ai/design "Login Redesign", 2026-12-09): "from sketch to
// event" on paper. A hall is drawn in pencil — the walls, the stage, the dance floor, twenty round
// tables as dashed circles — and then the event is wiped in over it from the reading edge, the same
// hall dressed: linen on the tables, chairs set, light on the floor, a flower on every table. A plum
// scan line carries the wipe. FIG. 01 / FIG. 02 under the frame name the two states.
//
// Pure SVG and CSS (the ev-* keyframes in app/globals.css), one 10 s loop. Every element's RESTING
// style is the finished picture, so with reduced motion (the animations switched off there) it
// shows the dressed event and stands still — DESIGN.md: "the illustration stops on the finished
// frame". Decorative: aria-hidden, the form beside it says everything.

const DUR = 10;
const EASE = "cubic-bezier(.22,1,.36,1)";

/** Twenty rounds: four columns of four either side of the dance floor, and a row of four in front. */
const TABLES: [number, number][] = (() => {
  const t: [number, number][] = [];
  [80, 160, 400, 480].forEach((x) => [165, 255, 345, 435].forEach((y) => t.push([x, y])));
  [130, 230, 330, 430].forEach((x) => t.push([x, 540]));
  return t;
})();

const anim = (name: string, delay: number, ease = EASE): CSSProperties => ({
  animation: `${name} ${DUR}s ${ease} ${delay}s infinite both`,
});

/** A pencil line drawn on: pathLength 1 so one dash covers any shape. */
const drawn = (delay: number) => ({
  pathLength: 1,
  strokeDasharray: 1,
  className: "ev-anim",
  style: anim("ev-draw", delay, "ease-in-out"),
});

function chairs(x: number, y: number, key: string): ReactNode[] {
  return Array.from({ length: 8 }, (_, k) => {
    const a = (k * Math.PI) / 4;
    return <circle key={`${key}c${k}`} cx={x + 32 * Math.cos(a)} cy={y + 32 * Math.sin(a)} r={4.5} fill="var(--color-ink-soft)" />;
  });
}

/** The hall, in pencil — FIG. 01. */
function Sketch() {
  return (
    <svg viewBox="0 0 560 640" className="h-full w-full overflow-visible">
      <rect x={20} y={20} width={520} height={600} rx={6} fill="none" stroke="var(--color-muted)" strokeWidth={1.5} {...drawn(0)} />
      <rect x={170} y={40} width={220} height={56} rx={4} fill="none" stroke="var(--color-muted)" strokeWidth={1.2} {...drawn(0.25)} />
      <rect x={210} y={240} width={140} height={140} fill="none" stroke="var(--color-muted)" strokeWidth={1.2} {...drawn(0.5)} />
      {TABLES.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={22}
          fill="none"
          stroke="var(--color-faint)"
          strokeWidth={1}
          strokeDasharray="3 3"
          className="ev-anim"
          style={anim("ev-sketch", 0.6 + i * 0.07)}
        />
      ))}
    </svg>
  );
}

/** The same hall dressed — FIG. 02. Ink lines, linen rounds with their chairs, the stage and the
 *  floor laid, warm light on the floor and a plum flower on every table. */
function Dressed() {
  return (
    <svg viewBox="0 0 560 640" className="h-full w-full overflow-visible">
      <defs>
        <radialGradient id="ste-glow">
          <stop offset={0} stopColor="var(--color-gold)" stopOpacity={0.55} />
          <stop offset={1} stopColor="var(--color-gold)" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={20} y={20} width={520} height={600} rx={6} fill="var(--color-canvas)" stroke="var(--color-ink)" strokeWidth={2.5} />
      <circle cx={280} cy={310} r={250} fill="url(#ste-glow)" />
      <rect x={170} y={40} width={220} height={56} rx={4} fill="var(--color-tray)" stroke="var(--color-ink)" strokeWidth={1.2} />
      <rect x={210} y={240} width={140} height={140} fill="var(--color-accent-wash)" stroke="var(--color-ink)" strokeWidth={1.2} />
      {TABLES.map(([x, y], i) => (
        <g key={i}>
          {chairs(x, y, `t${i}`)}
          <circle cx={x} cy={y} r={22} fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth={1} />
          <circle cx={x} cy={y} r={5} fill="var(--color-accent)" />
        </g>
      ))}
    </svg>
  );
}

export function SketchToEvent() {
  return (
    <div aria-hidden className="flex h-full flex-col gap-3.5">
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-md bg-tray">
        <div className="aspect-[460/526] h-[min(526px,80%)]">
          <Sketch />
        </div>
        {/* The event, wiped in from the reading edge over the sketch. */}
        <div className="ev-anim absolute inset-0 flex items-center justify-center bg-inset-border" style={anim("ev-wipe", 0)}>
          <div className="aspect-[460/526] h-[min(526px,80%)]">
            <Dressed />
          </div>
        </div>
        <div
          className="ev-anim ev-scan absolute inset-y-0 -ms-px w-0.5 bg-accent"
          style={{ animation: `ev-scan ${DUR}s linear 0s infinite both` }}
        />
      </div>
      <div dir="ltr" className="fig flex justify-between">
        <span>FIG. 01 — HALL SKETCH</span>
        <span>FIG. 02 — THE EVENT</span>
      </div>
    </div>
  );
}
