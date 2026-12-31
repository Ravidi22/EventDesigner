// GET /api/cron/client-messages: the day's automatic messages to studios' clients (EVE-233).
//
// OFF until CRON_JOBS names it (lib/cron/door.ts), and even then a studio's clients get nothing until its
// owner turns a message on. The work is `sendClientMessages` (lib/client-messages/sweep.ts), which bears a
// missed day and two calls at once. Never from a laptop or a preview: develop holds real people's addresses.
import { sendClientMessages } from "@/lib/client-messages/sweep";
import { cronDoor, deletingJobRefusal } from "@/lib/cron/door";
import { whyNotLocal } from "@/lib/db/local-url";

const NO_STORE = { "Cache-Control": "no-store" };

export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  const door = cronDoor(request.headers.get("authorization"), process.env, "client-messages");
  if (door === "off") return Response.json({ error: "off" }, { status: 404, headers: NO_STORE });
  if (door === "refused") return Response.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });

  try {
    const url = process.env.DATABASE_URL;
    const refused = deletingJobRefusal({ localDatabase: !!url && whyNotLocal(url) === null, nodeEnv: process.env.NODE_ENV, vercelEnv: process.env.VERCEL_ENV });
    if (refused) {
      console.error("[cron] client-messages refused:", refused);
      return Response.json({ error: "refused" }, { status: 503, headers: NO_STORE });
    }
    const report = await sendClientMessages({ now: new Date() });
    console.log("[cron] client-messages", JSON.stringify(report));
    return Response.json(report, { status: report.failed > 0 ? 500 : 200, headers: NO_STORE });
  } catch (e) {
    console.error("[cron] client-messages failed", e);
    return Response.json({ error: "failed" }, { status: 500, headers: NO_STORE });
  }
}
