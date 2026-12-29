// What a stored file is CALLED, and what may be stored at all.
//
// Pure, no I/O, no imports beyond lib/env/clean.ts (itself pure, no imports) — so this runs under
// plain node and so the rules below are testable without a bucket, a database or a session. That
// matters more here than in most of the app: two of these functions are the only thing standing
// between a filename chosen by whoever is uploading and a path on a disk.
//
// THE KEY IS THE TENANT BOUNDARY. Every object lives under `<organizationId>/…`, so one studio's
// files cannot be named by another even if a key leaks: the prefix is written by the server from
// the session, never taken from the caller. A driver that trusted a caller-supplied key would hand
// the whole bucket to anyone who could guess an id.
import { cleanEnv } from "../env/clean";

/**
 * A comma-separated list of public bases, cleaned: trimmed, no trailing slash, https only.
 *
 * https only on purpose — a typo ("media.example.com", "http://…") must retire NOTHING rather than
 * make this app claim, and later delete, files under an address it never served.
 */
export function parseBases(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((b) => b.trim().replace(/\/+$/, ""))
    .filter((b) => /^https:\/\/[^\s,/]+(\/[^\s,]*)?$/.test(b));
}

/** Where files are served from NOW (NEXT_PUBLIC_R2_PUBLIC_URL), without its trailing slash.
 *
 *  Read through `cleanEnv`, as the driver reads it (lib/files/driver.ts r2Config): the driver mints
 *  every new upload's URL on the CLEANED base, so a direction mark pasted after the value (a copy
 *  out of a right-to-left page) must not leave this reading a different base, and every new upload
 *  looking foreign to the check that stores it. */
function currentBase(): string | null {
  return cleanEnv(process.env.NEXT_PUBLIC_R2_PUBLIC_URL)?.replace(/\/+$/, "") || null;
}

/**
 * Bases this app USED to serve files from (NEXT_PUBLIC_R2_RETIRED_URLS).
 *
 * The app stores a file's full URL, so the day the public base moves — from the bucket's r2.dev
 * address to the studio's own media domain (EVE-93) — every row written before still names the old
 * one. `npm run files:rebase` rewrites those rows; this list is the net under it, for a row the
 * script could not rewrite and for the minutes between the deploy and the script. A URL on a
 * retired base is still OURS: its file is still cleaned up when replaced, still kept on a save
 * (`ownedFileUrl`), still read through our own route by the PDF builder, still found by the erase.
 *
 * NEXT_PUBLIC_ because the browser asks too (`sameOriginUrl`). These are public addresses, not secrets.
 */
function retiredBases(): string[] {
  return parseBases(process.env.NEXT_PUBLIC_R2_RETIRED_URLS);
}

/**
 * The query of a link to a PRIVATE file (./private-url.ts): its expiry and its signature, and nothing
 * else. Taken off wherever a URL is read for its key or stored: a link that expires is never what a
 * row holds.
 */
const SIGNED_QUERY = /\?e=\d{1,12}&s=[A-Za-z0-9_-]{43}$/;

/**
 * The stored key inside one of our own URLs, or null for anything else.
 *
 * "Anything else" is real and must be left alone: a venue logo can be a data URL or an address
 * somebody typed, and those are not ours to delete. Null is how a caller cleaning up a replaced
 * file knows to do nothing.
 *
 * Every shape is recognised whichever driver is live, on purpose — a studio that used the local
 * driver and then configured R2 still has `/api/files/…` URLs in old rows, a bucket whose public
 * domain moved still has the old domain in old rows (`retiredBases`), and those keys are still the
 * right thing to name when one of them is replaced.
 */
export function keyFromUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;

  const marker = "/api/files/";
  const local = url.indexOf(marker);
  if (local !== -1) return url.slice(local + marker.length).replace(SIGNED_QUERY, "");

  const current = currentBase();
  for (const base of current ? [current, ...retiredBases()] : retiredBases()) {
    // The slash is part of the match: "https://media.example.com.evil.test/…" starts with our base
    // and is not ours.
    if (url.startsWith(base + "/")) return url.slice(base.length + 1);
  }
  return null;
}

/**
 * The local route's path as an ABSOLUTE http(s) URL: a scheme, a host (any), then `/api/files/<key>`
 * as the WHOLE path, with no query and no hash. What a local run writes when something builds the
 * route's URL with its origin, `http://localhost:3000/api/files/<key>` (lib/files/rebase.ts expects
 * such rows). No backslash in the host: a browser reads one there as a slash.
 */
const ABSOLUTE_ROUTE = /^https?:\/\/[^/?#\\\s]+\/api\/files\/([^/?#\s]+\/[^/?#\s]+\/[^/?#\s]+)$/i;

/**
 * A URL in a shape this app ISSUES, AS IT IS STORED, and the key inside it — or null.
 *
 * - The local route's own path from its first character, `/api/files/<key>` (what the local driver
 *   hands out): stored as it is.
 * - A configured public base followed by a slash, the current one or a retired one, so a row on a
 *   base that moved (`npm run files:rebase`, .claude/rules/platform.md) still validates: stored as
 *   it is.
 * - The local route as an absolute http(s) URL (`ABSOLUTE_ROUTE`): NORMALISED to the relative
 *   `/api/files/<key>`, so the host, whoever's it was, is never stored and the row keeps its file.
 *   Dropping it instead (PR #128's first review round) would have destroyed, on the next autosave of
 *   its row, the very key `files:rebase` exists to repair.
 *
 * The signature of a private file's link is taken off first (`SIGNED_QUERY`): the screen saves the
 * link it was handed, and the row keeps the address that does not expire (EVE-55).
 *
 * The key must be one this app could have minted (`isSafeKey`) in every shape. Everything else is
 * null: a `javascript:` or `data:` URL, a protocol-relative one, a query or a hash, our path anywhere
 * but at the start of the URL's path, a host that only STARTS like a base.
 *
 * Stricter than `keyFromUrl` ON PURPOSE, and only for what is about to be STORED (`ownedFileUrl`).
 * `keyFromUrl` finds the marker anywhere, so a `javascript:` URL ending in our path or a data URL
 * naming one read as ours, harmless when the answer only says which file to delete or erase, but
 * stored, it is a picture the screen loads from an address the uploader controls (a supplier's logo,
 * shown to every business that browses the marketplace, would tell its server who looked). Reading
 * stays lax: the erase and the clean-up must still find the keys in rows written under any old shape.
 */
export function issuedFileUrl(value: unknown): { url: string; key: string } | null {
  if (typeof value !== "string") return null;
  const url = value.replace(SIGNED_QUERY, "");
  const marker = "/api/files/";
  if (url.startsWith(marker)) {
    const key = url.slice(marker.length);
    return isSafeKey(key) ? { url, key } : null;
  }
  const current = currentBase();
  for (const base of current ? [current, ...retiredBases()] : retiredBases()) {
    if (!url.startsWith(base + "/")) continue;
    const key = url.slice(base.length + 1);
    if (isSafeKey(key)) return { url, key };
  }
  const route = ABSOLUTE_ROUTE.exec(url);
  if (route && isSafeKey(route[1])) return { url: marker + route[1], key: route[1] };
  return null;
}

/** The key inside a URL in a shape this app issues (`issuedFileUrl`), or null. */
export function issuedKeyFromUrl(url: unknown): string | null {
  return issuedFileUrl(url)?.key ?? null;
}

/** The kind a well-formed key was uploaded as (its middle segment). Null when the key is not one of ours. */
export function kindOfKey(key: string): FileKind | null {
  return isSafeKey(key) ? (key.split("/")[1] as FileKind) : null;
}

/** Whether a stored picture may have CLEAR pixels — a logo on a clear PNG. Every type this app stores
 *  may, but a JPEG, which has no alpha. Read off the key's extension, which the app derived from the
 *  file's type (`buildKey`), never the uploader's filename; a picture that is not ours may be. The 3D
 *  room lays such a picture over its surface's colour, and bleeds a rug's print's colour into its
 *  clear texels (components/scene/scene-materials.ts); a JPEG goes on as it is. */
export function pictureMayBeClear(url: string): boolean {
  const key = keyFromUrl(url);
  return !key || !/\.jpe?g$/i.test(key);
}

/** One of our own files on THIS origin (`/api/files/<key>`, which proxies the bucket), so a script
 *  on the page may read its bytes — the bucket's public domain sends no CORS header, and a PDF
 *  built in the browser (app/(app)/outputs/quote-pdf.ts) captured every photo as a blank. Anything
 *  that is not ours is returned as it was, and so is a URL already on the route: a private file's
 *  link carries its signature in the query. */
export function sameOriginUrl(url: string): string {
  if (url.startsWith("/api/files/")) return url;
  const key = keyFromUrl(url);
  return key ? `/api/files/${key}` : url;
}

/** What a file is FOR. It decides the folder, and whether the file is private (`PRIVATE_KINDS`). */
export type FileKind = "gallery" | "product" | "underlay" | "logo" | "signature" | "dish" | "sketch";

export const FILE_KINDS: FileKind[] = ["gallery", "product", "underlay", "logo", "signature", "dish", "sketch"];

/**
 * The kinds nobody reads by knowing the address (EVE-55): the route wants a link that has not expired
 * or a signed-in member of the owning business (./private-url.ts), and the bytes live in the private
 * bucket when there is one (./driver.ts). Every other kind is public to whoever holds its URL.
 *
 * Adding a kind is not only this line: each read of its column must hand out `fileUrlFor`, or the
 * picture is broken for everyone outside the business. docs/decisions/platform.md.
 */
export const PRIVATE_KINDS: readonly FileKind[] = ["signature"];

export function isPrivateKey(key: string): boolean {
  const kind = kindOfKey(key);
  return kind !== null && PRIVATE_KINDS.includes(kind);
}

export function isFileKind(value: unknown): value is FileKind {
  return typeof value === "string" && (FILE_KINDS as string[]).includes(value);
}

/**
 * What may be uploaded.
 *
 * An ALLOWLIST, not a blocklist, and extensions are derived FROM it rather than taken from the
 * filename — a file called `plan.jpg.svg` is an SVG, and an SVG is a script that runs on whatever
 * origin serves it. None of these can be.
 *
 * PDF is deliberately absent. Plan underlays are photographs or scans; the PDF import path was
 * cancelled (ADR-3) and re-admitting the file type is how it grows back by accident.
 */
export const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export function isAllowedType(contentType: unknown): contentType is string {
  return typeof contentType === "string" && contentType in ALLOWED_TYPES;
}

/** 25 MB. A photograph off a phone is 2–8MB and a scanned hall plan can be larger; beyond this
 *  someone is uploading a raw file that will never render in a browser anyway. Enforced by the
 *  ticket AND by whatever accepts the bytes — a limit only the issuer checks is a suggestion. */
export const MAX_BYTES = 25 * 1024 * 1024;

/** Keys are built from an id we mint, never from the uploaded filename.
 *
 *  A filename is attacker-chosen text: it can contain `../`, a null byte, a 4,000-character name,
 *  a right-to-left override, or the name of a file that already exists. None of that is worth
 *  sanitising when the alternative is not using it — the original name, if it is ever wanted for a
 *  download prompt, belongs in a database column where it is data rather than a path. */
export function buildKey(organizationId: string, kind: FileKind, contentType: string): string {
  const ext = ALLOWED_TYPES[contentType];
  if (!ext) throw new Error("unsupported file type");
  return `${organizationId}/${kind}/${crypto.randomUUID()}.${ext}`;
}

/**
 * Is this a key this app could have produced?
 *
 * The local driver turns a key into a path on disk, so this is a path-traversal gate and is written
 * as an allowlist of shape: three segments, each from a small character set, and a `..` segment can
 * never match because a dot is only allowed inside the final filename and never alone.
 *
 * ⚠ It answers "is this well-formed", NOT "may you read it". The organisation prefix is compared
 * separately, by the caller that knows whose request it is.
 */
export function isSafeKey(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 200) return false;
  const parts = value.split("/");
  if (parts.length !== 3) return false;
  const [org, kind, file] = parts;
  if (!/^[0-9a-f-]{36}$/i.test(org)) return false;
  if (!isFileKind(kind)) return false;
  // uuid.ext, and nothing else — no dots outside the one before the extension.
  return /^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(file);
}

/** The organisation a well-formed key belongs to. Null when the key is not one of ours. */
export function orgOfKey(key: string): string | null {
  return isSafeKey(key) ? key.split("/")[0] : null;
}
