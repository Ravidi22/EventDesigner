// The rules of a release, apart from git and GitHub so `check:release` can hold them.
// The flow itself: docs/release.md §0. Runner: scripts/release.ts.

export interface Version {
  major: number;
  minor: number;
  patch: number;
}

export function parseVersion(text: string): Version | null {
  const m = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(text.trim());
  return m ? { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) } : null;
}

export const versionText = (v: Version) => `${v.major}.${v.minor}.${v.patch}`;

export function compareVersions(a: Version, b: Version): number {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

export interface MasterPull {
  /** The branch the pull request comes from. */
  headRef: string;
  /** package.json's version on master, and in this pull request. */
  masterVersion: string;
  version: string;
  /** package-lock.json's two copies of the version. */
  lockVersions: (string | undefined)[];
  /** Migration tags in drizzle/meta/_journal.json. */
  masterMigrations: string[];
  migrations: string[];
}

/** What is wrong with a pull request into master; empty when it may be merged. */
export function masterPullProblems(pull: MasterPull): string[] {
  const from = parseVersion(pull.masterVersion);
  const to = parseVersion(pull.version);
  if (!from) return [`master's package.json version is not X.Y.Z: ${pull.masterVersion}`];
  if (!to) return [`package.json's version is not X.Y.Z: ${pull.version}`];

  const problems: string[] = [];
  if (pull.lockVersions.some((v) => v !== pull.version)) {
    problems.push(`package-lock.json does not say ${pull.version}. Set the version with \`npm version <X.Y.Z> --no-git-tag-version\`, which writes both files.`);
  }

  // master below 1.0.0: the release flow has not started, and this is the pull request that starts it.
  if (from.major === 0) {
    if (compareVersions(to, from) < 0) problems.push(`the version goes back, from ${pull.masterVersion} to ${pull.version}.`);
    return problems;
  }

  if (pull.headRef.startsWith("release/")) {
    if (pull.headRef !== `release/v${versionText(to)}`) {
      problems.push(`the branch is ${pull.headRef} but package.json says ${pull.version}: name it release/v${versionText(to)}, or fix the version.`);
    }
    if (compareVersions(to, from) <= 0 || to.patch !== 0) {
      problems.push(`a release raises the minor or the major number and ends in .0: master is ${pull.masterVersion}, so the next is ${from.major}.${from.minor + 1}.0 (or ${from.major + 1}.0.0), not ${pull.version}.`);
    }
  } else if (pull.headRef.startsWith("hotfix/")) {
    const next = versionText({ ...from, patch: from.patch + 1 });
    if (versionText(to) !== next) problems.push(`a hotfix raises only the last number: master is ${pull.masterVersion}, so this is ${next}, not ${pull.version}.`);
    // Its `when` would be newer than those of the migrations waiting on develop, and drizzle skips
    // every entry older than the newest one applied: the next release would lose them silently.
    const known = new Set(pull.masterMigrations);
    const added = pull.migrations.filter((tag) => !known.has(tag));
    if (added.length > 0) problems.push(`a hotfix may not carry a migration (${added.join(", ")}): production would then skip the older ones waiting on develop. Ship it as a release.`);
  } else {
    problems.push(`only release/vX.Y.Z and hotfix/<topic> go into master, and this is ${pull.headRef}. Change the pull request's base to develop, merge origin/develop into the branch and push.`);
  }
  return problems;
}

/** `git log --merges --format=%s%x1f%b%x1e` → the pull requests merged, newest first, as release notes. */
export function releaseNotes(log: string): string {
  const lines: string[] = [];
  for (const record of log.split("\x1e")) {
    const [subject = "", body = ""] = record.trim().split("\x1f");
    const m = /^Merge pull request #(\d+) from [^/\s]+\/(\S+)$/.exec(subject.trim());
    if (!m) continue;
    // The release itself, and the merge of master back into develop, are not changes.
    if (/^(master$|release\/|sync\/)/.test(m[2])) continue;
    const title = body.trim().split(/\r?\n/)[0] || m[2];
    lines.push(`- ${title} (#${m[1]})`);
  }
  return lines.length > 0 ? lines.join("\n") : "No pull requests since the last version.";
}
