// What every browser flow is written with (EVE-56): a seeded starting point, and people at browsers of
// their own. docs/runbooks/browser-tests.md says how to add a flow.
import { execFile } from "node:child_process";
import { randomInt } from "node:crypto";
import path from "node:path";
import { promisify } from "node:util";
import { test as base, expect, type Browser, type Locator, type Page } from "@playwright/test";
import { appEnv } from "./env";
import type { Person, Scenarios } from "./seed";

const ROOT = path.resolve(__dirname, "..");
const run = promisify(execFile);

/** A browser nobody has signed in on, at an address of its own: sign-ins are limited to five a minute per
 *  address (lib/auth/auth.ts), and three people in one test, or two tests side by side, are not one person
 *  guessing passwords. The db:verify:two-step walk tells its people apart the same way. */
async function openBrowser(browser: Browser): Promise<Page> {
  const address = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": address } });
  return context.newPage();
}

async function signIn(page: Page, person: Person): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("אימייל").fill(person.email);
  await page.getByRole("textbox", { name: "סיסמה" }).fill(person.password);
  await page.getByRole("button", { name: "כניסה", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

interface Flow {
  /** Businesses, events and whatever else the scenario of this name writes (./seed.ts). New ones each call. */
  seed: <K extends keyof Scenarios>(scenario: K) => Promise<Scenarios[K]>;
  /** A browser of their own, not signed in. */
  visitor: () => Promise<Page>;
  /** A browser of their own, signed in through the sign-in form. */
  signedIn: (person: Person) => Promise<Page>;
}

export const test = base.extend<Flow>({
  // eslint-disable-next-line no-empty-pattern -- Playwright reads a fixture's needs off this pattern
  seed: async ({}, provide) => {
    await provide(async (scenario) => {
      const { stdout } = await run(process.execPath, ["--import", "tsx", "e2e/seed.ts", scenario], { cwd: ROOT, env: { ...process.env, ...appEnv() } });
      return JSON.parse(stdout.slice(stdout.lastIndexOf("\n{") + 1));
    });
  },
  visitor: async ({ browser }, provide) => {
    await provide(() => openBrowser(browser));
  },
  signedIn: async ({ browser }, provide) => {
    await provide(async (person) => {
      const page = await openBrowser(browser);
      await signIn(page, person);
      return page;
    });
  },
});

export { expect };

/** The 15th of next month: always in the future, and the only 15 its calendar shows. Returns it as the app
 *  writes a day, "15.2.2027"-style parts, for the caller to look for. */
export async function pickNextMonth15(scope: Page | Locator, label: string): Promise<Date> {
  const field = scope.getByText(label).locator("xpath=..");
  await field.getByRole("button").first().click();
  await field.getByRole("button", { name: "החודש הבא" }).click();
  await field.getByRole("button", { name: /^15 / }).click();
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 15);
}
