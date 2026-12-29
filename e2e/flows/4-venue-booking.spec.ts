import { expect, pickNextMonth15, test } from "../fixtures";

test("a venue books an evening and links it to the designer's own event", async ({ seed, signedIn }) => {
  const { venue, hall, studio, event } = await seed("venue-booking");
  const host = await signedIn(venue);
  const booking = "משפחת אברהם";
  const guests = "240";

  await test.step("the venue books the hall", async () => {
    await host.goto("/bookings");
    await host.getByRole("button", { name: "אירוע ראשון" }).click();
    const form = host.getByRole("dialog");
    await form.getByRole("textbox", { name: "שם הלקוח" }).fill(booking);
    await pickNextMonth15(form, "תאריך");
    await form.getByRole("button", { name: "אולמות ואזורים" }).click();
    await form.getByRole("option", { name: hall }).click();
    await form.getByRole("textbox", { name: "מוזמנים" }).fill(guests);
    await form.getByRole("button", { name: "פתיחת האירוע" }).click();
  });

  const drawer = host.getByRole("dialog").filter({ hasText: "המעצב" });
  await test.step("and names its designer", async () => {
    await expect(drawer.getByRole("heading", { name: booking })).toBeVisible();
    await drawer.getByPlaceholder("designer@studio.co.il").fill(studio.email);
    await drawer.getByRole("button", { name: "קישור", exact: true }).click();
    await expect(drawer.getByText("ממתין לאישור המעצב")).toBeVisible();
  });

  const designer = await signedIn(studio);
  await test.step("the designer links it to the event they already have", async () => {
    await designer.getByRole("button", { name: /^התראות/ }).click();
    const sheet = designer.getByRole("dialog");
    await expect(sheet.getByText(`${venue.business} הזמינו אתכם לעצב אירוע`)).toBeVisible();
    await sheet.getByRole("combobox", { name: "לקשר לאירוע" }).click();
    await sheet.getByRole("option", { name: new RegExp(event.name) }).click();
    await sheet.getByRole("button", { name: "אישור וקישור" }).click();
    await expect(sheet.getByRole("button", { name: "אישור וקישור" })).toBeHidden();
  });

  await test.step("the designer's event now follows the hall's", async () => {
    await designer.goto(`/dashboard?event=${event.id}`);
    const own = designer.getByRole("dialog");
    await expect(own.getByRole("heading", { name: `מהאולם · ${venue.business}` })).toBeVisible();
    await expect(own.getByRole("paragraph").filter({ hasText: `${guests} אורחים` })).toBeVisible();
    await expect(own.getByText(hall).first()).toBeVisible();
  });

  await test.step("and the venue sees the link stand", async () => {
    await host.reload();
    await host.getByRole("button", { name: new RegExp(booking) }).first().click();
    await expect(drawer.getByText("מקושר", { exact: true })).toBeVisible();
    await expect(drawer.getByText(studio.business)).toBeVisible();
  });
});
