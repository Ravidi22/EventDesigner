// npm run check:pattern-map-keys — the self-check of ./pattern-map-keys.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { mapKeyTarget, mapPlace, mapRows, mapTableName, type MapSpot } from "./pattern-map-keys";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const ids = (rows: MapSpot[][]) => rows.map((r) => r.map((s) => s.id).join(","));

// A 3 × 4 room of rounds, 3m apart, a little hand-placed jitter: id = row, column (column 0 at the LEFT).
const grid: MapSpot[] = [];
for (let r = 0; r < 3; r++)
  for (let c = 0; c < 4; c++) grid.push({ id: `${r}${c}`, position: { x: c * 3000 + ((r + c) % 2) * 120, y: r * 3000 - (c % 2) * 90 }, sizeMm: 1800 });
const rows = mapRows(grid);

// Reading order: the rows top to bottom, each RIGHT TO LEFT, as Hebrew reads.
assert(JSON.stringify(ids(rows)) === JSON.stringify(["03,02,01,00", "13,12,11,10", "23,22,21,20"]), "rows top to bottom, each right to left");
assert(JSON.stringify(ids(mapRows([...grid].reverse()))) === JSON.stringify(ids(rows)), "…whatever order the tables come in");
assert(mapRows([]).length === 0, "an empty map has no rows");

// ← is the NEXT table (the one to the left), → the previous (the one to the right) — RTL.
assert(mapKeyTarget(rows, "03", "ArrowLeft") === "02", "← goes to the table on the left");
assert(mapKeyTarget(rows, "02", "ArrowRight") === "03", "→ goes to the table on the right");
assert(mapKeyTarget(rows, "00", "ArrowLeft") === "13", "← past a row's left end: the next row's first, on the right");
assert(mapKeyTarget(rows, "13", "ArrowRight") === "00", "→ past a row's right end: the row above's last, on the left");
assert(mapKeyTarget(rows, "20", "ArrowLeft") === "20", "← on the last table: nowhere further, it stays");
assert(mapKeyTarget(rows, "03", "ArrowRight") === "03", "→ on the first table: it stays");
// ↑ / ↓ cross to the row above / below, to the table nearest straight across.
assert(mapKeyTarget(rows, "02", "ArrowDown") === "12", "↓ goes to the table below");
assert(mapKeyTarget(rows, "12", "ArrowUp") === "02", "↑ goes to the table above");
assert(mapKeyTarget(rows, "01", "ArrowUp") === "01", "↑ on the top row stays");
assert(mapKeyTarget(rows, "21", "ArrowDown") === "21", "↓ on the bottom row stays");
assert(mapKeyTarget(rows, "12", "Home") === "03" && mapKeyTarget(rows, "12", "End") === "20", "Home / End: the first and the last");
assert(mapKeyTarget(rows, "12", "Tab") === null && mapKeyTarget(rows, "12", " ") === null && mapKeyTarget(rows, "12", "a") === null, "other keys are not the map's");
assert(mapKeyTarget(rows, "nope", "ArrowLeft") === null, "a table not on the map goes nowhere");
{
  // Every table is reached by ← alone, from the first, once each.
  const seen = ["03"];
  for (let i = 0; i < 20; i++) {
    const to = mapKeyTarget(rows, seen[seen.length - 1], "ArrowLeft")!;
    if (to === seen[seen.length - 1]) break;
    seen.push(to);
  }
  assert(seen.length === 12 && new Set(seen).size === 12, "← walks every table once");
}
{
  // Uneven rows, as a hall laid by hand: two tables over four. ↓ takes the nearest across; a tie
  // goes to the one on the right (the first in reading order).
  const uneven = mapRows([
    { id: "a", position: { x: 1000, y: 0 }, sizeMm: 1800 },
    { id: "b", position: { x: 8000, y: 0 }, sizeMm: 1800 },
    { id: "w", position: { x: 0, y: 3000 }, sizeMm: 1800 },
    { id: "x", position: { x: 3000, y: 3000 }, sizeMm: 1800 },
    { id: "y", position: { x: 6000, y: 3000 }, sizeMm: 1800 },
    { id: "z", position: { x: 9000, y: 3000 }, sizeMm: 1800 },
  ]);
  assert(mapKeyTarget(uneven, "b", "ArrowDown") === "z", "↓ from the right: the nearest below");
  assert(mapKeyTarget(uneven, "a", "ArrowDown") === "w", "↓ from the left: the nearest below");
  assert(mapKeyTarget(uneven, "x", "ArrowUp") === "a" && mapKeyTarget(uneven, "y", "ArrowUp") === "b", "↑ to the nearest above");
  const tie = mapRows([
    { id: "top", position: { x: 4500, y: 0 }, sizeMm: 1800 },
    { id: "L", position: { x: 3000, y: 3000 }, sizeMm: 1800 },
    { id: "R", position: { x: 6000, y: 3000 }, sizeMm: 1800 },
  ]);
  assert(mapKeyTarget(tie, "top", "ArrowDown") === "R", "a tie goes to the table on the right");
}

// A table's place: its row from the top, its place in the row from the right.
assert(JSON.stringify(mapPlace(rows, "12")) === JSON.stringify({ row: 2, fromRight: 2 }), "a place: row 2, second from the right");
assert(JSON.stringify(mapPlace(rows, "03")) === JSON.stringify({ row: 1, fromRight: 1 }), "the first table is row 1, first from the right");
assert(mapPlace(rows, "nope") === undefined, "no such table, no place");

// The NAME a screen reader says: the number the plan shows; without one, the kind and the place.
assert(mapTableName({ number: 12, tables: 1 }) === "שולחן 12", "a numbered table is its number");
assert(mapTableName({ number: 0, tables: 1 }) === "שולחן ראש", "0 is the head table");
assert(mapTableName({ number: 3, tables: 2 }) === "שולחן 3, בלוק של 2 שולחנות", "a block says it is one");
assert(mapTableName({ kind: "עגול 180", tables: 1 }, { row: 2, fromRight: 3 }) === "שולחן ללא מספר, עגול 180, שורה 2 מלמעלה, שלישי מימין", "no number: the kind and the place");
assert(mapTableName({ tables: 1 }, { row: 1, fromRight: 1 }) === "שולחן ללא מספר, שורה 1 מלמעלה, ראשון מימין", "no kind either: the place alone");
assert(mapTableName({ tables: 1 }, { row: 4, fromRight: 12 }) === "שולחן ללא מספר, שורה 4 מלמעלה, ה־12 מימין", "past the tenth, by number");
assert(mapTableName({ kind: "מלבן 240×120", tables: 3 }, { row: 1, fromRight: 2 }) === "בלוק של 3 שולחנות ללא מספר, שורה 1 מלמעלה, שני מימין", "an unnumbered block: the place");
assert(mapTableName({ number: 5, tables: 1 }, undefined, { source: true }) === "שולחן 5, המקור", "the source says so");
assert(mapTableName({ number: 7, tables: 1 }, undefined, { shade: "שמנת" }) === "שולחן 7, שמנת", "with two shades, the shade it gets");
{
  const a = mapTableName({ kind: "עגול 180", tables: 1 }, mapPlace(rows, "01"));
  const b = mapTableName({ kind: "עגול 180", tables: 1 }, mapPlace(rows, "11"));
  assert(a !== b, "two unnumbered tables of one kind are told apart");
}
assert(
  [mapTableName({ number: 3, tables: 2 }), mapTableName({ kind: "עגול 180", tables: 1 }, { row: 1, fromRight: 1 }, { source: true, shade: "ורוד" })].every((n) => !n.includes("—")),
  "no em-dash in the names (UI copy)",
);
console.log("pattern-map-keys: all checks passed");
