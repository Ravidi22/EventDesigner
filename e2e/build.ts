// npm run e2e:build — `next build` in the browser tests' own environment (./env.ts): the NEXT_PUBLIC_
// variables are written into the browser's code at build time, so a build made with .env.local present would
// send the tests' uploads to a real bucket.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { appEnv } from "./env";

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const built = spawnSync(process.execPath, [next, "build"], { stdio: "inherit", env: { ...process.env, ...appEnv() } });
process.exit(built.status ?? 1);
