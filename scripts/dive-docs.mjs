// npm run dive:docs — photographs the showcase event's four documents for the landing page:
// .dive-out/docs/{sketch,map,packing,quote}.png, which `npm run dive:encode` then turns into AVIF + WebP.
//
//   DIVE_COOKIE="<cookie header>" npm run dive:docs [-- http://localhost:3000]
//
// It opens <base>/dev/dive/documents (dev server only; base defaults to http://localhost:3000), waits for
// the sheets (`data-ready`), the fonts and the quote's pagination, and takes an element screenshot of each
// `[data-doc]` at device pixel ratio 2. quote.png is the quote's page that carries the total ("סך הכול").
//
// The page needs a signed-in session and the repo holds no credentials, so you bring yours: sign in at the
// dev server in your own browser, open DevTools → Network, click any request to the app and copy the whole
// `Cookie` request header into DIVE_COOKIE (PowerShell: $env:DIVE_COOKIE = '<paste>'). It is set as cookies
// of <base>'s origin only (never as a header on every request, which would hand it to every font, CDN and
// script host the page loads from) and never written anywhere. A base that is not this machine is refused
// unless DIVE_ALLOW_REMOTE=1: the cookie is a signed-in session.
//
// Playwright is not a dependency of the app: run `npm i --no-save playwright@1.49.1` once (it uses the
// installed Chrome when there is one, else `npx playwright install chromium`).
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const cookie = process.env.DIVE_COOKIE;
if (!cookie) {
  console.error(
    "dive:docs: set DIVE_COOKIE to the Cookie header of a signed-in session (see the top of scripts/dive-docs.mjs).",
  );
  process.exit(1);
}
const baseUrl = new URL(base);
if (!["localhost", "127.0.0.1", "[::1]"].includes(baseUrl.hostname) && process.env.DIVE_ALLOW_REMOTE !== "1") {
  console.error(
    `dive:docs: refusing to send DIVE_COOKIE to ${baseUrl.host} (not this machine). Set DIVE_ALLOW_REMOTE=1 to allow it.`,
  );
  process.exit(1);
}
/** The pasted Cookie header as cookies of `origin` alone. */
const cookiesOf = (header, origin) =>
  header
    .split(/;\s*/)
    .filter((kv) => kv.includes("="))
    .map((kv) => {
      const i = kv.indexOf("=");
      return { name: kv.slice(0, i).trim(), value: kv.slice(i + 1), url: origin };
    });

let playwright;
try {
  playwright = await import("playwright");
} catch {
  console.error("dive:docs: Playwright is missing. Run: npm i --no-save playwright@1.49.1");
  process.exit(1);
}
const { chromium } = playwright.default ?? playwright;

// The repo's .dive-out, like dive:encode's input and the frame sink's output (`next dev` runs in the repo).
const out = resolve(dirname(fileURLToPath(import.meta.url)), "..", ".dive-out", "docs");
mkdirSync(out, { recursive: true });

let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
} catch {
  browser = await chromium.launch({ headless: true });
}
try {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  });
  await ctx.addCookies(cookiesOf(cookie, baseUrl.origin));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(`${base}/dev/dive/documents`, { waitUntil: "domcontentloaded", timeout: 240000 });
  const path = new URL(page.url()).pathname;
  if (path.startsWith("/login") || path.startsWith("/welcome")) {
    throw new Error(`the session in DIVE_COOKIE is not signed in (landed on ${path}) — copy a fresh Cookie header`);
  }
  await page.waitForSelector("[data-ready] [data-doc=quote] [data-quote-page]", { timeout: 240000 });
  await page.evaluate(() => document.fonts.ready);
  // The quote measures, then paginates: wait until its page count holds still.
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const n = await page.locator("[data-doc=quote] [data-quote-page]").count();
    if (n === last) break;
    last = n;
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(1000);

  for (const d of ["sketch", "map", "packing"]) {
    await page.locator(`[data-doc=${d}]`).screenshot({ path: join(out, `${d}.png`) });
    console.log("wrote", join(out, `${d}.png`));
  }
  const pages = page.locator("[data-doc=quote] [data-quote-page]");
  const n = await pages.count();
  let total = n - 1;
  for (let i = 0; i < n; i++) {
    if ((await pages.nth(i).innerText()).includes("סך הכול")) {
      total = i;
      break;
    }
  }
  await pages.nth(total).screenshot({ path: join(out, "quote.png") });
  console.log("wrote", join(out, "quote.png"), `(page ${total + 1} of ${n})`);

  const text = await page.locator("[data-ready]").innerText();
  if (/\b(undefined|NaN|null)\b/.test(text)) errors.push("the sheets' text contains undefined / NaN / null");
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else console.log("dive:docs: ok");
} catch (e) {
  console.error(`dive:docs: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
