// Who may start a scheduled job (EVE-53): the pure half. `npm run check:cron`.
//
// A job is an ordinary route under /api/cron that something calls once a day with the shared secret in
// `Authorization: Bearer <CRON_SECRET>`. That is what Vercel's cron sends by itself (vercel.json
// `crons`), and what any other timer can send (docs/runbooks/scheduled-jobs.md), so the job does not
// know which host it runs on.
//
// TWO THINGS TURN A JOB ON, and unset is off: the secret, and the job's own name in CRON_JOBS. The secret is
// shared by every job, so by itself it must start none: whoever turns on a reminder must not find that they
// also turned on the job that erases businesses.
import { createHash, timingSafeEqual } from "node:crypto";
import { cleanEnv } from "@/lib/env/clean";

/** Shorter than this is a word somebody typed, not a secret: the jobs stay off (env:check says so). */
export const CRON_SECRET_MIN = 32;

/** Every job there is, by its folder under app/api/cron. */
export const CRON_JOBS_KNOWN = ["erase-closed", "client-messages"] as const;
export type CronJob = (typeof CRON_JOBS_KNOWN)[number];

/** The names in CRON_JOBS (commas or spaces between them), as typed: one that is no job starts nothing. */
export function cronJobsOn(stored: string | undefined): string[] {
  return (cleanEnv(stored) ?? "").split(/[\s,]+/).filter(Boolean);
}

/** "off": this job does not run here. "refused": the caller does not hold the secret. "open": it does. */
export type Door = "off" | "refused" | "open";

export function cronDoor(authorization: string | null, env: Record<string, string | undefined>, job: CronJob): Door {
  const secret = cleanEnv(env.CRON_SECRET);
  if (!secret || secret.length < CRON_SECRET_MIN || !cronJobsOn(env.CRON_JOBS).includes(job)) return "off";
  // Hashed first, so the comparison takes the same time whatever the caller's length.
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(authorization ?? ""), digest(`Bearer ${secret}`)) ? "open" : "refused";
}

/** Why a job that DELETES must not run in this process, or null. Production only, or a database on this
 *  machine: develop's holds real data, and a laptop or a preview deployment may be pointed at either. */
export function deletingJobRefusal(env: { localDatabase: boolean; nodeEnv: string | undefined; vercelEnv: string | undefined }): string | null {
  if (env.localDatabase) return null;
  if (env.nodeEnv !== "production") return "a development server on a database that is not on this machine";
  if (env.vercelEnv && env.vercelEnv !== "production") return "a deployment that is not production";
  return null;
}
