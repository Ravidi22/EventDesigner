// npm run check:cut-pages — where the packing list and the setup sheet are cut into the pages of a file.
import { cutPages, type Block } from "./cut-pages";

const same = (got: Block[], want: [number, number][], m: string) => {
  const g = JSON.stringify(got.map((p) => [p.top, p.bottom]));
  if (g !== JSON.stringify(want)) throw new Error(`FAIL: ${m} - got ${g}`);
};
const rows = (n: number, h: number, from = 0): Block[] => Array.from({ length: n }, (_, i) => ({ top: from + i * h, bottom: from + (i + 1) * h }));

same(cutPages(rows(3, 30), 90, 100), [[0, 90]], "what fits stays one page");
same(cutPages(rows(4, 25), 100, 100), [[0, 100]], "exactly a page is one page");
same(cutPages(rows(10, 30), 300, 100), [[0, 90], [90, 180], [180, 270], [270, 300]], "a cut never goes through a row");
same(cutPages([{ top: 0, bottom: 80 }, { top: 95, bottom: 150 }], 150, 100), [[0, 80 + 15], [95, 150]], "a block moves whole");
same(cutPages([{ top: 0, bottom: 80 }, { top: 110, bottom: 150 }], 150, 100), [[0, 100], [110, 150]], "the gap is not carried to the next page");
same(cutPages([{ top: 0, bottom: 250 }], 250, 100), [[0, 100], [100, 200], [200, 250]], "a block taller than a page is cut where the page ends");
// Side by side (the setup sheet's two columns): the higher top wins, and what it uncovers moves too.
same(cutPages([{ top: 0, bottom: 40 }, { top: 60, bottom: 120 }, { top: 50, bottom: 70 }], 120, 100), [[0, 50], [50, 120]], "columns: both blocks move");
for (const p of cutPages(rows(97, 37), 97 * 37, 1002)) if (p.bottom - p.top > 1002.5) throw new Error("FAIL: a page is never taller than its capacity");
// A table's column headings come back on every page it runs on to, and take their room from it.
const table = { top: 0, bottom: 10, until: 250 };
const heads = cutPages([{ top: 0, bottom: 40 }, ...rows(7, 30, 40), { top: 260, bottom: 300 }], 300, 100, [table]);
same(heads, [[0, 100], [100, 190], [190, 260], [260, 300]], "headings take their room");
if (heads.map((p) => (p.head ? 1 : 0)).join("") !== "0110") throw new Error("FAIL: headings on the pages that continue the table, and only there");
for (const p of heads) if (p.bottom - p.top + (p.head ? 10 : 0) > 100.5) throw new Error("FAIL: a page with its headings is never taller than its capacity");
console.log("  ok   sheets are cut between rows, never through one");
