// npm run check:files — the self-check of ./keys.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { buildKey, isAllowedType, isSafeKey, keyFromUrl, orgOfKey, parseBases, pictureMayBeClear, sameOriginUrl } from "./keys";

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
