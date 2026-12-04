// npm run check:scene-room — the self-check of ./scene-room.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { VenueStructure } from "@/lib/venues/structure";
import { isEmptyRoom } from "./scene-room";

const assert = (ok: unknown, msg: string) => {
  if (!ok) throw new Error("check:scene-room — " + msg);
  console.log("ok —", msg);
};

const doc = (over: Partial<DesignDocumentContent> = {}) => ({ tables: [], placements: [], ...over }) as unknown as DesignDocumentContent;
const structure = (over: Record<string, unknown> = {}) => ({ walls: [], features: [], ...over }) as unknown as VenueStructure;

assert(isEmptyRoom(doc(), structure()), "an empty drawing in an empty structure is an empty room");
assert(!isEmptyRoom(doc(), structure({ features: [{ id: "f1" }] })), "one feature and no walls is a room (a hall of a pool and a lawn)");
assert(!isEmptyRoom(doc(), structure({ walls: [{ id: "w1" }] })), "one wall is a room");
assert(!isEmptyRoom(doc({ placements: [{ id: "p1" }] as never }), structure()), "one placement is a room");
assert(!isEmptyRoom(doc({ tables: [{ id: "t1" }] as never }), structure()), "one table is a room");
console.log("check:scene-room — all passed");
