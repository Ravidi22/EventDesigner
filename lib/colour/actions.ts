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
// A change is the owner's or a designer's, like every studio-wide setting (EVE-172): add and remove
// start with studioSettingsActor() and refuse crew by a throw. Every member reads the list.
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentOrg } from "@/lib/db/org";
import { studioSettingsActor } from "@/lib/team/role-guard";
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
  return changeList((await studioSettingsActor()).organizationId, (list) => withSaved(list, entry));
}

/** ONE colour taken off the studio's list, by its hex. Answers the list as stored. */
export async function removeSavedColour(hex: unknown): Promise<SavedColour[]> {
  return changeList((await studioSettingsActor()).organizationId, (list) => withoutSaved(list, hex));
}

async function readList(organizationId: string): Promise<SavedColour[]> {
  const [row] = await db()
    .select({ savedColours: studioSettings.savedColours })
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);
  return cleanSavedColours(row?.savedColours);
}

/** `change` applied to the list as stored, in ONE transaction with the row LOCKED between the read and
 *  the write (PR #79 review): two members, or two tabs, adding at once each wait for the other, so
 *  neither answer overwrites the other's swatch. A studio with no settings row yet gets an empty one
 *  first, so there is always a row to lock (two first saves would otherwise both read "none"). An
 *  empty list is stored as NULL ("none saved"); answers the list as stored. */
async function changeList(organizationId: string, change: (list: SavedColour[]) => SavedColour[]): Promise<SavedColour[]> {
  return db().transaction(async (tx) => {
    await tx.insert(studioSettings).values({ organizationId, updatedAt: new Date() }).onConflictDoNothing({ target: studioSettings.organizationId });
    const [row] = await tx
      .select({ savedColours: studioSettings.savedColours })
      .from(studioSettings)
      .where(eq(studioSettings.organizationId, organizationId))
      .limit(1)
      .for("update");
    const next = cleanSavedColours(change(cleanSavedColours(row?.savedColours)));
    await tx
      .update(studioSettings)
      .set({ savedColours: next.length ? next : null, updatedAt: new Date() })
      .where(eq(studioSettings.organizationId, organizationId));
    return next;
  });
}
