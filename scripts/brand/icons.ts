// The Eve mark as the app's icons (EVE-26): app/icon.svg (the tab), app/apple-icon.png (an iPhone's
// home screen, 180×180) and app/favicon.ico (16/32/48, for whatever still asks /favicon.ico — Google's
// result favicon among them).
//
//   npm run brand:icons   — writes the three files; commit them.
//
// The mark is the wordmark's "E." in the Paper & Ink language (2026-12-10, the redesign): the E in ink,
// the dot in plum, on a sheet of paper. The earlier lavender-mesh tile belonged to the Lit Studio
// system this replaced. No gradient, no shadow: the language has neither, and at 16px they were mud.
// It is DRAWN, not set in Urbanist: a browser draws a favicon without the page's web fonts, so a <text>
// would fall back to whatever sans the machine has. The E is Urbanist 900's geometry — a stem and three
// square-ended arms, the middle one shorter.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const APP = join(process.cwd(), "app");

const PAPER = "#f4f1eb"; // --color-canvas
const RULE = "#cfc7ba"; // --color-border: the sheet's edge, so the tile holds on a white tab strip
const E_INK = "#1d1a16"; // --color-ink
const DOT_INK = "#93398e"; // --color-accent, oklch(0.5 0.16 330) in sRGB

/** The mark on a 512 grid. `rounded` = the tile's own corners (the tab); an Apple icon is full-bleed
 *  and iOS rounds it. */
function markSvg({ rounded }: { rounded: boolean }): string {
  const S = 64; // stroke
  const x = 115; // the E's left edge — E 186 + gap 24 + dot 72 = 282, centred on 512
  const top = 126;
  const h = 260;
  const w = 186;
  const mid = 170; // the middle arm is the short one
  const r = 36; // the dot
  const rx = rounded ? 112 : 0;
  // The sheet's edge, drawn inside the tile so a corner never clips it — on the tab only: iOS cuts its
  // own corners into the full-bleed Apple icon, which would slice a drawn edge.
  const edge = 10;
  const sheetEdge = rounded
    ? `<rect x="${edge / 2}" y="${edge / 2}" width="${512 - edge}" height="${512 - edge}" rx="${rx - edge / 2}" fill="none" stroke="${RULE}" stroke-width="${edge}"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="${rx}" fill="${PAPER}"/>
  ${sheetEdge}
  <g fill="${E_INK}">
    <rect x="${x}" y="${top}" width="${S}" height="${h}"/>
    <rect x="${x}" y="${top}" width="${w}" height="${S}"/>
    <rect x="${x}" y="${top + (h - S) / 2}" width="${mid}" height="${S}"/>
    <rect x="${x}" y="${top + h - S}" width="${w}" height="${S}"/>
  </g>
  <circle cx="${x + w + 24 + r}" cy="${top + h - r}" r="${r}" fill="${DOT_INK}"/>
</svg>
`;
}

async function png(svg: string, size: number): Promise<Buffer> {
  return sharp(Buffer.from(svg), { density: 300 }).resize(size, size, { kernel: "lanczos3" }).png().toBuffer();
}

/** An .ico holding PNG images — every browser since IE Vista reads PNG entries. */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const head = Buffer.alloc(6);
  head.writeUInt16LE(0, 0); // reserved
  head.writeUInt16LE(1, 2); // type: icon
  head.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 = 256)
    e.writeUInt8(size >= 256 ? 0 : size, 1); // height
    e.writeUInt8(0, 2); // palette
    e.writeUInt8(0, 3); // reserved
    e.writeUInt16LE(1, 4); // planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([head, ...entries, ...images.map((i) => i.data)]);
}

async function main() {
  const tab = markSvg({ rounded: true });
  writeFileSync(join(APP, "icon.svg"), tab);
  writeFileSync(join(APP, "apple-icon.png"), await png(markSvg({ rounded: false }), 180));
  const sizes = [16, 32, 48];
  writeFileSync(join(APP, "favicon.ico"), ico(await Promise.all(sizes.map(async (size) => ({ size, data: await png(tab, size) })))));
  console.log("wrote app/icon.svg, app/apple-icon.png, app/favicon.ico");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
