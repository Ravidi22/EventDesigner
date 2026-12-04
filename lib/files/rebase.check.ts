// npm run check:files-rebase — the self-check of ./rebase.ts (EVE-93).
import { STORED_URL_PATTERN, basesIn, classifyBase, cleanBase, rebaseRefusal, rebaseText } from "./rebase";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const ORG = "00000000-0000-0000-0000-000000000001";
const FILE = "3f2b8c1e-7a4d-4b6e-9c1f-2d5e8a7b9c0d";
const OLD = "https://pub-59133f1f7af84f63926ac80ca9b48f33.r2.dev";
const NEW = "https://media.example.com";
const key = `${ORG}/product/${FILE}.jpg`;

// What may be named as a base.
assert(cleanBase(` ${OLD}/ `) === OLD, "a base is trimmed of spaces and its trailing slash");
assert(cleanBase("https://media.example.com/files") === "https://media.example.com/files", "a base may carry a path");
assert(cleanBase("http://media.example.com") === null, "http is not a base");
assert(cleanBase("media.example.com") === null, "a bare host is not a base");
assert(cleanBase("https://media.example.com?x=1") === null && cleanBase("https://media.example.com/#a") === null, "a query or a fragment is not a base");
assert(cleanBase("https://user:pw@media.example.com") === null, "credentials are not a base");
assert(cleanBase("https://a.example.com, https://b.example.com") === null, "two addresses are not a base");
assert(cleanBase(undefined) === null && cleanBase("") === null && cleanBase(7) === null, "nothing is not a base");

// What may run.
assert(rebaseRefusal(OLD, NEW) === null, "old → new may run");
assert(rebaseRefusal(OLD + "/", NEW + "/") === null, "…with trailing slashes too");
assert(/--from/.test(rebaseRefusal("pub.r2.dev", NEW) ?? ""), "a --from that is not an address is refused by name");
assert(/--to/.test(rebaseRefusal(OLD, "media") ?? ""), "a --to that is not an address is refused by name");
assert(/same/.test(rebaseRefusal(OLD, OLD + "/") ?? ""), "the same address twice is refused");
assert(/second run/.test(rebaseRefusal("https://x.example.com/files", "https://x.example.com/files/v2") ?? ""), "a --to inside --from is refused: it would match its own output");
assert(rebaseRefusal("https://x.example.com/files/v2", "https://x.example.com/files") === null, "…the other way round is fine");

// The rewrite itself.
assert(rebaseText(`${OLD}/${key}`, OLD, NEW) === `${NEW}/${key}`, "a URL moves from the old base to the new");
const json = JSON.stringify({ texture: `${OLD}/${key}`, parts: [{ img: `${OLD}/${key}` }], note: "left alone" });
const moved = rebaseText(json, OLD, NEW);
assert(!moved.includes(OLD) && moved.split(NEW).length === 3 && JSON.parse(moved).note === "left alone", "every URL inside JSON moves, and the JSON still parses");
assert(rebaseText(`${OLD}.evil.test/${key}`, OLD, NEW) === `${OLD}.evil.test/${key}`, "a host that only starts like the old base is left alone");
assert(rebaseText(rebaseText(`${OLD}/${key}`, OLD, NEW), OLD, NEW) === `${NEW}/${key}`, "a second run changes nothing");
assert(rebaseText("no urls here", OLD, NEW) === "no urls here", "text with no URL is untouched");

// Finding our URLs in whatever a column holds.
assert(basesIn(`${OLD}/${key}`).join() === OLD, "the base of a plain stored URL");
assert(basesIn(json).join() === [OLD, OLD].join(), "every URL inside JSON, cut at the quote");
assert(basesIn(`see ${NEW}/${ORG}/gallery/${FILE}.webp and (${OLD}/${key})`).join() === [NEW, OLD].join(), "URLs inside a sentence, cut at a space and a bracket");
assert(basesIn(`http://localhost:3000/api/files/${key}`).join() === "http://localhost:3000/api/files", "a local run's absolute URL is found too");
assert(basesIn(`https://example.com/about/team.jpg`).length === 0, "a URL that is not shaped like a key is not ours");
assert(basesIn(`${OLD}/${ORG}/notakind/${FILE}.jpg`).length === 0, "…nor one with an unknown kind");
assert(basesIn(`/api/files/${key}`).length === 0, "a relative local URL has no base to report");
assert(!STORED_URL_PATTERN.includes("(?<"), "the pattern uses nothing Postgres' regex lacks (no named groups, no lookbehind)");

// Naming what was found.
const known = { current: NEW, retired: [OLD] };
assert(classifyBase(NEW, known) === "current", "the base the deployment serves from");
assert(classifyBase(OLD, known) === "retired", "a base it used to serve from");
assert(classifyBase("http://localhost:3000/api/files", known) === "local", "this app's own route");
assert(classifyBase("https://somewhere.else", known) === "unknown", "anything else is unknown — and is what the scan exists to find");
assert(classifyBase(OLD, { current: null, retired: [] }) === "unknown", "with nothing configured, everything is unknown");

console.log("files/rebase self-check passed");
