// How the app is packed for Cloudflare Workers (EVE-101). Read by `npm run cf:build` only; Vercel never
// looks at it. It lives here because the adapter is installed here. Out of tsconfig.json: the adapter
// brings Cloudflare's own global types, which are not the ones the app is checked against.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

export default defineCloudflareConfig({
  // The few prerendered pages (the legal ones, the landing) are read from the build's own files. Nothing
  // in the app revalidates on a timer, so no R2 bucket, queue or tag store is needed for a cache.
  incrementalCache: staticAssetsIncrementalCache,
});
