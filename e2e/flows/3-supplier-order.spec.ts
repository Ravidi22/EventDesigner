import { expect, test } from "../fixtures";

test("a studio orders from a supplier, and the supplier's answer comes back", async ({ seed, signedIn }) => {
  const { studio, supplier, event, piece, quantity } = await seed("supplier-order");
  const reply = "נגיע ביום ההקמה בשמונה";
  const designer = await signedIn(studio);

  await test.step("the order is worked out from the drawing, and sent", async () => {
    await designer.goto("/suppliers");
    await expect(designer.getByRole("row", { name: new RegExp(piece) })).toContainText(`${quantity} יחידות`);
    await designer.getByRole("button", { name: "שליחת הזמנה", exact: true }).click();
    const order = designer.getByRole("dialog");
    await order.getByRole("textbox", { name: "הערה לספק" }).fill(`לאירוע ${event.name}`);
    await order.getByRole("button", { name: "שליחת ההזמנה" }).click();
    await expect(designer.getByRole("button", { name: /^ממתינים לתשובה/ })).toContainText("1");
  });

  const warehouse = await signedIn(supplier);
  await test.step("the supplier finds it in the inbox and confirms", async () => {
    await warehouse.goto("/orders");
    const order = warehouse.getByRole("listitem").filter({ hasText: studio.business });
    await expect(order.getByRole("row", { name: new RegExp(piece) })).toContainText(`${quantity} יחידות`);
    await expect(order).toContainText(event.name);
    await order.getByRole("textbox", { name: /^תשובה/ }).fill(reply);
    await order.getByRole("button", { name: "אישור", exact: true }).click();
    await expect(order.getByRole("button", { name: "סימון כסופק" })).toBeVisible();
  });

  await test.step("the studio reads the answer", async () => {
    await designer.reload();
    await expect(designer.getByRole("button", { name: /^אושרו/ })).toContainText("1");
    const answered = designer.getByRole("listitem").filter({ hasText: supplier.business });
    await expect(answered).toContainText("אושרה");
    await expect(answered).toContainText(reply);
  });
});
