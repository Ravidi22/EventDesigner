// Which chairs row is the studio's DEFAULT chair — derived on every catalog read, like the built-ins
// (./built-ins.ts), and for the same reason: the base library's כיסא אוכל is known by its id, a
// UUIDv5 over (organisation, key), and minting that needs node:crypto.
//
// The rule is pickDefaultChair's (below): the base dining chair while it is live, else
// the studio's oldest live chair. Before this the default was "the first live chairs row as the read
// returned it", with no ORDER BY — so an UPDATE (a price, a rename, a --redraw) could move another
// chair to the front and re-seat, re-draw and re-pack every table that names none (PR #76 review).
//
// ⚠ SERVER ONLY, like ./id.ts.
import type { Product } from "../types";
import { standardProductId } from "./id";
import { DEFAULT_CHAIR_KEY } from "./items";

/** WHICH chairs row is the default, from rows in any order — pure, so the order Postgres hands rows
 *  back in can never decide it: `preferId` (the base library's כיסא אוכל) while it is a live chair,
 *  else the oldest live chairs row, ties by id. */
export function pickDefaultChair(
  rows: readonly { id: string; category: string; archived?: boolean; createdAt: Date }[],
  preferId?: string,
): string | undefined {
  const live = rows.filter((r) => r.category === "chairs" && !r.archived);
  if (preferId && live.some((r) => r.id === preferId)) return preferId;
  const oldest = [...live].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0];
  return oldest?.id;
}

/** The products with `defaultChair` set on the one row that is the default — and cleared everywhere
 *  else, since the field is derived and a value that came from anywhere else is not the server's
 *  answer. `createdAtOf` is the rows' created_at, which the Product shape does not carry. */
export function markDefaultChair(list: Product[], organizationId: string, createdAtOf: (id: string) => Date | undefined): Product[] {
  const rows = list.flatMap((p) => {
    const createdAt = createdAtOf(p.id);
    return createdAt ? [{ id: p.id, category: p.category, archived: p.archived, createdAt }] : [];
  });
  const id = pickDefaultChair(rows, standardProductId(organizationId, DEFAULT_CHAIR_KEY));
  return list.map((p) => {
    if (p.id === id) return p.defaultChair ? p : { ...p, defaultChair: true as const };
    if (p.defaultChair === undefined) return p;
    const { defaultChair: _forged, ...rest } = p;
    return rest;
  });
}
