// The Eve mark as the app's icons (EVE-26): app/icon.svg (the tab), app/apple-icon.png (an iPhone's
// home screen, 180×180), app/favicon.ico (16/32/48, for whatever still asks /favicon.ico — Google's
// result favicon among them), public/icons/ (the installed app's, app/manifest.ts) and lib/mcp/icon.ts
// (what /api/mcp tells an AI app, inline).
//
//   npm run brand:icons   — writes them all; commit them.
//
// The mark is the wordmark's "E." in chocolate over two baby-blue waves ("Baby Blue & Chocolate",
// DESIGN.md, 2026-12-25). The waves came first with the violet icon of 2026-12-04; they were asked for by name, so
// they stayed when the colours changed: a cream sky lit blue from the corner, a pale wave, and a nearer,
// deeper one with its crest shadowed onto the ground above.
// It is DRAWN, not set in Urbanist: a browser draws a favicon without the page's web fonts, so a <text>
// would fall back to whatever sans the machine has. The E is Urbanist 900's geometry — a stem and three
// square-ended arms, the middle one shorter.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const APP = join(process.cwd(), "app");
const INSTALLED = join(process.cwd(), "public", "icons");

const MCP_ICON_PX = 96;

const E_INK = "#3b2418"; // --color-ink
const DOT_INK = E_INK; // the dot sits on the waves' edge, where a cream one is lost at 16px

/** The mark on a 512 grid. `rounded` = the tile's own corners (the tab); an Apple icon is full-bleed
 *  and iOS rounds it, and so is a maskable one, which Android cuts to its own shape: the E and its dot are
 *  all within 192 of the centre, inside the 204.8 (80% across) that no shape may cut. */
function markSvg({ rounded }: { rounded: boolean }): string {
  const S = 64; // stroke
  const x = 115; // the E's left edge — E 186 + gap 24 + dot 72 = 282, centred on 512
  const top = 126;
  const h = 260;
  const w = 186;
  const mid = 170; // the middle arm is the short one
  const r = 36; // the dot
  const rx = rounded ? 112 : 0;
  // The two waves, on the tile's own grid, the crest of each on the opposite shoulder.
  const back = "M0,318 C120,262 250,256 360,292 C430,314 480,304 512,280 L512,512 L0,512 Z";
  const front = "M0,356 C110,410 220,414 330,378 C410,352 470,360 512,388 L512,512 L0,512 Z";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <clipPath id="tile"><rect width="512" height="512" rx="${rx}"/></clipPath>
    <linearGradient id="ground" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="#fff8ee"/>
      <stop offset="1" stop-color="#dcebfd"/>
    </linearGradient>
    <radialGradient id="sky" cx="0.92" cy="0.1" r="0.6">
      <stop offset="0" stop-color="#b9dbff" stop-opacity="0.95"/>
      <stop offset="1" stop-color="#b9dbff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="wave" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#8ec5ff"/>
      <stop offset="1" stop-color="#5fa5f0"/>
    </linearGradient>
    <filter id="crest" x="-10%" y="-40%" width="120%" height="180%">
      <feGaussianBlur stdDeviation="14"/>
    </filter>
  </defs>
  <g clip-path="url(#tile)">
    <rect width="512" height="512" fill="url(#ground)"/>
    <rect width="512" height="512" fill="url(#sky)"/>
    <path d="${back}" fill="#bfdfff"/>
    <path d="${front}" transform="translate(0 -10)" fill="#1f4e86" fill-opacity="0.24" filter="url(#crest)"/>
    <path d="${front}" fill="url(#wave)"/>
  </g>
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
  mkdirSync(INSTALLED, { recursive: true });
  for (const size of [192, 512]) {
    writeFileSync(join(INSTALLED, `icon-${size}.png`), await png(tab, size));
    writeFileSync(join(INSTALLED, `icon-maskable-${size}.png`), await png(markSvg({ rounded: false }), size));
  }
  const inline = (await png(tab, MCP_ICON_PX)).toString("base64");
  writeFileSync(
    join(process.cwd(), "lib", "mcp", "icon.ts"),
    `// WRITTEN BY \`npm run brand:icons\` (scripts/brand/icons.ts) — never by hand. The Eve mark, inline: Claude\n` +
      `// reads a server's icon only from a data: URI, 64–128 px and under 10 KB (check:mcp-tools holds it).\n` +
      `export const MCP_ICON_SIZE = "${MCP_ICON_PX}x${MCP_ICON_PX}";\n` +
      `export const MCP_ICON_DATA_URI =\n  "data:image/png;base64,${inline}";\n`,
  );
  console.log("wrote app/icon.svg, app/apple-icon.png, app/favicon.ico, public/icons/*.png, lib/mcp/icon.ts");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
