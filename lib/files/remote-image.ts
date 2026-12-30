// Downloading a picture from an address someone typed (EVE-117 step 5: an AI app's attach_photo).
//
// ⚠ SERVER ONLY. This is the one place the server fetches a URL a caller chose, which makes it the
// one place a caller could make Eve's server reach INSIDE its own network (SSRF): a cloud metadata
// address (169.254.169.254), a database on a private address, localhost. Every rule below exists for
// that, and check:remote-image holds each one:
//
//   · https only, port 443, no user:password@, at most 2048 characters, a NAME — never an IP literal
//     (a literal skips the address check below: Node connects to it without a lookup) — and not a
//     local-only name (localhost, *.local, *.internal, a single label).
//   · The address is checked AT CONNECT TIME, inside the socket's own DNS lookup (`guardedLookup`):
//     the address checked is the address connected to, so a name that answers a public address to a
//     first lookup and a private one to the second (DNS rebinding) never reaches the private one.
//     Every address a name resolves to must be public, or none is used. A name refused HERE is told
//     apart from an unreachable one only in `reason` (for tests and logs): the person reads the same
//     "could not reach it", so the tool is no probe of which names point inside a network.
//   · Names are resolved by c-ares (`dnsResolver`, a Resolver of our own with its own timeout and
//     cancelled at the deadline), never dns.lookup: getaddrinfo holds one of libuv's four threadpool
//     threads for as long as a slow name server likes, and those threads are also the app's files and
//     crypto. (c-ares reads no hosts file either, which is one less way to name this machine.)
//   · Redirects are followed by hand, at most MAX_REDIRECTS, and each hop's URL passes the same rules.
//   · Our own https.Agent, never the global one: an environment proxy (NODE_USE_ENV_PROXY) would
//     resolve the target itself, past the guard.
//   · One deadline for the whole download (redirects included), the bytes counted as they arrive and
//     the socket cut past MAX_BYTES; no compression asked for (a gzip bomb would otherwise expand).
//   · What came back is judged by its BYTES (`sniffImageType`), never by the Content-Type header: an
//     HTML page served as image/jpeg is refused. ./clean-image.ts then redraws it.
//
// Nothing is sent but a fixed User-Agent and Accept: no cookie, no credential, nothing about the
// person or their business.
import { promises as dnsPromises, type LookupAddress } from "node:dns";
import { Agent, request } from "node:https";
import { BlockList, isIP } from "node:net";
import type { IncomingMessage } from "node:http";
import { onWorkers } from "@/lib/platform/workers";
import { MAX_BYTES } from "./keys";

export const MAX_URL_LENGTH = 2048;
export const MAX_REDIRECTS = 3;
/** The whole download, every hop included. */
export const FETCH_DEADLINE_MS = 10_000;

/** What the person is told (Hebrew — the AI reads it back to them). */
export const REMOTE_IMAGE_ERRORS = {
  url: "הקישור לתמונה לא תקין - צריך כתובת https:// מלאה של תמונה באינטרנט.",
  local: "הקישור מוביל לכתובת פנימית או מקומית - אפשר רק תמונה שפתוחה לכולם באינטרנט.",
  unreachable: "לא הצלחנו להגיע לתמונה בקישור. בדקו שהוא פתוח לכולם ונסו שוב.",
  status: "השרת לא החזיר את התמונה. בדקו שהקישור מוביל ישר לתמונה (ולא לדף שמציג אותה).",
  redirects: "הקישור מפנה הלאה יותר מדי פעמים.",
  /** The person's link was fine; where it REDIRECTS is not (http, another port, a literal, a local name). */
  redirectTarget: "הקישור מפנה לכתובת שאי אפשר להוריד ממנה - נסו קישור ישיר לתמונה עצמה.",
  tooBig: "התמונה גדולה מדי (יותר מ־25MB).",
  timeout: "הורדת התמונה לקחה יותר מדי זמן.",
  /** Cloudflare Workers, for the trial (EVE-101): see fetchRemoteImage. */
  off: "הוספת תמונה מקישור לא זמינה כרגע. אפשר להעלות את התמונה מכרטיס המוצר בקטלוג.",
  notImage: "בקישור אין תמונה מסוג JPEG, PNG, WebP או AVIF - אולי זה דף אינטרנט ולא התמונה עצמה.",
} as const;

/** `reason: "blocked"` — the name answered an address inside a network; the person's message is
 *  `unreachable` all the same (see the header). */
export type RemoteImage = { bytes: Buffer; contentType: string } | { error: string; reason?: "blocked" };

// ── The address rules ──────────────────────────────────────────────────────────────────────────

/** Every IPv4 range that is not the public internet (IANA special-purpose registry). */
const BLOCKED = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local — the cloud metadata address lives here
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // 6to4 relay
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, broadcast
] as const) BLOCKED.addSubnet(net, bits, "ipv4");
// IPv6: only global unicast (2000::/3) is the internet — which leaves out loopback, unspecified,
// IPv4-mapped (::ffff:0:0/96 — refused outright: a public name never resolves to one), NAT64, unique-local (fc00::/7,
// AWS's metadata fd00:ec2::254 among them), link-local and multicast — and inside it these are not:
for (const [net, bits] of [
  ["2001::", 23], // IETF protocol assignments (Teredo, ORCHID…)
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4 — carries an IPv4 address of anyone's choosing
  ["3fff::", 20], // documentation
] as const) BLOCKED.addSubnet(net, bits, "ipv6");
const GLOBAL_V6 = new BlockList();
GLOBAL_V6.addSubnet("2000::", 3, "ipv6");

/** Is this resolved address on the public internet? */
export function isPublicAddress(address: string, family?: number): boolean {
  const kind = isIP(address);
  if (kind === 0 || (family !== undefined && family !== kind)) return false;
  if (kind === 4) return !BLOCKED.check(address, "ipv4");
  return GLOBAL_V6.check(address, "ipv6") && !BLOCKED.check(address, "ipv6");
}

/** Names that only ever mean "this machine" or "this network". */
const LOCAL_NAME = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|home\.arpa|localdomain)$/i;

/** The URL, if it may be fetched at all — before anything is resolved. */
export function checkImageUrl(raw: unknown): { url: URL } | { error: string } {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_URL_LENGTH) return { error: REMOTE_IMAGE_ERRORS.url };
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { error: REMOTE_IMAGE_ERRORS.url };
  }
  if (url.protocol !== "https:" || url.username || url.password) return { error: REMOTE_IMAGE_ERRORS.url };
  // The WHATWG parser writes the default port as "" — any other port is refused.
  if (url.port !== "") return { error: REMOTE_IMAGE_ERRORS.url };
  // "localhost." and "localhost.." are localhost: every trailing dot goes before the name is judged.
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (!host || host.split(".").some((label) => !label)) return { error: REMOTE_IMAGE_ERRORS.url };
  if (isIP(host) !== 0) return { error: REMOTE_IMAGE_ERRORS.local };
  if (!host.includes(".") || LOCAL_NAME.test(host)) return { error: REMOTE_IMAGE_ERRORS.local };
  return { url };
}

type Resolver = (hostname: string, options: { all: true; verbatim: true }, callback: (err: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void) => void;

const BLOCKED_CODE = "EVE_BLOCKED_ADDRESS";

const NOTHING = new Set(["ENODATA", "ENOTFOUND", "ENONAME"]);

/** A name's A and AAAA records through c-ares, in the Resolver shape; cancelled when `signal` fires. */
export function dnsResolver(signal?: AbortSignal): Resolver {
  return (hostname, _options, callback) => {
    const dns = new dnsPromises.Resolver({ timeout: 3000, tries: 2 });
    const cancel = () => dns.cancel();
    if (signal?.aborted) return callback(Object.assign(new Error("cancelled"), { code: "ECANCELLED" }), []);
    signal?.addEventListener("abort", cancel, { once: true });
    const records = (ask: Promise<string[]>) => ask.catch((error: NodeJS.ErrnoException) => (NOTHING.has(error?.code ?? "") ? [] : Promise.reject(error)));
    Promise.all([records(dns.resolve4(hostname)), records(dns.resolve6(hostname))])
      .then(
        ([v4, v6]) => {
          const all: LookupAddress[] = [...v4.map((address) => ({ address, family: 4 })), ...v6.map((address) => ({ address, family: 6 }))];
          if (!all.length) callback(Object.assign(new Error(`${hostname} has no address`), { code: "ENOTFOUND" }), []);
          else callback(null, all);
        },
        (error: NodeJS.ErrnoException) => callback(error, []),
      )
      .finally(() => signal?.removeEventListener("abort", cancel));
  };
}

/** A socket lookup that hands the socket only public addresses — and none at all if the name answers
 *  even one that is not (a name that mixes them is not one to trust). */
export function guardedLookup(resolve: Resolver = dnsResolver()) {
  return (
    hostname: string,
    options: { family?: number; all?: boolean } | number | undefined,
    callback: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
  ): void => {
    const opts = typeof options === "object" && options ? options : { family: typeof options === "number" ? options : undefined };
    resolve(hostname, { all: true, verbatim: true }, (err, addresses) => {
      if (err) return callback(err, "");
      const list = Array.isArray(addresses) ? addresses : [];
      if (!list.length || list.some((a) => !isPublicAddress(a.address, a.family))) {
        return callback(Object.assign(new Error(`${hostname} resolves to a non-public address`), { code: BLOCKED_CODE }), "");
      }
      const wanted = opts.family === 4 || opts.family === 6 ? list.filter((a) => a.family === opts.family) : list;
      if (!wanted.length) return callback(Object.assign(new Error(`${hostname} has no IPv${opts.family} address`), { code: "ENOTFOUND" }), "");
      if (opts.all) return callback(null, wanted);
      return callback(null, wanted[0].address, wanted[0].family);
    });
  };
}

// ── The bytes ──────────────────────────────────────────────────────────────────────────────────

const startsWith = (b: Uint8Array, sig: readonly number[], at = 0) => sig.every((v, i) => b[at + i] === v);
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/** What the bytes ARE — one of the allowed image types, or null. */
export function sniffImageType(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "image/webp";
  // ISO-BMFF: [size]["ftyp"][major brand]… — AVIF's brands only (HEIC is not allowed).
  if (ascii(bytes, 4, 8) === "ftyp") {
    const size = Math.min(bytes.length, ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0 || 0);
    const brands = [ascii(bytes, 8, 12)];
    for (let i = 16; i + 4 <= size && i < 64; i += 4) brands.push(ascii(bytes, i, i + 4));
    if (brands.some((b) => b === "avif" || b === "avis")) return "image/avif";
  }
  return null;
}

// ── The download ───────────────────────────────────────────────────────────────────────────────

export interface FetchOptions {
  /** Tests hand in a resolver; production uses the system's. */
  resolve?: Resolver;
  deadlineMs?: number;
  maxBytes?: number;
}

const REDIRECT = new Set([301, 302, 303, 307, 308]);

/** Where a redirect leads, under the same rules as the first address — or why not. A refused target
 *  is told as a refused REDIRECT: the address the person gave was a valid one (PR #54 review). A name
 *  that resolves inside a network is still refused only at connect, as "unreachable". */
export function nextHop(location: string | undefined, from: URL): { url: URL } | { error: string } {
  if (!location) return { error: REMOTE_IMAGE_ERRORS.status };
  let next: URL;
  try {
    next = new URL(location, from);
  } catch {
    return { error: REMOTE_IMAGE_ERRORS.redirectTarget };
  }
  const checked = checkImageUrl(next.href);
  return "error" in checked ? { error: REMOTE_IMAGE_ERRORS.redirectTarget } : checked;
}

/** One GET of `url`, through the guarded lookup on a private agent. */
function getOnce(url: URL, agent: Agent, signal: AbortSignal, lookup: ReturnType<typeof guardedLookup>): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "GET",
        agent,
        lookup: lookup as never,
        signal,
        headers: {
          "user-agent": "EveImageFetch/1.0",
          accept: "image/avif,image/webp,image/png,image/jpeg;q=0.9",
          "accept-encoding": "identity",
        },
      },
      resolve,
    );
    req.on("error", reject);
    req.end();
  });
}

/** Read a response body, cutting the socket the moment it passes `max`. The answer is settled BEFORE
 *  the socket is cut, so the error the cut raises cannot turn "too big" into "unreachable". */
export function readCapped(res: IncomingMessage, max: number): Promise<Buffer | "too-big"> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (answer: Buffer | "too-big" | Error) => {
      if (settled) return;
      settled = true;
      if (answer instanceof Error) reject(answer);
      else resolve(answer);
    };
    const tooBig = () => {
      finish("too-big");
      res.destroy();
    };
    const declared = Number(res.headers["content-length"]);
    if (Number.isFinite(declared) && declared > max) return tooBig();
    const chunks: Buffer[] = [];
    let total = 0;
    res.on("data", (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > max) return tooBig();
      chunks.push(chunk);
    });
    res.on("end", () => finish(Buffer.concat(chunks)));
    res.on("error", (error) => finish(error));
    res.on("aborted", () => finish(new Error("aborted")));
    res.on("close", () => finish(new Error("closed before the end")));
  });
}

/** The picture at `raw`, or why not. Never throws for anything the address or the far server did. */
export async function fetchRemoteImage(raw: unknown, opts: FetchOptions = {}): Promise<RemoteImage> {
  // A Worker cannot check an address at connect time (no socket lookup of ours is ever asked), and
  // without that check this is an open door into a network. So it is off there, not weakened; what
  // replaces it is in docs/runbooks/cloudflare-trial.md.
  if (onWorkers()) return { error: REMOTE_IMAGE_ERRORS.off };
  const first = checkImageUrl(raw);
  if ("error" in first) return first;
  // A timer of our own, not AbortSignal.timeout: that one's timer does not keep the process alive,
  // so a lookup that never answers could leave the download waiting on nothing at all.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.deadlineMs ?? FETCH_DEADLINE_MS);
  const deadline = controller.signal;
  const agent = new Agent({ keepAlive: false, maxSockets: 1 });
  const lookup = guardedLookup(opts.resolve ?? dnsResolver(deadline));
  const max = opts.maxBytes ?? MAX_BYTES;
  let url = first.url;
  try {
    for (let hop = 0; ; hop++) {
      const res = await getOnce(url, agent, deadline, lookup);
      const status = res.statusCode ?? 0;
      // A body we will not read is DROPPED, not drained: the agent has one socket and never reuses it,
      // so draining a large or trickled body would hold the next hop until the deadline (PR #54 review).
      if (REDIRECT.has(status)) {
        res.destroy();
        if (hop >= MAX_REDIRECTS) return { error: REMOTE_IMAGE_ERRORS.redirects };
        const checked = nextHop(res.headers.location, url);
        if ("error" in checked) return checked;
        url = checked.url;
        continue;
      }
      if (status !== 200) {
        res.destroy();
        return { error: REMOTE_IMAGE_ERRORS.status };
      }
      const body = await readCapped(res, max);
      if (body === "too-big") return { error: REMOTE_IMAGE_ERRORS.tooBig };
      const contentType = sniffImageType(body);
      if (!contentType) return { error: REMOTE_IMAGE_ERRORS.notImage };
      return { bytes: body, contentType };
    }
  } catch (error) {
    if (deadline.aborted) return { error: REMOTE_IMAGE_ERRORS.timeout };
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === BLOCKED_CODE) return { error: REMOTE_IMAGE_ERRORS.unreachable, reason: "blocked" };
    // The code only — never the address, which may carry somebody's signed token.
    console.warn("[files] remote image unreachable:", code ?? (error as Error)?.name);
    return { error: REMOTE_IMAGE_ERRORS.unreachable };
  } finally {
    clearTimeout(timer);
    agent.destroy();
  }
}
