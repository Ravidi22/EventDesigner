// npm run check:sheet-file — a sheet's file is dropped when the page changed under it.
import { makeSheetFile, pagesKey, SheetFileStopped } from "./sheet-file";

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

ok(pagesKey(["packing", { b: 2, a: 1 }]) === pagesKey(["packing", { a: 1, b: 2 }]), "the same reserves in another order are the same page");
ok(pagesKey([{ a: 1, b: 2 }]) !== pagesKey([{ a: 2, b: 1 }]), "a reserve moved to another row is a change");
ok(pagesKey([{ a: 1 }]) !== pagesKey([{ a: 1, b: 1 }]), "a reserve added is a change");
ok(pagesKey([["x", "y"]]) !== pagesKey([["y", "x"]]), "pages in another order are a change");
ok(pagesKey([{ crew: [{ name: "n", phone: "1" }] }]) === pagesKey([{ crew: [{ phone: "1", name: "n" }] }]), "order is ignored at any depth");
ok(pagesKey([null]) !== pagesKey([1200]), "a railing rule that arrives late is a change");
ok(pagesKey([undefined]) !== pagesKey(["hall"]), "a venue's name that arrives late is a change");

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
