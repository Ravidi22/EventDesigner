// npm run check:colour — the self-check of ./names.ts, ./convert.ts and ./saved.ts (EVE-142), kept
// beside them so it never ships in the browser bundle (EVE-54).
import { COLOUR_NAMES, normaliseColourWords, searchColourNames } from "./names";
import { hexToHsv, hexToRgb, hsvToHex, normaliseHex, parseColourText, rgbToHex } from "./convert";
import { cleanRecent, cleanSavedColours, recentWith, RECENT_MAX, SAVED_MAX, withoutSaved, withSaved } from "./saved";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

// ── names ──
assert(COLOUR_NAMES.length >= 80, `about eighty names (${COLOUR_NAMES.length})`);
assert(COLOUR_NAMES.every((c) => /^#[0-9a-f]{6}$/.test(c.hex)), "every built-in hex is lowercase #rrggbb");
assert(new Set(COLOUR_NAMES.map((c) => normaliseColourWords(c.name))).size === COLOUR_NAMES.length, "no name twice");
for (const must of ["שמנת", "זהב", "ורוד עתיק", "בורדו", "ירוק מרווה", "כחול נייבי", "אנתרציט", "טאופ", "זהב רוז", "לבן שבור"]) {
  assert(COLOUR_NAMES.some((c) => c.name === must), `the list has ${must}`);
}
assert(normaliseColourWords("בז׳") === "בז", "geresh dropped");
assert(normaliseColourWords("שַׁמֶּנֶת") === "שמנת", "niqqud dropped");
assert(normaliseColourWords("ירוק  זית ") === "ירוק זית", "spaces collapsed and trimmed");
assert(normaliseColourWords("אגם") === normaliseColourWords("אגמ"), "a final mem reads as a plain one");

assert(searchColourNames("")[0] === undefined, "an empty query answers nothing");
assert(searchColourNames("שמנת")[0]?.name === "שמנת", "a whole name comes first");
assert(searchColourNames("זה")[0]?.name === "זהב", "a prefix finds the name it starts");
assert(searchColourNames("עתיק").some((c) => c.name === "ורוד עתיק"), "the start of a later word matches");
assert(searchColourNames("ורודעתיק")[0]?.name === "ורוד עתיק", "spaces in the query are not needed");
assert(searchColourNames("בז")[0]?.name === "בז׳", "the geresh is not needed");
assert(searchColourNames("אגוז")[0]?.name === "אגוז", "a final letter typed plainly or finally matches the same");
assert(searchColourNames("ייבי").some((c) => c.name === "ורוד בייבי"), "a substring matches, after the prefixes");
assert(searchColourNames("ורוד").length <= 8, "a result list is capped");
{
  const extra = [{ name: "זהב מט שלנו", hex: "#b08d2a" }];
  const hits = searchColourNames("זהב", extra);
  assert(hits[0]?.name === "זהב מט שלנו", "the studio's own names rank first");
  assert(hits[1]?.name === "זהב", "…then the built-in list");
  const twin = searchColourNames("שמנת", [{ name: "שמנת", hex: "#eee0c0" }]);
  assert(twin.length === 1 && twin[0].hex === "#eee0c0", "a studio's name hides the built-in one of the same name");
}
assert(searchColourNames("xyzzy").length === 0, "nothing matches nothing");

// ── convert ──
assert(normaliseHex("#ABC") === "#aabbcc", "a short hex is widened and lower-cased");
assert(normaliseHex("AbCdEf") === "#abcdef", "a hex without # is taken");
assert(normaliseHex("#abcd") === null && normaliseHex("red") === null && normaliseHex(undefined) === null, "not a hex is null");
assert(JSON.stringify(hexToRgb("#ff8000")) === JSON.stringify({ r: 255, g: 128, b: 0 }), "hex → rgb");
assert(rgbToHex({ r: 255, g: 128, b: 0 }) === "#ff8000", "rgb → hex, lowercase");
assert(rgbToHex({ r: 300, g: -4, b: 12.6 }) === "#ff000d", "channels are clamped and rounded");
for (const hex of ["#000000", "#ffffff", "#6d55bd", "#c9a227", "#1f2a4d", "#808080", "#ff0000", "#00ff00", "#0000ff", "#f3e9d2"]) {
  const hsv = hexToHsv(hex);
  assert(!!hsv && hsvToHex(hsv) === hex, `hex → hsv → hex round-trips ${hex}`);
}
{
  const red = hexToHsv("#ff0000")!;
  assert(red.h === 0 && red.s === 1 && red.v === 1, "pure red is h0 s1 v1");
  const blue = hexToHsv("#0000ff")!;
  assert(Math.round(blue.h) === 240, "pure blue is h240");
  assert(hexToHsv("#808080")!.s === 0, "a grey has no saturation");
  assert(hsvToHex({ h: 360, s: 1, v: 1 }) === "#ff0000" && hsvToHex({ h: -120, s: 1, v: 1 }) === "#0000ff", "hue wraps");
}
assert(parseColourText("#abc") === "#aabbcc", "parse #abc");
assert(parseColourText(" AABBCC ") === "#aabbcc", "parse aabbcc");
assert(parseColourText("rgb(1, 2, 3)") === "#010203", "parse rgb(1, 2, 3)");
assert(parseColourText("rgba(255,255,255,0.5)") === "#ffffff", "parse rgba(), the alpha ignored");
assert(parseColourText("1,2,3") === "#010203", "parse 1,2,3");
assert(parseColourText("10 20 30") === "#0a141e", "parse 10 20 30");
assert(parseColourText("300,0,0") === null, "a channel over 255 is refused");
assert(parseColourText("") === null && parseColourText("זהב") === null && parseColourText("1,2") === null, "not a colour is null");

// ── saved and recent ──
{
  const clean = cleanSavedColours([
    { hex: "#ABCDEF", name: "  שלי  " },
    { hex: "abcdef", name: "שוב" },
    { hex: "nope" },
    null,
    "#123456",
    { hex: "#123", name: "" },
    { hex: "#654321", name: "א".repeat(50) },
    { hex: "#111111", name: 7 },
  ]);
  assert(
    JSON.stringify(clean) ===
      JSON.stringify([{ hex: "#abcdef", name: "שלי" }, { hex: "#112233" }, { hex: "#654321", name: "א".repeat(30) }, { hex: "#111111" }]),
    `a saved list is cleaned: normalised, deduplicated, names trimmed and capped (${JSON.stringify(clean)})`,
  );
  assert(cleanSavedColours("x").length === 0 && cleanSavedColours({ hex: "#fff" }).length === 0 && cleanSavedColours(null).length === 0, "not a list is empty");
  const many = Array.from({ length: 60 }, (_, i) => ({ hex: rgbToHex({ r: i, g: 0, b: 0 }) }));
  assert(cleanSavedColours(many).length === SAVED_MAX, "at most forty saved");
}
{
  let r: string[] = [];
  r = recentWith(r, "#AAA");
  r = recentWith(r, "#bbbbbb");
  r = recentWith(r, "#aaaaaa");
  assert(JSON.stringify(r) === JSON.stringify(["#aaaaaa", "#bbbbbb"]), "most recent first, no repeats");
  assert(recentWith(r, "#aaaaaa") === r, "the head picked again is the same list");
  assert(recentWith(r, "oops") === r, "not a colour leaves the list alone");
  for (let i = 0; i < 20; i++) r = recentWith(r, rgbToHex({ r: i, g: i, b: 1 }));
  assert(r.length === RECENT_MAX, "at most twelve recent");
  assert(JSON.stringify(cleanRecent(["#ABC", "#aabbcc", 4, "x", "#010203"])) === JSON.stringify(["#aabbcc", "#010203"]), "a stored recent list is cleaned");
}

// ONE change at a time (review fix): the server adds or removes one entry on the list it holds.
{
  const held = [{ hex: "#111111", name: "שחור שלנו" }, { hex: "#222222" }];
  assert(JSON.stringify(withSaved(held, { hex: "#ABCDEF", name: " זהב " })) === JSON.stringify([...held, { hex: "#abcdef", name: "זהב" }]), "add: one cleaned entry at the end, the rest kept");
  assert(withSaved(held, { hex: "#111111", name: "x" }).length === 2 && withSaved(held, { hex: "nope" }).length === 2, "add: a colour already saved, or no colour, changes nothing");
  const full = Array.from({ length: SAVED_MAX }, (_, i) => ({ hex: rgbToHex({ r: i, g: 0, b: 0 }) }));
  assert(withSaved(full, { hex: "#fefefe" }).length === SAVED_MAX, "add: a full list stays full");
  assert(JSON.stringify(withoutSaved(held, "#111111")) === JSON.stringify([{ hex: "#222222" }]) && withoutSaved(held, "#333333").length === 2 && withoutSaved(held, 5).length === 2, "remove: only that colour, nothing for an unknown one");
  assert(withSaved([], { hex: "#123456" }).length === 1, "add to an empty list");
}

console.log("check:colour ok");
