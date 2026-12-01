// The side profiles traced for the seeded suppliers (scripts/data/suppliers/*.ts), drawn as SVG
// silhouettes at their real proportions — set beside the supplier's photograph to check the tracing.
//   npx tsx scripts/supplier-profiles.ts <kiss|decor|sami> <out.json>
// writes [{ key, name, photo, svg }] (svg = the silhouette, every turned shape at its own place).
import { writeFileSync } from "node:fs";
import { KISS } from "./data/suppliers/kiss";
import { DECOR } from "./data/suppliers/decor";
import { SAMI } from "./data/suppliers/sami";
import type { ProductDef } from "./data/suppliers/types";

const ALL = { kiss: KISS, decor: DECOR, sami: SAMI };
const [which, out] = process.argv.slice(2);
const s = ALL[which as keyof typeof ALL];

function svgOf(p: ProductDef): string | null {
  const a = p.appearance;
  if (!a?.revolve && !a?.parts?.some((x) => x.revolve)) return null;
  const shapes: { x: number; R: number; h: number; z: number; pts: { r: number; z: number }[] }[] = [];
  const baseW = p.dimensions.diameterMm ?? p.dimensions.widthMm ?? 100;
  if (a.revolve) shapes.push({ x: 0, R: baseW / 2, h: p.dimensions.heightMm, z: 0, pts: a.revolve });
  for (const part of a.parts ?? []) if (part.revolve) shapes.push({ x: part.x, R: (part.diameterMm ?? part.widthMm ?? baseW) / 2, h: part.heightMm ?? p.dimensions.heightMm, z: part.zMm ?? 0, pts: part.revolve });
  const minX = Math.min(...shapes.map((q) => q.x - q.R)) - 20;
  const maxX = Math.max(...shapes.map((q) => q.x + q.R)) + 20;
  const H = Math.max(...shapes.map((q) => q.z + q.h)) + 20;
  const polys = shapes.map((q) => {
    const right = q.pts.map((pt) => `${q.x + pt.r * q.R},${H - (q.z + pt.z * q.h)}`);
    const left = [...q.pts].reverse().map((pt) => `${q.x - pt.r * q.R},${H - (q.z + pt.z * q.h)}`);
    return `<polygon points="${[...right, ...left].join(" ")}" fill="#cfe0ea" stroke="#335" stroke-width="${Math.max(1, H / 300)}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} 0 ${maxX - minX} ${H + 10}" width="300" height="300"><rect x="${minX}" y="0" width="${maxX - minX}" height="${H + 10}" fill="#fff"/>${polys.join("")}<line x1="${minX}" y1="${H}" x2="${maxX}" y2="${H}" stroke="#999"/></svg>`;
}

const rows = s.products.map((p) => ({ key: p.key, name: p.name, photo: p.shades[0].photo, svg: svgOf(p) })).filter((r) => r.svg);
writeFileSync(out, JSON.stringify(rows));
console.log(rows.length, "profiles");
