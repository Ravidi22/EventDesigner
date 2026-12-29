// Where a flowing sheet is cut into pages of a PDF file.
//
// The packing list and the setup sheet are ONE element as tall as their content. On paper the print
// engine breaks them; in a file built from pictures of the page (app/(app)/outputs/quote-pdf.ts)
// nobody does, so the cuts are chosen here, over boxes the screen measured.

/** A stretch that must stay on one page: a table row, a heading with what it introduces. */
export interface Block {
  top: number;
  bottom: number;
}

const EPS = 0.5;

/** Cut 0…`total` into stretches no taller than `capacity`, moving each cut up to the top of any block
 *  it would go through. A block taller than a page is cut where the page ends. The blank between two
 *  blocks is not carried to the top of the next page. */
export function cutPages(blocks: readonly Block[], total: number, capacity: number): Block[] {
  if (!(capacity > 0)) return [{ top: 0, bottom: total }];
  const pages: Block[] = [];
  let top = 0;
  while (total - top > capacity + EPS) {
    const end = top + capacity;
    let cut = end;
    for (;;) {
      const through = blocks.filter((b) => b.top < cut - EPS && b.bottom > cut + EPS);
      if (through.length === 0) break;
      const up = Math.min(...through.map((b) => b.top));
      if (up <= top + EPS) {
        cut = end;
        break;
      }
      cut = up;
    }
    pages.push({ top, bottom: cut });
    const rest = blocks.filter((b) => b.bottom > cut + EPS).map((b) => b.top);
    top = rest.length ? Math.max(cut, Math.min(...rest)) : cut;
  }
  pages.push({ top, bottom: total });
  return pages;
}
