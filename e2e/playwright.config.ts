// The five browser flows (EVE-56): npm run e2e. How to run one and add one: docs/runbooks/browser-tests.md.
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { appEnv, BASE_URL, PORT } from "./env";

const ROOT = path.resolve(__dirname, "..");
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./flows",
  outputDir: "./.results",
  // Every test makes its own businesses, so they share nothing and run side by side.
  fullyParallel: true,
  // Three at once crowded the CI runner: each flow took several times as long as it does alone.
  workers: CI ? 2 : 1,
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
    command: `"${process.execPath}" node_modules/next/dist/bin/next start -p ${PORT}`,
    cwd: ROOT,
    env: appEnv(),
    url: `${BASE_URL}/login`,
    // Never someone else's server: it could be on another database.
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
