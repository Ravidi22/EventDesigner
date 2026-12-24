// THE FILES A DESIGN DOCUMENT NAMES (EVE-130). Until a cloth's part took a picture of its own on a
// plan (Placement.cloth, lib/catalog/cloth.ts), a design document named no uploaded file; now it may.
// Like a row's appearance (lib/catalog/appearance-files.ts), nothing in the schema says these are
// files, so this module is the one place that knows where to look — and the server's saves run every
// one of them through `ownedFileUrl` (lib/studio/document-write.ts writeDrawing — every write of an event's
// drawing — and saveSketch): a document is a public POST's body,
// and a URL in it that is not this studio's own upload would be rendered on the plan, in the room and
// on the client's link.
//
// Pure: no I/O. Run: npm run check:document-files
import type { DesignDocumentContent, Placement } from "./types";
import { CLOTH_PARTS } from "../catalog/cloth";

type Mapper = (url: string) => string | null;

/** One placement's cloth with every picture run through `f`; a picture `f` refuses is taken away
 *  (the part keeps its colour). The SAME placement back when nothing changed. */
function mapPlacement(p: Placement, f: Mapper): Placement {
  const cloth = p.cloth;
  if (!cloth || typeof cloth !== "object") return p;
  let next: Record<string, unknown> | null = null;
  for (const part of CLOTH_PARTS) {
    const surface = cloth[part] as Record<string, unknown> | undefined;
    const image = surface?.textureImage as { url?: unknown } | undefined;
    if (!surface || !image) continue;
    const url = typeof image.url === "string" ? f(image.url) : null;
    if (url === image.url) continue;
    next ??= { ...cloth };
    if (url === null) {
      const { textureImage: _gone, ...rest } = surface;
      void _gone;
      if (Object.keys(rest).length) next[part] = rest;
      else delete next[part];
    } else next[part] = { ...surface, textureImage: { ...image, url } };
  }
  if (!next) return p;
  if (Object.keys(next).length) return { ...p, cloth: next as Placement["cloth"] };
  const { cloth: _c, ...bare } = p;
  void _c;
  return bare;
}

/** The document with every file it names run through `f` — the URL to keep, or null to take the
 *  picture away. The SAME document back when nothing changed (an autosave every 500ms). */
export function mapDocumentFiles<T extends Pick<DesignDocumentContent, "placements">>(content: T, f: Mapper): T {
  if (!Array.isArray(content.placements)) return content;
  let changed = false;
  const placements = content.placements.map((p) => {
    if (!p || typeof p !== "object") return p;
    const q = mapPlacement(p, f);
    if (q !== p) changed = true;
    return q;
  });
  return changed ? { ...content, placements } : content;
}

/** Every file URL the document names. */
export function documentFileUrls(content: Pick<DesignDocumentContent, "placements">): string[] {
  const urls: string[] = [];
  mapDocumentFiles(content, (url) => {
    urls.push(url);
    return url;
  });
  return urls;
}
