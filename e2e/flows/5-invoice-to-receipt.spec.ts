import { expect, test } from "../fixtures";

test("an order and an invoice are issued, and the payment gets its receipt", async ({ seed, signedIn }) => {
  const { studio, event, total } = await seed("quoted-event");
  const price = `₪${total.toLocaleString("en-US")}`;
  const page = await signedIn(studio);
  /** Every fiscal document asks once more before it takes a number that can never be given back. */
  const issue = async (label: string) => {
    await page.getByRole("button", { name: label, exact: true }).click();
    await page.getByRole("button", { name: "הפקה", exact: true }).click();
  };

  await page.goto(`/dashboard?event=${event.id}`);
  await page.getByRole("button", { name: /^הצעת מחיר ותשלומים/ }).click();
  await test.step("the client's yes becomes an order", async () => {
    await page.getByRole("button", { name: "הלקוח אישר - הפקת הזמנה" }).click();
    await page.getByRole("textbox", { name: "ת.ז / ח.פ" }).fill("123456782");
    await page.getByRole("textbox", { name: "כתובת" }).fill("הרצל 1, תל אביב");
    await issue("הפקת ההזמנה");
    await expect(page.getByRole("link", { name: /^הזמנה \d+/ }).first()).toBeVisible();
  });

  await test.step("an invoice is issued for all of it", async () => {
    await page.getByRole("button", { name: "פעולות חיוב" }).click();
    await page.getByRole("menuitem", { name: "חשבונית מס לתשלום" }).click();
    await page.getByRole("textbox", { name: "סכום כולל מע״מ" }).fill(String(total));
    await issue("הפקת חשבונית מס");
    await expect(page.getByRole("link", { name: /^חשבונית מס \d+/ })).toBeVisible();
  });

  await test.step("the money arrives against that invoice", async () => {
    await page.getByRole("button", { name: "התקבל תשלום" }).click();
    await page.getByRole("combobox", { name: "על חשבונית" }).click();
    await page.getByRole("option", { name: /^חשבונית מס \d+/ }).click();
    await issue("הפקת קבלה");
    await expect(page.getByRole("link", { name: /^קבלה \d+/ })).toBeVisible();
  });

  await test.step("the event is paid in full, and the receipt says for which invoice", async () => {
    // Read again from the server. The device remembers the drawer's open folds, so this one still is.
    await page.reload();
    const money = page.getByRole("button", { name: /^הצעת מחיר ותשלומים/ });
    await expect(money).toHaveAttribute("aria-expanded", "true");
    await expect(money).toContainText("שולם במלואו");
    const label = await page.getByRole("link", { name: /^חשבונית מס \d+/ }).innerText();
    const invoice = label.match(/חשבונית מס \d+/)?.[0] ?? label;
    await page.getByRole("link", { name: /^קבלה \d+/ }).click();
    await page.waitForURL("**/billing/*");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: /^קבלה \d+/ }).first()).toBeVisible();
    await expect(main).toContainText(event.name);
    await expect(main).toContainText(price);
    await expect(main).toContainText(invoice);
  });
});
