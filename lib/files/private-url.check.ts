// npm run check:private-files — a private file's link (./private-url.ts), what is stored of it
// (./keys.ts), and where its bytes live on R2 (./driver.ts, ./private-move.ts), with a fake R2 (EVE-55).
import { fileDriver, r2Buckets } from "./driver";
import { buildKey, FILE_KINDS, isPrivateKey, keyFromUrl, PRIVATE_KINDS, sameOriginUrl } from "./keys";
import { ownedFileUrl, replacedKey } from "./owned";
import { movePrivateFiles } from "./private-move";
import { fileUrlFor, LINK_STEP_SECONDS, linkSecondsLeft, mayReadAsMember } from "./private-url";

let failed = 0;
const assert = (ok: boolean, what: string) => {
  if (ok) return console.log(`  ok   ${what}`);
  failed++;
  console.error(`FAIL: ${what}`);
};

process.env.BETTER_AUTH_SECRET = "check-only-not-a-secret-0123456789abcdef";
const org = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const key = buildKey(org, "signature", "image/png");
const row = `/api/files/${key}`;
const now = Date.UTC(2026, 11, 28, 10, 7);
const queryOf = (url: string | null) => new URL(url ?? "", "https://eve.test").searchParams;

// ── The link ────────────────────────────────────────────────────────────────────────────────────
assert(PRIVATE_KINDS.join() === "signature", "the private kinds are the signature, and nothing else");
assert(FILE_KINDS.filter((k) => isPrivateKey(buildKey(org, k, "image/png"))).join() === PRIVATE_KINDS.join(), "…and a key is private by its own kind");
const link = fileUrlFor(row, org, now);
const left = linkSecondsLeft(key, queryOf(link), now);
assert(!!link?.startsWith(`${row}?e=`), "a private file is handed out as a link on our own route");
assert(left >= LINK_STEP_SECONDS && left <= 2 * LINK_STEP_SECONDS, `a fresh link is valid, for 30 to 60 minutes (${left}s)`);
assert(fileUrlFor(row, org, now + 60_000) === link, "a read a minute later answers the same link");
assert(linkSecondsLeft(key, queryOf(link), now + (left - 1) * 1000) === 1, "it still opens in its last second");
assert(linkSecondsLeft(key, queryOf(link), now + left * 1000) === 0, "EXPIRED: it does not open at its expiry");
assert(linkSecondsLeft(key, queryOf(link), now + 365 * 86_400_000) === 0, "…nor a year later");

const q = queryOf(link);
const tampered = (e: string, s: string) => linkSecondsLeft(key, new URLSearchParams({ e, s }), now);
assert(tampered(String(Number(q.get("e")) + 86_400), q.get("s")!) === 0, "TAMPERED: a later expiry under the same signature does not open");
assert(tampered(q.get("e")!, q.get("s")!.replace(/^./, (c) => (c === "A" ? "B" : "A"))) === 0, "…nor an altered signature");
assert(tampered(q.get("e")!, "") === 0 && tampered("", q.get("s")!) === 0 && tampered("NaN", q.get("s")!) === 0, "…nor one with a part missing, or no number");
assert(linkSecondsLeft(key, new URLSearchParams(), now) === 0, "the bare address opens to nobody by itself");

const theirs = key.replace(org, other);
assert(linkSecondsLeft(theirs, q, now) === 0, "WRONG TENANT: a link does not open the same file name under another business");
assert(fileUrlFor(`/api/files/${theirs}`, org, now) === null, "…and no link is made for another business's private file");
assert(linkSecondsLeft(key.replace("/signature/", "/logo/"), q, now) === 0, "WRONG KIND: a link does not open another kind");
assert(linkSecondsLeft(buildKey(org, "signature", "image/png"), q, now) === 0, "…nor another signature of the same business");
process.env.BETTER_AUTH_SECRET = "another-secret-0123456789abcdef0123456789";
assert(linkSecondsLeft(key, q, now) === 0, "a link made with another secret does not open");
process.env.BETTER_AUTH_SECRET = "check-only-not-a-secret-0123456789abcdef";

assert(mayReadAsMember(key, { organizationId: org }), "a member of the business reads it with no link");
assert(!mayReadAsMember(key, { organizationId: other }) && !mayReadAsMember(key, { organizationId: null }) && !mayReadAsMember(key, null), "…another business, a client and a stranger do not");

const gallery = `/api/files/${buildKey(org, "gallery", "image/jpeg")}`;
assert(fileUrlFor(gallery, org, now) === gallery, "a public kind is handed out as it is stored");
assert(fileUrlFor("https://example.com/old.png", org, now) === "https://example.com/old.png", "a link pasted before uploads is left alone");
assert(fileUrlFor(null, org) === null && fileUrlFor("", org) === null, "nothing is nothing");

// ── What is stored of it ────────────────────────────────────────────────────────────────────────
assert(ownedFileUrl(link, org, ["signature"]) === row, "a link that comes back in a save is stored WITHOUT its expiry");
assert(ownedFileUrl(`https://eve.test${link}`, org, ["signature"]) === row, "…an absolute one too");
assert(ownedFileUrl(link, other, ["signature"]) === null, "…and only by its own business");
assert(ownedFileUrl(`${row}?e=1`, org) === null && ownedFileUrl(`${link}&x=1`, org) === null, "any other query is still refused");
assert(keyFromUrl(link) === key && replacedKey(row, link, org) === null, "a link and its row name one file, so a save never deletes it as replaced");
assert(sameOriginUrl(link!) === link, "the PDF builder keeps the link's signature");

// ── On R2 ───────────────────────────────────────────────────────────────────────────────────────
/** Two buckets behind fetch: signed S3 calls by path, and the public address over the first. */
const store: Record<string, Map<string, Uint8Array<ArrayBuffer>>> = { "eve-media": new Map(), "eve-private": new Map() };
const calls: string[] = [];
let vaultRefuses = false;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(String(input));
  const method = init?.method ?? "GET";
  const isPublic = url.hostname === "media.example.com";
  const [bucket, ...rest] = isPublic ? ["eve-media", ...url.pathname.slice(1).split("/")] : url.pathname.slice(1).split("/");
  const name = rest.join("/");
  calls.push(`${method} ${isPublic ? "public" : bucket}`);
  if (!isPublic && !url.searchParams.has("X-Amz-Signature")) return new Response("unsigned", { status: 403 });
  if (bucket === "eve-private" && vaultRefuses) return new Response("AccessDenied", { status: 403 });
  const files = store[bucket];
  if (!name) {
    const prefix = url.searchParams.get("prefix") ?? "";
    return new Response(`<R>${[...files].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => `<Contents><Key>${k}</Key><Size>${v.length}</Size></Contents>`).join("")}</R>`);
  }
  if (method === "PUT") return files.set(name, new Uint8Array(init!.body as Uint8Array<ArrayBuffer>)), new Response(null, { status: 200 });
  if (method === "DELETE") return files.delete(name), new Response(null, { status: 204 });
  const bytes = files.get(name);
  return bytes ? new Response(method === "HEAD" ? null : bytes) : new Response(null, { status: 404 });
}) as typeof fetch;
const [media, vault] = [store["eve-media"], store["eve-private"]];
const bytes = (n: number) => new Uint8Array([n, n, n]);

async function onR2() {
  Object.assign(process.env, { R2_ACCOUNT_ID: "acct", R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "secret", R2_BUCKET: "eve-media", NEXT_PUBLIC_R2_PUBLIC_URL: "https://media.example.com" });
  delete process.env.R2_JURISDICTION;
  delete process.env.R2_PRIVATE_BUCKET;
  const photo = buildKey(org, "product", "image/jpeg");
  const old = `https://media.example.com/${key}`;

  let driver = fileDriver();
  assert(new URL((await driver.upload(key, "image/png")).url).pathname === `/eve-media/${key}`, "with no private bucket, a signature uploads where it always did");
  assert(driver.publicUrl(key) === row && driver.publicUrl(photo) === `https://media.example.com/${photo}`, "…but its stored address is our route, not the public one (a photo's still is)");
  assert(!!fileUrlFor(old, org, now)?.startsWith(`${row}?e=`), "a row that holds the public address is handed out as a link too");
  media.set(key, bytes(1)).set(photo, bytes(2));
  assert((await driver.read(key))?.[0] === 1 && calls.at(-1) === "GET public", "…and is read as before");
  assert(r2Buckets()?.private === null, "…and there is nothing to move to");
  process.env.R2_PRIVATE_BUCKET = "eve-media";
  assert(r2Buckets()?.private === null, "the public bucket named twice is not a private bucket");

  process.env.R2_PRIVATE_BUCKET = "eve-private";
  driver = fileDriver();
  const ticket = await driver.upload(key, "image/png");
  assert(new URL(ticket.url).pathname === `/eve-private/${key}` && ticket.publicUrl === row, "with one, a signature uploads to the private bucket");
  assert(new URL((await driver.upload(photo, "image/jpeg")).url).pathname === `/eve-media/${photo}`, "…and a photo to the public one");
  assert((await driver.read(key))?.[0] === 1 && (await driver.exists(key)), "a signature not moved yet is still read, and still there");
  vaultRefuses = true;
  const said = console.error;
  console.error = () => {};
  assert((await driver.read(key))?.[0] === 1, "…even when the private bucket refuses the token");
  console.error = said;
  vaultRefuses = false;

  const buckets = r2Buckets()!;
  let moved = await movePrivateFiles(buckets.public, buckets.private!, { apply: false, deletePublic: false });
  assert(moved.found.join() === key && vault.size === 0, "a dry run finds the signature, not the photo, and writes nothing");
  moved = await movePrivateFiles(buckets.public, buckets.private!, { apply: true, deletePublic: false });
  assert(moved.copied.join() === key && vault.get(key)?.[0] === 1 && media.has(key), "--apply copies it and keeps the public copy");
  assert((await driver.list(`${org}/`)).length === 2 && (await driver.usage(`${org}/`)).files === 2, "one file in both buckets is listed and counted once");
  vault.set(key, bytes(9));
  moved = await movePrivateFiles(buckets.public, buckets.private!, { apply: true, deletePublic: true });
  assert(moved.failed.length === 1 && media.has(key), "bytes that differ are reported, and the public copy is NOT deleted");
  vault.set(key, bytes(1));
  moved = await movePrivateFiles(buckets.public, buckets.private!, { apply: true, deletePublic: true });
  assert(moved.deleted.join() === key && !media.has(key) && media.has(photo), "--delete-public deletes the public copy, and only the private kind's");
  assert((await fetch(old)).status === 404, "…so the old public address is dead");
  assert((await driver.read(key))?.[0] === 1 && (await driver.exists(key)) && (await driver.list(`${org}/`)).includes(key), "…and the app still reads, finds and lists it");
  media.set(key, bytes(1));
  await driver.remove(key);
  assert(!media.has(key) && !vault.has(key), "a delete reaches both buckets, so an erase leaves no copy");
  assert((await driver.read(key)) === null, "a file that is gone reads as nothing");
}

onR2().then(() => {
  if (failed) process.exit(1);
  console.log("private files self-check passed");
});
