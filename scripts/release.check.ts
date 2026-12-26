// npm run check:release — which pull requests may enter master, and what a version's notes say.
import { readFileSync } from "node:fs";
import { masterPullProblems, parseVersion, releaseNotes, type MasterPull } from "./release-core";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const problems = (headRef: string, masterVersion: string, version: string, more: Partial<MasterPull> = {}) =>
  masterPullProblems({
    headRef,
    masterVersion,
    version,
    lockVersions: [version, version],
    masterMigrations: ["0001_a"],
    migrations: ["0001_a"],
    ...more,
  });
const passes = (...args: Parameters<typeof problems>) => problems(...args).length === 0;
const fails = (word: string, ...args: Parameters<typeof problems>) => problems(...args).some((p) => p.includes(word));

assert(passes("release/v1.1.0", "1.0.3", "1.1.0"), "a release raises the minor number");
assert(passes("release/v2.0.0", "1.4.0", "2.0.0"), "…or the major one");
assert(passes("release/v1.10.0", "1.9.0", "1.10.0"), "1.10 is after 1.9: numbers, not text");
assert(passes("release/v1.1.0", "1.0.0", "1.1.0", { migrations: ["0001_a", "0002_b"] }), "a release may carry migrations");
assert(fails("ends in .0", "release/v1.0.1", "1.0.0", "1.0.1"), "a release that raises only the last number is refused");
assert(fails("ends in .0", "release/v1.0.0", "1.0.0", "1.0.0"), "a release with the version not raised is refused");
assert(fails("ends in .0", "release/v1.0.0", "1.2.0", "1.0.0"), "a release that goes back is refused");
assert(fails("name it", "release/v1.2.0", "1.0.0", "1.1.0"), "the branch and package.json must name one version");

assert(passes("hotfix/login", "1.1.0", "1.1.1"), "a hotfix raises the last number by one");
assert(fails("1.1.1", "hotfix/login", "1.1.0", "1.1.0"), "a hotfix with the version not raised is refused");
assert(fails("1.1.1", "hotfix/login", "1.1.0", "1.2.0"), "a hotfix may not be a release");
assert(fails("0002_b", "hotfix/login", "1.1.0", "1.1.1", { migrations: ["0001_a", "0002_b"] }), "a hotfix may not carry a migration");

assert(fails("base to develop", "feat/2026-12-27-x", "1.0.0", "1.0.0"), "ordinary work aimed at master is sent to develop");
assert(fails("base to develop", "develop", "1.0.0", "1.1.0"), "develop goes through a release branch");
assert(fails("package-lock", "release/v1.1.0", "1.0.0", "1.1.0", { lockVersions: ["1.1.0", "1.0.0"] }), "package-lock.json must agree");
assert(passes("chore/release-flow", "0.1.0", "1.0.0"), "before 1.0.0 the flow has not started: any branch may start it");
assert(parseVersion("1.2") === null && parseVersion("01.2.3") === null && parseVersion("1.2.3-rc.1") === null, "only X.Y.Z is a version");

const log = [
  "Merge pull request #12 from Ravidi22/feat/a\x1ffeat(a): one\n\nmore",
  "Merge remote-tracking branch 'origin/develop' into feat/a\x1f",
  "Merge pull request #11 from Ravidi22/master\x1fchore: v1.0.0 back into develop",
  "Merge pull request #10 from Ravidi22/sync/v1.0.1\x1fchore: v1.0.1 back into develop",
  "Merge pull request #9 from Ravidi22/hotfix/b\x1f",
].join("\x1e\n") + "\x1e\n";
assert(releaseNotes(log) === "- feat(a): one (#12)\n- hotfix/b (#9)", "the notes list the pull requests, by title, without the syncs");
assert(releaseNotes("") === "No pull requests since the last version.", "…and say so when there are none");

// Vercel's daily limit counts a deployment that is created and then cancelled, so branches are
// switched off here and not with an ignored build step.
const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as { git?: { deploymentEnabled?: unknown }; ignoreCommand?: unknown };
assert(
  JSON.stringify(vercel.git?.deploymentEnabled) === JSON.stringify({ "**": false, master: true, develop: true, "preview/**": true }),
  "only master, develop and preview/… deploy",
);
assert(vercel.ignoreCommand === undefined, "no ignored build step: it still uses up the daily limit");
