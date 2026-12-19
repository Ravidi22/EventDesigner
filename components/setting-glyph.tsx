// A setting piece's top view (lib/catalog/piece-glyph.ts), drawn: painted on the sketch, in ink on the
// crew card. The sketch's gradients are defined ONCE per layer (`GlyphDefs`) and named by `uid`; the
// card needs none. No SVG filter anywhere — the shadow is a baked shape (plan-canvas rule).
import { glyphColour, pieceTopView, type GlyphPaint, type GlyphPrim } from "@/lib/catalog/piece-glyph";
import type { PieceLookSpec } from "@/lib/studio/setting-draw";

const INK = "#1b1725";

const METALS: Record<string, [string, string, string, string]> = {
  silver: ["#f4f6f8", "#c0c4c8", "#8d939a", "#e2e5e8"],
  gold: ["#f6e3a8", "#c9a24a", "#8f6d22", "#e8cf86"],
  black: ["#6a6a70", "#2b2b2e", "#111113", "#4a4a50"],
  "rose-gold": ["#f3d3c6", "#c99a86", "#94685a", "#e6bcab"],
};

/** The gradients every piece of one layer is painted with. */
export function GlyphDefs({ uid }: { uid: string }) {
  return (
    <>
      <radialGradient id={`${uid}-sheen`} cx="0.35" cy="0.3" r="0.75">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.6" />
        <stop offset="0.45" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="0.85" stopColor="#000000" stopOpacity="0" />
        <stop offset="1" stopColor="#000000" stopOpacity="0.1" />
      </radialGradient>
      <radialGradient id={`${uid}-glass`} cx="0.4" cy="0.35" r="0.7">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
        <stop offset="0.6" stopColor="#e6eef3" stopOpacity="0.35" />
        <stop offset="1" stopColor="#a9bcc8" stopOpacity="0.5" />
      </radialGradient>
      {Object.entries(METALS).map(([name, [a, b, c, d]]) => (
        <linearGradient key={name} id={`${uid}-metal-${name}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="0.4" stopColor={b} />
          <stop offset="0.75" stopColor={c} />
          <stop offset="1" stopColor={d} />
        </linearGradient>
      ))}
    </>
  );
}

function paintOf(p: GlyphPaint | undefined, uid: string, colour: string): string {
  switch (p) {
    case undefined:
    case "none":
      return "none";
    case "fill":
      return colour;
    case "sheen":
    case "glass":
      return `url(#${uid}-${p})`;
    case "shadow":
    case "edge":
      return INK;
    case "highlight":
      return "#ffffff";
    default:
      return `url(#${uid}-${p})`;
  }
}

/** One piece's primitives. `ink` = the crew card: shadows and overlays left out, the body white
 *  inside an ink outline, lines in ink, dots filled; `dashed` = the venue's piece. `idBase` names
 *  its clip paths (unique in the document). */
export function PieceGlyph({ prims, uid, colour, idBase, ink, dashed, weights }: { prims: readonly GlyphPrim[]; uid: string; colour: string; idBase: string; ink?: boolean; dashed?: boolean; weights?: { body: number; line: number } }) {
  return (
    <>
      {prims.map((p, i) => {
        if (ink && (p.role === "shadow" || p.role === "overlay")) return null;
        if (p.el === "image") {
          if (ink || !p.href) return null;
          const r = p.r ?? 0;
          return (
            <g key={i}>
              <clipPath id={`${idBase}-c${i}`}>
                <circle cx={0} cy={0} r={r} />
              </clipPath>
              <image href={p.href} x={-r} y={-r} width={2 * r} height={2 * r} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${idBase}-c${i})`} />
            </g>
          );
        }
        const props = ink
          ? {
              fill: p.role === "body" ? "#ffffff" : p.role === "dot" ? INK : "none",
              stroke: p.role === "dot" ? "none" : INK,
              strokeWidth: p.role === "body" ? (weights?.body ?? 1) : (weights?.line ?? 0.5),
              strokeDasharray: dashed && p.role === "body" ? "1.2 0.9" : p.dash,
              vectorEffect: "non-scaling-stroke" as const,
            }
          : {
              fill: paintOf(p.paint, uid, colour),
              fillOpacity: p.paint === "shadow" ? (p.opacity ?? 0.15) : p.stroke && p.paint === "none" ? undefined : p.role === "overlay" ? (p.opacity ?? 1) : undefined,
              stroke: paintOf(p.stroke, uid, colour),
              strokeOpacity: p.stroke === "edge" ? 0.28 * (p.opacity ?? 1) : p.stroke ? (p.opacity ?? 1) : undefined,
              strokeWidth: p.sw,
              strokeDasharray: p.dash,
              strokeLinecap: "round" as const,
            };
        if (p.el === "circle") return <circle key={i} cx={p.cx ?? 0} cy={p.cy ?? 0} r={p.r ?? 0} {...props} />;
        if (p.el === "ellipse") return <ellipse key={i} cx={p.cx ?? 0} cy={p.cy ?? 0} rx={p.rx ?? 0} ry={p.ry ?? 0} {...props} />;
        return <path key={i} d={p.d} {...props} />;
      })}
    </>
  );
}

/** One distinct look of a set's piece, as a <g id> to <use> (EVE-147): its design's top view, or —
 *  for a row of no setting category — its plain shape. The sketch defines each once per canvas; the
 *  catalog's set drawings define their own. */
export function LookGlyph({ id, uid, spec }: { id: string; uid: string; spec: PieceLookSpec }) {
  const colour = glyphColour(spec.design, spec.colour);
  if (!spec.design) {
    const w = spec.widthMm;
    const d = spec.depthMm;
    if (spec.round) return <circle id={id} r={w / 2} fill={colour} stroke={INK} strokeOpacity={0.3} strokeWidth={0.75} />;
    return <rect id={id} x={-w / 2} y={-d / 2} width={w} height={d} rx={Math.min(w, d) / 3} fill={colour} stroke={INK} strokeOpacity={0.3} strokeWidth={0.75} />;
  }
  const prims = pieceTopView(spec.design, spec.widthMm, spec.depthMm, spec.colour, { fold: spec.fold, material: spec.material });
  return (
    <g id={id}>
      <PieceGlyph prims={prims} uid={uid} colour={colour} idBase={id} />
    </g>
  );
}
