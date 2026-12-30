// npm run cf:deploy: sends what `npm run cf:build` made to Cloudflare (EVE-101; docs/runbooks/cloudflare-trial.md).
//
// HYPERDRIVE_ID comes from the shell. wrangler.jsonc keeps zeros, since the repo is public, so this writes a
// git-ignored copy with the real id and deploys that. The copy sits beside the original because wrangler reads
// a config's paths from the config's own folder. Extra arguments go to wrangler (`-- --dry-run`).
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function stop(why: string): never {
  console.error(`cf:deploy stopped: ${why}`);
  process.exit(1);
}

const root = process.cwd();
const ZEROS = "0".repeat(32);
const id = (process.env.HYPERDRIVE_ID ?? "").trim();
if (!/^[0-9a-f]{32}$/.test(id) || id === ZEROS) stop("HYPERDRIVE_ID must be the id `wrangler hyperdrive create` printed (32 letters and digits, not the zeros).");

const wrangler = join(root, "cloudflare/node_modules/wrangler/bin/wrangler.js");
if (!existsSync(wrangler)) stop("wrangler is not installed. Run npm ci --prefix cloudflare");
if (!existsSync(join(root, ".open-next/worker.js"))) stop("nothing is built. Run npm run cf:build");

const config = readFileSync(join(root, "wrangler.jsonc"), "utf8");
if (config.split(ZEROS).length !== 2) stop("wrangler.jsonc should hold the placeholder id exactly once.");
writeFileSync(join(root, "wrangler.deploy.jsonc"), config.replace(ZEROS, id));

// OPEN_NEXT_DEPLOY: without it wrangler hands the deploy to the adapter's own command.
const sent = spawnSync(process.execPath, [wrangler, "deploy", "--config", "wrangler.deploy.jsonc", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, OPEN_NEXT_DEPLOY: "true" },
});
process.exit(sent.status ?? 1);
