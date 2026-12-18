"use server";
// The business's SAVED colours (EVE-142) — the colour picker's "שמורים" row, one list per studio in
// `studio_settings.saved_colours`.
//
// Its own actions rather than a field of saveSettings, for saveDocStyle's reason: the
// letterhead form autosaves the whole BusinessSettings it holds, and a stale copy of this list riding
// along would undo a swatch saved from the item editor a second earlier. The column is on the
// settings row because it IS a studio setting — one per business, shared by every member.
//
// Same rules as every action module: currentOrg() first (it throws for a client account), and what
// arrives is cleaned as if a browser chose it (cleanSavedColours: ≤40 entries, `#rrggbb`, names ≤30).
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentOrg } from "@/lib/db/org";
import { studioSettings } from "@/lib/db/schema";
import { cleanSavedColours, withSaved, withoutSaved, type SavedColour } from "./saved";

export async function fetchSavedColours(): Promise<SavedColour[]> {
  return readList(await currentOrg());
}

/** ONE colour added to the studio's list — `{ hex, name? }`. ONE change applied on the server to the
 *  list the database holds, never a whole list sent from a browser: a picker whose first read failed
 *  or had not come back yet held an empty copy, and writing it whole wiped every saved swatch.
 *  Answers the list as stored. */
export async function addSavedColour(entry: unknown): Promise<SavedColour[]> {
  const organizationId = await currentOrg();
  return writeList(organizationId, withSaved(await readList(organizationId), entry));
}

/** ONE colour taken off the studio's list, by its hex. Answers the list as stored. */
export async function removeSavedColour(hex: unknown): Promise<SavedColour[]> {
  const organizationId = await currentOrg();
  return writeList(organizationId, withoutSaved(await readList(organizationId), hex));
}

async function readList(organizationId: string): Promise<SavedColour[]> {
  const [row] = await db()
    .select({ savedColours: studioSettings.savedColours })
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);
  return cleanSavedColours(row?.savedColours);
}

/** The list stored (an empty one as NULL, "none saved") and answered as stored. */
async function writeList(organizationId: string, list: SavedColour[]): Promise<SavedColour[]> {
  const next = cleanSavedColours(list);
  const stored = next.length ? next : null;
  await db()
    .insert(studioSettings)
    .values({ organizationId, savedColours: stored, updatedAt: new Date() })
    .onConflictDoUpdate({ target: studioSettings.organizationId, set: { savedColours: stored, updatedAt: new Date() } });
  return next;
}
