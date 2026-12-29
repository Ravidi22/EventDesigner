// npm run cf:build: the app, packed for Cloudflare Workers into .open-next/ (EVE-101).
//
// Refuses while a .env file is in the folder: the adapter copies the VALUES of every .env file Next
// would load into the Worker's code, so a build beside .env.local would upload all its secrets (the
// production ones among them) as source. What a build needs is given in the shell; what the running
// app needs is a Worker secret. Build from a clean checkout, on Linux (the adapter's advice).
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const envFiles = readdirSync(root).filter((name) => name.startsWith(".env") && name !== ".env.example");
if (envFiles.length) {
  console.error(`cf:build stopped: ${envFiles.join(", ")} would be copied into the Worker's code. Build from a clean checkout.`);
  process.exit(1);
}

const cli = join(root, "cloudflare/node_modules/@opennextjs/cloudflare/dist/cli/index.js");
if (!existsSync(cli)) {
  console.error("cf:build stopped: the adapter is not installed. Run npm ci --prefix cloudflare");
  process.exit(1);
}
const built = spawnSync(process.execPath, [cli, "build", "--openNextConfigPath", "cloudflare/open-next.config.ts"], { stdio: "inherit", env: { ...process.env, EVE_BUILD_TARGET: "workers" } });
if (built.status !== 0) process.exit(built.status ?? 1);

const assets = join(root, ".open-next/assets");
copyFileSync(join(root, "cloudflare/_headers"), join(assets, "_headers"));
// The prerendered pages, where cloudflare/open-next.config.ts's cache looks for them (its CACHE_DIR). The adapter's
// own command for this wants a database address first. `cdn-cgi/` is readable by the Worker alone.
cpSync(join(root, ".open-next/cache"), join(assets, "cdn-cgi/_next_cache"), { recursive: true });
