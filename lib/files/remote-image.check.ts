// npm run check:remote-image — a picture from an address someone typed (EVE-117 step 5) can never
// make the server reach inside its own network, is judged by its bytes, and is stored redrawn with
// nothing of the original's metadata. No network: every lookup is handed in.
import sharp from "sharp";
import type { LookupAddress } from "node:dns";
import { createServer, get, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { checkImageUrl, dnsResolver, FETCH_DEADLINE_MS, fetchRemoteImage, guardedLookup, isPublicAddress, nextHop, readCapped, REMOTE_IMAGE_ERRORS, sniffImageType } from "./remote-image";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CLEAN_IMAGE_ERRORS, cleanImage, DECODE_BUDGET_BYTES, HELD_WHOLE_MAX_PIXELS, MAX_INPUT_PIXELS, REDRAW_QUEUE, REDRAW_TIMEOUT_SECONDS, REDRAW_WAIT_MS, tooHeavy } from "./clean-image";
import { STORE_DEADLINE_MS } from "./store";

/** The route's maxDuration, read from its source (a segment config is a literal Next reads at build). */
const MCP_MAX_DURATION = Number(/export const maxDuration = (\d+)/.exec(readFileSync(join(process.cwd(), "app/api/mcp/route.ts"), "utf8"))?.[1] ?? 0);

let failed = 0;
const assert = (ok: boolean, what: string) => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const refusedUrl = (raw: unknown) => "error" in checkImageUrl(raw);
// A check that ends without reaching its last line has proved nothing — say so.
let finished = false;
process.on("exit", () => {
  if (!finished) {
    console.error("FAIL: the check ended before it finished");
    process.exitCode = 1;
  }
});

async function main() {
  // ── The address someone typed ──
  assert(!refusedUrl("https://cdn.example.com/photos/chair.jpg?w=1200"), "an https address of a named host is fine");
  for (const bad of [
    "http://cdn.example.com/a.jpg",
    "ftp://cdn.example.com/a.jpg",
    "data:image/png;base64,AAAA",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "https://user:pass@cdn.example.com/a.jpg",
    "https://cdn.example.com:8443/a.jpg",
    "https://cdn.example.com:80/a.jpg",
    `https://cdn.example.com/${"a".repeat(2100)}`,
    "",
    42,
    "not a url",
  ]) {
    assert(refusedUrl(bad), `refused: ${String(bad).slice(0, 60)}`);
  }
  for (const literal of ["https://127.0.0.1/a.jpg", "https://169.254.169.254/latest/meta-data/", "https://2130706433/a.jpg", "https://0x7f.1/a.jpg", "https://127.1/a.jpg", "https://[::1]/a.jpg", "https://[::ffff:127.0.0.1]/a.jpg", "https://8.8.8.8/a.jpg"]) {
    const r = checkImageUrl(literal);
    assert("error" in r && r.error === REMOTE_IMAGE_ERRORS.local, `an IP literal is refused, public or not (it would skip the address check): ${literal}`);
  }
  for (const local of ["https://localhost/a.jpg", "https://localhost./a.jpg", "https://localhost../a.jpg", "https://printer.local.../a.jpg", "https://app.localhost/a.jpg", "https://printer.local/a.jpg", "https://metadata.google.internal/a", "https://intranet/a.jpg", "https://nas.home.arpa/a.jpg"]) {
    assert(refusedUrl(local), `a local-only name is refused: ${local}`);
  }
  assert(refusedUrl("https://cdn..example.com/a.jpg") && refusedUrl("https://.example.com/a.jpg"), "a name with an empty label is refused");

  // ── Redirects follow the same rules, hop by hop ──
  const from = new URL("https://cdn.example.com/a/b.jpg");
  const hop = nextHop("/c.jpg", from);
  assert("url" in hop && hop.url.href === "https://cdn.example.com/c.jpg", "a relative redirect stays on the host");
  for (const where of ["http://cdn.example.com/c.jpg", "https://127.0.0.1/c.jpg", "https://localhost/c.jpg", "https://[fd00:ec2::254]/", "//169.254.169.254/latest", "https://cdn.example.com:22/c.jpg", undefined]) {
    assert("error" in nextHop(where, from), `a redirect to ${where ?? "(nowhere)"} is refused`);
  }
  // The person's link WAS a valid https one: a refused redirect target says so, not "your link is
  // not https" (PR #54 review). A name that resolves privately is still only "unreachable", at connect.
  for (const where of ["http://cdn.example.com/c.jpg", "https://127.0.0.1/c.jpg", "https://localhost/c.jpg", "https://cdn.example.com:22/c.jpg"]) {
    const r = nextHop(where, from);
    assert("error" in r && r.error === REMOTE_IMAGE_ERRORS.redirectTarget, `a redirect to ${where} is told as a refused redirect`);
  }

  // ── The resolved address ──
  for (const ok of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "100.128.0.1", "2606:4700:4700::1111", "2a00:1450:4001:80b::200e"]) {
    assert(isPublicAddress(ok), `public: ${ok}`);
  }
  for (const bad of [
    "0.0.0.0", "10.0.0.1", "100.64.0.1", "127.0.0.1", "127.255.255.254", "169.254.169.254", "172.16.0.1", "172.31.255.255",
    "192.0.0.1", "192.0.2.1", "192.168.1.1", "198.18.0.1", "198.51.100.7", "203.0.113.9", "224.0.0.1", "240.0.0.1", "255.255.255.255",
    "::", "::1", "fe80::1", "fc00::1", "fd00:ec2::254", "ff02::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "::ffff:7f00:1",
    "64:ff9b::7f00:1", "2002:7f00:1::1", "2001::1", "2001:db8::1", "3fff::1", "not-an-ip", "",
  ]) {
    assert(!isPublicAddress(bad), `not public: ${bad || "(empty)"}`);
  }
  assert(!isPublicAddress("8.8.8.8", 6), "an address of the wrong family is not trusted");

  // ── The socket's own lookup ──
  const answer = (addresses: LookupAddress[]) => (_h: string, _o: unknown, cb: (e: NodeJS.ErrnoException | null, a: LookupAddress[]) => void) => cb(null, addresses);
  const run = (addresses: LookupAddress[], options: { family?: number; all?: boolean }) =>
    new Promise<{ err: NodeJS.ErrnoException | null; address: unknown; family?: number }>((resolve) =>
      guardedLookup(answer(addresses))("img.example.com", options, (err, address, family) => resolve({ err, address, family })),
    );
  const pub = await run([{ address: "93.184.216.34", family: 4 }], {});
  assert(!pub.err && pub.address === "93.184.216.34" && pub.family === 4, "a public answer is handed to the socket");
  const all = await run([{ address: "93.184.216.34", family: 4 }, { address: "2606:2800:220:1::248", family: 6 }], { all: true });
  assert(!all.err && Array.isArray(all.address) && all.address.length === 2, "…all of them, when the socket asks for all");
  const six = await run([{ address: "93.184.216.34", family: 4 }, { address: "2606:2800:220:1::248", family: 6 }], { family: 6 });
  assert(six.address === "2606:2800:220:1::248", "…or the family it asks for");
  const mixed = await run([{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.5", family: 4 }], { all: true });
  assert(!!mixed.err && mixed.err.code === "EVE_BLOCKED_ADDRESS", "a name that answers even one private address is refused whole");
  const meta = await run([{ address: "169.254.169.254", family: 4 }], {});
  assert(!!meta.err, "the metadata address is refused");
  const none = await run([], {});
  assert(!!none.err, "no address is refused");

  // ── The download refuses before any byte moves ──
  const toPrivate = await fetchRemoteImage("https://images.example.com/a.jpg", { resolve: answer([{ address: "127.0.0.1", family: 4 }]) as never, deadlineMs: 3000 });
  // Refused at connect, and told as "could not reach it": the reason is ours (tests, logs), never the
  // person's — the tool is no probe of which names point inside a network.
  const blocked = (r: Awaited<ReturnType<typeof fetchRemoteImage>>) => "error" in r && r.error === REMOTE_IMAGE_ERRORS.unreachable && r.reason === "blocked";
  assert(blocked(toPrivate), "a name resolving to loopback is refused at connect (DNS rebinding cannot slip past)");
  // DNS rebinding: a name that answers a public address to whoever checks first and a private one to
  // whoever connects. There is no "first": the only lookup is the socket's own, and the address it
  // hands the socket is the one it checked — a rebinding name gets exactly one question, at connect.
  let asked = 0;
  const rebinding = (_h: string, _o: unknown, cb: (e: NodeJS.ErrnoException | null, a: LookupAddress[]) => void) => {
    asked++;
    cb(null, asked === 1 ? [{ address: "10.0.0.7", family: 4 }] : [{ address: "93.184.216.34", family: 4 }]);
  };
  const rebound = await fetchRemoteImage("https://rebind.example.com/a.jpg", { resolve: rebinding as never, deadlineMs: 3000 });
  assert(blocked(rebound) && asked === 1, "DNS rebinding: the one lookup is the socket's, and what it checked is what it connects to");
  const toV6Local = await fetchRemoteImage("https://images.example.com/a.jpg", { resolve: answer([{ address: "fd00:ec2::254", family: 6 }]) as never, deadlineMs: 3000 });
  assert(blocked(toV6Local), "…and one resolving to a unique-local IPv6");
  const cancelled = await new Promise<NodeJS.ErrnoException | null>((resolve) => dnsResolver(AbortSignal.abort())("example.com", { all: true, verbatim: true }, (err) => resolve(err)));
  assert(cancelled?.code === "ECANCELLED", "the resolver asks nothing once the deadline has passed");
  const hang = await fetchRemoteImage("https://images.example.com/a.jpg", { resolve: (() => undefined) as never, deadlineMs: 300 });
  assert("error" in hang && hang.error === REMOTE_IMAGE_ERRORS.timeout, "one deadline covers the lookup too");
  const badUrl = await fetchRemoteImage("http://images.example.com/a.jpg");
  assert("error" in badUrl && badUrl.error === REMOTE_IMAGE_ERRORS.url, "a refused address is answered without a lookup");

  // ── The body is counted as it arrives (a real socket, on this machine — readCapped only) ──
  const server = createServer((req, res) => {
    if (req.url === "/declared") {
      res.writeHead(200, { "content-length": String(5000) });
      res.end(Buffer.alloc(5000, 1));
    } else if (req.url === "/streamed") {
      res.writeHead(200); // chunked: no length declared, the bytes alone say how many
      for (let i = 0; i < 10; i++) res.write(Buffer.alloc(500, 2));
      res.end();
    } else {
      res.writeHead(200, { "content-length": "800" });
      res.end(Buffer.alloc(800, 3));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  const body = (path: string, max: number) => new Promise<IncomingMessage>((resolve, reject) => get({ host: "127.0.0.1", port, path }, resolve).on("error", reject)).then((res) => readCapped(res, max));
  try {
    assert((await body("/declared", 1000)) === "too-big", "a body declared past the cap is refused before it is read");
    assert((await body("/streamed", 1000)) === "too-big", "a body that grows past the cap as it streams is cut — and answered too big, not unreachable");
    const fits = await body("/fits", 1000);
    assert(Buffer.isBuffer(fits) && fits.length === 800, "a body under the cap is read whole");
  } finally {
    server.closeAllConnections();
    server.close();
  }

  // ── The bytes ──
  const jpeg = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#c00" } }).jpeg().toBuffer();
  const png = await sharp({ create: { width: 40, height: 30, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.5 } } }).png().toBuffer();
  const webp = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#0c0" } }).webp().toBuffer();
  const avif = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#00c" } }).avif().toBuffer();
  const gif = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } }).gif().toBuffer();
  const tiff = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } }).tiff().toBuffer();
  assert(sniffImageType(jpeg) === "image/jpeg" && sniffImageType(png) === "image/png" && sniffImageType(webp) === "image/webp" && sniffImageType(avif) === "image/avif", "JPEG, PNG, WebP and AVIF are known by their bytes");
  const html = Buffer.from("<!DOCTYPE html><html><body><img src=x></body></html>");
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="9" height="9"/></svg>');
  const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic"), Buffer.alloc(4), Buffer.from("mif1heic")]);
  for (const [name, bytes] of [["HTML", html], ["SVG", svg], ["GIF", gif], ["TIFF", tiff], ["HEIC", heic], ["a few bytes", Buffer.from([0xff, 0xd8])]] as const) {
    assert(sniffImageType(bytes) === null, `${name} is no image we take`);
  }

  // ── Drawn again: upright, capped, nothing of the original's metadata ──
  const secret = "EVE-SECRET-LOCATION";
  const tagged = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#c00" } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .withExifMerge({ IFD0: { Copyright: secret, ImageDescription: secret }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "31/1 46/1 0/1" } })
    .toBuffer();
  const taggedMeta = await sharp(tagged).metadata();
  assert(!!taggedMeta.exif && tagged.includes(secret) && taggedMeta.orientation === 6, "(the test photo carries EXIF, GPS and a sideways orientation)");
  const clean = await cleanImage(tagged, "image/jpeg", "product");
  if ("error" in clean) throw new Error(clean.error);
  const cleanMeta = await sharp(clean.bytes).metadata();
  assert(!cleanMeta.exif && !cleanMeta.xmp && !cleanMeta.iptc && !cleanMeta.orientation && !clean.bytes.includes(secret), "EXIF, GPS, XMP, IPTC and the orientation tag are gone");
  assert(clean.width === 200 && clean.height === 300 && clean.contentType === "image/jpeg", "…and it is turned upright first");
  const wide = await cleanImage(await sharp({ create: { width: 5000, height: 1000, channels: 3, background: "#fff" } }).jpeg().toBuffer(), "image/jpeg", "product");
  assert("width" in wide && wide.width === 2400 && wide.height === 480, "the long side is capped at the product size");
  const small = await cleanImage(jpeg, "image/jpeg", "product");
  assert("width" in small && small.width === 300, "a small picture is never enlarged");
  const clear = await cleanImage(png, "image/png", "product");
  assert("contentType" in clear && clear.contentType === "image/png" && !!(await sharp(clear.bytes).metadata()).hasAlpha, "a PNG stays a PNG, its transparency kept");
  const webpOut = await cleanImage(webp, "image/webp", "product");
  const avifOut = await cleanImage(avif, "image/avif", "product");
  assert("contentType" in webpOut && webpOut.contentType === "image/jpeg" && "contentType" in avifOut && avifOut.contentType === "image/jpeg", "an opaque WebP or AVIF becomes a JPEG");

  const bomb = await cleanImage(jpeg, "image/jpeg", "product", { maxPixels: 1000 });
  assert("error" in bomb && bomb.error === CLEAN_IMAGE_ERRORS.huge, "a picture past the pixel limit is refused from its header");
  const broken = await cleanImage(Buffer.concat([jpeg.subarray(0, 40), Buffer.alloc(400, 7)]), "image/jpeg", "product");
  assert("error" in broken, "a broken file is refused");
  const disguised = await cleanImage(png, "image/jpeg", "product");
  assert("error" in disguised && disguised.error === CLEAN_IMAGE_ERRORS.format, "bytes the decoder reads as another format are refused");
  // Memory, judged from the header: pixels × channels × bytes per sample, and less for what is held whole.
  const header = (m: Partial<Parameters<typeof tooHeavy>[0]>) => tooHeavy({ format: "jpeg", channels: 3, depth: "uchar", isProgressive: false, width: 1, height: 1, ...m }, MAX_INPUT_PIXELS);
  assert(!header({ width: 8000, height: 6000 }), "a 48 MP baseline photograph fits");
  assert(!header({ format: "png", width: 7000, height: 7000, channels: 4 }), "…and a 49 MP RGBA PNG (196 MB decoded)");
  assert(header({ format: "png", width: 6000, height: 6000, channels: 4, depth: "ushort" }), "a 36 MP 16-bit RGBA PNG (288 MB decoded) does not");
  assert(header({ format: "png", width: 4000, height: 4000, channels: 4, depth: "double" }) && header({ width: 4000, height: 4000, depth: "?" as never }), "nor a wide sample, nor one of unknown size");
  assert(header({ format: "heif", width: 6000, height: 4500 }) && !header({ format: "heif", width: 4000, height: 3000 }), `an AVIF is held whole: ${HELD_WHOLE_MAX_PIXELS / 1e6} MP at most`);
  assert(header({ width: 6000, height: 4500, isProgressive: true }) && header({ format: "png", width: 6000, height: 4500, isProgressive: true }), "…and so is a progressive JPEG or an interlaced PNG");
  assert(DECODE_BUDGET_BYTES >= 8000 * 6000 * 4, "(the budget fits the largest everyday photograph with alpha)");
  // …and those header fields are what sharp really reports:
  const progressive = await sharp(await sharp({ create: { width: 64, height: 64, channels: 3, background: "#888" } }).jpeg({ progressive: true }).toBuffer()).metadata();
  const interlaced = await sharp(await sharp({ create: { width: 64, height: 64, channels: 3, background: "#888" } }).png({ progressive: true }).toBuffer()).metadata();
  const deep = await sharp(await sharp({ create: { width: 64, height: 64, channels: 4, background: "#888" } }).toColourspace("rgb16").png().toBuffer()).metadata();
  const avifMeta = await sharp(avif).metadata();
  assert(progressive.isProgressive === true && interlaced.isProgressive === true, "sharp reports a progressive JPEG and an interlaced PNG");
  assert(deep.depth === "ushort" && deep.channels === 4, "…a 16-bit PNG's sample size and channels");
  assert(avifMeta.format === "heif", "…and AVIF as heif");

  // One redraw at a time; past the queue, "busy" — never a pile of decodes at once.
  const big = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#468" } }).jpeg().toBuffer();
  const many = await Promise.all(Array.from({ length: REDRAW_QUEUE + 3 }, () => cleanImage(big, "image/jpeg", "product")));
  const busy = many.filter((r) => "error" in r && r.error === CLEAN_IMAGE_ERRORS.busy).length;
  assert(busy === 2 && many.filter((r) => "width" in r).length === REDRAW_QUEUE + 1, `${REDRAW_QUEUE + 3} at once: one runs, ${REDRAW_QUEUE} wait, the rest are told busy`);
  const after = await cleanImage(big, "image/jpeg", "product");
  assert("width" in after, "…and the turn is free again once they are done");
  // The wait in line is capped too (PR #54 review): one call's worst case must fit /api/mcp's
  // maxDuration, so a caller that waited too long is told "busy" and leaves the line.
  const [first, impatient] = await Promise.all([cleanImage(big, "image/jpeg", "product"), cleanImage(big, "image/jpeg", "product", { waitMs: 1 })]);
  assert("width" in first && "error" in impatient && impatient.error === CLEAN_IMAGE_ERRORS.busy, "a redraw that waits longer than its turn allows is told busy");
  const afterImpatient = await Promise.all([cleanImage(big, "image/jpeg", "product"), cleanImage(big, "image/jpeg", "product")]);
  assert(afterImpatient.every((r) => "width" in r), "…and leaves the line: the next two run, one after the other");
  assert(REDRAW_WAIT_MS + FETCH_DEADLINE_MS + REDRAW_TIMEOUT_SECONDS * 1000 + STORE_DEADLINE_MS <= (MCP_MAX_DURATION - 15) * 1000, "a whole attach_photo fits /api/mcp's maxDuration, with time to spare");

  const svgIn = await cleanImage(svg, "image/svg+xml", "product");
  const gifIn = await cleanImage(gif, "image/gif", "product");
  assert("error" in svgIn && "error" in gifIn, "nothing outside the four types is ever decoded");

  if (failed) {
    console.error(`\n${failed} check(s) failed`);
    finished = true;
    process.exit(1);
  }
  finished = true;
  console.log("remote image self-check passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
