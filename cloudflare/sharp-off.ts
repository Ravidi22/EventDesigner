// What `sharp` is in a build for Workers (next.config.ts): a native library that cannot load there.
// Nothing should reach it, because lib/files/clean-image.ts refuses first; if something does, it
// fails here and says why.
export default function sharp(): never {
  throw new Error("sharp does not run on Cloudflare Workers");
}
