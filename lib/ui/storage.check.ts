// npm run check:ui-storage — the self-check of ./storage.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { readPref } from "./storage";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const VIEWS = ["grid", "list"] as const;
assert(readPref("list", "grid", VIEWS) === "list", "a stored value the screen knows is taken");
assert(readPref("tiles", "grid", VIEWS) === "grid", "a value from another version of the app falls back");
assert(readPref(null, "grid", VIEWS) === "grid", "nothing stored is the default");

console.log("check:ui-storage ok");
