// The 3D parity guard's baseline (item editor plan 1): a hash of the one-item scene of every seeded
// supplier row in every shade and of every base-library item, kept in scripts/data/parity/item-scenes.json.
//   npx tsx scripts/scene-parity.ts --write     record the baseline (after a change that is MEANT to move rows)
//   npx tsx scripts/scene-parity.ts --compare   list every row whose scene moved or failed to build, exit 1 if any
// CI runs the compare as `check:item-parity` (./scene-parity.check.ts). What is hashed and how is
// ./scene-parity-core.ts.
import { buildParity, compareParity, isFailure, PARITY_FILE, readBaseline, writeBaseline } from "./scene-parity-core";

const mode = process.argv.includes("--write") ? "write" : process.argv.includes("--compare") ? "compare" : null;
if (!mode) {
  console.error("usage: npx tsx scripts/scene-parity.ts --write | --compare");
  process.exit(2);
}

const now = buildParity();
const keys = Object.keys(now);
if (mode === "write") {
  writeBaseline(now);
  const failed = keys.filter((k) => isFailure(now[k].hash));
  for (const k of failed) console.log(`FAIL  ${k} ${now[k].name} — ${now[k].hash}`);
  console.log(`${keys.length} scenes hashed -> ${PARITY_FILE}${failed.length ? ` (${failed.length} failed to build)` : ""}`);
  process.exit(failed.length ? 1 : 0);
}

const report = compareParity(readBaseline(), now);
for (const line of report.lines) console.log(line);
console.log(`${report.compared} compared, ${report.moved} moved, ${report.failed} failed to build`);
process.exit(report.moved || report.failed ? 1 : 0);
