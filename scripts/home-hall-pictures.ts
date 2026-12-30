// The home page's pictures of its hall (public/landing/hall): every choice, photographed in the page's own 3D,
// and the small pictures on the choice cards, cut from them. Run against a dev server after the hall changes:
//   npx tsx scripts/home-hall-pictures.ts http://localhost:3000 [brown-both-white …]
// A picture takes about a minute and a half on a machine without a graphics card.
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { CHOICES, FIRST_CHOICE, allChoices, cardPicture, hallPicture, type ChoiceKey } from "@/lib/marketing/hall/choices";

const W = 1600;
const H = 1200;
/** Where each choice is seen best, on the picture: left, top, width (the cards are 4:3). */
const CARD: Record<string, [number, number, number]> = { drape: [690, 330, 480], grand: [0, 240, 320], bowls: [0, 240, 320], both: [0, 200, 720], flower: [700, 830, 490] };

/** The glow a lens gives a flame and a lamp: the brightest of the picture, spread and laid over it. */
export async function glowing(png: Buffer | string): Promise<Buffer> {
  const bright = await sharp(png).removeAlpha().linear(2.2, -300).blur(16).linear(0.28, 0).png().toBuffer();
  return sharp(png).removeAlpha().composite([{ input: bright, blend: "screen" }]).png().toBuffer();
}

export async function save(name: string, png: Buffer | string): Promise<void> {
  mkdirSync("public/landing/hall", { recursive: true });
  const picture = await glowing(png);
  await sharp(picture).webp({ quality: 82, effort: 6 }).toFile(`public/landing/hall/${name}.webp`);
  const [drape, light, flower] = name.split("-");
  const cut = (key: ChoiceKey, id: string, [left, top, width]: [number, number, number]) =>
    sharp(picture)
      .extract({ left, top, width, height: Math.round(width * 0.75) })
      .resize(480, 360)
      .webp({ quality: 80, effort: 6 })
      .toFile(`public${cardPicture(key, id)}`);
  // A card shows its own choice in the hall the page opens on.
  const f = FIRST_CHOICE;
  if (light === f.light && flower === f.flower) await cut("drape", drape, CARD.drape);
  if (drape === f.drape && flower === f.flower) await cut("light", light, CARD[light]);
  if (drape === f.drape && light === f.light) await cut("flower", flower, CARD.flower);
}

async function main() {
  const [origin = "http://localhost:3000", ...only] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.setDefaultTimeout(180_000);
  await page.goto(`${origin}/?gpu=full`, { waitUntil: "networkidle" });
  for (const choice of allChoices()) {
    const name = hallPicture(choice).replace(/^.*\/|\.webp$/g, "");
    if (only.length && !only.includes(name)) continue;
    for (const { key } of CHOICES) await page.locator(`label:has(input[name="hall-${key}"][value="${choice[key]}"])`).click();
    await page.getByRole("button", { name: "להיכנס לאולם בתלת־ממד" }).click();
    await page.locator("dialog [data-drawn=true]").waitFor({ state: "attached" });
    await page.waitForTimeout(6000);
    // The room alone, without the words and buttons over it.
    const cover = await page.addStyleTag({ content: "dialog [data-over]{display:none!important} nextjs-portal{display:none!important}" });
    await save(name, await page.screenshot());
    await cover.evaluate((s) => (s as Element).remove());
    await page.locator("dialog button[data-close]").click();
    console.log(name);
  }
  await browser.close();
}
if (process.argv[1]?.endsWith("home-hall-pictures.ts")) void main();
