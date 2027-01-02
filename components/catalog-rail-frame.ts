// The start rail of a canvas card, in one place: the studio's catalog (app/(app)/studio/catalog-rail.tsx), its
// pending view, and the rail a client adds tables and items from (app/client/events/[id]/add-rail.tsx).
export const RAIL_FRAME = "flex w-[272px] shrink-0 flex-col border-e border-border bg-surface";
export const RAIL_HEAD = "rail-head flex flex-col gap-2.5 border-b border-border p-3";
export const RAIL_LIST = "scroll-slim flex-1 p-2";
/** A row: a 40px picture, a name and a line under it. */
export const RAIL_ROW_FRAME = "flex items-center gap-2.5 rounded-md border p-1.5";
