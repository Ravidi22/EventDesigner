// npm run release:guard          is this pull request into master a proper release? (CI's `checks` job)
// npm run release:notes          what the next version would hold: every PR merged since the last tag
//
// The guard does nothing on a pull request into any other branch. Rules: release-core.ts.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { masterPullProblems, releaseNotes } from "./release-core";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const tags = (journal: string) => (JSON.parse(journal) as { entries: { tag: string }[] }).entries.map((e) => e.tag);

function guard() {
  const base = process.env.GITHUB_BASE_REF ?? "";
  if (base !== "master") {
    console.log(`release guard: skipped, this is not a pull request into master${base ? ` (it goes into ${base})` : ""}.`);
    return;
  }
  // CI's checkout holds one commit: master is fetched by itself.
  git("fetch", "--quiet", "--depth=1", "origin", "master");
  const onMaster = (path: string) => git("show", `FETCH_HEAD:${path}`);
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as { version?: string; packages?: Record<string, { version?: string }> };
  const version = (JSON.parse(readFileSync("package.json", "utf8")) as { version: string }).version;
  const masterVersion = (JSON.parse(onMaster("package.json")) as { version: string }).version;
  const problems = masterPullProblems({
    headRef: process.env.GITHUB_HEAD_REF ?? "",
    masterVersion,
    version,
    lockVersions: [lock.version, lock.packages?.[""]?.version],
    masterMigrations: tags(onMaster("drizzle/meta/_journal.json")),
    migrations: tags(readFileSync("drizzle/meta/_journal.json", "utf8")),
  });
  if (problems.length === 0) {
    console.log(`release guard: ok, ${masterVersion} -> ${version}.`);
    return;
  }
  for (const problem of problems) console.error(`release guard: ${problem}`);
  process.exit(1);
}

function notes() {
  let since = "";
  try {
    since = git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*").trim();
  } catch {
    // No version tag yet: the first one has nothing to be compared with.
    console.log("The first numbered version. Everything before it is in the history of master.");
    return;
  }
  console.log(releaseNotes(git("log", "--merges", "--format=%s%x1f%b%x1e", `${since}..HEAD`)));
}

const command = process.argv[2];
if (command === "guard") guard();
else if (command === "notes") notes();
else {
  console.error("usage: tsx scripts/release.ts guard|notes");
  process.exit(1);
}
