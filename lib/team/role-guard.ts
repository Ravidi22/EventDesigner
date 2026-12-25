// Who may make a call, by ROLE — the first line of the actions that a member's role, not only their
// organisation, decides (ROLE_CAPABILITIES in ./types.ts). PLAIN and server only: never "use server"
// (every export of such a module is a public POST endpoint, and these hand back the Actor), and never
// imported by a client component (it reaches the database through lib/db/org).
//
// All THROW. A role refusal is an authorization failure, not a correction a person can make, so it is
// never an `{ error }` a screen would read as "fix this and try again" (CLAUDE.md, server actions). The
// screens offer none of these calls to a role that would be refused (EVE-162, EVE-172, EVE-182); what reaches
// here from such a role is a hand-made request, or a screen that forgot to ask.
//
// The messages are matched exactly by `db:verify:billing` and `db:verify:crew-catalog` (ROLE_REFUSED):
// change one there too.
import { currentActor, type Actor } from "@/lib/db/org";
import { ROLE_CAPABILITIES } from "./types";

/** The person acting, when their role sees the money (owners and designers; never crew).
 *
 *  The first line of every billing write and every read that carries the books (EVE-162), and of the
 *  rest of an event's money (EVE-172): the drawer's billing read, the series' counters, the quote's
 *  draft and issue, the expenses and the margin, the supplier orders and the forecast's costs. */
export async function moneyActor(): Promise<Actor> {
  const actor = await currentActor();
  if (!ROLE_CAPABILITIES[actor.role].money) throw new Error("not allowed: this role does not handle the money");
  return actor;
}

/** The person acting, when their role edits the catalog (owners and designers; never crew — EVE-182,
 *  Ravid 2026-12-25). The first line of every write to a catalog row: a save, an import, a delete, the
 *  stage basics the studio installs, a marketplace copy and its price, a row's supplier and stock
 *  kind — and of the AI tools' writes beneath them (lib/catalog/product-write.ts). ONE write stays
 *  open to crew: the stock count alone (saveStockCount, lib/catalog/actions.ts). */
export async function catalogActor(): Promise<Actor> {
  const actor = await currentActor();
  if (!ROLE_CAPABILITIES[actor.role].catalog) throw new Error("not allowed: this role does not edit the catalog");
  return actor;
}

/** The person acting, when their role changes the studio-wide settings (owners and designers; never
 *  crew — EVE-172, Ravid 2026-12-25). Reading them stays open to every member. */
export async function studioSettingsActor(): Promise<Actor> {
  const actor = await currentActor();
  if (!ROLE_CAPABILITIES[actor.role].studioSettings) throw new Error("not allowed: this role does not change the studio's settings");
  return actor;
}
