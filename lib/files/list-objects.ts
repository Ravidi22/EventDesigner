// One page of an S3 ListObjectsV2 answer (EVE-22): the keys, their sizes, and the token for the next page. Pure —
// `check:list-objects` holds it. R2 speaks the same XML. Regex over a parser on purpose: the shape is
// fixed and tiny, and this keeps an XML library out of the server bundle for one call.

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|apos);/g, (m) => ENTITIES[m]);

/** `sizes[i]` is `keys[i]`'s <Size> in bytes, 0 when an entry has none — the admin console's storage
 *  figure (EVE-41) sums them. */
export function parseListObjects(xml: string): { keys: string[]; sizes: number[]; next: string | null } {
  const entries = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map((m) => m[1]);
  const keys: string[] = [];
  const sizes: number[] = [];
  for (const entry of entries) {
    const key = entry.match(/<Key>([\s\S]*?)<\/Key>/)?.[1];
    if (key === undefined) continue;
    keys.push(decode(key));
    const size = Number(entry.match(/<Size>\s*(\d+)\s*<\/Size>/)?.[1] ?? 0);
    sizes.push(Number.isFinite(size) ? size : 0);
  }
  const truncated = /<IsTruncated>\s*true\s*<\/IsTruncated>/.test(xml);
  const token = xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/)?.[1];
  return { keys, sizes, next: truncated && token ? decode(token) : null };
}
