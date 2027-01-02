import { expect, test } from "../fixtures";

test("a couple marks items on the studio's public form, and it opens as an event with a draft quote", async ({ seed, signedIn, visitor }) => {
  const { studio } = await seed("quoted-event");
  const owner = await signedIn(studio);
  const items = owner.getByRole("group").getByRole("button", { pressed: false });

  const { link, names } = await test.step("the owner picks items and turns the form on", async () => {
    await owner.goto("/settings#inquiries");
    const names: string[] = [];
    for (const shelf of ["שולחנות", "כיסאות"]) {
      await owner.getByRole("searchbox", { name: "חיפוש בקטלוג" }).fill(shelf);
      const first = items.filter({ hasNotText: "פניות" }).filter({ has: owner.locator("span.leading-snug") }).first();
      names.push((await first.locator("span.leading-snug").first().innerText()).trim());
      await first.click();
    }
    await owner.getByRole("switch", { name: /^הטופס פעיל/ }).click();
    await owner.getByRole("button", { name: "שמירה", exact: true }).click();
    await expect(owner.getByText("נשמר. הטופס פעיל.")).toBeVisible();
    return { link: await owner.getByRole("textbox", { name: "קישור", exact: true }).inputValue(), names };
  });

  const couple = `נועה ואיתי ${crypto.randomUUID().slice(0, 6)}`;
  await test.step("a couple with no account marks two items and sends", async () => {
    const page = await visitor();
    await page.goto(link);
    for (const name of names) await page.getByRole("button", { name, exact: true }).click();
    await page.getByRole("button", { name: /^שליחה עם 2 פריטים/ }).click();
    await expect(page.getByText("איך קוראים לכם?")).toBeVisible();
    await page.getByRole("textbox", { name: /^שמות/ }).fill(couple);
    await page.getByRole("textbox", { name: /^טלפון/ }).fill("050-1234567");
    await page.getByRole("textbox", { name: /^כמה אורחים/ }).fill("200");
    await page.getByRole("button", { name: /^שליחה עם 2 פריטים/ }).click();
    await expect(page.getByRole("heading", { name: "הפנייה נשלחה" })).toBeVisible();
  });

  await test.step("another site may frame the form, and nothing else of Eve", async () => {
    const framed = await owner.request.get(link);
    expect(framed.headers()["content-security-policy"]).toContain("frame-ancestors *");
    expect(framed.headers()["x-frame-options"]).toBeUndefined();
    const login = await owner.request.get("/login");
    expect(login.headers()["x-frame-options"]).toBe("DENY");
  });

  await test.step("the studio opens it as an event with its quote", async () => {
    await owner.goto("/dashboard");
    await owner.getByRole("button", { name: new RegExp(couple) }).click();
    const drawer = owner.getByRole("dialog", { name: couple });
    await expect(drawer.getByText(names[0])).toBeVisible();
    await drawer.getByRole("button", { name: "פתיחת אירוע עם הצעת מחיר" }).click();
    await owner.waitForURL(/\/outputs/);
    await owner.getByRole("button", { name: /^תוספות/ }).click();
    await expect(owner.getByRole("textbox", { name: "תיאור התוספת" }).first()).toHaveValue(`${names[0]} × 20`);
    await expect(owner.getByText("עדיין אין פריטים בעיצוב.")).toBeHidden();
  });

  await test.step("answered, it leaves the dashboard and stays among all the inquiries", async () => {
    await owner.goto("/dashboard");
    await expect(owner.getByRole("heading", { name: "לוח בקרה" }).first()).toBeVisible();
    await expect(owner.getByRole("button", { name: new RegExp(couple) })).toBeHidden();
    await owner.goto("/settings#inquiries");
    await owner.getByRole("link", { name: "לכל הפניות" }).click();
    await owner.getByRole("button", { name: new RegExp(couple) }).click();
    await expect(owner.getByRole("dialog", { name: couple }).getByRole("link", { name: "לאירוע שנפתח" })).toBeVisible();
  });
});
