// npm run files:private [-- --apply [--delete-public]] [--env <file>]
//
// Moves the private kinds (lib/files/keys.ts PRIVATE_KINDS: signatures) out of the public R2 bucket
// into R2_PRIVATE_BUCKET (EVE-55). The steps around it, and their order: docs/runbooks/private-files.md.
//
//   (no flag)         a DRY RUN: how many private files are in the public bucket.
//   --apply           copies them across and compares the bytes. The public copies stay.
//   --delete-public   with --apply: also deletes each public copy whose bytes were read back the same.
//   --env <file>      reads this env file instead of .env.local (one pulled from the host); its values
//                     win over the shell's.
//
// Reads and writes the two buckets only, never a database. Prints bucket names and keys, no secret.
import { config } from "dotenv";

const at = process.argv.indexOf("--env");
const known = new Set(["--apply", "--delete-public", "--env", ...(at >= 0 ? [process.argv[at + 1]] : [])]);
const stray = process.argv.slice(2).filter((a) => !known.has(a));
if (stray.length) {
  console.error(`unknown argument: ${stray.join(" ")}`);
  process.exit(2);
}
const envFile = at >= 0 ? process.argv[at + 1] : ".env.local";
if (config({ path: envFile, override: at >= 0, quiet: true }).error) {
  console.error(`could not read ${envFile}`);
  process.exit(2);
}

async function main() {
  const { r2Buckets } = await import("@/lib/files/driver");
  const { movePrivateFiles } = await import("@/lib/files/private-move");
  const apply = process.argv.includes("--apply");
  const deletePublic = process.argv.includes("--delete-public");
  if (deletePublic && !apply) throw new Error("--delete-public goes with --apply");

  const buckets = r2Buckets();
  if (!buckets) throw new Error("R2 is not configured here (the five R2 variables)");
  if (!buckets.private) throw new Error("R2_PRIVATE_BUCKET is not set, or names the public bucket");
  console.log(`from ${buckets.public.name} to ${buckets.private.name}${apply ? "" : "   (dry run)"}`);

  const r = await movePrivateFiles(buckets.public, buckets.private, { apply, deletePublic });
  console.log(`private files in the public bucket: ${r.found.length}`);
  if (apply) console.log(`copied: ${r.copied.length}   already there: ${r.there.length}   deleted from the public bucket: ${r.deleted.length}   failed: ${r.failed.length}`);
  for (const f of r.failed) console.error(`  ${f.key}: ${f.why}`);
  if (r.failed.length) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
