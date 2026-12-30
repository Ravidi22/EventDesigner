import { expect, test } from "../fixtures";

test("a client joins by the designer's link and sends a proposal back", async ({ seed, signedIn, visitor }) => {
  const { studio, event } = await seed("shared-event");
  const note = "הזזנו את השולחן קרוב יותר לרחבה";
  const designer = await signedIn(studio);

  const link = await test.step("the designer shares the event and is shown the link", async () => {
    await designer.goto(`/dashboard?event=${event.id}`);
    const drawer = designer.getByRole("dialog", { includeHidden: false });
    await drawer.getByRole("button", { name: /^שיתוף עם הלקוח/ }).click();
    await drawer.getByRole("button", { name: "שיתוף עם הלקוח", exact: true }).click();
    await drawer.getByRole("textbox", { name: "אימייל" }).fill(`client-${crypto.randomUUID()}@example.test`);
    await drawer.getByRole("button", { name: "שליחת הזמנה" }).click();
    return drawer.getByRole("textbox", { name: "קישור ההזמנה" }).inputValue();
  });

  const client = await visitor();
  await test.step("the client opens it on a browser of their own and chooses a password", async () => {
    await client.goto(link);
    await client.getByRole("textbox", { name: "שם מלא" }).fill("איתי לוי");
    await client.getByRole("textbox", { name: "סיסמה" }).fill(crypto.randomUUID());
    await client.getByRole("button", { name: "כניסה לאירוע" }).click();
    await client.getByRole("link", { name: /לסקיצה של האירוע/ }).click();
    await client.waitForURL((url) => url.pathname === `/client/events/${event.id}`);
  });

  // Moves a table and does not add one: "שולחן חדש" opens its list above the sketch, under the page's
  // header, where nobody can press it (found by this flow, reported on its pull request).
  await test.step("moves a table and sends it", async () => {
    await client.getByRole("button", { name: "הצעת שינויים בסקיצה" }).click();
    // The press asks the server for a proposal, and until it answers the sketch ignores a drag. The button
    // goes in the same render that starts the editing (found on a slow server, EVE-101).
    await expect(client.getByRole("button", { name: "הצעת שינויים בסקיצה" })).toBeHidden();
    const table = await client.getByText("0/10").boundingBox();
    if (!table) throw new Error("the table is not on the sketch");
    const [x, y] = [table.x + table.width / 2, table.y + table.height / 2];
    await client.mouse.move(x, y);
    await client.mouse.down();
    await client.mouse.move(x + 200, y + 150, { steps: 8 });
    await client.mouse.up();
    await expect(client.getByRole("heading", { name: "מה שיניתם" })).toBeVisible();
    await client.getByRole("button", { name: "שליחה למעצב" }).click();
    await client.getByRole("textbox", { name: "הודעה למעצב" }).fill(note);
    await client.getByRole("button", { name: "שליחה", exact: true }).click();
    await expect(client.getByRole("heading", { name: "נשלח למעצב" })).toBeVisible();
  });

  await test.step("the designer finds it waiting on the drawing", async () => {
    await designer.goto("/studio");
    await expect(designer.getByText(/איתי לוי.*שינויים בסקיצה/)).toBeVisible();
    await designer.getByRole("button", { name: "לסקירה" }).click();
    await expect(designer.getByText(note)).toBeVisible();
  });
});
