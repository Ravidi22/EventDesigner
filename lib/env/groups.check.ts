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
  NEXT_PUBLIC_R2_PUBLIC_URL: "https://media.example.com",
  R2_JURISDICTION: "eu",
  GOOGLE_CLIENT_ID: "id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "gsecret",
  GOOGLE_REDIRECT_URI: "https://eve.example.com/api/google/callback",
  GOOGLE_TOKEN_KEY: KEY32,
  ACCESS_WAITLIST: "on",
  OPERATOR_EMAILS: "ops@example.com",
};
const prod = (patch: EnvMap) => judgeEnv({ ...good, ...patch }, { production: true });
const level = (findings: ReturnType<typeof judgeEnv>, group: string): Level | undefined => findings.find((f) => f.group === group && f.level !== "ok")?.level ?? findings.find((f) => f.group === group)?.level;
const text = (findings: ReturnType<typeof judgeEnv>) => findings.map((f) => f.text).join("\n");

const all = prod({});
assert(envPasses(all) && all.every((f) => f.level === "ok"), "a complete production environment passes with nothing to say");
assert(new Set(all.map((f) => f.group)).size === 7, "…and every one of the seven groups is judged");

// The waitlist (lib/access/): off in production is said, armed with nobody to approve is an error.
assert(level(prod({ ACCESS_WAITLIST: undefined }), "access") === "warn", "production with the waitlist off warns that anyone opens a business");
assert(envPasses(prod({ ACCESS_WAITLIST: "" })), "…and still passes (opening Eve is a decision, not a fault)");
assert(level(prod({ OPERATOR_EMAILS: "" }), "access") === "error", "the waitlist on with no operator is an error");
assert(level(judgeEnv({ ...good, ACCESS_WAITLIST: undefined }, { production: false }), "access") === "off", "a laptop without the waitlist is simply off");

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

// What a paste left round a value (2026-12-04: a redirect URI with a character after it — Google's 400).
const pasted = prod({ GOOGLE_REDIRECT_URI: good.GOOGLE_REDIRECT_URI + "\n", BETTER_AUTH_SECRET: SECRET + " ", APP_URL: "‏" + good.APP_URL });
assert(level(pasted, "spacing") === "warn" && envPasses(pasted), "a value with a line break, a space or an invisible mark at an end is said, and passes");
assert(/GOOGLE_REDIRECT_URI/.test(text(pasted)) && /BETTER_AUTH_SECRET/.test(text(pasted)) && /APP_URL/.test(text(pasted)), "…naming each such variable");
assert(!text(pasted).includes(SECRET), "…and never its value");
assert(level(pasted, "google") === "ok", "…while the redirect URI is still judged as the app will read it");
assert(!all.some((f) => f.group === "spacing"), "clean values raise no spacing line");

assert(!envPasses(prod({ EMAIL_FROM: undefined })) && envPasses(onVercel), "errors fail the check; warnings do not");

console.log("env/groups self-check passed");
