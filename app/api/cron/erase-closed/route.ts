// GET /api/cron/erase-closed: the nightly erase of businesses closed for 30 days (EVE-53, EVE-22).
//
// OFF until CRON_SECRET is set AND CRON_JOBS names it (lib/cron/door.ts). The work is `sweepAccounts` (lib/account/erase.ts),
// the same sweep `npm run accounts:erase-due` runs by hand. A timer may miss a night, call twice, or be
// cut off half-way: the sweep looks at what is due, never at what day it is, locks each business, and
// finishes next time what it left.
//
// It answers with counts only. Which businesses went is in the log, by id: the erase cannot be undone,
// so there must be a record of it outside the rows it deletes.
import { cronDoor, deletingJobRefusal } from "@/lib/cron/door";
import { eraseRunRefusal } from "@/lib/account/rules";
import { whyNotLocal } from "@/lib/db/local-url";
import { fileDriver } from "@/lib/files/driver";
import { sweepAccounts } from "@/lib/account/erase";

const NO_STORE = { "Cache-Control": "no-store" };

/** Vercel's longest on the free plan. A sweep cut off here is finished by the next night's. */
export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  const door = cronDoor(request.headers.get("authorization"), process.env, "erase-closed");
  if (door === "off") return Response.json({ error: "off" }, { status: 404, headers: NO_STORE });
  if (door === "refused") return Response.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });

  try {
    // A Worker has no DATABASE_URL (Hyperdrive): not this machine's.
    const url = process.env.DATABASE_URL;
    const localDatabase = !!url && whyNotLocal(url) === null;
    const refused =
      deletingJobRefusal({ localDatabase, nodeEnv: process.env.NODE_ENV, vercelEnv: process.env.VERCEL_ENV }) ??
      eraseRunRefusal({ prod: !localDatabase, driver: fileDriver().name, nowGiven: false });
    if (refused) {
      console.error("[cron] erase-closed refused:", refused);
      return Response.json({ error: "refused" }, { status: 503, headers: NO_STORE });
    }

    const report = await sweepAccounts({ now: new Date(), dryRun: false });
    console.log("[cron] erase-closed", JSON.stringify(report));
    const counts = Object.fromEntries(Object.entries(report).map(([what, ids]) => [what, (ids as string[]).length]));
    // Work left behind is a failed run, so that it shows as one wherever the host lists them.
    const unfinished = report.failed.length + report.filesPending.length > 0;
    return Response.json(counts, { status: unfinished ? 500 : 200, headers: NO_STORE });
  } catch (e) {
    console.error("[cron] erase-closed failed", e);
    return Response.json({ error: "failed" }, { status: 500, headers: NO_STORE });
  }
}
