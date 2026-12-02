// Three event suppliers on the marketplace, seeded from their own sites with their permission
// (2026-11-21, the user: "add those suppliers as suppliers and add them products — 3D, sizes and
// images"): כיס-אות (chairs), דקור ליין (candlesticks and glass) and סמי שנדליר (lighting). Each is a
// SUPPLIER organisation with a login and a public catalog a studio can copy from (lib/marketplace/).
//
//   npx tsx scripts/supplier-seed.ts <kiss|decor|sami|all> [--dry-run] [--refresh] [--no-photos]
//   npx tsx scripts/supplier-seed.ts gaps [--md]      → what the app cannot yet show, by product
//
//   --dry-run    print what would be written; touch nothing (no photo is fetched either)
//   --refresh    also re-apply name, size, category, appearance, spec and shades to rows that exist
//   --no-photos  rows only; no picture fetched or stored
//
// The data is scripts/data/suppliers/<key>.ts: every product as the app should hold it, its shape
// and side profile traced off the supplier's photograph. IDEMPOTENT like scripts/supplier-buki.ts:
// the organisation is UUIDv5 over the supplier's domain, every product and shade UUIDv5 over its
// key, so a second run adds what is new and leaves what the supplier has since edited — unless
// --refresh asks. A photo is fetched once: a row or shade that already has one keeps it.
//
// It writes the tables directly rather than through the server actions, as the buki seed and the
// base-library backfill do: those carry an authorization check for a request that does not exist
// out here. Never prints a database URL.
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { and, eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/lib/db";
import { authAccounts, organizations, productVariants, products, studioSettings, users } from "@/lib/db/schema";
import { toProductRow, toVariantRows } from "@/lib/catalog/db-mapping";
import { uuidV5 } from "@/lib/catalog/standard/id";
import { orgIdOf, productIdOf, productOf, variantIdOf } from "./data/suppliers/build";
import { hashPassword } from "@/lib/auth/password";
import { fileDriver } from "@/lib/files/driver";
import { buildKey } from "@/lib/files/keys";
import { KISS, kissCoverage } from "./data/suppliers/kiss";
import { DECOR, decorCoverage } from "./data/suppliers/decor";
import { SAMI, SAMI_GAPS, SAMI_SKIPPED, samiCoverage } from "./data/suppliers/sami";
import { GAPS as SHARED_GAPS } from "./data/suppliers/gaps";

const GAPS = [...SHARED_GAPS, ...SAMI_GAPS];
import type { ProductDef, SupplierDef } from "./data/suppliers/types";

const SUPPLIERS: Record<string, SupplierDef> = { kiss: KISS, decor: DECOR, sami: SAMI };

// ── photos ─────────────────────────────────────────────────────────────────────────────────────

const scratch = mkdtempSync(join(tmpdir(), "supplier-seed-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));

/** The supplier's picture, fetched with curl (one supplier's server answers with headers Node's
 *  fetch refuses), at most 1600 px on its long side, stored under the supplier organisation's own
 *  key prefix through the app's file driver (R2 when configured, the local folder otherwise). */
async function storePhoto(url: string, orgId: string): Promise<string | null> {
  const file = join(scratch, "photo");
  try {
    execFileSync("curl", ["-s", "-L", "--fail", "--max-time", "60", "-A", "Mozilla/5.0", "-o", file, encodeURI(decodeURI(url))]);
  } catch {
    return null;
  }
  const raw = readFileSync(file);
  const meta = await sharp(raw).metadata().catch(() => null);
  if (!meta?.format) return null;
  const png = meta.format === "png" && meta.hasAlpha;
  const type = png ? "image/png" : "image/jpeg";
  const pipeline = sharp(raw).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true });
  const bytes = png ? await pipeline.png().toBuffer() : await pipeline.flatten({ background: "#ffffff" }).jpeg({ quality: 86 }).toBuffer();
  const driver = fileDriver();
  const key = buildKey(orgId, "product", type);
  if (driver.name === "local") {
    const { writeLocalFile } = await import("@/lib/files/driver-local");
    await writeLocalFile(key, bytes);
    return driver.publicUrl(key);
  }
  const ticket = await driver.upload(key, type);
  const put = await fetch(ticket.url, { method: "PUT", headers: { ...ticket.headers, "content-type": type }, body: new Uint8Array(bytes) });
  if (!put.ok) throw new Error(`could not write ${key} (${put.status})`);
  return ticket.publicUrl;
}

// ── seeding ────────────────────────────────────────────────────────────────────────────────────

async function seed(s: SupplierDef, opts: { dry: boolean; refresh: boolean; photos: boolean }) {
  const orgId = orgIdOf(s);
  const keys = new Set<string>();
  for (const p of s.products) {
    if (keys.has(p.key)) throw new Error(`${s.key}: product key ${p.key} twice`);
    keys.add(p.key);
    const shadeKeys = new Set(p.shades.map((sh) => sh.key));
    if (shadeKeys.size !== p.shades.length) throw new Error(`${s.key}: ${p.key} has a shade key twice`);
    if (!p.shades.length) throw new Error(`${s.key}: ${p.key} has no shade`);
  }
  if (opts.dry) {
    for (const p of s.products) console.log(`  would save ${productIdOf(s, p)}  ${p.category.padEnd(12)} ${p.name}  (${p.shades.length} shades)`);
    console.log(`${s.name} (${orgId}) — ${s.products.length} rows, ${s.products.reduce((n, p) => n + p.shades.length, 0)} shades (dry run)`);
    return;
  }
  const database = db();

  // The organisation, its public profile (the letterhead the marketplace shows) and its one login.
  await database.insert(organizations).values({ id: orgId, name: s.name, kind: "supplier" }).onConflictDoNothing();
  const [settings] = await database.select({ logoUrl: studioSettings.logoUrl }).from(studioSettings).where(eq(studioSettings.organizationId, orgId)).limit(1);
  const logoUrl = !settings?.logoUrl && opts.photos && s.profile.logo ? await storePhoto(s.profile.logo, orgId) : (settings?.logoUrl ?? null);
  const profile = { businessName: s.name, phone: s.profile.phone, email: s.profile.email, address: s.profile.address, instagram: s.profile.instagram, logoUrl };
  if (!settings) await database.insert(studioSettings).values({ organizationId: orgId, ...profile });
  else if (opts.refresh || (logoUrl && !settings.logoUrl)) await database.update(studioSettings).set(profile).where(eq(studioSettings.organizationId, orgId));
  // The login, the way scripts/create-studio-account.ts opens one: a verified owner, and the password
  // as a "credential" account (the scrypt hash Better Auth verifies — lib/auth/auth.ts).
  const [user] = await database.select({ id: users.id }).from(users).where(eq(users.email, s.login.email)).limit(1);
  const userId = user?.id ?? uuidV5(`${s.key}:user`, orgId);
  if (!user) {
    await database.insert(users).values({
      id: userId,
      organizationId: orgId,
      kind: "studio",
      email: s.login.email,
      name: s.login.name,
      role: "owner",
      state: "active",
      emailVerified: true,
      joinedAt: new Date().toISOString().slice(0, 10),
    });
  } else {
    await database.update(users).set({ emailVerified: true }).where(eq(users.id, userId));
  }
  const [credential] = await database.select({ id: authAccounts.id }).from(authAccounts).where(and(eq(authAccounts.userId, userId), eq(authAccounts.providerId, "credential"))).limit(1);
  if (!credential) await database.insert(authAccounts).values({ userId, accountId: userId, providerId: "credential", password: await hashPassword(s.login.password) });

  // What is there already — a photo is fetched once, and a refresh touches only rows that exist.
  const existing = new Map((await database.select({ id: products.id, imageUrl: products.imageUrl }).from(products).where(eq(products.organizationId, orgId))).map((r) => [r.id, r.imageUrl]));
  const existingVariants = new Map(
    (await database.select({ id: productVariants.id, imageUrl: productVariants.imageUrl }).from(productVariants).where(eq(productVariants.organizationId, orgId))).map((r) => [r.id, r.imageUrl]),
  );

  let added = 0;
  let refreshed = 0;
  let pictured = 0;
  let failed = 0;
  for (const def of s.products) {
    const product = productOf(s, def);
    const had = existing.has(product.id);
    // Every shade's own photograph; the row's is its own, else the first shade's.
    const photos = new Map<string, string>();
    for (const sh of def.shades) {
      const vid = variantIdOf(s, def, sh.key);
      const have = existingVariants.get(vid);
      if (have) {
        photos.set(vid, have);
        continue;
      }
      if (!opts.photos || !sh.photo) continue;
      const url = await storePhoto(sh.photo, orgId).catch(() => null);
      if (url) {
        photos.set(vid, url);
        pictured++;
      } else {
        failed++;
        console.error(`  photo failed: ${def.name} / ${sh.name}`);
      }
    }
    let imageUrl = existing.get(product.id) ?? undefined;
    if (!imageUrl && opts.photos) {
      if (def.photo) imageUrl = (await storePhoto(def.photo, orgId).catch(() => null)) ?? undefined;
      imageUrl ??= photos.get(product.variants[0].id);
    }
    product.imageUrl = imageUrl;
    product.variants = product.variants.map((v) => ({ ...v, ...(photos.get(v.id) ? { imageUrl: photos.get(v.id) } : {}) }));

    const values = toProductRow(product, orgId);
    if (!had) {
      await database.insert(products).values(values).onConflictDoNothing({ target: products.id });
      added++;
    } else {
      const patch: Partial<typeof values> = {};
      if (imageUrl && !existing.get(product.id)) patch.imageUrl = imageUrl;
      if (opts.refresh) {
        Object.assign(patch, {
          name: values.name,
          spec: values.spec,
          category: values.category,
          layer: values.layer,
          diameterMm: values.diameterMm,
          widthMm: values.widthMm,
          depthMm: values.depthMm,
          heightMm: values.heightMm,
          categoryFields: values.categoryFields,
          appearance: values.appearance,
          styleTags: values.styleTags,
          visibility: values.visibility,
          stockKind: values.stockKind,
          archived: false,
        });
      }
      if (Object.keys(patch).length) {
        await database.update(products).set({ ...patch, updatedAt: new Date() }).where(eq(products.id, product.id));
        if (opts.refresh) refreshed++;
      }
    }
    const rows = toVariantRows(product, orgId);
    await database.insert(productVariants).values(rows).onConflictDoNothing({ target: productVariants.id });
    for (const row of rows) {
      const id = row.id as string;
      const patch: { imageUrl?: string; name?: string; swatch?: string | null; position?: number; archived?: boolean } = {};
      if (row.imageUrl && !existingVariants.get(id)) patch.imageUrl = row.imageUrl;
      if (opts.refresh) Object.assign(patch, { name: row.name, swatch: row.swatch, position: row.position, archived: false });
      if (Object.keys(patch).length) await database.update(productVariants).set(patch).where(eq(productVariants.id, id));
    }
    if (opts.refresh) {
      // A shade the data no longer names is archived, never deleted — a studio's copy may name one.
      const keep = rows.map((r) => r.id as string);
      const stale = (await database.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.productId, product.id))).filter((r) => !keep.includes(r.id));
      if (stale.length) await database.update(productVariants).set({ archived: true }).where(inArray(productVariants.id, stale.map((r) => r.id)));
    }
  }
  console.log(`${s.name} (${orgId}) — ${s.products.length} rows: added ${added}, refreshed ${refreshed}, photos stored ${pictured}${failed ? `, ${failed} photos failed` : ""}`);
  console.log(`  sign in as ${s.login.email} / ${s.login.password}`);
}

// ── the gaps report ────────────────────────────────────────────────────────────────────────────

function gapsReport(md: boolean): string {
  const lines: string[] = [];
  const all = Object.values(SUPPLIERS);
  for (const area of ["כיסאות", "זכוכית וכלים", "פמוטים", "תאורה", "כללי"] as const) {
    const gaps = GAPS.filter((g) => g.area === area);
    const used = gaps.map((g) => ({ g, rows: all.flatMap((s) => s.products.filter((p) => p.gaps?.includes(g.id)).map((p) => `${p.name}`)) })).filter((x) => x.rows.length);
    if (!used.length) continue;
    lines.push(md ? `\n## ${area}\n` : `\n== ${area}`);
    for (const { g, rows } of used) {
      const kind = g.kind === "planned" ? "מתוכנן" : g.kind === "approx" ? "בקירוב" : "חסר";
      const shown = rows.length > 15 ? `${rows.slice(0, 15).join(" · ")} · ועוד ${rows.length - 15}` : rows.join(" · ");
      lines.push(md ? `### ${g.title} — ${kind} (${rows.length})\n\n${g.detail}\n\n**מוצרים:** ${shown}\n` : `- [${kind}] ${g.title} (${rows.length}): ${g.detail}\n    ${rows.join(" · ")}`);
    }
  }
  if (SAMI_SKIPPED.length) {
    const list = SAMI_SKIPPED.map((x) => `- ${x.name} — ${x.why}`).join("\n");
    lines.push(md ? `\n## לא נכנסו לקטלוג\n\n${list}\n` : `\n== לא נכנסו לקטלוג\n${list}`);
  }
  const unknown = all.flatMap((s) => s.products.flatMap((p) => (p.gaps ?? []).filter((id) => !GAPS.some((g) => g.id === id)).map((id) => `${s.key}/${p.key}: ${id}`)));
  if (unknown.length) throw new Error(`unknown gap ids: ${unknown.join(", ")}`);
  return lines.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const which = args.find((a) => !a.startsWith("--"));
  if (which === "gaps") {
    console.log(gapsReport(args.includes("--md")));
    process.exit(0);
  }
  const chosen = which === "all" ? Object.values(SUPPLIERS) : which && SUPPLIERS[which] ? [SUPPLIERS[which]] : null;
  if (!chosen) {
    console.error("usage: npx tsx scripts/supplier-seed.ts <kiss|decor|sami|all|gaps> [--dry-run] [--refresh] [--no-photos]");
    process.exit(2);
  }
  // Every product the supplier's site lists is in the data — or the seed says which is not.
  const kc = kissCoverage();
  if (kc.missing.length || kc.twice.length) console.warn(`kiss: not in the data ${kc.missing.join(",") || "—"}; twice ${kc.twice.join(",") || "—"}`);
  const dc = decorCoverage();
  if (dc.length) console.warn(`decor: not in the data ${dc.join(", ")}`);
  const sc = samiCoverage();
  if (sc.length) console.warn(`sami: not in the data ${sc.join(", ")}`);
  gapsReport(false); // throws on an unknown gap id
  const opts = { dry: args.includes("--dry-run"), refresh: args.includes("--refresh"), photos: !args.includes("--no-photos") };
  for (const s of chosen) await seed(s, opts);
  process.exit(0);
}

main().catch((err) => {
  console.error("supplier seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
