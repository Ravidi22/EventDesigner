// WHICH bucket, and the seam that makes it one file to change.
//
// This is the same shape every other domain in this app crossed on: a module that owns the storage
// decision, so the screens above it never learn which side of the migration they are standing on.
// The difference is that the crossing has not happened yet — R2 needs an account — so the seam is
// cut FIRST and a local driver stands in behind it. The day the credentials arrive, nothing above
// this file changes.
//
// THE SHAPE IS R2's, NOT THE LOCAL DRIVER's, deliberately. Uploads are a ticket the browser PUTs
// to, rather than bytes posted through a server action, because that is how R2 works and it is the
// reason photographs are cheap: the file goes browser → bucket, never through this Node process,
// and reads come off a public domain that costs nothing in egress. A local driver that accepted
// bytes the easy way would be a seam that lies about what it stands in for — the swap would look
// like one file and turn out to be six.
//
// ⚠ SERVER ONLY. It reads credentials.
import { cleanEnv } from "@/lib/env/clean";
import { inViewAs, VIEW_ONLY } from "@/lib/admin/in-view";
import { onWorkers } from "@/lib/platform/workers";
import { parseListObjects } from "./list-objects";
import { isPrivateKey } from "./keys";
import { presign } from "./sigv4";

/** What a browser needs to store one file, and where it will be readable afterwards. */
export interface UploadTicket {
  /** PUT the bytes here. A presigned R2 URL, or this app's own route when running locally. */
  url: string;
  /** Headers the PUT must carry for the signature (or the local route) to accept it. */
  headers: Record<string, string>;
  /** The object's key — this is what belongs in the database, never the URL. */
  key: string;
  /** Where the file will be readable once the PUT succeeds. */
  publicUrl: string;
}

/** This app's own route to a file (app/api/files). */
const routeUrl = (key: string) => `/api/files/${key}`;

export interface FileDriver {
  /** A name for logs and for the settings screen to say where files are going. */
  readonly name: "r2" | "local";
  upload(key: string, contentType: string): Promise<UploadTicket>;
  /** The address a row STORES. For a private kind it is this app's route, which opens to nobody by
   *  itself: what a browser is handed is `fileUrlFor` (./private-url.ts). */
  publicUrl(key: string): string;
  /** The bytes, for a server that must hold them; null when there is no such object. No access check:
   *  the caller made it. */
  read(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  remove(key: string): Promise<void>;
  /** Whether the store holds `key` now: false only when it says the object is not there; a store
   *  that cannot answer throws. Asked by a catalog save of each key its row names for the first time
   *  (lib/files/release.ts goneFiles, EVE-198). */
  exists(key: string): Promise<boolean>;
  /** Every stored key under `prefix` — the erase's "every file of this business" (EVE-22). */
  list(prefix: string): Promise<string[]>;
  /** How many files are under `prefix` and their bytes — the admin console's storage figure (EVE-41),
   *  asked for one business at a time when its drawer opens (D3), never for a whole list. */
  usage(prefix: string): Promise<{ files: number; bytes: number }>;
}

/** How long a catalog save waits for the store to say whether a key is there (`exists`, asked by
 *  lib/files/release.ts goneFiles). Short: the save asks under the business's files lock, so a slow
 *  store, with a delete queued behind it, would hold every catalog save of the business. */
export const LOOKUP_DEADLINE_MS = 1_500;

/** How long a presigned upload URL lives. Long enough for a slow phone on a hall's wifi to finish a
 *  25MB photograph, short enough that a URL found in a log is worthless by the time anyone reads
 *  it. It authorises ONE key and one method, so the blast radius is one object either way. */
const UPLOAD_TTL_SECONDS = 15 * 60;

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBase: string;
  /** The bucket with no public address, for the private kinds (EVE-55), or null: they then stay in the
   *  public one, as every file did. */
  privateBucket: string | null;
  /** The bucket's data-location jurisdiction, or null for the default one. See JURISDICTIONS. */
  jurisdiction: Jurisdiction | null;
}

/**
 * R2's jurisdictions — buckets pinned to a legal region, each on its OWN S3 hostname.
 *
 * ⚠ THE ONE THAT COST US A DAY. A bucket created under a jurisdiction is not reachable on the
 * default `<account>.r2.cloudflarestorage.com` at all, and R2 does not say so: it answers a
 * correctly-signed request to the wrong host with a bare `403 AccessDenied`, which is byte for byte
 * what it returns for a revoked token, a mismatched secret and a bucket you have no rights to. So
 * the symptom points at the credentials, and the credentials are fine — two fresh tokens were minted
 * chasing this before anyone tried the other hostname, where the very first request answered
 * `404 NoSuchKey`, i.e. "signed correctly, authorised, that object simply is not here".
 *
 * The tell, if it ever happens again: a token that is refused for EVERY operation including reads is
 * not a permissions problem, because no Cloudflare permission preset denies reads to a token that
 * has any access at all. It is the wrong endpoint.
 */
const JURISDICTIONS = ["eu", "fedramp"] as const;
type Jurisdiction = (typeof JURISDICTIONS)[number];

/**
 * R2's configuration, or null when it has not been set up.
 *
 * ALL FIVE OR NOTHING. A half-configured bucket is the worst outcome available: uploads would be
 * signed and land somewhere, and reads would point at a domain that does not serve them, so the
 * gallery fills with broken images that each cost a storage bill. Missing one variable falls back
 * to local, where at least everything is consistently local.
 *
 * R2_JURISDICTION is the SIXTH and it is optional, because most buckets have none — but a misspelt
 * one throws rather than falling back, and that asymmetry is deliberate: an absent variable means
 * "default jurisdiction", which is a real answer, while `R2_JURISDICTION=europe` means somebody
 * meant to reach a bucket and named a host that does not exist. Falling back to the disk driver
 * there would hide the mistake behind uploads that quietly work.
 */
function r2Config(): R2Config | null {
  // Through cleanEnv: these build a host name and sign every request, so a pasted line break is a
  // bucket that answers nothing (lib/env/clean.ts).
  const accountId = cleanEnv(process.env.R2_ACCOUNT_ID);
  const accessKeyId = cleanEnv(process.env.R2_ACCESS_KEY_ID);
  const secretAccessKey = cleanEnv(process.env.R2_SECRET_ACCESS_KEY);
  const bucket = cleanEnv(process.env.R2_BUCKET);
  const publicBase = cleanEnv(process.env.NEXT_PUBLIC_R2_PUBLIC_URL);
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBase) return null;

  const raw = process.env.R2_JURISDICTION?.trim().toLowerCase();
  if (raw && !(JURISDICTIONS as readonly string[]).includes(raw)) {
    throw new Error(`R2_JURISDICTION must be one of ${JURISDICTIONS.join(", ")} (or unset) - got "${raw}"`);
  }
  const jurisdiction = (raw || null) as Jurisdiction | null;

  // The same name twice is no second bucket (`npm run env:check` says so).
  const second = cleanEnv(process.env.R2_PRIVATE_BUCKET);
  const privateBucket = second && second !== bucket ? second : null;

  return { accountId, accessKeyId, secretAccessKey, bucket, publicBase, privateBucket, jurisdiction };
}

/** The S3 host for one account, in one jurisdiction. The subdomain is the whole difference between
 *  a bucket that answers and a bucket that returns AccessDenied to everything — see JURISDICTIONS. */
function r2Host(config: R2Config): string {
  const region = config.jurisdiction ? `${config.jurisdiction}.` : "";
  return `${config.accountId}.${region}r2.cloudflarestorage.com`;
}

/** One bucket, spoken to with signed requests. `r2Driver` puts the public one and the private one
 *  (when there is one) behind a single driver; `npm run files:private` moves objects between them. */
export interface R2Bucket {
  readonly name: string;
  uploadUrl(key: string): string;
  /** The object's bytes, or null when it is not there. */
  read(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  write(key: string, contentType: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  remove(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  listPages(prefix: string): AsyncGenerator<ReturnType<typeof parseListObjects>>;
}

function r2Bucket(config: R2Config, name: string): R2Bucket {
  // Path-style against the account endpoint. R2 supports it, and it avoids the DNS and TLS
  // complications of virtual-host style for a bucket name this app never shows anyone.
  const endpoint = `https://${r2Host(config)}/${name}`;
  const signed = (method: "GET" | "PUT" | "DELETE" | "HEAD", key: string, expiresIn = 60, params?: [string, string][]) =>
    presign({
      method,
      endpoint,
      key,
      params,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      // R2 has no regions; "auto" is what it expects in the credential scope.
      region: "auto",
      expiresIn,
    });

  return {
    name,
    uploadUrl: (key) => signed("PUT", key, UPLOAD_TTL_SECONDS),
    async read(key) {
      const response = await fetch(signed("GET", key), { cache: "no-store" });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`could not read ${key} (${response.status})`);
      return new Uint8Array(await response.arrayBuffer());
    },
    async write(key, contentType, bytes) {
      const response = await fetch(signed("PUT", key), { method: "PUT", headers: { "Content-Type": contentType }, body: bytes });
      if (!response.ok) throw new Error(`could not write ${key} (${response.status})`);
    },
    async remove(key) {
      const response = await fetch(signed("DELETE", key), { method: "DELETE" });
      // 404 is success here: the object is not there, which is what was asked for.
      if (!response.ok && response.status !== 404) {
        throw new Error(`could not delete ${key} (${response.status})`);
      }
    },
    // A HEAD: the object's headers, never its bytes. Only a 404 says it is gone.
    // ⚠ Not yet run against a real bucket, like the list: R2 waits on the environment choice (EVE-1).
    async exists(key) {
      // Aborted at the deadline, so a store that does not answer does not keep the request open.
      const response = await fetch(signed("HEAD", key), { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(LOOKUP_DEADLINE_MS) });
      if (response.status === 404) return false;
      if (!response.ok) throw new Error(`could not look up ${key} (${response.status})`);
      return true;
    },
    // ListObjectsV2, a page at a time (1000 keys each), until the bucket says there is no more.
    // ⚠ Not yet run against a real bucket: R2 waits on the environment choice (EVE-1).
    async *listPages(prefix) {
      let next: string | null = null;
      do {
        const params: [string, string][] = [["list-type", "2"], ["prefix", prefix]];
        if (next) params.push(["continuation-token", next]);
        const response: Response = await fetch(signed("GET", "", 60, params), { cache: "no-store" });
        if (!response.ok) throw new Error(`could not list ${prefix} (${response.status})`);
        const page = parseListObjects(await response.text());
        yield page;
        next = page.next;
      } while (next);
    },
  };
}

/** Both buckets, for `npm run files:private`; null when R2 is not configured. `private` is null when
 *  R2_PRIVATE_BUCKET is unset. */
export function r2Buckets(): { public: R2Bucket; private: R2Bucket | null } | null {
  const config = r2Config();
  if (!config) return null;
  return { public: r2Bucket(config, config.bucket), private: config.privateBucket ? r2Bucket(config, config.privateBucket) : null };
}

function r2Driver(config: R2Config): FileDriver {
  const main = r2Bucket(config, config.bucket);
  const vault = config.privateBucket ? r2Bucket(config, config.privateBucket) : null;
  const base = config.publicBase.replace(/\/$/, "");
  // A private file's stored address is our own route, never the public base (EVE-55).
  const publicUrl = (key: string) => (isPrivateKey(key) ? routeUrl(key) : `${base}/${key}`);
  /** Where `key` may be: a private one in the private bucket, and in the public one until it is moved. */
  const homes = (key: string) => (vault && isPrivateKey(key) ? [vault, main] : [main]);

  /** Every object under `prefix` with its size, both buckets, one mid-move counted once. */
  async function sizes(prefix: string): Promise<Map<string, number>> {
    const found = new Map<string, number>();
    for (const bucket of vault ? [main, vault] : [main]) {
      for await (const page of bucket.listPages(prefix)) page.keys.forEach((key, i) => found.set(key, page.sizes[i] ?? 0));
    }
    return found;
  }

  return {
    name: "r2",
    async upload(key, contentType) {
      return {
        url: homes(key)[0].uploadUrl(key),
        // Content-Type is NOT in the signed headers (only `host` is), so the browser is free to
        // send it — and should, because it is what the object is stored and later served as.
        headers: { "Content-Type": contentType },
        key,
        publicUrl: publicUrl(key),
      };
    },
    publicUrl,
    async read(key) {
      if (vault && isPrivateKey(key)) {
        // A private bucket that refuses (a token that does not cover it) must not lose a picture the
        // public one still holds: said in the log, and the public one asked.
        const bytes = await vault.read(key).catch((e) => (console.error("[files] private bucket", e), null));
        if (bytes) return bytes;
      }
      const response = await fetch(`${base}/${key}`, isPrivateKey(key) ? { cache: "no-store" } : undefined);
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`could not read ${key} (${response.status})`);
      return new Uint8Array(await response.arrayBuffer());
    },
    async remove(key) {
      for (const bucket of homes(key)) await bucket.remove(key);
    },
    async exists(key) {
      for (const bucket of homes(key)) if (await bucket.exists(key)) return true;
      return false;
    },
    async list(prefix) {
      return [...(await sizes(prefix)).keys()];
    },
    async usage(prefix) {
      const found = await sizes(prefix);
      return { files: found.size, bytes: [...found.values()].reduce((sum, size) => sum + size, 0) };
    },
  };
}
/**
 * The local stand-in: this app's own route handler, backed by a folder on disk.
 *
 * It exists so the whole visual half of the product can be BUILT and used before anyone opens a
 * Cloudflare account — and so that when one is opened, the only thing that changes is which branch
 * of `fileDriver()` returns.
 *
 * ⚠ NOT FOR PRODUCTION, and it says so out loud rather than in a comment nobody reads: a serverless
 * deployment has no persistent disk, so files written this way vanish with the instance. The
 * settings screen and the roadmap both say where files are going.
 */
function localDriver(): FileDriver {
  return {
    name: "local",
    async upload(key, contentType) {
      return {
        url: routeUrl(key),
        headers: { "Content-Type": contentType },
        key,
        publicUrl: routeUrl(key),
      };
    },
    publicUrl: routeUrl,
    async read(key) {
      const { readLocalFile } = await import("./driver-local");
      const bytes = await readLocalFile(key);
      return bytes ? new Uint8Array(bytes) : null;
    },
    async remove(key) {
      const { removeLocalFile } = await import("./driver-local");
      await removeLocalFile(key);
    },
    async exists(key) {
      const { localFileExists } = await import("./driver-local");
      return localFileExists(key);
    },
    async list(prefix) {
      const { listLocalFiles } = await import("./driver-local");
      return listLocalFiles(prefix);
    },
    async usage(prefix) {
      const { localUsage } = await import("./driver-local");
      return localUsage(prefix);
    },
  };
}

/** The driver this deployment is using. R2 when it is fully configured, local otherwise. */
export function fileDriver(): FileDriver {
  const config = r2Config();
  // A Worker's disk is its own memory: a photo "saved" there is gone with the request (EVE-101).
  if (!config && onWorkers()) throw new Error("no R2 variables: a Cloudflare Worker has no disk to keep files on");
  const driver = config ? r2Driver(config) : localDriver();
  return inViewAs() ? viewOnly(driver) : driver;
}

/** The store during an operator's read-only view (EVE-41, D5): it reads, and refuses to take a file in
 *  or throw one away. Every upload ticket and every delete in the app goes through here. */
function viewOnly(driver: FileDriver): FileDriver {
  const refuse = () => Promise.reject(new Error(VIEW_ONLY));
  return {
    name: driver.name,
    upload: refuse,
    publicUrl: (key) => driver.publicUrl(key),
    read: (key) => driver.read(key),
    remove: refuse,
    exists: (key) => driver.exists(key),
    list: (prefix) => driver.list(prefix),
    usage: (prefix) => driver.usage(prefix),
  };
}

export { keyFromUrl } from "./keys";
