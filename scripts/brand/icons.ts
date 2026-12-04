// The Eve mark as the app's icons (EVE-26): app/icon.svg (the tab), app/apple-icon.png (an iPhone's
// home screen, 180×180) and app/favicon.ico (16/32/48, for whatever still asks /favicon.ico — Google's
// result favicon among them).
//
//   npm run brand:icons   — writes the three files; commit them.
//
// The mark is the wordmark's "E." in the accent violet on the SIGN-IN SCREEN's ground (2026-12-04,
// Ravid: the first one — a white E on a violet tile — turned round): the soft mesh's pale lavender
// with its periwinkle and rose blooms, and the two waves of components/auth-shell.tsx crossing its
// foot, the nearer one deeper with its crest shadowed onto the ground above.
// It is DRAWN, not set in Urbanist: a browser draws a favicon without the page's web fonts, so a <text>
// would fall back to whatever sans the machine has. The E is Urbanist 900's geometry — a stem and three
// square-ended arms, the middle one shorter.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const APP = join(process.cwd(), "app");

const E_INK = "#6d55bd"; // --color-accent
const DOT_INK = E_INK; // the wordmark's "mono" tone: its lighter dot (indigo-500) is lost on the wave it lands on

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
  // The two waves, on the tile's own grid. The sign-in screen's are a horizon stretched across a
  // viewport; here they are redrawn for a square, the crest of each on the opposite shoulder.
  const back = "M0,318 C120,262 250,256 360,292 C430,314 480,304 512,280 L512,512 L0,512 Z";
  const front = "M0,356 C110,410 220,414 330,378 C410,352 470,360 512,388 L512,512 L0,512 Z";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <clipPath id="tile"><rect width="512" height="512" rx="${rx}"/></clipPath>
    <linearGradient id="ground" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="#f1edfa"/>
      <stop offset="0.5" stop-color="#e8e2f7"/>
      <stop offset="1" stop-color="#ece4f6"/>
    </linearGradient>
    <radialGradient id="sky" cx="0.92" cy="0.1" r="0.6">
      <stop offset="0" stop-color="#cfd6f8" stop-opacity="0.95"/>
      <stop offset="1" stop-color="#cfd6f8" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="rose" cx="0.06" cy="0.62" r="0.5">
      <stop offset="0" stop-color="#f3d4e2" stop-opacity="0.85"/>
      <stop offset="1" stop-color="#f3d4e2" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="wave" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#c9bdec"/>
      <stop offset="1" stop-color="#ad9ce4"/>
    </linearGradient>
    <filter id="crest" x="-10%" y="-40%" width="120%" height="180%">
      <feGaussianBlur stdDeviation="14"/>
    </filter>
  </defs>
  <g clip-path="url(#tile)">
    <rect width="512" height="512" fill="url(#ground)"/>
    <rect width="512" height="512" fill="url(#sky)"/>
    <rect width="512" height="512" fill="url(#rose)"/>
    <path d="${back}" fill="#e0d8f6"/>
    <path d="${front}" transform="translate(0 -10)" fill="#46288a" fill-opacity="0.22" filter="url(#crest)"/>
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
  console.log("wrote app/icon.svg, app/apple-icon.png, app/favicon.ico");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
