"use server";
// The business's SAVED colours (EVE-142) — the colour picker's "שמורים" row, one list per studio in
// `studio_settings.saved_colours`.
//
// Its own pair of actions rather than a field of saveSettings, for saveDocStyle's reason: the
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
import { cleanSavedColours, type SavedColour } from "./saved";

export async function fetchSavedColours(): Promise<SavedColour[]> {
  const organizationId = await currentOrg();
  const [row] = await db()
    .select({ savedColours: studioSettings.savedColours })
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);
  return cleanSavedColours(row?.savedColours);
}

/** The whole list, rewritten. Answers it as stored, so the caller's copy is the database's. An empty
 *  list is stored as NULL ("none saved"). */
export async function saveSavedColours(list: unknown): Promise<SavedColour[]> {
  const organizationId = await currentOrg();
  const next = cleanSavedColours(list);
  const stored = next.length ? next : null;
  await db()
    .insert(studioSettings)
    .values({ organizationId, savedColours: stored, updatedAt: new Date() })
    .onConflictDoUpdate({ target: studioSettings.organizationId, set: { savedColours: stored, updatedAt: new Date() } });
  return next;
}
