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
    // A client with one event lands on it, and the side menu leads to the sketch.
    await client.waitForURL((url) => url.pathname === `/client/events/${event.id}`);
    await client.getByRole("navigation", { name: "ניווט ראשי" }).getByRole("link", { name: "סקיצה" }).click();
  });

  const propose = client.getByRole("button", { name: "הצעת שינויים בסקיצה" });
  const changed = client.getByRole("button", { name: /^מה שיניתם.*שינוי/ });
  const dragTheTable = async () => {
    const table = await client.getByText("0/10").boundingBox();
    if (!table) throw new Error("the table is not on the sketch");
    const [x, y] = [table.x + table.width / 2, table.y + table.height / 2];
    await client.mouse.move(x, y);
    await client.mouse.down();
    await client.mouse.move(x + 200, y + 150, { steps: 8 });
    await client.mouse.up();
  };
  // Every server action of this page is a POST to its own address.
  const page = (url: URL) => url.pathname === `/client/events/${event.id}`;

  /** Press with the connection down: the screen says so. `reached`: the server did it, and only its answer was lost. */
  const failing = async (press: () => Promise<void>, says: RegExp, { reached = false } = {}) => {
    await client.route(page, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      if (reached) await route.fetch();
      await route.abort();
    });
    await press();
    await expect(client.getByText(says)).toBeVisible();
    await client.unroute(page);
  };
  const preparing = client.getByText("מכינים את הסקיצה לעריכה…");
  /** Press with the answer held back: the sketch says it is being prepared, and `meanwhile` runs under it. */
  const slowly = async (press: () => Promise<void>, meanwhile: () => Promise<void>) => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await client.route(page, async (route) => {
      if (route.request().method() === "POST") await held;
      await route.fallback();
    });
    await press();
    await expect(preparing).toBeVisible();
    await meanwhile();
    answer();
    await expect(preparing).toBeHidden();
    await client.unroute(page);
  };

  await test.step("a press the server never answers says so, and can be pressed again", async () => {
    await failing(() => propose.click(), /לא הצלחנו לפתוח את הסקיצה לעריכה/);
    await expect(propose).toBeEnabled();
  });

  await test.step("while the server is slow the sketch takes no drag", async () => {
    await slowly(() => propose.click(), dragTheTable);
    await expect(client.getByRole("button", { name: "שליחה למעצב" })).toBeDisabled();
    await expect(changed).toBeHidden();
  });

  await test.step("moves a table and sends it", async () => {
    await dragTheTable();
    await expect(changed).toBeVisible();
    await client.getByRole("button", { name: "שליחה למעצב" }).click();
    await client.getByRole("textbox", { name: "הודעה למעצב" }).fill(note);
    const send = client.getByRole("button", { name: "שליחה", exact: true });
    const sent = client.getByText("נשלח למעצב", { exact: true });
    await expect(send).toBeEnabled(); // saved, so the only answer lost is the sending's
    await failing(() => send.click(), /ההצעה לא נשלחה/);
    // The question closed with the press; asked again, it still holds what was written.
    await client.getByRole("button", { name: "שליחה למעצב" }).click();
    await expect(client.getByRole("textbox", { name: "הודעה למעצב" })).toHaveValue(note);
    await send.click();
    await expect(sent).toBeVisible();
  });

  await test.step("takes it back, and sends it again", async () => {
    const takeBack = client.getByRole("button", { name: "משיכת ההצעה להמשך עריכה" });
    await failing(() => takeBack.click(), /לא הצלחנו למשוך את ההצעה/, { reached: true });
    await slowly(() => takeBack.click(), async () => {});
    await expect(changed).toBeVisible();
    await failing(async () => {
      await client.getByRole("button", { name: "חזרה לסקיצה של המעצב" }).click();
      await client.getByRole("button", { name: "מחיקת השינויים" }).click();
    }, /השינויים לא נמחקו/);
    await expect(changed).toBeVisible();
    await client.getByRole("button", { name: "שליחה למעצב" }).click();
    await client.getByRole("textbox", { name: "הודעה למעצב" }).fill(note);
    await client.getByRole("button", { name: "שליחה", exact: true }).click();
    await expect(client.getByText("נשלח למעצב", { exact: true })).toBeVisible();
  });

  await test.step("the designer finds it waiting on the drawing", async () => {
    await designer.goto("/studio");
    await expect(designer.getByText(/איתי לוי.*שינויים בסקיצה/)).toBeVisible();
    await designer.getByRole("button", { name: "לסקירה" }).click();
    await expect(designer.getByText(note)).toBeVisible();
  });
});
