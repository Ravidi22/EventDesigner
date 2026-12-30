// npm run check:catalog-storage — the self-check of ./storage.ts, kept beside it so it never ships in the browser bundle.
import { catalogVersion, loadProducts, primeCatalog, primeCatalogToo, productById } from "./storage";
import type { Product } from "./types";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const row = (id: string, name: string) => ({ id, name, variants: [] }) as unknown as Product;
const ids = () => loadProducts().map((p) => p.id).sort().join();

primeCatalog([row("table", "שולחן"), row("cloth", "מפה")]);
// On the server the module is every request's: nothing is ever added up there.
primeCatalogToo([row("table", "שולחן")]);
assert(ids() === "table", "with no window the rows take the cache's place");

(globalThis as { window?: unknown }).window = {};
primeCatalog([row("table", "שולחן"), row("cloth", "מפה")]);
const before = catalogVersion;
primeCatalogToo([row("table", "שולחן חדש"), row("bar", "בר")]);
assert(ids() === "bar,cloth,table", "a second drawing's rows join the first one's: its cloth still resolves");
assert(productById("table")?.name === "שולחן חדש", "a row handed again is the newer one, once");
assert(catalogVersion > before, "and whatever was drawn from the cache is drawn again");
console.log("catalog-storage self-check passed");
