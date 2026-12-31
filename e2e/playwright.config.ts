// The browser flows (EVE-56, and accessibility since EVE-10): npm run e2e. How to run one and add one: docs/runbooks/browser-tests.md.
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { appEnv, BASE_URL, PORT } from "./env";

const ROOT = path.resolve(__dirname, "..");
const CI = !!process.env.CI;
/** E2E_ON=workers: the same flows against the Worker `npm run cf:build` made, in Cloudflare's own runtime
 *  on this machine (docs/runbooks/cloudflare-trial.md). Nothing leaves the machine. */
const ON_WORKERS = process.env.E2E_ON === "workers";
const env = appEnv();

const NODE_SERVER = `node_modules/next/dist/bin/next start -p ${PORT}`;
const WORKER_SERVER = `cloudflare/node_modules/wrangler/bin/wrangler.js dev --ip 127.0.0.1 --port ${PORT} --var APP_URL:${env.APP_URL} --var BETTER_AUTH_SECRET:${env.BETTER_AUTH_SECRET}`;

export default defineConfig({
  testDir: "./flows",
  outputDir: "./.results",
  // Every test makes its own businesses, so they share nothing and run side by side.
  fullyParallel: true,
  // Three at once crowded the CI runner: each flow took several times as long as it does alone.
  // One on a Worker: there the caller's address is Cloudflare's to say, so every browser of the run shares
  // one sign-in limit (five a minute), and two flows at once would spend it.
  workers: CI && !ON_WORKERS ? 2 : 1,
  forbidOnly: CI,
  // A flow that passes on a second try is a flow nobody can trust: it fails, and its trace says why.
  retries: 0,
  timeout: 180_000, // for the whole flow, on a slow runner or a busy laptop; each click has its own 15 s
  expect: { timeout: 15_000 },
  reporter: CI ? [["list"], ["github"], ["html", { open: "never", outputFolder: "./.report" }]] : [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
    baseURL: BASE_URL,
    locale: "he-IL",
    timezoneId: "Asia/Jerusalem",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `"${process.execPath}" ${ON_WORKERS ? WORKER_SERVER : NODE_SERVER}`,
    cwd: ROOT,
    env: ON_WORKERS ? { ...env, CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: env.DATABASE_URL, WRANGLER_SEND_METRICS: "false" } : env,
    url: `${BASE_URL}/login`,
    // Never someone else's server: it could be on another database.
    reuseExistingServer: false,
    timeout: ON_WORKERS ? 180_000 : 60_000, // a Worker is bundled again before it starts
    stdout: "ignore",
    stderr: "pipe",
  },
});
