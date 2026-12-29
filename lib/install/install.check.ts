// npm run check:install — Eve on a home screen (EVE-81): the manifest a browser needs to offer it, the
// icons it names, and that no screen brings back a download link of its own (lib/ui/save-file.ts says why).
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import manifest from "@/app/manifest";

const ROOT = join(__dirname, "../..");
const assert = (c: unknown, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const m = manifest();
assert(m.name && m.short_name && m.display === "standalone" && m.start_url?.startsWith(m.scope ?? "/"), "what Chrome asks for before it offers to install");
assert(m.lang === "he" && m.dir === "rtl", "Hebrew, right to left");
for (const purpose of ["any", "maskable"]) {
  for (const size of [192, 512]) assert(m.icons?.some((i) => i.purpose === purpose && i.sizes === `${size}x${size}`), `a ${purpose} icon of ${size}`);
}
for (const { src, sizes } of m.icons ?? []) {
  const png = readFileSync(join(ROOT, "public", src));
  // A PNG's width and height are the two words after its signature and the IHDR's own header.
  assert(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}` === sizes, `${src} is ${sizes}`);
}

const HOME = join("lib", "ui", "save-file.ts");
const own = ["app", "components", "lib"].flatMap((dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".check.ts"))
    .map((f) => join(dir, f))
    .filter((f) => f !== HOME && /\bdownload=[{"]|\.download = /.test(readFileSync(join(ROOT, f), "utf8"))),
);
assert(own.length === 0, `a file is saved through lib/ui/save-file.ts, not by ${own.map((f) => relative(".", f).split(sep).join("/"))}`);
console.log("  ok   the manifest, its icons, and one way to save a file");
