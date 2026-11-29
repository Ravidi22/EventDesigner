// The arithmetic of an auto-fill grid, for a list that is drawn a row at a time (components/virtual-grid.tsx).
//
// CSS's `repeat(auto-fill, minmax(MIN, 1fr))` decides how many columns fit on its own, but a virtual
// list has to know it BEFORE it draws, because it draws rows, not cards: how many cards share a row
// is what turns 457 products into the 92 rows the scroller measures. This is the same rule the
// browser applies — as many MIN-wide cells as fit with a gap between each — so the virtual grid's
// columns are the ones the plain grid had.

/** How many columns `repeat(auto-fill, minmax(minCellPx, 1fr))` with `gapPx` between them gives at
 *  `widthPx`. Never fewer than one: an unmeasured or very narrow list is one column, not none. */
export function gridColumns(widthPx: number, minCellPx: number, gapPx: number): number {
  return Math.max(1, Math.floor((widthPx + gapPx) / (minCellPx + gapPx)));
}

/** The items in rows of `cols`, the last row taking what is left. */
export function chunkRows<T>(items: readonly T[], cols: number): T[][] {
  if (!(cols >= 1)) throw new Error(`chunkRows: cols must be at least 1, got ${cols}`);
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return rows;
}
