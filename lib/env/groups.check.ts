// npm run check:env-groups — the self-check of ./groups.ts (EVE-90).
import { envPasses, judgeEnv, type EnvMap, type Level } from "./groups";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const KEY32 = Buffer.alloc(32, 7).toString("base64");
const SECRET = "s3cr3t-value-that-must-never-be-printed-0123456789";

/** A production environment with nothing wrong in it. */
const good: EnvMap = {
  DATABASE_URL: "postgresql://u:p@ep-x-pooler.eu-central-1.aws.neon.tech/eve?sslmode=require",
  BETTER_AUTH_SECRET: SECRET,
  APP_URL: "https://eve.example.com",
  RESEND_API_KEY: "re_abcdefgh",
  EMAIL_FROM: "noreply@mail.example.com",
  R2_ACCOUNT_ID: "acct",
  R2_ACCESS_KEY_ID: "key",
  R2_SECRET_ACCESS_KEY: "secret",
  R2_BUCKET: "eve-media",
  R2_PRIVATE_BUCKET: "eve-private",
  NEXT_PUBLIC_R2_PUBLIC_URL: "https://media.example.com",
  R2_JURISDICTION: "eu",
  GOOGLE_CLIENT_ID: "id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "gsecret",
  GOOGLE_REDIRECT_URI: "https://eve.example.com/api/google/callback",
  GOOGLE_TOKEN_KEY: KEY32,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x4AAAAAAAsitekey",
  TURNSTILE_SECRET_KEY: "0x4AAAAAAAturnstile-secret",
  ACCESS_WAITLIST: "on",
  OPERATOR_EMAILS: "ops@example.com",
  SUPPORT_EMAIL: "support@example.com",
  AI_CONNECTIONS_BETA: "6d9c2f1e-4b3a-4c8d-9e7f-1a2b3c4d5e6f",
};
const TURNSTILE_SECRET = "0x4AAAAAAAturnstile-secret";
const prod = (patch: EnvMap) => judgeEnv({ ...good, ...patch }, { production: true });
const level = (findings: ReturnType<typeof judgeEnv>, group: string): Level | undefined => findings.find((f) => f.group === group && f.level !== "ok")?.level ?? findings.find((f) => f.group === group)?.level;
const text = (findings: ReturnType<typeof judgeEnv>) => findings.map((f) => f.text).join("\n");

const all = prod({});
assert(envPasses(all) && all.every((f) => f.level === "ok"), "a complete production environment passes with nothing to say");
assert(new Set(all.map((f) => f.group)).size === 14, "…and every one of the fourteen groups is judged");

// AI connections' beta (EVE-117): unset is nobody — said, never a fault; a value that is no id is.
assert(level(prod({ AI_CONNECTIONS_BETA: undefined }), "ai-beta") === "off" && envPasses(prod({ AI_CONNECTIONS_BETA: "" })), "no beta list: AI connections are off, and that passes");
assert(level(prod({ AI_CONNECTIONS_BETA: "all" }), "ai-beta") === "ok", "\"all\" opens it to everyone");
assert(level(prod({ AI_CONNECTIONS_BETA: "6d9c2f1e-4b3a-4c8d-9e7f-1a2b3c4d5e6f, ravid@example.com" }), "ai-beta") === "error", "an address in the list (not a business id) is an error");
assert(!text(prod({ AI_CONNECTIONS_BETA: "ravid@example.com" })).includes("ravid@"), "…and the check never prints the value");

// The waitlist (lib/access/): off in production is said, armed with nobody to approve is an error.
assert(level(prod({ ACCESS_WAITLIST: undefined }), "access") === "warn", "production with the waitlist off warns that anyone opens a business");
assert(envPasses(prod({ ACCESS_WAITLIST: "" })), "…and still passes (opening Eve is a decision, not a fault)");
assert(level(prod({ OPERATOR_EMAILS: "" }), "access") === "error", "the waitlist on with no operator is an error");
assert(level(judgeEnv({ ...good, ACCESS_WAITLIST: undefined }, { production: false }), "access") === "off", "a laptop without the waitlist is simply off");

// The scheduled jobs (lib/cron/): off is a decision; a half-set pair, a weak secret, a name that is no job, or
// any of it outside production is a fault.
const cronSaid = (patch: EnvMap) => prod(patch).find((f) => f.group === "cron");
assert(level(prod({}), "cron") === "ok" && !!cronSaid({})?.text.includes("jobs are off"), "production without the jobs' variables says they are off, and passes");
assert(cronSaid({ CRON_SECRET: SECRET })?.level === "ok" && !!cronSaid({ CRON_SECRET: SECRET })?.text.includes("jobs are off"), "…the secret alone turns nothing on, and says so");
assert(!!cronSaid({ CRON_SECRET: SECRET, CRON_JOBS: "erase-closed" })?.text.includes("ON: erase-closed"), "…and with a job named says which is on");
assert(level(prod({ CRON_JOBS: "erase-closed" }), "cron") === "error", "a job without the secret is an error");
assert(level(prod({ CRON_SECRET: "tooshort", CRON_JOBS: "erase-closed" }), "cron") === "error", "a short secret is an error");
assert(level(prod({ CRON_SECRET: SECRET, CRON_JOBS: "erase" }), "cron") === "error", "a name that is no job is an error");
assert(level(judgeEnv({ ...good, CRON_SECRET: SECRET }, { production: false }), "cron") === "error", "outside production it is an error");
assert(!text(prod({ CRON_SECRET: SECRET, CRON_JOBS: "erase-closed" })).includes(SECRET), "…and the secret is never printed");

// Help's contact (lib/help/): a way to write is not required, and a value that is none is an error.
assert(level(prod({ SUPPORT_EMAIL: undefined }), "help") === "warn" && envPasses(prod({ SUPPORT_EMAIL: "" })), "no support address is said, and passes");
assert(level(prod({ SUPPORT_EMAIL: "help" }), "help") === "error", "an address that is none is an error");
assert(!text(prod({ SUPPORT_EMAIL: "call-hunter" })).includes("hunter"), "…and is not printed");

// It never prints a value.
const leaky = text(prod({ GOOGLE_REDIRECT_URI: "https://wrong.example.com/cb", EMAIL_FROM: "Eve <x@y.z>", DATABASE_URL: "postgresql://user:hunter2@db.example.com/eve" })) + text(all);
assert(!leaky.includes(SECRET) && !leaky.includes("hunter2") && !leaky.includes("re_abcdefgh") && !leaky.includes(KEY32), "no finding ever contains a secret's value");

// Database.
assert(level(prod({ DATABASE_URL: undefined }), "database") === "error", "no database is an error");
assert(level(prod({ DATABASE_URL: "mysql://x/y" }), "database") === "error", "…and so is one that is not Postgres");
assert(level(prod({ DATABASE_URL: "postgresql://eve:eve@localhost:5432/eve" }), "database") === "error", "production on this machine's database is an error");
assert(level(prod({ DATABASE_URL: "postgresql://u:p@ep-x.eu-central-1.aws.neon.tech/eve" }), "database") === "error", "Neon's DIRECT host in production is an error — the app needs the pooled one");
assert(level(judgeEnv({ DATABASE_URL: "postgresql://eve:eve@localhost:5432/eve" }, { production: false }), "database") === "ok", "a laptop on its own database is fine");

// Auth.
assert(level(prod({ BETTER_AUTH_SECRET: undefined }), "auth") === "error", "no auth secret in production is an error");
assert(level(prod({ BETTER_AUTH_SECRET: "short" }), "auth") === "error", "a short auth secret is an error");
assert(level(judgeEnv({ ...good, BETTER_AUTH_SECRET: undefined }, { production: false }), "auth") === "warn", "…locally it is only said");

// Address.
assert(level(prod({ APP_URL: undefined }), "address") === "error", "no APP_URL in production is an error");
assert(level(prod({ APP_URL: "http://eve.example.com", GOOGLE_REDIRECT_URI: "http://eve.example.com/api/google/callback" }), "address") === "error", "http in production is an error");
assert(level(prod({ APP_URL: "https://eve.example.com/app" }), "address") === "error", "a path on APP_URL is an error");
assert(level(prod({ APP_URL: "https://localhost:3000" }), "address") === "error", "localhost in production is an error");
const onVercel = prod({ APP_URL: "https://eve-x.vercel.app", GOOGLE_REDIRECT_URI: "https://eve-x.vercel.app/api/google/callback" });
assert(level(onVercel, "address") === "warn" && envPasses(onVercel), "a vercel.app address is said, and passes");

// Email: both or neither, and neither is not allowed in production.
assert(level(prod({ RESEND_API_KEY: undefined, EMAIL_FROM: undefined }), "email") === "error", "email off in production is an error — sign-ups would be unverified");
assert(/half-set: missing EMAIL_FROM/.test(text(prod({ EMAIL_FROM: undefined }))), "half of email names the missing variable");
assert(level(prod({ EMAIL_FROM: "Eve <noreply@example.com>" }), "email") === "error", "a display name in EMAIL_FROM is an error");
assert(level(judgeEnv({ DATABASE_URL: good.DATABASE_URL }, { production: false }), "email") === "off", "locally, email off is just off");

// Files: five or none; none is not allowed in production.
assert(level(prod({ R2_ACCOUNT_ID: undefined, R2_ACCESS_KEY_ID: undefined, R2_SECRET_ACCESS_KEY: undefined, R2_BUCKET: undefined, NEXT_PUBLIC_R2_PUBLIC_URL: undefined }), "files") === "error", "file storage off in production is an error — the disk does not persist");
assert(/half-set: missing R2_BUCKET, NEXT_PUBLIC_R2_PUBLIC_URL/.test(text(prod({ R2_BUCKET: undefined, NEXT_PUBLIC_R2_PUBLIC_URL: " " }))), "half of the files group names what is missing, blank counted as missing");
assert(level(prod({ R2_JURISDICTION: "europe" }), "files") === "error", "a misspelt jurisdiction is an error");
// The private bucket (EVE-55): its absence is said and passes, a name that protects nothing does not.
assert(level(prod({ R2_PRIVATE_BUCKET: undefined }), "private-files") === "warn" && envPasses(prod({ R2_PRIVATE_BUCKET: "" })), "no private bucket is said, and passes");
assert(level(prod({ R2_PRIVATE_BUCKET: "eve-media " }), "private-files") === "error", "the public bucket named as the private one is an error");
assert(level(prod({ R2_BUCKET: undefined }), "private-files") === "error", "a private bucket with no file storage is an error");
const onR2Dev = prod({ NEXT_PUBLIC_R2_PUBLIC_URL: "https://pub-abc.r2.dev" });
assert(level(onR2Dev, "files") === "warn" && envPasses(onR2Dev), "the r2.dev address in production is said, and passes");
assert(envPasses(prod({ NEXT_PUBLIC_R2_RETIRED_URLS: "https://pub-abc.r2.dev" })), "a retired base that is an https address is fine");
assert(level(prod({ NEXT_PUBLIC_R2_RETIRED_URLS: "https://pub-abc.r2.dev, pub-old.r2.dev" }), "files") === "error", "a retired entry that is not an address is an error — it would retire nothing");
assert(level(prod({ NEXT_PUBLIC_R2_RETIRED_URLS: "https://media.example.com/" }), "files") === "warn", "retiring the address in use is said");

// Google: four or none; none is allowed.
const noGoogle = prod({ GOOGLE_CLIENT_ID: undefined, GOOGLE_CLIENT_SECRET: undefined, GOOGLE_REDIRECT_URI: undefined, GOOGLE_TOKEN_KEY: undefined });
assert(level(noGoogle, "google") === "off" && envPasses(noGoogle), "Google off is allowed, in production too");
assert(/half-set: missing GOOGLE_CLIENT_SECRET/.test(text(prod({ GOOGLE_CLIENT_SECRET: undefined }))), "half of Google names the missing variable");
assert(level(prod({ GOOGLE_REDIRECT_URI: "http://localhost:3000/api/google/callback" }), "google") === "error", "the localhost redirect on a hosted deployment is an error");
assert(level(prod({ GOOGLE_TOKEN_KEY: "tooshort" }), "google") === "error", "a token key that is not 32 bytes is an error");

// The bot check (EVE-21): both or neither; neither in production is said, not failed.
const noBots = prod({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: undefined, TURNSTILE_SECRET_KEY: undefined });
assert(level(noBots, "bot-check") === "warn" && envPasses(noBots), "production without the bot check is said, and passes");
assert(level(judgeEnv({ DATABASE_URL: good.DATABASE_URL }, { production: false }), "bot-check") === "off", "…locally it is just off");
assert(/half-set: missing TURNSTILE_SECRET_KEY/.test(text(prod({ TURNSTILE_SECRET_KEY: "" }))), "half of the bot check names the missing key");
assert(level(prod({ TURNSTILE_SECRET_KEY: undefined }), "bot-check") === "error", "…and is an error");
assert(level(prod({ TURNSTILE_SECRET_KEY: good.NEXT_PUBLIC_TURNSTILE_SITE_KEY }), "bot-check") === "error", "the site key pasted into the secret's place is an error");
const testKeys = { NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA", TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA" };
assert(level(prod(testKeys), "bot-check") === "error", "Cloudflare's test secret in production is an error — it lets everyone through");
assert(level(judgeEnv({ ...good, ...testKeys }, { production: false }), "bot-check") === "ok", "…and fine on a laptop");
assert(!text(prod({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: undefined })).includes(TURNSTILE_SECRET), "…and a line about a set secret never prints it");
assert(/TURNSTILE_SECRET_KEY/.test(text(prod({ TURNSTILE_SECRET_KEY: TURNSTILE_SECRET + "\n" }))), "a line break after the secret is said by name");

// Billing (EVE-16): closed unless it is exactly 1, and open in production is said.
assert(level(prod({ NEXT_PUBLIC_GUIDE_OPEN: undefined }), "guide") === "ok" && level(prod({ NEXT_PUBLIC_GUIDE_OPEN: "1" }), "guide") === "ok" && level(prod({ NEXT_PUBLIC_GUIDE_OPEN: "yes" }), "guide") === "error", "the guide is off, on with 1, and a mistake with anything else");
assert(level(prod({ NEXT_PUBLIC_BILLING_OPEN: undefined }), "billing") === "ok", "billing unset is closed, which is how production is meant to be");
assert(level(prod({ NEXT_PUBLIC_BILLING_OPEN: "true" }), "billing") === "error", "a word that does not open billing is an error");
assert(level(prod({ NEXT_PUBLIC_BILLING_OPEN: "1" }), "billing") === "warn" && envPasses(prod({ NEXT_PUBLIC_BILLING_OPEN: "1" })), "billing open in production is said, and passes");

// What a paste left round a value (2026-12-04: a redirect URI with a character after it — Google's 400).
const pasted = prod({ GOOGLE_REDIRECT_URI: good.GOOGLE_REDIRECT_URI + "\n", BETTER_AUTH_SECRET: SECRET + " ", APP_URL: "‏" + good.APP_URL });
assert(level(pasted, "spacing") === "warn" && envPasses(pasted), "a value with a line break, a space or an invisible mark at an end is said, and passes");
assert(/GOOGLE_REDIRECT_URI/.test(text(pasted)) && /BETTER_AUTH_SECRET/.test(text(pasted)) && /APP_URL/.test(text(pasted)), "…naming each such variable");
assert(!text(pasted).includes(SECRET), "…and never its value");
assert(level(pasted, "google") === "ok", "…while the redirect URI is still judged as the app will read it");
assert(!all.some((f) => f.group === "spacing"), "clean values raise no spacing line");

assert(!envPasses(prod({ EMAIL_FROM: undefined })) && envPasses(onVercel), "errors fail the check; warnings do not");

console.log("env/groups self-check passed");
