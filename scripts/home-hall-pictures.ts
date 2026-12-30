// The home page's two pictures of its hall (public/landing/hall-3d-day.webp and -night.webp), photographed in the
// page's own 3D. Run against a server after the hall changes:
//   npx tsx scripts/home-hall-pictures.ts http://localhost:3000
// A picture takes two or three minutes on a machine without a graphics card.
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { hallPicture } from "@/lib/marketing/hall/views";

/** The glow a lens gives a flame and a lamp: the brightest of the picture, spread and laid over it. */
async function glowing(png: Buffer): Promise<Buffer> {
  const bright = await sharp(png).removeAlpha().linear(2.2, -300).blur(20).linear(0.28, 0).png().toBuffer();
  return sharp(png).removeAlpha().composite([{ input: bright, blend: "screen" }]).png().toBuffer();
}

async function main() {
  const origin = process.argv[2] ?? "http://localhost:3000";
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  for (const look of ["day", "night"] as const) {
    const page = await browser.newPage({ viewport: { width: 2200, height: 1238 }, colorScheme: look === "night" ? "dark" : "light" });
    page.setDefaultTimeout(400_000);
    await page.goto(`${origin}/?gpu=full`);
    await page.getByRole("button", { name: "להיכנס לאולם בתלת־ממד" }).click();
    await page.locator("dialog [data-drawn=true]").waitFor({ state: "attached" });
    await page.waitForTimeout(6000);
    // The room alone, without the words and buttons over it.
    await page.addStyleTag({ content: "dialog [data-over]{display:none!important} nextjs-portal{display:none!important}" });
    await sharp(await glowing(await page.screenshot())).webp({ quality: 82, effort: 6 }).toFile(`public${hallPicture(look)}`);
    await page.close();
    console.log(look);
  }
  await browser.close();
}
void main();
