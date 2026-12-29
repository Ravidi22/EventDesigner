// npm run check:sheet-file — a sheet's file is dropped when the page changed under it.
import { makeSheetFile, SheetFileStopped } from "./sheet-file";

const ok = (cond: boolean, m: string) => {
  if (!cond) throw new Error(`FAIL: ${m}`);
};

async function run(at: { record?: () => void; build?: () => void; pages?: string[] }) {
  let on: object = {};
  let built = 0;
  const change = () => void (on = {});
  const steps = {
    now: () => on,
    record: async () => at.record?.call(change),
    pages: () => at.pages ?? ["p"],
    build: async (pages: string[]) => {
      built++;
      at.build?.call(change);
      return pages.join();
    },
  };
  const got = await makeSheetFile(steps).catch((e: unknown) => (e instanceof SheetFileStopped ? e.why : `threw ${(e as Error).message}`));
  return { got, built };
}
type Change = () => void;

void (async () => {
  const log = console.error;
  console.error = () => {};
  let r = await run({});
  ok(r.got === "p", "nothing changed: the file is made");
  r = await run({ record: function (this: Change) { this(); } });
  ok(r.got === "changed" && r.built === 0, "changed while recording: nothing is photographed");
  r = await run({ build: function (this: Change) { this(); } });
  ok(r.got === "changed", "changed while building: the file is dropped");
  r = await run({ build: function (this: Change) { this(); throw new Error("node gone"); } });
  ok(r.got === "changed", "a build broken by the change says it changed");
  r = await run({ build: () => { throw new Error("canvas"); } });
  ok(r.got === "threw canvas", "a build that failed by itself keeps its reason");
  r = await run({ pages: [] });
  ok(r.got === "empty" && r.built === 0, "no pages is an error, never a blank file");
  r = await run({ record: () => { throw new Error("offline"); } });
  ok(r.got === "unrecorded" && r.built === 0, "an export that was not recorded sends no file");
  console.error = log;
  console.log("  ok   a sheet's file is the page that was asked for, recorded, or no file");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
