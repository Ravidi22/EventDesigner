// npm run check:files — the self-check of ./keys.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { buildKey, isAllowedType, isSafeKey, issuedFileUrl, issuedKeyFromUrl, keyFromUrl, kindOfKey, orgOfKey, parseBases, pictureMayBeClear, sameOriginUrl } from "./keys";
import { ownedFileUrl, replacedKey } from "./owned";

// ponytail: self-check. Run: npm run check:files
const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const org = "00000000-0000-0000-0000-000000000001";

const key = buildKey(org, "gallery", "image/jpeg");
assert(key.startsWith(`${org}/gallery/`) && key.endsWith(".jpg"), "a key is org / kind / uuid.ext");
assert(isSafeKey(key), "…and the key we build is a key we accept");
assert(buildKey(org, "underlay", "image/png").endsWith(".png"), "the extension comes from the TYPE");

// The whole point of minting the name: none of this can reach a path.
assert(!isSafeKey(`${org}/gallery/../../etc/passwd`), "rejects traversal");
assert(!isSafeKey(`../${org}/gallery/a.jpg`), "rejects a leading ..");
assert(!isSafeKey(`/${org}/gallery/a.jpg`), "rejects an absolute path");
assert(!isSafeKey(`${org}/gallery/..`), "rejects a bare .. as the filename");
assert(!isSafeKey(`${org}/gallery/a.jpg/b.jpg`), "rejects extra segments");
assert(!isSafeKey(`${org}/gallery/a.jpg\0.png`), "rejects a null byte");
assert(!isSafeKey(`${org}/notakind/a.jpg`), "rejects an unknown kind");
assert(!isSafeKey(`not-an-org/gallery/a.jpg`), "rejects a prefix that is not an org id");
assert(!isSafeKey(""), "rejects empty");
assert(!isSafeKey(`${org}/gallery/${"a".repeat(300)}.jpg`), "rejects an absurd length");

assert(orgOfKey(key) === org, "orgOfKey reads the tenant prefix back");
assert(orgOfKey("nonsense") === null, "…and refuses a key that is not ours");

// The allowlist. An SVG is a script; a PDF is the cancelled import path (ADR-3).
assert(isAllowedType("image/jpeg") && isAllowedType("image/webp"), "photographs are allowed");
assert(!isAllowedType("image/svg+xml"), "SVG is NOT allowed — it executes where it is served");
assert(!isAllowedType("application/pdf"), "PDF is not allowed — ADR-3 stays cancelled");
assert(!isAllowedType("text/html") && !isAllowedType(""), "nothing else is allowed");

let threw = false;
try {
  buildKey(org, "gallery", "image/svg+xml");
} catch {
  threw = true;
}
assert(threw, "buildKey refuses a type the allowlist does not carry");

// Whose URL is it? The public base moves once in this app's life — from the bucket's r2.dev address
// to the studio's own media domain (EVE-93) — and the rows written before the move still hold the
// old one. A base that was retired is still OURS.
const saved = { now: process.env.NEXT_PUBLIC_R2_PUBLIC_URL, old: process.env.NEXT_PUBLIC_R2_RETIRED_URLS };
process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://media.example.com/";
process.env.NEXT_PUBLIC_R2_RETIRED_URLS = " https://pub-abc.r2.dev/ , https://old.example.com ";

assert(keyFromUrl(`https://media.example.com/${key}`) === key, "a URL on the current base is ours");
assert(keyFromUrl(`https://pub-abc.r2.dev/${key}`) === key, "a URL on a RETIRED base is still ours");
assert(keyFromUrl(`https://old.example.com/${key}`) === key, "…on every retired base");
assert(keyFromUrl(`/api/files/${key}`) === key, "the local route is ours whichever driver is live");
assert(keyFromUrl(`https://elsewhere.example.com/${key}`) === null, "a stranger's URL is not");
assert(keyFromUrl(`https://media.example.com.evil.test/${key}`) === null, "a host that only STARTS like ours is not");
assert(keyFromUrl(`https://pub-abc.r2.dev.evil.test/${key}`) === null, "…nor one that starts like a retired base");
assert(keyFromUrl(null) === null && keyFromUrl(42) === null, "not a string is not a URL");

assert(sameOriginUrl(`https://pub-abc.r2.dev/${key}`) === `/api/files/${key}`, "a retired URL is read through our own route too");

assert(parseBases(" https://a.example.com/ ,https://b.example.com//").join("|") === "https://a.example.com|https://b.example.com", "bases are trimmed of spaces and trailing slashes");
assert(parseBases("http://plain.example.com, ftp://x, nonsense, ").length === 0, "only https bases count — a typo retires nothing");
assert(parseBases(undefined).length === 0 && parseBases("").length === 0, "unset means none");

// What may be STORED (ownedFileUrl, PR #128 review): only the shapes this app issues, from the URL's
// first character. keyFromUrl finds our path anywhere — right for finding a stored row's key, wrong
// for accepting a new one: these all name our own key and load from somebody else's address.
{
  const logo = buildKey(org, "logo", "image/png");
  const local = `/api/files/${logo}`;
  for (const [label, url] of [
    ["a javascript: URL ending in our path", `javascript:alert(1)//api/files/${logo}`],
    ["a data: URL naming our path", `data:text/html,<img src=x>/api/files/${logo}`],
    ["a protocol-relative URL", `//evil.example/api/files/${logo}`],
    ["a protocol-relative URL with a backslash", `/\\evil.example/api/files/${logo}`],
    ["our path after a query", `https://evil.example/?u=/api/files/${logo}`],
    ["our path with a query", `http://localhost:3000/api/files/${logo}?v=2`],
    ["our path with a hash", `http://localhost:3000/api/files/${logo}#x`],
    ["the local route with a query", `${local}?v=2`],
    ["our path deeper than the start of the path", `https://evil.example/x/api/files/${logo}`],
    ["our path after a backslash in the host", `https://evil.example\\/api/files/${logo}`],
    ["our path on an ftp: URL", `ftp://evil.example/api/files/${logo}`],
    ["our path on an empty host", `https:///api/files/${logo}`],
    ["a key we could not have minted", `http://localhost:3000/api/files/${org}/logo/../${logo.split("/")[2]}`],
    ["a host that only starts like our base", `https://media.example.com.evil.test/${logo}`],
  ] as const) {
    assert(issuedKeyFromUrl(url) === null, `an issued URL is not ${label}`);
    assert(ownedFileUrl(url, org) === null, `…and ownedFileUrl stores none of it: ${label}`);
  }
  assert(keyFromUrl(`javascript:alert(1)//api/files/${logo}`) === logo, "the READER stays lax: the erase and the clean-up still find the key in a row stored under any old shape");
  assert(issuedKeyFromUrl(local) === logo && ownedFileUrl(local, org) === local, "the local route's own path is issued, and stored as it is");
  assert(ownedFileUrl(`https://media.example.com/${logo}`, org) === `https://media.example.com/${logo}`, "…and so is the current public base");
  assert(ownedFileUrl(`https://pub-abc.r2.dev/${logo}`, org) === `https://pub-abc.r2.dev/${logo}`, "…and a RETIRED base: a row on a base that moved still validates (files:rebase)");
  assert(ownedFileUrl(`https://elsewhere.example.com/${logo}`, org) === null, "a base nobody configured is not stored");
  assert(ownedFileUrl(`/api/files/${buildKey("00000000-0000-0000-0000-000000000002", "logo", "image/png")}`, org) === null, "another studio's file is not stored");
  // The local route as an ABSOLUTE URL (a local run's row; lib/files/rebase.ts expects them) is the
  // studio's own file under an address that names a host. NORMALISED, never dropped: dropping it on
  // the next autosave of its row destroyed the very key files:rebase exists to repair.
  assert(ownedFileUrl(`http://localhost:3000${local}`, org) === local, "an absolute local URL is stored as its relative path, and its file kept");
  assert(ownedFileUrl(`https://evil.example${local}`, org) === local, "…on a stranger's host too: the host is stripped, so nothing is ever loaded from it");
  assert(ownedFileUrl(`HTTPS://App.Example:8443${local}`, org) === local, "…whatever the scheme's case or the port");
  assert(issuedFileUrl(`http://localhost:3000${local}`)?.url === local && issuedFileUrl(local)?.url === local, "issuedFileUrl says what is STORED");
  assert(ownedFileUrl(`https://media.example.com${local}`, org) === local, "…and our own media host with the route's path is the route, not a key under the base");
  assert(ownedFileUrl(`http://localhost:3000/api/files/${buildKey("00000000-0000-0000-0000-000000000002", "logo", "image/png")}`, org) === null, "…but another studio's file is still not stored, absolute or not");
  // Its kind (ownedFileUrl's `kinds`): a column kept to its own files.
  const gallery = `/api/files/${buildKey(org, "gallery", "image/png")}`;
  assert(kindOfKey(logo) === "logo" && kindOfKey("nonsense") === null, "kindOfKey reads the kind a key was uploaded as");
  assert(ownedFileUrl(local, org, ["logo"]) === local, "a logo is stored as a logo");
  assert(ownedFileUrl(`http://localhost:3000${local}`, org, ["logo"]) === local, "…an absolute local one too, made relative (the letterhead)");
  assert(ownedFileUrl(gallery, org, ["logo"]) === null && ownedFileUrl(`http://localhost:3000${gallery}`, org, ["logo"]) === null, "…a gallery photo of the same studio is not, absolute or not");
  assert(ownedFileUrl(local, org, ["signature"]) === null, "…nor a logo as the signature");
  assert(ownedFileUrl(gallery, org) === gallery, "without kinds, any kind of this studio's files is stored");
  // What a write makes stale (removeReplacedFile), compared by KEY: a row saved again with its
  // absolute URL made relative names the same file, and must not delete it.
  const other = `/api/files/${buildKey(org, "logo", "image/png")}`;
  assert(replacedKey(`http://localhost:3000${local}`, local, org) === null, "a URL made relative is not a replaced file: the same key is never deleted");
  assert(replacedKey(local, local, org) === null && replacedKey(null, local, org) === null, "…nor the same URL, nor nothing");
  assert(replacedKey(local, other, org) === logo && replacedKey(`http://localhost:3000${local}`, null, org) === logo, "a different file, or none, makes the old one stale");
  assert(replacedKey(`https://media.example.com/${logo}`, `https://pub-abc.r2.dev/${logo}`, org) === null, "…and one key on two bases is one file");
  assert(replacedKey(`/api/files/${buildKey("00000000-0000-0000-0000-000000000002", "logo", "image/png")}`, null, org) === null, "another studio's file is never deleted");
  assert(replacedKey("https://example.com/legacy-logo.png", local, org) === null, "a pasted link is not ours to delete");
}

// The current base as the driver reads it (cleanEnv): a direction mark pasted after the value must
// not make every new upload look foreign to the check that stores it.
{
  const now = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://media.example.com/\u200f\n";
  const logo = buildKey(org, "logo", "image/png");
  assert(ownedFileUrl(`https://media.example.com/${logo}`, org) === `https://media.example.com/${logo}`, "a base pasted with a trailing direction mark still owns its uploads");
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL = now;
}

process.env.NEXT_PUBLIC_R2_RETIRED_URLS = "";
assert(keyFromUrl(`https://pub-abc.r2.dev/${key}`) === null, "with nothing retired, the old base is a stranger again");
process.env.NEXT_PUBLIC_R2_PUBLIC_URL = saved.now;
process.env.NEXT_PUBLIC_R2_RETIRED_URLS = saved.old;
if (saved.now === undefined) delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
if (saved.old === undefined) delete process.env.NEXT_PUBLIC_R2_RETIRED_URLS;

// Whether a stored picture may have CLEAR pixels (the 3D room lays such a picture over its surface's
// colour, or bleeds a print's colour into them): read off the key's extension, which the app minted.
{
  const png = `/api/files/${buildKey(org, "product", "image/png")}`;
  const jpg = `/api/files/${buildKey(org, "product", "image/jpeg")}`;
  assert(pictureMayBeClear(png) && pictureMayBeClear(png.replace(".png", ".webp")) && pictureMayBeClear(png.replace(".png", ".avif")), "a PNG, a WebP, an AVIF may be clear");
  assert(!pictureMayBeClear(jpg) && !pictureMayBeClear(jpg.replace(".jpg", ".jpeg")), "…a JPEG never");
  assert(pictureMayBeClear("data:image/png;base64,AAAA") && pictureMayBeClear("https://elsewhere.example/a.jpg"), "…and a picture that is not ours is taken as one that may be");
}

console.log("files/keys self-check passed");
