// npm run check:pencil — the self-check of ./pencil.ts, kept beside it so it never ships in the browser bundle.
import { fitFov } from "@/components/scene/camera-rules";
import { FILM, TABLE_TOP_MM, diveAt, planEyeMm, planFrame, type FilmSet } from "./dive-path";
import { SHOWCASE_DOC } from "./event";
import { pencilPlan, pencilPoint } from "./pencil";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

for (const set of ["wide", "tall"] as FilmSet[]) {
  const svg = pencilPlan(set);
  const { w, h } = FILM[set];
  const tag = (m: string) => `${set}: ${m}`;

  // One standalone root, well formed.
  assert(svg.startsWith("<svg ") && svg.trimEnd().endsWith("</svg>") && count(svg, /<svg\b/g) === 1 && count(svg, /<\/svg>/g) === 1, tag("one root <svg>"));
  assert(count(svg, /<g\b/g) === 1 && count(svg, /<\/g>/g) === 1, tag("one balanced <g>"));
  const shapes = svg.match(/<(path|circle)\b[^>]*\/>/g) ?? [];
  assert(shapes.length === count(svg, /<(path|circle)\b/g) && shapes.length > 0, tag("every shape is a self-closed element"));

  // The viewBox is the plan frame's — turned with the plan on the rolled set.
  const vb = /viewBox="([^"]+)"/.exec(svg)?.[1];
  const { viewBox, rotateDeg } = planFrame(set);
  const [x, y, bw, bh] = viewBox;
  const want = rotateDeg === -90 ? [x + bw / 2 - bh / 2, y + bh / 2 - bw / 2, bh, bw] : viewBox;
  const got = (vb ?? "").split(" ").map(Number);
  assert(got.length === 4 && got.every((v, i) => near(v, want[i], 0.06)), tag(`viewBox ${vb} is the plan frame's (${want.map((v) => Math.round(v * 10) / 10).join(" ")})`));
  assert(rotateDeg === (set === "tall" ? -90 : 0) && svg.includes(rotateDeg === -90 ? "rotate(-90 " : "<g>"), tag("the roll is planFrame's"));
  assert(near(got[2] / got[3], w / h, 1e-3), tag("the viewBox has the film's aspect"));
  assert(svg.includes('preserveAspectRatio="xMidYMid slice"'), tag("slice"));

  // Stroke only: nothing filled, nothing written, every shape draws on.
  assert(!/fill="(?!none")/.test(svg), tag("no fill but none"));
  assert(!/<text|<tspan|<image|<use|<style|<script/.test(svg), tag("no text, image, style or script"));
  assert(shapes.every((s) => s.includes('pathLength="1"') && s.includes('vector-effect="non-scaling-stroke"') && s.includes('fill="none"') && /data-order="[0-3]"/.test(s)), tag("every shape: pathLength, non-scaling stroke, fill none, data-order"));
  assert(svg.includes('stroke="currentColor"'), tag("currentColor"));

  // What is in it.
  const order = (o: number) => shapes.filter((s) => s.includes(`data-order="${o}"`));
  assert(order(0).every((s) => s.startsWith("<path")) && order(0).length === 6, tag(`walls: 3 whole + the south one in 3 runs around its doors, got ${order(0).length}`));
  const circles = order(2);
  assert(circles.length === 15 && circles.every((s) => s.startsWith("<circle")), tag("15 table circles"));
  assert(shapes.filter((s) => s.startsWith("<circle")).length === 15, tag("only the tables are circles"));
  const columns = order(1).filter((s) => /Z"/.test(s));
  assert(columns.length === 6, tag("6 column paths"));
  assert(order(1).length - columns.length === 4, tag("two double doors = 4 leaves"));
  assert(order(3).length === 5, tag("dance floor, aisle, rug, chuppah, bar"));
  assert(order(0).length + order(1).length + order(2).length + order(3).length === shapes.length, tag("every shape has an order 0..3"));

  // It lands on frame 0. The SVG's units onto the film's pixels (the box and the film share an aspect,
  // so `slice` is a plain scale), against a camera computed from frame 0's own pose, not from pencil.ts.
  const pose = diveAt(set, 0).pose;
  const tanHalf = Math.tan((fitFov(pose.fovDeg, w / h) * Math.PI) / 360);
  const px = (p: { x: number; y: number }) => ({ u: ((p.x - got[0]) / got[2]) * w, v: ((p.y - got[1]) / got[3]) * h });
  /** Where the camera of frame 0 puts plan point (x, y) at height z, in pixels. */
  const camera = (xp: number, yp: number, z: number) => {
    const f = h / 2 / tanHalf / (pose.eye.z - z); // pixels a plan mm moves at that height
    const dx = xp - pose.eye.x,
      dy = yp - pose.eye.y;
    return set === "tall" ? { u: w / 2 + dy * f, v: h / 2 - dx * f, f } : { u: w / 2 + dx * f, v: h / 2 + dy * f, f };
  };
  assert(near(planEyeMm(set), pose.eye.z, 1e-9), tag("planEyeMm is frame 0's eye"));
  for (const [cx, cy] of [[0, 0], [30000, 0], [30000, 18000], [0, 18000]]) {
    const a = px(pencilPoint(set, { x: cx, y: cy }));
    const b = camera(cx, cy, 0);
    assert(near(a.u, b.u, 0.5) && near(a.v, b.v, 0.5), tag(`hall corner (${cx}, ${cy}) lands at (${b.u.toFixed(1)}, ${b.v.toFixed(1)}), got (${a.u.toFixed(1)}, ${a.v.toFixed(1)})`));
  }
  // The turned set's chuppah (east, plan +x) is at the top of the film.
  if (set === "tall") assert(camera(30000, 9000, 0).v < camera(0, 9000, 0).v, tag("the chuppah is at the top"));

  // Every table's circle sits on the table top frame 0 shows: centre and radius, through the group's roll.
  SHOWCASE_DOC.tables.forEach((t, i) => {
    const m = /cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/.exec(circles[i]);
    assert(m !== null, tag(`circle ${i} has cx cy r`));
    const [cx, cy, r] = [Number(m![1]), Number(m![2]), Number(m![3])];
    // The circle is in plan coordinates; the group turns it. pencilPoint is that turn.
    const centre = px(set === "tall" ? turn(set, { x: cx, y: cy }) : { x: cx, y: cy });
    const want = camera(t.position.x, t.position.y, TABLE_TOP_MM);
    assert(near(centre.u, want.u, 0.5) && near(centre.v, want.v, 0.5), tag(`table ${t.id}'s top centre is (${want.u.toFixed(1)}, ${want.v.toFixed(1)}), got (${centre.u.toFixed(1)}, ${centre.v.toFixed(1)})`));
    const scale = w / got[2];
    assert(near(r * scale, ((t.diameterMm ?? 1800) / 2) * want.f, 0.5), tag(`table ${t.id}'s radius is ${(((t.diameterMm ?? 1800) / 2) * want.f).toFixed(1)} px, got ${(r * scale).toFixed(1)}`));
  });
}

/** A plan-frame point turned by the group's rotate(-90) about the plan frame's centre. */
function turn(set: FilmSet, p: { x: number; y: number }) {
  const [x, y, bw, bh] = planFrame(set).viewBox;
  const c = { x: x + bw / 2, y: y + bh / 2 };
  return { x: c.x + (p.y - c.y), y: c.y - (p.x - c.x) };
}

console.log("pencil: ok");
