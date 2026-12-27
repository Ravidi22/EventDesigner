// Moving the address files are served from — the pure half of `npm run files:rebase` (EVE-93).
//
// The app stores a file's FULL URL (products.image_url, a logo, a texture inside an appearance's
// JSON), not its key. The public base moves once in this app's life: from the bucket's `r2.dev`
// address, which Cloudflare rate-limits and calls development-only, to the studio's own media
// domain. Every row written before the move names the old base, and `keyFromUrl` (./keys.ts) is how
// the app knows a URL is its own — so a row left behind stops being cleaned up, kept on save, read
// by the PDF builder and found by the account erase. The script rewrites the rows; this file is
// what it may be told to do, and how a stored URL is recognised, with no database in sight.
import { FILE_KINDS } from "./keys";

/** A public base as the script accepts it: https, a host, an optional path, no query, no trailing
 *  slash. Null for anything else — a typo must rewrite nothing. */
export function cleanBase(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().replace(/\/+$/, "");
  if (!/^https:\/\/[^\s/?#,]+(\/[^\s?#,]*)?$/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password) return null;
  } catch {
    return null;
  }
  return value;
}

/** Why a rewrite from one base to another must not run, in words; null when it may. */
export function rebaseRefusal(from: unknown, to: unknown): string | null {
  const a = cleanBase(from);
  const b = cleanBase(to);
  if (!a) return "--from is not an https address (for example https://pub-….r2.dev)";
  if (!b) return "--to is not an https address (for example https://media.example.com)";
  if (a === b) return "--from and --to are the same address";
  // "https://x/files" → "https://x/files/v2" would match its own output on a second run.
  if (b.startsWith(a + "/")) return "--to lies inside --from: a second run would rewrite the rows again";
  return null;
}

/** The uuid a key is built from (./keys.ts `buildKey`), loosely: 36 hex-and-dash characters. */
const UUID = "[0-9a-fA-F-]{36}";

/**
 * One of OUR stored URLs inside any text: `<base>/<organisation>/<kind>/<file>.<ext>`.
 * Group 1 is the base. Written as a string so the same pattern is handed to Postgres (`regexp_matches`)
 * and to JavaScript — the script scans in SQL, the check proves the pattern here.
 *
 * The base stops at a quote, a space, a backslash or a bracket, so a URL inside JSON or inside a
 * sentence is cut where it ends. `http` is matched too: a row written by a local run names
 * `http://localhost:3000/api/files`, and the scan should say so rather than miss it. Such a row keeps
 * its file: the next save of that row stores it as the relative `/api/files/<key>` (`ownedFileUrl`,
 * PR #128), which names no base and so is not listed — a relative URL is served by whatever host
 * runs the app, and has nothing to rebase.
 */
export const STORED_URL_PATTERN = `(https?://[^"'\\s\\\\<>()]+?)/${UUID}/(?:${FILE_KINDS.join("|")})/${UUID}\\.[a-z0-9]{2,5}`;

/** Every base that one of our stored URLs in `text` is served from, in order of appearance. */
export function basesIn(text: string): string[] {
  return [...text.matchAll(new RegExp(STORED_URL_PATTERN, "g"))].map((m) => m[1]);
}

export type BaseKind = "current" | "retired" | "local" | "unknown";

/** What a base found in the database IS, next to what the deployment says it serves. */
export function classifyBase(base: string, known: { current: string | null; retired: string[] }): BaseKind {
  if (known.current && base === known.current) return "current";
  if (known.retired.includes(base)) return "retired";
  if (base.endsWith("/api/files")) return "local";
  return "unknown";
}

/** `text` with every URL under `from` moved under `to`. The slash after the base is part of the
 *  match, so `https://media.example.com.evil.test/…` is not ours and is left alone. */
export function rebaseText(text: string, from: string, to: string): string {
  return text.split(from + "/").join(to + "/");
}
