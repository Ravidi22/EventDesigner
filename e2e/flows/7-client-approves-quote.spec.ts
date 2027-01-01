import { expect, test } from "../fixtures";

test("a client approves the quote in their own area, and the studio sees it", async ({ seed, signedIn, visitor }) => {
  const { studio, event, total } = await seed("quoted-event");
  const price = `₪${total.toLocaleString("en-US")}`;
  const designer = await signedIn(studio);
  const drawer = designer.getByRole("dialog", { includeHidden: false });

  const link = await test.step("the designer shares the event, and shows its quote", async () => {
    await designer.goto(`/dashboard?event=${event.id}`);
    await drawer.getByRole("button", { name: /^שיתוף עם הלקוח/ }).click();
    await drawer.getByRole("button", { name: "שיתוף עם הלקוח", exact: true }).click();
    await drawer.getByRole("textbox", { name: "אימייל" }).fill(`client-${crypto.randomUUID()}@example.test`);
    await drawer.getByRole("button", { name: "שליחת הזמנה" }).click();
    const invitation = await drawer.getByRole("textbox", { name: "קישור ההזמנה" }).inputValue();
    await drawer.getByRole("button", { name: "שינוי", exact: true }).click();
    const rules = designer.getByRole("dialog", { name: "מה אפשר לשנות בסקיצה" });
    await rules.getByRole("button", { name: "הצעת המחיר", exact: true }).click();
    await rules.getByRole("button", { name: "שמירה", exact: true }).click();
    await expect(drawer.getByText("הצעת המחיר מוצגת")).toBeVisible();
    return invitation;
  });

  const client = await visitor();
  await test.step("the client joins, reads the quote and approves it", async () => {
    await client.goto(link);
    await client.getByRole("textbox", { name: "שם מלא" }).fill("נועה לוי");
    await client.getByRole("textbox", { name: "סיסמה" }).fill(crypto.randomUUID());
    await client.getByRole("button", { name: "כניסה לאירוע" }).click();
    await client.waitForURL((url) => url.pathname === `/client/events/${event.id}`);
    await client.getByRole("navigation", { name: "ניווט ראשי" }).getByRole("link", { name: /הצעת מחיר/ }).click();
    await client.getByRole("button", { name: "אישור ההצעה" }).click();
    const question = client.getByRole("dialog").filter({ hasText: "לאשר את הצעת המחיר?" });
    await expect(question.getByText(price)).toBeVisible();
    await question.getByRole("button", { name: "אישור ההצעה" }).click();
    await expect(client.getByText(/^ההצעה אושרה ב־.* · נועה לוי$/)).toBeVisible();
    await expect(client.getByRole("button", { name: "אישור ההצעה" })).toBeHidden();
  });

  await test.step("the studio hears of it, and the event says who approved", async () => {
    await designer.goto(`/dashboard?event=${event.id}`);
    await drawer.getByRole("button", { name: /^הצעת מחיר ותשלומים/ }).click();
    await expect(drawer.getByText(/^אושרה באזור הלקוח · נועה לוי/)).toBeVisible();
  });
});
