import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";

const AXE = path.resolve(__dirname, "../../node_modules/axe-core/axe.min.js");

/** What a machine can tell of WCAG 2.2 AA on the screen as it stands: names, roles, contrast, sizes. */
async function expectAccessible(page: Page, where: string): Promise<void> {
  await page.addScriptTag({ path: AXE });
  const faults = await page.evaluate(async () => {
    const { axe } = window as unknown as { axe: typeof import("axe-core") };
    const found = await axe.run(document, {
      resultTypes: ["violations"],
      runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      // A table on the plan is named in words ("שולחן 1, 0 מתוך 12") over the figures drawn on it.
      rules: { "label-content-name-mismatch": { enabled: false } },
    });
    return found.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} - ${n.any[0]?.message ?? v.help}`));
  });
  expect(faults, where).toEqual([]);
}

/** Opened, and still: a card half way through its fade has half its contrast. */
async function open(page: Page, url: string): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeAttached();
}

test("the screens anybody can open are accessible", async ({ visitor }) => {
  const page = await visitor();
  for (const url of ["/", "/login", "/signup", "/accessibility"]) {
    await test.step(url, async () => {
      await open(page, url);
      await expectAccessible(page, url);
    });
  }
});

test("a studio's screens are accessible, and work without a mouse", async ({ seed, signedIn }) => {
  const { studio, event } = await seed("quoted-event");
  const page = await signedIn(studio);

  for (const url of ["/dashboard", "/catalog", "/production", "/settings", "/settings#inquiries", "/inquiries", "/outputs", "/studio"]) {
    await test.step(url, async () => {
      if (url === "/outputs") {
        await open(page, `/dashboard?event=${event.id}`);
        await expect(page.getByRole("dialog")).toBeVisible();
        await expectAccessible(page, "the event's drawer");
      }
      await open(page, url);
      await expectAccessible(page, url);
    });
  }

  await test.step("a table on the sketch is picked with Enter", async () => {
    const table = page.getByRole("group").getByRole("button", { name: /^שולחן/ }).first();
    const picked = page.getByText("תפוסה", { exact: true });
    await expect(picked).toBeHidden();
    await table.focus();
    await page.keyboard.press("Enter");
    await expect(picked).toBeVisible();
  });

  await test.step("the first Tab offers to skip the menu", async () => {
    await open(page, "/dashboard");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "דילוג לתוכן" }).or(page.getByRole("button", { name: "דילוג לתוכן" }))).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
  });

  await test.step("a menu takes the focus and gives it back", async () => {
    const trigger = page.locator('[aria-haspopup="menu"]:visible').first();
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
