// npm run check:frame-list — the self-check of ./frame-list.ts, kept beside it so it never ships in the browser bundle.
import { formatFrames, parseFrames } from "./frame-list";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const is = (text: string, want: number[]) => {
  const got = parseFrames(text, 168);
  assert(got.join() === want.join(), `"${text}" → ${got.join()} (wanted ${want.join()})`);
};
const refused = (text: string) => {
  try {
    parseFrames(text, 168);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error(`FAIL: "${text}" was accepted`);
};

is("5", [5]);
is("3-6", [3, 4, 5, 6]);
is("3–5", [3, 4, 5]);
is("3 - 5, 9", [3, 4, 5, 9]);
is("150, 167, 120-122", [120, 121, 122, 150, 167]);
is("4 6 8", [4, 6, 8]);
is("2-4,3-5,4", [2, 3, 4, 5]);
is("0", [0]);
is("167", [167]);
assert(parseFrames("", 168).length === 168 && parseFrames("  ", 120).at(-1) === 119, "nothing written = the whole film");

for (const bad of ["168", "160-168", "6-3", "a", "1.5", "-3", "3-", "1-2-3"]) refused(bad);
assert(refused("5, 200").includes('"200"') && refused("5, 200").includes("0-167"), "the refusal names the piece and the film's range");

assert(formatFrames([0, 1, 2, 7]) === "0-2, 7", "runs are written as ranges");
assert(formatFrames([7, 2, 1, 1]) === "1-2, 7", "sorted, each once");
assert(formatFrames([]) === "", "nothing");
const round = [0, 1, 5, 9, 10, 11, 167];
assert(parseFrames(formatFrames(round), 168).join() === round.join(), "written and read back");

console.log("frame-list: ok");
