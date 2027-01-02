import { strToU8, zipSync } from "fflate";
import { expect, test } from "../fixtures";

/** The least an Excel workbook is: one sheet, its words written in the cells. */
function workbook(rows: (string | number)[][]): Buffer {
  const cell = (v: string | number, ref: string) => (typeof v === "number" ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`);
  const sheet = rows.map((row, y) => `<row r="${y + 1}">${row.map((v, x) => cell(v, `${"ABCD"[x]}${y + 1}`)).join("")}</row>`).join("");
  return Buffer.from(
    zipSync({
      "xl/workbook.xml": strToU8('<workbook xmlns:r="r"><sheets><sheet name="אורחים" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
      "xl/worksheets/sheet1.xml": strToU8(`<worksheet><sheetData>${sheet}</sheetData></worksheet>`),
    }),
  );
}

test("a client imports the guests from Excel, seats them from the table, and the studio sees who sits there", async ({ seed, signedIn }) => {
  const { studio, client, event } = await seed("seating-event");
  const couple = await signedIn(client);
  const window = couple.getByRole("dialog");

  await test.step("the empty screen takes a file, and shows what it read before saving", async () => {
    await couple.goto(`/client/events/${event.id}?tab=seating`);
    await expect(couple.getByText("ייבוא מקובץ אקסל")).toBeVisible();
    await couple.getByLabel("קובץ של רשימת אורחים").first().setInputFiles({
      name: "guests.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: workbook([["שם", "כמות", "טלפון", "קבוצה"], ["משפחת כהן", 5, "050-1234567", "משפחה"], ["דני ורותי לוי", 2, "0521112233", "חברים"]]),
    });
    await expect(window.getByRole("textbox", { name: "טלפון" }).first()).toHaveValue("050-1234567");
    await window.getByRole("button", { name: "ייבוא 2 רשומות (7 אורחים)" }).click();
    await expect(couple.getByText("050-1234567")).toBeVisible();
  });

  await test.step("a table's window seats a guest of the list, and one nobody had written down", async () => {
    await couple.getByRole("button", { name: /^שולחן 3\b/ }).first().click();
    const add = window.getByRole("searchbox", { name: "שם מהרשימה, או אורח חדש" });
    await add.fill("כהן");
    await window.getByRole("list", { name: "אפשר להושיב כאן" }).getByRole("button", { name: /משפחת כהן/ }).click();
    await expect(window.getByText("5 מתוך 10 מקומות")).toBeVisible();
    await add.fill("סבתא רחל 2 053-7654321");
    await add.press("Enter");
    await expect(window.getByText("7 מתוך 10 מקומות")).toBeVisible();
    await window.getByRole("button", { name: "סיום" }).click();
  });

  await test.step("the studio reads the same, with the phones", async () => {
    const designer = await signedIn(studio);
    await designer.goto(`/seating?event=${event.id}&table=t-3`);
    const seated = designer.getByRole("dialog").getByRole("list", { name: "יושבים בשולחן 3" });
    await expect(seated.getByRole("listitem")).toHaveCount(2);
    await expect(seated).toContainText("משפחת כהן");
    await expect(seated).toContainText("053-7654321");
  });
});
