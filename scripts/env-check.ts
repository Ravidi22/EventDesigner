// npm run env:check [-- --file <path>] [--production]
//
// Says which groups of environment variables are complete, off, half-set or wrong (EVE-90,
// lib/env/groups.ts). It prints variable NAMES and whether each is set — never a value.
//
//   (no flags)      this machine: .env.local over the shell's environment, judged as development.
//   --file <path>   ONLY that file is read — nothing from the shell or .env.local leaks into the
//                   answer. For a hosted deployment:
//                     vercel env pull .env.production.local --environment=production
//                     npm run env:check -- --file .env.production.local --production
//                     del .env.production.local        ← it holds production's secrets
//   --production    judge as production: email, file storage, the auth secret and APP_URL are
//                   required, and addresses must be https and not this machine.
//
// Exits 1 on any error, so the release process (EVE-20) can stop on it.
import { readFileSync } from "node:fs";
import { config, parse } from "dotenv";
import { KNOWN_VARIABLES, envPasses, judgeEnv, type EnvMap } from "@/lib/env/groups";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const file = arg("--file");
const production = process.argv.includes("--production");

let env: EnvMap;
if (file) {
  env = parse(readFileSync(file));
} else {
  config({ path: ".env.local", quiet: true });
  config({ quiet: true });
  env = process.env;
}

console.log(`environment: ${file ?? ".env.local + shell"} · judged as ${production ? "PRODUCTION" : "development"}\n`);
for (const name of KNOWN_VARIABLES) console.log(`  ${env[name]?.trim() ? "set    " : "not set"}  ${name}`);

const findings = judgeEnv(env, { production });
const mark = { ok: "ok   ", off: "off  ", warn: "WARN ", error: "ERROR" } as const;
console.log("");
for (const f of findings) console.log(`${mark[f.level]}  ${f.group.padEnd(8)}  ${f.text}`);

const errors = findings.filter((f) => f.level === "error").length;
const warnings = findings.filter((f) => f.level === "warn").length;
console.log(`\n${errors} error(s), ${warnings} warning(s)`);
process.exit(envPasses(findings) ? 0 : 1);
