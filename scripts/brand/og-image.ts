// The link-preview picture (EVE-27): has Chrome photograph scripts/brand/og-image.html at 1200×630 and
// writes it as app/opengraph-image.jpg and app/twitter-image.jpg. Next turns those files into the
// og:image / twitter:image tags of every page, made absolute by the root layout's metadataBase.
//
//   npm run brand:og   — needs Chrome (CHROME=<path> if it is not where it usually is) and the
//                        network, for the three Google fonts.
//
// JPEG, not PNG: WhatsApp drops a preview picture much over 600 KB, and the file names are what the
// pages already point at (the Lit Studio frame was grained, and its PNG was ~1.5 MB).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const CHROMES = [
  process.env.CHROME,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].filter((p): p is string => !!p);

async function main() {
  const chrome = CHROMES.find((p) => existsSync(p));
  if (!chrome) throw new Error("Chrome not found — set CHROME to its path");
  const page = pathToFileURL(join(process.cwd(), "scripts", "brand", "og-image.html")).href;
  const dir = mkdtempSync(join(tmpdir(), "eve-og-"));
  const shot = join(dir, "og.png");
  try {
    execFileSync(chrome, [
      "--headless=new",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--window-size=1200,630",
      // time for the web fonts to arrive before the picture is taken
      "--virtual-time-budget=8000",
      `--screenshot=${shot}`,
      page,
    ]);
    const jpg = await sharp(readFileSync(shot)).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
    for (const name of ["opengraph-image.jpg", "twitter-image.jpg"]) writeFileSync(join(process.cwd(), "app", name), jpg);
    console.log(`wrote app/opengraph-image.jpg and app/twitter-image.jpg (${Math.round(jpg.length / 1024)} KB)`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
