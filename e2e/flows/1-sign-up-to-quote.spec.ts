import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { expect, pickNextMonth15, test } from "../fixtures";

// The first day of a new studio, through the screens alone: nothing is seeded.
test("a new studio signs up, draws a venue, opens an event and downloads its quote", async ({ visitor }) => {
  const page = await visitor();
  const plan = page.getByRole("main").getByRole("group", { name: /תרשים האולם|סקיצת האירוע/ });
  /** A press on the plan, at a share of its width and height. */
  const press = async (x: number, y: number) => {
    const box = await plan.boundingBox();
    if (!box) throw new Error("the plan is not on screen");
    await plan.click({ position: { x: box.width * x, y: box.height * y } });
  };

  await test.step("sign up and open the business", async () => {
    await page.goto("/signup");
    await page.getByRole("textbox", { name: "שם מלא" }).fill("נועה כהן");
    await page.getByRole("textbox", { name: "אימייל" }).fill(`sign-up-${crypto.randomUUID()}@example.test`);
    await page.getByRole("textbox", { name: "סיסמה" }).fill(crypto.randomUUID());
    await page.getByRole("button", { name: "פתיחת חשבון" }).click();

    await page.waitForURL("**/welcome");
    await page.getByRole("radio", { name: /^סטודיו לעיצוב אירועים/ }).click();
    await page.getByRole("textbox", { name: "שם העסק" }).fill("סטודיו נועה");
    await page.getByRole("button", { name: "כניסה לסטודיו" }).click();
    await page.waitForURL("**/dashboard");
  });

  await test.step("draw the venue: four walls, and a name for the room inside them", async () => {
    await page.goto("/halls");
    await page.getByRole("button", { name: "שרטוט אולם חדש" }).click();
    await expect(page.getByRole("button", { name: /^שרטוט קירות/ })).toHaveAttribute("aria-pressed", "true");
    for (const [x, y] of [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7], [0.3, 0.3]]) await press(x, y);
    // Closing the room on its first corner is what asks for its name.
    await page.getByRole("textbox", { name: "שם האזור" }).fill("אולם ראשי");
    await page.getByRole("button", { name: "שמירה", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "שם האזור" })).toBeHidden();
    await expect(page.getByText("נשמר", { exact: true })).toBeVisible();
  });

  await test.step("open an event in that room", async () => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "יצירת אירוע חדש" }).click();
    const form = page.getByRole("dialog");
    await form.getByRole("textbox", { name: "שם - לקוח/ה 1" }).fill("דנה ויואב");
    await form.getByRole("button", { name: "חתונה", exact: true }).click();
    await pickNextMonth15(form, "תאריך האירוע");
    await form.getByRole("textbox", { name: "אורחים" }).fill("120");
    // The room drawn a moment ago, read back from the server: proof the venue was saved.
    await form.getByRole("button", { name: "אולם ראשי" }).click();
    await form.getByRole("button", { name: "פתיחת האירוע" }).click();
    await page.waitForURL("**/meeting**");
  });

  await test.step("place a table: a quote is made of what is drawn", async () => {
    await page.goto("/studio");
    await expect(page.getByRole("heading", { level: 1, name: "דנה ויואב" })).toBeVisible();
    await page.getByRole("searchbox", { name: "חיפוש בקטלוג" }).fill("עגול 180");
    await page.getByRole("button", { name: /^עגול 180 / }).click();
    await press(0.5, 0.5);
    await expect(page.getByRole("group", { name: /סקיצת האירוע/ })).toContainText("0/12");
    await expect(page.getByText("נשמר", { exact: true })).toBeVisible();
  });

  await test.step("price the quote and download it", async () => {
    await page.goto("/outputs");
    const price = page.getByRole("textbox", { name: "מחיר סופי ללקוח" });
    await price.fill("12500");
    await price.press("Tab");
    await expect(page.getByRole("button", { name: /^מחירים/ })).toContainText("₪12,500");

    // Issuing seals the drawing, then every page is photographed on the device: the slow step.
    const download = page.waitForEvent("download", { timeout: 60_000 });
    await page.getByRole("button", { name: "הורדת PDF" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^הצעת מחיר.*דנה ויואב.*\.pdf$/);

    const bytes = await readFile(await file.path());
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(3);
    expect(pdf.getTitle()).toBe("הצעת מחיר לעיצוב חתונה");
    // Its pages are pictures; a file of blank ones is a few kilobytes.
    expect(bytes.length).toBeGreaterThan(100_000);
  });

  await test.step("the quote is on the event, as issued", async () => {
    await page.reload();
    await expect(page.getByRole("button", { name: /^הצעת מחיר/ })).not.toContainText("טרם נשלחה");
    await expect(page.getByRole("button", { name: /^מחירים/ })).toContainText("₪12,500");
  });
});
