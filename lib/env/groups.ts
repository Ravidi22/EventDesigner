// What a deployment's environment must hold — the pure half of `npm run env:check` (EVE-90).
//
// The app reads its variables in groups, and every group is all-or-nothing by design
// (lib/files/driver.ts, lib/email/config.ts, lib/google/config.ts, lib/bot-check/config.ts each fall back to "off" when one
// of theirs is missing). That is right for a laptop and wrong for production, where "off" is
// silent: email off means anyone signs up as any address and a password reset sends nothing; files
// off means uploads land on a disk that vanishes with the instance. Nothing on screen says so.
// This names every group that is off, half-set or mis-set — and NEVER prints a value.
import { reachable, supportFrom } from "@/lib/help/support";
import { parseBases } from "@/lib/files/keys";
import { operatorEmails, waitlistArmed } from "@/lib/access/rules";
import { isTestSecret } from "@/lib/bot-check/rules";
import { CRON_JOBS_KNOWN, CRON_SECRET_MIN, cronJobsOn } from "@/lib/cron/door";
import { cleanEnv, hasStrayEdge } from "./clean";

export type EnvMap = Record<string, string | undefined>;

/** `error` fails the check; `warn` is said and passes; `off` is a group deliberately absent. */
export type Level = "ok" | "off" | "warn" | "error";

export interface Finding {
  group: string;
  level: Level;
  text: string;
}

const set = (env: EnvMap, name: string) => !!cleanEnv(env[name]);
const missing = (env: EnvMap, names: string[]) => names.filter((n) => !set(env, n));

function urlOf(value: string | undefined): URL | null {
  const clean = cleanEnv(value);
  try {
    return clean ? new URL(clean) : null;
  } catch {
    return null;
  }
}

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];
const ADDRESS = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/** The decoded length of a base64 value, or -1 when it is not base64. */
function base64Bytes(value: string): number {
  const v = value.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(v) || v.length % 4 !== 0) return -1;
  return Buffer.from(v, "base64").length;
}

const FILES = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "NEXT_PUBLIC_R2_PUBLIC_URL"];
const GOOGLE = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI", "GOOGLE_TOKEN_KEY"];
const EMAIL = ["RESEND_API_KEY", "EMAIL_FROM"];
const BOT_CHECK = ["NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"];

/** Every variable the check knows, for the script's "set / not set" table. */
export const KNOWN_VARIABLES = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "APP_URL",
  ...EMAIL,
  ...FILES,
  "R2_PRIVATE_BUCKET",
  "R2_JURISDICTION",
  "NEXT_PUBLIC_R2_RETIRED_URLS",
  ...GOOGLE,
  ...BOT_CHECK,
  "ACCESS_WAITLIST",
  "OPERATOR_EMAILS",
  "SUPPORT_EMAIL",
  "AI_CONNECTIONS_BETA",
  "NEXT_PUBLIC_BILLING_OPEN",
  "NEXT_PUBLIC_GUIDE_OPEN",
  "CRON_SECRET",
  "CRON_JOBS",
];

const BUSINESS_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function judgeEnv(env: EnvMap, opts: { production: boolean }): Finding[] {
  const out: Finding[] = [];
  const say = (group: string, level: Level, text: string) => out.push({ group, level, text });
  const { production } = opts;
  const app = urlOf(env.APP_URL);

  // ── Database ──────────────────────────────────────────────────────────────────────────────────
  const db = urlOf(env.DATABASE_URL);
  if (!set(env, "DATABASE_URL")) say("database", "error", "DATABASE_URL is not set");
  else if (!db || !/^postgres(ql)?:$/.test(db.protocol)) say("database", "error", "DATABASE_URL is not a postgres:// address");
  else if (production && LOCAL_HOSTS.includes(db.hostname)) say("database", "error", "DATABASE_URL points at this machine");
  else if (db.hostname.endsWith(".neon.tech") && !db.hostname.includes("-pooler")) {
    // A serverless function opens a connection per instance; the direct host runs out of them.
    say("database", production ? "error" : "warn", "DATABASE_URL is Neon's DIRECT host - the app needs the pooled one (the host with -pooler in it); the direct host is for migrations (DIRECT_URL)");
  } else say("database", "ok", "DATABASE_URL");

  // ── Auth ──────────────────────────────────────────────────────────────────────────────────────
  if (!set(env, "BETTER_AUTH_SECRET")) {
    say("auth", production ? "error" : "warn", "BETTER_AUTH_SECRET is not set - Better Auth refuses to start in production without it");
  } else if (env.BETTER_AUTH_SECRET!.trim().length < 32) {
    say("auth", "error", "BETTER_AUTH_SECRET is shorter than 32 characters");
  } else say("auth", "ok", "BETTER_AUTH_SECRET");

  // ── The app's own address ─────────────────────────────────────────────────────────────────────
  if (!set(env, "APP_URL")) {
    say("address", production ? "error" : "off", "APP_URL is not set - every emailed link and the sign-in origin check are built from it");
  } else if (!app) say("address", "error", "APP_URL is not an address");
  else if (app.pathname !== "/" || app.search || app.hash) say("address", "error", "APP_URL must be an origin only: no path, no trailing text");
  else if (production && app.protocol !== "https:") say("address", "error", "APP_URL must be https in production");
  else if (production && LOCAL_HOSTS.includes(app.hostname)) say("address", "error", "APP_URL points at this machine");
  else if (production && app.hostname.endsWith(".vercel.app")) say("address", "warn", "APP_URL is a vercel.app address - emailed links will carry it until the domain is live (EVE-15)");
  else say("address", "ok", "APP_URL");

  // ── Email ─────────────────────────────────────────────────────────────────────────────────────
  const emailMissing = missing(env, EMAIL);
  if (emailMissing.length === EMAIL.length) {
    say("email", production ? "error" : "off", "email is off (RESEND_API_KEY, EMAIL_FROM) - sign-ups are not verified and a password reset sends nothing");
  } else if (emailMissing.length) say("email", "error", `email is half-set: missing ${emailMissing.join(", ")}`);
  else if (!ADDRESS.test(env.EMAIL_FROM!.trim())) say("email", "error", "EMAIL_FROM must be a bare address (noreply@your-domain), with no display name");
  else if (!set(env, "APP_URL")) say("email", "error", "email is set but APP_URL is not - the app treats that as email off");
  else say("email", "ok", "RESEND_API_KEY, EMAIL_FROM");

  // ── Files ─────────────────────────────────────────────────────────────────────────────────────
  const filesMissing = missing(env, FILES);
  const publicBase = urlOf(env.NEXT_PUBLIC_R2_PUBLIC_URL);
  const jurisdiction = env.R2_JURISDICTION?.trim().toLowerCase();
  if (filesMissing.length === FILES.length) {
    say("files", production ? "error" : "off", "file storage is off (the five R2 variables) - uploads go to a local folder, which a hosted deployment does not keep");
  } else if (filesMissing.length) say("files", "error", `file storage is half-set: missing ${filesMissing.join(", ")}`);
  else if (!publicBase || publicBase.protocol !== "https:") say("files", "error", "NEXT_PUBLIC_R2_PUBLIC_URL is not an https address");
  else if (jurisdiction && !["eu", "fedramp"].includes(jurisdiction)) say("files", "error", "R2_JURISDICTION must be eu, fedramp or unset");
  else if (production && publicBase.hostname.endsWith(".r2.dev")) {
    say("files", "warn", "NEXT_PUBLIC_R2_PUBLIC_URL is the bucket's r2.dev address - rate-limited and uncached; move to the media domain (EVE-92)");
  } else say("files", "ok", "R2 (five variables)");

  // The bucket with no public address, for signatures (EVE-55, lib/files/driver.ts).
  const vault = cleanEnv(env.R2_PRIVATE_BUCKET);
  if (vault && filesMissing.length) say("private-files", "error", "R2_PRIVATE_BUCKET is set but file storage is not - it does nothing without the five R2 variables");
  else if (vault && vault === cleanEnv(env.R2_BUCKET)) say("private-files", "error", "R2_PRIVATE_BUCKET names the PUBLIC bucket - signatures stay readable by anyone with the address");
  else if (vault) say("private-files", "ok", "R2_PRIVATE_BUCKET");
  else say("private-files", production ? "warn" : "off", "no private bucket (R2_PRIVATE_BUCKET) - signatures are in the public one, and an old address of theirs still opens (docs/runbooks/private-files.md)");

  const retiredRaw = (env.NEXT_PUBLIC_R2_RETIRED_URLS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (retiredRaw.length) {
    const retired = parseBases(env.NEXT_PUBLIC_R2_RETIRED_URLS);
    const current = env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim().replace(/\/+$/, "");
    if (retired.length !== retiredRaw.length) say("files", "error", "NEXT_PUBLIC_R2_RETIRED_URLS holds an entry that is not an https address - it retires nothing");
    else if (current && retired.includes(current)) say("files", "warn", "NEXT_PUBLIC_R2_RETIRED_URLS lists the address files are served from now");
    else say("files", "ok", `NEXT_PUBLIC_R2_RETIRED_URLS (${retired.length})`);
  }

  // ── Google ────────────────────────────────────────────────────────────────────────────────────
  const googleMissing = missing(env, GOOGLE);
  if (googleMissing.length === GOOGLE.length) say("google", "off", "Google sign-in and calendar sync are off (the four GOOGLE_ variables)");
  else if (googleMissing.length) say("google", "error", `Google is half-set: missing ${googleMissing.join(", ")}`);
  else if (base64Bytes(env.GOOGLE_TOKEN_KEY!) !== 32) say("google", "error", "GOOGLE_TOKEN_KEY must be 32 bytes, base64");
  else if (app && cleanEnv(env.GOOGLE_REDIRECT_URI) !== `${app.origin}/api/google/callback`) {
    // Left at localhost on a hosted deployment, Google sends the designer's browser to their own machine.
    say("google", production ? "error" : "warn", "GOOGLE_REDIRECT_URI must be exactly APP_URL + /api/google/callback, and registered on the Google project");
  } else say("google", "ok", "Google (four variables)");

  // ── The bot check (lib/bot-check/, EVE-21) ────────────────────────────────────────────────────
  const botMissing = missing(env, BOT_CHECK);
  if (botMissing.length === BOT_CHECK.length) {
    say("bot-check", production ? "warn" : "off", "the bot check is off (NEXT_PUBLIC_TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY) - a script can post sign-ups and reset requests");
  } else if (botMissing.length) {
    say("bot-check", "error", `the bot check is half-set: missing ${botMissing.join(", ")} - the app treats that as off`);
  } else if (cleanEnv(env.TURNSTILE_SECRET_KEY) === cleanEnv(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)) {
    say("bot-check", "error", "TURNSTILE_SECRET_KEY holds the same value as the site key - paste the SECRET key from the widget's page");
  } else if (isTestSecret(cleanEnv(env.TURNSTILE_SECRET_KEY))) {
    say("bot-check", production ? "error" : "ok", production ? "TURNSTILE_SECRET_KEY is one of Cloudflare's TEST secrets - the check passes (or refuses) everyone; use the widget's real secret" : "Turnstile with Cloudflare's test keys");
  } else say("bot-check", "ok", "Turnstile (two keys)");

  // ── The waitlist (lib/access/, spec 2026-12-04) ─────────────────────────────────────────────────
  const waitlistOn = waitlistArmed(env.ACCESS_WAITLIST);
  const operators = operatorEmails(env.OPERATOR_EMAILS);
  if (!waitlistOn) {
    say("access", production ? "warn" : "off", "the waitlist is off (ACCESS_WAITLIST) - anyone who signs up opens a business at once");
  } else if (operators.size === 0) {
    say("access", "error", "ACCESS_WAITLIST is on but OPERATOR_EMAILS names nobody - every request would wait forever");
  } else say("access", "ok", `waitlist on, ${operators.size} operator(s) - each address must already have an account there`);

  // ── AI connections' beta (lib/ai-connections/rules.ts betaAllows, EVE-117) ─────────────────────
  // Unset is NOBODY, by design — "off" is a decision, never a fault. A word that is not a business id
  // (a name, an email) opens nothing, which is the one mistake worth stopping here.
  const beta = (cleanEnv(env.AI_CONNECTIONS_BETA) ?? "").split(/[\s,;]+/).filter(Boolean);
  const notIds = beta.filter((v) => v.toLowerCase() !== "all" && !BUSINESS_ID.test(v));
  if (beta.length === 0) say("ai-beta", "off", "AI connections are closed to every business (AI_CONNECTIONS_BETA)");
  else if (notIds.length) say("ai-beta", "error", `AI_CONNECTIONS_BETA holds ${notIds.length} value(s) that are not a business id or "all" - they open nothing`);
  else if (beta.some((v) => v.toLowerCase() === "all")) say("ai-beta", "ok", "AI connections open to every business");
  else say("ai-beta", "ok", `AI connections open to ${beta.length} business(es)`);

  // ── Billing (lib/billing/billing-open.ts, EVE-16) ─────────────────────────────────────────────
  // Unset is CLOSED, by design. Any word but 1 is closed too, which is the one mistake worth saying.
  const billing = cleanEnv(env.NEXT_PUBLIC_BILLING_OPEN);
  if (!billing) say("billing", "ok", "billing is closed (NEXT_PUBLIC_BILLING_OPEN) - no order, invoice or receipt can be issued");
  else if (billing !== "1") say("billing", "error", "NEXT_PUBLIC_BILLING_OPEN opens billing only when it is exactly 1 - it is closed");
  else say("billing", production ? "warn" : "ok", "billing is OPEN - studios issue numbered tax documents (EVE-16 must be done)");

  // ── The guide (lib/guide/guide.ts) ────────────────────────────────────────────────────────────
  const guide = cleanEnv(env.NEXT_PUBLIC_GUIDE_OPEN);
  if (!guide) say("guide", "ok", "the guided tour and its character are off (NEXT_PUBLIC_GUIDE_OPEN)");
  else if (guide !== "1") say("guide", "error", "NEXT_PUBLIC_GUIDE_OPEN turns the guide on only when it is exactly 1 - it is off");
  else say("guide", "ok", "the guide is on - its pictures must be in public/guide");

  // ── The scheduled jobs (lib/cron/door.ts, EVE-53) ─────────────────────────────────────────────
  // Unset is OFF, by design, and the secret alone starts nothing: CRON_JOBS names the jobs. One of them
  // deletes businesses for good, so none of this has a place on a laptop or on develop.
  const cron = cleanEnv(env.CRON_SECRET);
  const jobs = cronJobsOn(env.CRON_JOBS);
  const strange = jobs.filter((j) => !(CRON_JOBS_KNOWN as readonly string[]).includes(j));
  if (!cron && !jobs.length) say("cron", production ? "ok" : "off", "the nightly jobs are off (CRON_SECRET, CRON_JOBS) - a business closed for 30 days is erased only by hand (npm run accounts:erase-due)");
  else if (!production) say("cron", "error", "CRON_SECRET or CRON_JOBS is set outside production - they turn on jobs that erase closed businesses and mail clients");
  else if (!cron) say("cron", "error", "CRON_JOBS is set but CRON_SECRET is not - the nightly jobs stay off");
  else if (cron.length < CRON_SECRET_MIN) say("cron", "error", `CRON_SECRET is shorter than ${CRON_SECRET_MIN} characters - the nightly jobs stay off`);
  else if (strange.length) say("cron", "error", `CRON_JOBS holds ${strange.length} name(s) that are no job - the jobs are: ${CRON_JOBS_KNOWN.join(", ")}`);
  else if (!jobs.length) say("cron", "ok", "CRON_SECRET is set and CRON_JOBS names no job - the nightly jobs are off");
  else say("cron", "ok", `the nightly jobs that are ON: ${jobs.join(", ")} (docs/runbooks/scheduled-jobs.md)`);

  // ── What a paste left round a value ───────────────────────────────────────────────────────────
  // Said for every variable, cleaned by its reader or not: a secret with a line break after it
  // works until the day somebody types the same secret somewhere else without one.
  // ── Help (lib/help/support.ts) ───────────────────────────────────────────────────────────────
  const support = supportFrom(env);
  if (set(env, "SUPPORT_EMAIL") && !support.email) say("help", "error", "SUPPORT_EMAIL is not an address - help leaves it out");
  else if (!reachable(support)) say("help", production ? "warn" : "off", "SUPPORT_EMAIL and OPERATOR_EMAILS are both unset - help has no way to reach you");
  else if (production && !support.email) say("help", "warn", "SUPPORT_EMAIL is not set - help offers the message form alone");
  else say("help", "ok", "help's contact");

  const stray = KNOWN_VARIABLES.filter((name) => hasStrayEdge(env[name]));
  if (stray.length) {
    say("spacing", "warn", `a space, a line break or an invisible character at an end of: ${stray.join(", ")} - clear the field and type the value again`);
  }

  return out;
}

/** Does the check pass? Errors fail it; warnings and deliberate "off" groups do not. */
export function envPasses(findings: Finding[]): boolean {
  return findings.every((f) => f.level !== "error");
}
