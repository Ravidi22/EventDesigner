// npm run check:document-files — the self-check of ./files.ts, kept beside it so it never ships in the browser bundle.
import type { DesignDocumentContent, Placement } from "./types";
import { documentFileUrls, mapDocumentFiles } from "./files";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};

const at = (id: string, extra: Partial<Placement> = {}): Placement => ({ id, variantId: "v", layer: "table", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, ...extra });
const ours = "https://media.test/org-a/product/a.jpg";
const theirs = "https://evil.test/x.jpg";
const doc: DesignDocumentContent = {
  calibration: { mmPerUnit: 1 },
  tables: [],
  placements: [
    at("plain"),
    at("c1", { cloth: { top: { textureImage: { url: ours, fit: "tile" } }, skirt: { colour: "#112233", textureImage: { url: theirs, fit: "stretch" }, insetMm: 500 } } }),
    at("c2", { cloth: { contour: { textureImage: { url: theirs, fit: "tile" } } } }),
  ],
};
const own = (url: string) => (url.startsWith("https://media.test/org-a/") ? url : null);

assert(JSON.stringify(documentFileUrls(doc)) === JSON.stringify([ours, theirs, theirs]), "every part's picture is listed");
const kept = mapDocumentFiles(doc, own);
const c1 = kept.placements.find((p) => p.id === "c1")!;
assert(c1.cloth?.top?.textureImage?.url === ours, "the studio's own picture is kept");
assert(!c1.cloth?.skirt?.textureImage && c1.cloth?.skirt?.colour === "#112233" && c1.cloth?.skirt?.insetMm === 500, "another's is taken away, the part keeping its colour and inset");
assert(!("cloth" in kept.placements.find((p) => p.id === "c2")!), "a cloth left with nothing is no cloth");
assert(kept.placements[0] === doc.placements[0], "an untouched placement is the SAME object");
const clean = mapDocumentFiles(kept, own);
assert(clean === kept, "a document with nothing to change is the SAME object (the autosave runs this every save)");
assert(mapDocumentFiles({ placements: "x" } as unknown as DesignDocumentContent, own) !== undefined, "a corrupt document is left to assertContent");

console.log("document-files ok");
