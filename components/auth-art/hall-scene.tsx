"use client";

import { useEffect, useRef } from "react";

// Board 2b of the sign-in redesign (claude.ai/design "Login Redesign" → hall-scene.js, 2026-12-09):
// a garden hall with a rounded apse comes alive. The walls are drawn in pencil, a serpentine
// imperial table and the ceremony's rows are sketched, the ink and the linen fill in — and then the
// camera tilts: the walls and the columns rise, flowers bloom along the table and round the
// chuppah, and strings of light come on overhead. Counters read seats, arrangements and bulbs as
// they appear; the pointer moves the camera. 16 s, one loop.
//
// Built once, imperatively, into its own <div> and driven by requestAnimationFrame: hundreds of SVG
// nodes change every frame, which is exactly what React state must never carry (the same reason
// PlanCanvas keeps its camera in refs). Nothing here re-renders. CSS 3D transforms do the tilt —
// stacked SVG layers at different translateZ — so there is no WebGL to load on a sign-in page.
//
// Reduced motion: the loop stops on the finished room (t = 10 s) and the pointer does nothing.
// Decorative: aria-hidden.

type Palette = {
  bg: string;
  floor: string;
  ink: string;
  soft: string;
  pencil: string;
  line: string;
  linen: string;
  chair: string;
  plum: string;
  plum2: string;
  gold: string;
  shadow: string;
  glow: string;
};

// The design's two palettes — the Paper & Ink values, literal because they are written into SVG
// attributes (a var() cannot be an attribute value).
const THEMES: Record<"light" | "dark", Palette> = {
  light: {
    bg: "#ebe6dc",
    floor: "#f6f3ee",
    ink: "#1d1a16",
    soft: "#5c564d",
    pencil: "#8a8378",
    line: "#3d3832",
    linen: "#fbf9f5",
    chair: "#3d3832",
    plum: "oklch(0.5 0.16 330)",
    plum2: "oklch(0.62 0.12 330)",
    gold: "oklch(0.78 0.11 80)",
    shadow: "rgba(40,30,20,.35)",
    glow: "oklch(0.80 0.10 80)",
  },
  dark: {
    bg: "#1c1915",
    floor: "#24201b",
    ink: "#f2ede4",
    soft: "#a39b8e",
    pencil: "#6f685e",
    line: "#cfc7ba",
    linen: "#3a342d",
    chair: "#cfc7ba",
    plum: "oklch(0.74 0.11 330)",
    plum2: "oklch(0.58 0.12 330)",
    gold: "oklch(0.86 0.10 85)",
    shadow: "rgba(0,0,0,.7)",
    glow: "oklch(0.86 0.10 85)",
  },
};

const NS = "http://www.w3.org/2000/svg";
const WALL = "M60,160 C60,40 540,40 540,160 L540,640 L60,640 Z";
const LOOP = 16;
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const eio = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eout = (x: number) => 1 - Math.pow(1 - x, 3);

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (parent) parent.appendChild(e);
  return e;
}

type Pt = [number, number];
const pathD = (pts: Pt[]) => "M" + pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" L");

/** The serpentine table's spine, its normals and its running length. */
function tablePath() {
  const pts: Pt[] = [];
  for (let i = 0; i <= 90; i++) {
    const s = i / 90;
    pts.push([300 + 150 * Math.sin(s * Math.PI * 1.6 - 0.3), 300 + 290 * s]);
  }
  const nrm: Pt[] = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  });
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, nrm, len, total: len[len.length - 1] };
}

/** Builds the scene into `host` and runs it. Returns the teardown. */
function mount(host: HTMLDivElement, th: Palette, speed: number): () => void {
  host.textContent = "";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const root = document.createElement("div");
  root.style.cssText = `position:absolute;inset:0;overflow:hidden;background:${th.bg};perspective:1700px;perspective-origin:50% 42%`;
  host.appendChild(root);
  const stage = document.createElement("div");
  stage.style.cssText =
    // ltr: the plan's captions are Latin. In the page's own direction "24.00 M" read "M 24.00" and the
    // hall's name ran off the frame.
    "position:absolute;left:50%;top:50%;width:600px;height:700px;direction:ltr;transform-style:preserve-3d;will-change:transform";
  root.appendChild(stage);

  const layers: { s: SVGSVGElement; z: number }[] = [];
  const layer = (z: number, extra = "") => {
    const s = el("svg", { viewBox: "0 0 600 700", width: 600, height: 700 });
    s.style.cssText = "position:absolute;inset:0;overflow:visible;" + extra;
    stage.appendChild(s);
    layers.push({ s, z });
    return s;
  };
  const tp = tablePath();

  // The floor: the hall's outline in pencil, then in ink, its dimensions, a warm pool of light.
  const F = layer(0);
  const defs = el("defs", {}, F);
  const g = el("radialGradient", { id: "hs-glow" }, defs);
  el("stop", { offset: 0, "stop-color": th.glow, "stop-opacity": 0.55 }, g);
  el("stop", { offset: 1, "stop-color": th.glow, "stop-opacity": 0 }, g);
  const floorFill = el("path", { d: WALL, fill: th.floor }, F);
  const glow = el("ellipse", { cx: 300, cy: 420, rx: 260, ry: 240, fill: "url(#hs-glow)" }, F);
  const wallP = el("path", { d: WALL, fill: "none", stroke: th.pencil, "stroke-width": 1.3, pathLength: 1, "stroke-dasharray": 1 }, F);
  const wallI = el("path", { d: WALL, fill: "none", stroke: th.ink, "stroke-width": 3.2 }, F);
  const dims = el("g", { stroke: th.pencil, "stroke-width": 0.8, fill: th.soft, "font-size": 10, "letter-spacing": 2 }, F);
  dims.style.fontFamily = "var(--font-grotesk), monospace";
  el("line", { x1: 60, y1: 672, x2: 540, y2: 672 }, dims);
  el("line", { x1: 60, y1: 664, x2: 60, y2: 680 }, dims);
  el("line", { x1: 540, y1: 664, x2: 540, y2: 680 }, dims);
  el("text", { x: 300, y: 690, "text-anchor": "middle", stroke: "none" }, dims).textContent = "24.00 M";
  el("line", { x1: 30, y1: 160, x2: 30, y2: 640 }, dims);
  el("line", { x1: 22, y1: 160, x2: 38, y2: 160 }, dims);
  el("line", { x1: 22, y1: 640, x2: 38, y2: 640 }, dims);
  el("text", { x: 0, y: 0, "text-anchor": "middle", stroke: "none", transform: "translate(18 400) rotate(-90)" }, dims).textContent =
    "21.50 M";
  el("text", { x: 60, y: 22, stroke: "none" }, dims).textContent = "HALL A — GARDEN WING · 1:100";
  for (let i = 0; i < 9; i++) el("line", { x1: 60 + i * 60, y1: 668, x2: 60 + i * 60, y2: 676 }, dims);

  // The table's shadow, once the room stands up.
  const shadowLayer = layer(0, "filter:blur(7px)");
  const shadowG = el("g", { transform: "translate(10 14)", fill: th.shadow, stroke: th.shadow }, shadowLayer);
  el("path", { d: pathD(tp.pts), fill: "none", "stroke-width": 26, "stroke-linecap": "round" }, shadowG);
  el("rect", { x: 210, y: 612, width: 180, height: 16, rx: 8 }, shadowG);

  // The walls rising: ghosts of the outline at stepped heights.
  const ghosts: SVGPathElement[] = [];
  for (let i = 1; i <= 5; i++) {
    const L = layer(i * 14);
    ghosts.push(el("path", { d: WALL, fill: "none", stroke: th.line, "stroke-width": i === 5 ? 1.6 : 0.8 }, L));
  }
  // The columns, stacked rings.
  const COLS: Pt[] = [
    [88, 240],
    [88, 420],
    [88, 590],
    [512, 240],
    [512, 420],
    [512, 590],
  ];
  const cols: SVGGElement[] = [];
  for (let i = 0; i < 10; i++) {
    const L = layer(i * 8);
    const grp = el("g", {}, L);
    COLS.forEach(([x, y]) =>
      el(
        "circle",
        {
          cx: x,
          cy: y,
          r: 8,
          fill: i === 9 ? th.ink : "none",
          stroke: i === 0 ? th.pencil : th.line,
          "stroke-width": i === 0 ? 1.2 : 0.7,
        },
        grp,
      ),
    );
    cols.push(grp);
  }

  // The furniture: the imperial table, its chairs, the ceremony's rows, the lounges and the bar.
  const U = layer(16);
  const off = (k: number): Pt[] => tp.pts.map((p, i) => [p[0] + tp.nrm[i][0] * k, p[1] + tp.nrm[i][1] * k]);
  const tSk = [8, -8].map((k) =>
    el("path", { d: pathD(off(k)), fill: "none", stroke: th.pencil, "stroke-width": 1.1, pathLength: 1, "stroke-dasharray": 1 }, U),
  );
  const tOut = el("path", { d: pathD(tp.pts), fill: "none", stroke: th.line, "stroke-width": 18, "stroke-linecap": "round" }, U);
  const tIn = el("path", { d: pathD(tp.pts), fill: "none", stroke: th.linen, "stroke-width": 15.5, "stroke-linecap": "round" }, U);
  const chairs: { c: SVGCircleElement; a: number; r: number }[] = [];
  for (let s = 6; s < tp.total - 6; s += 11) {
    const i = tp.len.findIndex((v) => v >= s);
    const p = tp.pts[i];
    const n = tp.nrm[i];
    [1, -1].forEach((side) => {
      const c = el("circle", { cx: p[0] + n[0] * 17 * side, cy: p[1] + n[1] * 17 * side, r: 0, "stroke-width": 0.9 }, U);
      chairs.push({ c, a: 2.7 + (s / tp.total) * 1.9, r: 4 });
    });
  }
  const cx = 300;
  const cy = 152;
  let k = 0;
  [62, 82, 102].forEach((R) => {
    for (let ang = 28; ang <= 152; ang += 11) {
      if (ang > 82 && ang < 98) continue;
      const rad = (ang * Math.PI) / 180;
      const c = el("circle", { cx: cx + R * Math.cos(rad), cy: cy + R * Math.sin(rad), r: 0, "stroke-width": 0.9 }, U);
      chairs.push({ c, a: 2.2 + k++ * 0.02, r: 3.6 });
    }
  });
  const blocks: SVGRectElement[] = [];
  const block = (x: number, y: number, w: number, h: number, rx: number) =>
    blocks.push(el("rect", { x, y, width: w, height: h, rx, "stroke-width": 1 }, U));
  block(210, 612, 180, 16, 8);
  block(420, 560, 70, 18, 5);
  block(500, 520, 18, 70, 5);
  block(440, 592, 30, 30, 15);
  block(110, 300, 18, 70, 5);
  block(128, 352, 60, 18, 5);
  block(140, 310, 28, 28, 14);

  // The flowers: along the table, and a ring round the chuppah.
  const FL = layer(36);
  const flowers: { cs: { c: SVGCircleElement; r: number }[]; a: number }[] = [];
  const bloom = (x: number, y: number, big: boolean, a: number) => {
    const grp = el("g", {}, FL);
    const parts: [number, number, number, string][] = [[0, 0, big ? 6 : 4.6, th.plum]];
    for (let j = 0; j < 5; j++) {
      const an = j * 1.2566 + x;
      parts.push([Math.cos(an) * (big ? 7 : 5.5), Math.sin(an) * (big ? 7 : 5.5), big ? 3.6 : 2.8, th.plum2]);
    }
    const cs = parts.map(([dx, dy, r, f]) => ({ c: el("circle", { cx: x + dx, cy: y + dy, r: 0, fill: f }, grp), r }));
    flowers.push({ cs, a });
  };
  let fi = 0;
  for (let s = 40; s < tp.total - 20; s += 62) {
    const i = tp.len.findIndex((v) => v >= s);
    bloom(tp.pts[i][0], tp.pts[i][1], false, 6.6 + fi++ * 0.08);
  }
  for (let j = 0; j < 16; j++) {
    const an = (j / 16) * Math.PI * 2;
    bloom(cx + Math.cos(an) * 27, cy + Math.sin(an) * 27, j % 2 === 0, 6.3 + j * 0.03);
  }

  // The strings of light, high overhead.
  const LI = layer(120);
  const strings: SVGPathElement[] = [];
  const bulbs: { b: SVGCircleElement; halo: SVGCircleElement; a: number; ph: number }[] = [];
  [215, 335, 455, 570].forEach((y, si) => {
    const sag = 26;
    strings.push(
      el("path", { d: `M60,${y} Q300,${y + sag} 540,${y}`, fill: "none", stroke: th.line, "stroke-width": 0.7, pathLength: 1, "stroke-dasharray": 1 }, LI),
    );
    for (let j = 1; j < 16; j++) {
      const u = j / 16;
      const x = 60 + 480 * u;
      const yy = y + 2 * sag * u * (1 - u);
      const halo = el("circle", { cx: x, cy: yy, r: 0, fill: th.gold, opacity: 0.25 }, LI);
      const b = el("circle", { cx: x, cy: yy, r: 0, fill: th.gold }, LI);
      bulbs.push({ b, halo, a: 7.4 + si * 0.18 + j * 0.02, ph: j * 1.7 + si });
    }
  });

  // The HUD: three counters and LIVE PLAN at the top, the three phases and a progress rule below.
  const hud = document.createElement("div");
  hud.dir = "rtl";
  hud.style.cssText = `position:absolute;inset:0;pointer-events:none;font-family:var(--font-assistant),system-ui,sans-serif;color:${th.ink}`;
  root.appendChild(hud);
  const top = document.createElement("div");
  top.style.cssText = "position:absolute;top:24px;right:28px;left:28px;display:flex;gap:32px;align-items:flex-start";
  hud.appendChild(top);
  const counter = (label: string) => {
    const w = document.createElement("div");
    w.style.cssText = "display:flex;flex-direction:column;gap:4px";
    const n = document.createElement("span");
    n.style.cssText = `font-family:var(--font-grotesk),monospace;font-size:28px;line-height:1;font-variant-numeric:tabular-nums;color:${th.ink}`;
    n.textContent = "000";
    const l = document.createElement("span");
    l.style.cssText = `font-size:12px;font-weight:600;color:${th.soft}`;
    l.textContent = label;
    w.append(n, l);
    top.appendChild(w);
    return n;
  };
  const cSeats = counter("מושבים");
  const cFlow = counter("סידורי פרחים");
  const cLights = counter("נורות");
  const tag = document.createElement("span");
  tag.dir = "ltr";
  tag.style.cssText = `margin-inline-start:auto;font-family:var(--font-grotesk),monospace;font-size:11px;letter-spacing:3px;color:${th.soft}`;
  tag.textContent = "LIVE PLAN";
  top.appendChild(tag);
  const bot = document.createElement("div");
  bot.style.cssText = "position:absolute;bottom:22px;right:28px;left:28px;display:flex;flex-direction:column;gap:12px";
  hud.appendChild(bot);
  const row = document.createElement("div");
  row.style.cssText = "display:flex;gap:28px";
  bot.appendChild(row);
  const phases = ["סקיצה", "תכנית", "מרחב"].map((t, i) => {
    const s = document.createElement("span");
    s.style.cssText = "display:flex;gap:8px;align-items:baseline;font-size:15px;font-weight:700;transition:opacity .4s";
    const num = document.createElement("span");
    num.style.cssText = `font-family:var(--font-grotesk),monospace;font-size:11px;letter-spacing:2px;font-weight:500;color:${th.plum}`;
    num.textContent = `0${i + 1}`;
    s.append(num, t);
    row.appendChild(s);
    return s;
  });
  const track = document.createElement("div");
  track.style.cssText = `height:1.5px;background:${th.pencil}40;position:relative;overflow:hidden`;
  const bar = document.createElement("div");
  bar.style.cssText = `position:absolute;top:0;bottom:0;right:0;background:${th.ink}`;
  track.appendChild(bar);
  bot.appendChild(track);

  // The camera follows the pointer, eased.
  let base = 1;
  let mx = 0;
  let my = 0;
  let tx = 0;
  let ty = 0;
  const fit = () => {
    const r = host.getBoundingClientRect();
    base = Math.min(r.width / 660, r.height / 800) || 1;
  };
  fit();
  const onMove = (e: PointerEvent) => {
    if (reduce) return;
    const r = host.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    ty = ((e.clientY - r.top) / r.height) * 2 - 1;
  };
  const onLeave = () => {
    tx = 0;
    ty = 0;
  };
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerleave", onLeave);
  const ro = new ResizeObserver(fit);
  ro.observe(host);

  const last: { s?: number; f?: number; l?: number; p?: number } = {};
  const pad = (n: number) => String(n).padStart(3, "0");
  let t0 = performance.now();

  const frame = (now: number) => {
    const t = reduce ? 10 : (((now - t0) / 1000) * speed) % LOOP;
    mx += (tx - mx) * 0.06;
    my += (ty - my) * 0.06;

    const tilt = eio(seg(t, 5, 7.3)) * (1 - eio(seg(t, 12.6, 14.4)));
    const orbit = eio(seg(t, 6.2, 13.2));
    const rx = 57 * tilt - my * 7 * (0.3 + tilt);
    const rz = (-28 - 16 * orbit) * tilt + mx * 8 * tilt;
    const ry = mx * 6 * (1 - tilt);
    const sc = base * (1 + 0.1 * tilt);
    const out = 1 - seg(t, 14.2, 15.4);
    stage.style.transform = `translate(-50%,-50%) translateY(${30 * tilt}px) scale(${sc}) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`;
    stage.style.opacity = String(out);
    for (const L of layers) L.s.style.transform = `translateZ(${L.z * tilt}px)`;

    const w = eio(seg(t, 0.2, 2.2));
    wallP.setAttribute("stroke-dashoffset", String(1 - w));
    const dz = eio(seg(t, 5.2, 6.8));
    wallP.style.opacity = String(1 - dz * 0.7);
    wallI.style.opacity = String(dz);
    floorFill.style.opacity = String(dz);
    glow.style.opacity = String(dz * tilt * (0.85 + 0.15 * Math.sin(t * 2)));
    dims.style.opacity = String(seg(t, 1.3, 2.4) * (1 - 0.6 * tilt));
    shadowLayer.style.opacity = String(tilt * 0.9);
    ghosts.forEach((gh, i) => (gh.style.opacity = String(tilt * (i === 4 ? 0.55 : 0.2))));
    const colIn = eout(seg(t, 1.6, 2.4));
    cols.forEach((gr, i) => (gr.style.opacity = String(i === 0 ? colIn : tilt)));

    const ts = eio(seg(t, 2.4, 4.3));
    tSk.forEach((p) => {
      p.setAttribute("stroke-dashoffset", String(1 - ts));
      p.style.opacity = String(1 - dz);
    });
    tOut.style.opacity = String(dz);
    tIn.style.opacity = String(dz);
    let seats = 0;
    for (const ch of chairs) {
      const ap = eout(seg(t, ch.a, ch.a + 0.35));
      if (ap > 0.5) seats++;
      ch.c.setAttribute("r", (ch.r * ap).toFixed(2));
      ch.c.setAttribute("fill", dz > 0.5 ? th.chair : "none");
      ch.c.setAttribute("stroke", dz > 0.5 ? th.chair : th.pencil);
    }
    const bs = seg(t, 3.6, 4.6);
    blocks.forEach((b) => {
      b.style.opacity = String(bs);
      b.setAttribute("fill", dz > 0.4 ? th.linen : "none");
      b.setAttribute("stroke", dz > 0.4 ? th.line : th.pencil);
    });
    let fl = 0;
    for (const f of flowers) {
      const ap = eout(seg(t, f.a, f.a + 0.6));
      if (ap > 0.5) fl++;
      const kk = ap * (1 + 0.25 * Math.sin(Math.PI * ap));
      f.cs.forEach((p) => p.c.setAttribute("r", (p.r * kk).toFixed(2)));
    }
    const sl = eio(seg(t, 7, 8.2));
    strings.forEach((s) => s.setAttribute("stroke-dashoffset", String(1 - sl)));
    let li = 0;
    for (const b of bulbs) {
      const ap = eout(seg(t, b.a, b.a + 0.3));
      if (ap > 0.5) li++;
      const tw = 0.6 + 0.4 * Math.sin(t * 3.2 + b.ph);
      b.b.setAttribute("r", (2.4 * ap).toFixed(2));
      b.b.style.opacity = String(ap ? 0.55 + 0.45 * tw : 0);
      b.halo.setAttribute("r", (8 * ap * tw).toFixed(2));
    }
    if (last.s !== seats) cSeats.textContent = pad((last.s = seats));
    if (last.f !== fl) cFlow.textContent = pad((last.f = fl));
    if (last.l !== li) cLights.textContent = pad((last.l = li));
    const ph = t < 4.9 ? 0 : t < 7.4 ? 1 : 2;
    if (last.p !== ph) {
      phases.forEach((s, i) => (s.style.opacity = i === ph ? "1" : "0.35"));
      last.p = ph;
    }
    bar.style.width = (clamp(t / 14.2) * 100).toFixed(2) + "%";
  };

  // The loop runs only while the hall can be seen: on screen (an IntersectionObserver — which also
  // reports a hall hidden by display:none, as AuthArt's light-theme twin is) and in a visible tab.
  // A paused hall resumes where it stopped (t0 moves on by the time it slept), not mid-jump.
  // Reduced motion: one frame, the finished room, and no loop — drawn when it first shows and
  // again on a window resize at the new fit (onResizeStill).
  let raf = 0;
  let onScreen = false;
  let pausedAt: number | null = performance.now();
  const canRun = () => onScreen && !document.hidden;
  const loop = (now: number) => {
    frame(now);
    raf = canRun() ? requestAnimationFrame(loop) : 0;
    if (!raf) pausedAt = performance.now();
  };
  const wake = () => {
    if (!canRun()) {
      if (raf) cancelAnimationFrame(raf);
      if (raf) pausedAt = performance.now();
      raf = 0;
      return;
    }
    if (reduce) {
      requestAnimationFrame(frame);
      return;
    }
    if (raf) return;
    if (pausedAt !== null) t0 += performance.now() - pausedAt;
    pausedAt = null;
    raf = requestAnimationFrame(loop);
  };
  const io = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    wake();
  });
  io.observe(host);
  document.addEventListener("visibilitychange", wake);
  const onResizeStill = () => {
    if (reduce && canRun()) requestAnimationFrame(frame);
  };
  window.addEventListener("resize", onResizeStill);

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    document.removeEventListener("visibilitychange", wake);
    ro.disconnect();
    window.removeEventListener("resize", onResizeStill);
    host.removeEventListener("pointermove", onMove);
    host.removeEventListener("pointerleave", onLeave);
    host.textContent = "";
  };
}

export function HallScene({ theme, speed = 1 }: { theme: "light" | "dark"; speed?: number }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    return mount(host.current, THEMES[theme], speed);
  }, [theme, speed]);
  return <div ref={host} aria-hidden className="absolute inset-0" />;
}
