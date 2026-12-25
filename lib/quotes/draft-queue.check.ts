// npm run check:draft-queue — the self-check of ./draft-queue.ts (EVE-154, PR #104 review): the
// quote draft's save queue against a fake server that holds a draft per event at a revision, with
// requests that land only when the check says so and a clock of its own.
import { DraftQueue, type SaveResult } from "./draft-queue";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

type L = { note: string };
type Call = { eventId: string; layout: L; since: string; land: () => void; fail: () => void };

/** quote_drafts, as far as the queue can tell: one row per event, a revision that moves on with
 *  every write, and a write that lands only at the revision it names. */
function fakeServer() {
  const rows = new Map<string, { layout: L; rev: number }>();
  const calls: Call[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  let rev = 100;
  const apply = (eventId: string, layout: L, since: string): SaveResult<L> => {
    const row = rows.get(eventId);
    const at = row ? String(row.rev) : "";
    if (since !== at) return { layout: row ? row.layout : layout, revision: at, conflict: true };
    rows.set(eventId, { layout, rev: ++rev });
    return { layout, revision: String(rev) };
  };
  return {
    rows,
    calls,
    get maxInFlight() {
      return maxInFlight;
    },
    /** A guarded write answered at once (issuing the quote writes the draft it issues). */
    writeNow: async (eventId: string, layout: L, since: string) => apply(eventId, layout, since),
    /** Another writer (an AI app's update_quote_draft) at whatever the row is now. */
    elsewhere(eventId: string, layout: L) {
      rows.set(eventId, { layout, rev: ++rev });
    },
    save: (eventId: string, layout: L, since: string) =>
      new Promise<SaveResult<L>>((resolve, reject) => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        calls.push({
          eventId,
          layout,
          since,
          // The server applies the write as it answers: anything written elsewhere before that wins.
          land: () => {
            inFlight--;
            resolve(apply(eventId, layout, since));
          },
          fail: () => {
            inFlight--;
            reject(new Error("offline"));
          },
        });
      }),
    fetch: (eventId: string) => async () => {
      const row = rows.get(eventId);
      return row ? { layout: row.layout, revision: String(row.rev) } : null;
    },
  };
}

function fakeClock() {
  let next = 1;
  const due = new Map<number, () => void>();
  return {
    timers: { set: (fn: () => void) => (due.set(next, fn), next++), clear: (h: unknown) => void due.delete(h as number) },
    /** The debounce runs out. */
    tick() {
      const fns = [...due.values()];
      due.clear();
      for (const fn of fns) fn();
    },
    get armed() {
      return due.size;
    },
  };
}

/** Let every promise that can move, move. */
const settle = () => new Promise((r) => setTimeout(r, 0));

function setup() {
  const server = fakeServer();
  const clock = fakeClock();
  const queue = new DraftQueue<L>({ save: server.save, delayMs: 700, timers: clock.timers });
  const moved: { eventId: string; draft: L }[] = [];
  const saved: string[] = [];
  queue.listen({ moved: (eventId, draft) => void moved.push({ eventId, draft }), saved: (eventId) => void saved.push(eventId) });
  return { server, clock, queue, moved, saved };
}

async function main() {
  // ── A plain edit: debounced, sent at the revision read, the revision moves on ──
  {
    const { server, clock, queue } = setup();
    server.elsewhere("e1", { note: "stored" });
    const read = await queue.read("e1", server.fetch("e1"));
    assert(read?.layout.note === "stored" && queue.revisionOf("e1") === read.revision, "a read keeps the revision it read");
    queue.edit("e1", { note: "a" });
    queue.edit("e1", { note: "ab" });
    assert(server.calls.length === 0 && clock.armed === 1, "an edit waits for the debounce");
    clock.tick();
    await settle();
    assert(server.calls.length === 1 && server.calls[0].layout.note === "ab" && server.calls[0].since === read?.revision, "the debounce sends the newest edit at the revision read");
    server.calls[0].land();
    await settle();
    assert(queue.revisionOf("e1") === String(server.rows.get("e1")!.rev) && server.rows.get("e1")!.layout.note === "ab", "the save lands and the revision moves on");
  }

  // ── One save in the air; an edit made meanwhile is sent after it, newest only, at the new revision ──
  {
    const { server, clock, queue } = setup();
    await queue.read("e1", server.fetch("e1"));
    queue.edit("e1", { note: "1" });
    clock.tick();
    await settle();
    queue.edit("e1", { note: "2" });
    clock.tick();
    await settle();
    queue.edit("e1", { note: "3" });
    clock.tick();
    await settle();
    assert(server.calls.length === 1, "a second save waits while the first is in the air");
    server.calls[0].land();
    await settle();
    assert(server.calls.length === 2 && server.calls[1].layout.note === "3", "the save behind it carries the NEWEST edit, read when its turn came");
    assert(server.calls[1].since === queue.revisionOf("e1"), "…at the revision the first save left");
    server.calls[1].land();
    await settle();
    assert(server.maxInFlight === 1 && server.rows.get("e1")!.layout.note === "3", "never two saves in the air; the last edit stands");
  }

  // ── Review #1: a save queued behind a refused one never lands on the draft written elsewhere ──
  {
    const { server, clock, queue, moved } = setup();
    server.elsewhere("e1", { note: "screen opened on this" });
    await queue.read("e1", server.fetch("e1"));
    queue.edit("e1", { note: "p1" });
    clock.tick();
    await settle();
    // A slow network: the designer keeps typing; the debounce fires again and queues a save.
    queue.edit("e1", { note: "p2" });
    clock.tick();
    await settle();
    queue.edit("e1", { note: "p3" });
    // …and the AI writes the draft before the first save reaches the server.
    server.elsewhere("e1", { note: "AI: agreed price 48,000" });
    server.calls[0].land();
    await settle();
    assert(moved.length === 1 && moved[0].eventId === "e1" && moved[0].draft.note === "AI: agreed price 48,000", "the refused save hands the screen the AI's draft");
    assert(server.calls.length === 1, `nothing built on the old draft is sent after the refusal (sent: ${server.calls.map((c) => c.layout.note).join(", ")})`);
    assert(server.rows.get("e1")!.layout.note === "AI: agreed price 48,000", "the AI's draft stands");
    assert(clock.armed === 0, "no debounce is left to send the dropped edit later");
    await queue.flush();
    assert(server.calls.length === 1, "a flush after the refusal sends nothing either");
    // The designer's next edit, made on the reloaded draft, is sent at its revision and lands.
    queue.edit("e1", { note: "AI: agreed price 48,000 + note" });
    clock.tick();
    await settle();
    assert(server.calls.length === 2 && server.calls[1].since === String(server.rows.get("e1")!.rev), "the next edit goes at the reloaded revision");
    server.calls[1].land();
    await settle();
    assert(server.rows.get("e1")!.layout.note === "AI: agreed price 48,000 + note" && moved.length === 1, "…and lands");
  }

  // ── Review #2: flush answers whether the event's draft was refused while it waited ──
  {
    const { server, queue } = setup();
    await queue.read("e1", server.fetch("e1"));
    // The pending edit itself is refused.
    queue.edit("e1", { note: "mine" });
    server.elsewhere("e1", { note: "theirs" });
    const flushing = queue.flush();
    await settle();
    server.calls[0].land();
    const refused = await flushing;
    assert(refused.has("e1"), "flush reports the pending save it sent was refused");
    // A save already in the air when flush is called, refused while it waits.
    queue.edit("e1", { note: "mine again" });
    void queue.flush();
    await settle();
    server.elsewhere("e1", { note: "theirs again" });
    const issuing = queue.flush();
    await settle();
    server.calls[1].land();
    assert((await issuing).has("e1"), "flush reports a refusal of a save that was already in the air");
    // A refusal that happened BEFORE the call is not this flush's news; a clean save reports nothing.
    queue.edit("e1", { note: "clean" });
    const clean = queue.flush();
    await settle();
    server.calls[2].land();
    assert((await clean).size === 0 && server.rows.get("e1")!.layout.note === "clean", "a flush whose saves all landed reports nothing");
    assert((await queue.flush()).size === 0, "a flush with nothing to send reports nothing");
  }

  // ── Review #3: a read waits for the screen's own save in the air, and keeps the revision after it ──
  {
    const { server, clock, queue, moved } = setup();
    await queue.read("e1", server.fetch("e1"));
    queue.edit("e1", { note: "typed on A" });
    clock.tick();
    await settle();
    // The screen remounts (or goes A → B → A) while that save is still in the air.
    let landedFirst = false;
    const reading = queue.read("e1", async () => {
      landedFirst = server.rows.get("e1")?.layout.note === "typed on A";
      return server.fetch("e1")();
    });
    await settle();
    server.calls[0].land();
    const reread = await reading;
    assert(landedFirst && reread?.layout.note === "typed on A", "the read is made after the save in the air has landed");
    assert(queue.revisionOf("e1") === reread?.revision, "…and keeps the revision it read");
    queue.edit("e1", { note: "typed on A, again" });
    clock.tick();
    await settle();
    server.calls[1].land();
    await settle();
    assert(moved.length === 0 && server.rows.get("e1")!.layout.note === "typed on A, again", "the next save is not refused by the screen's own previous one");
  }

  // ── Switching events: the old event's waiting edit goes first, then the new one is read ──
  {
    const { server, queue } = setup();
    await queue.read("a", server.fetch("a"));
    queue.edit("a", { note: "a's edit" });
    const readingB = queue.read("b", server.fetch("b"));
    await settle();
    assert(server.calls.length === 1 && server.calls[0].eventId === "a", "opening B sends A's waiting edit first");
    server.calls[0].land();
    await readingB;
    assert(server.rows.get("a")!.layout.note === "a's edit" && queue.revisionOf("b") === "", "A's edit landed; B has no draft yet");
    // Edits on two events between saves: both are sent, each at its own revision.
    queue.edit("b", { note: "b's first" });
    queue.edit("a", { note: "a's second" });
    const both = queue.flush();
    await settle();
    server.calls[1].land();
    await settle();
    server.calls[2].land();
    assert((await both).size === 0 && server.rows.get("a")!.layout.note === "a's second" && server.rows.get("b")!.layout.note === "b's first", "edits on two events are both written");
  }

  // ── The "" revision: the screen opened an event with no draft; the AI wrote the first one meanwhile ──
  {
    const { server, clock, queue, moved } = setup();
    await queue.read("e1", server.fetch("e1"));
    assert(queue.revisionOf("e1") === "", "no draft reads as the revision \"\"");
    server.elsewhere("e1", { note: "AI's first draft" });
    queue.edit("e1", { note: "the screen's first edit" });
    clock.tick();
    await settle();
    assert(server.calls[0].since === "", "the first save is sent at \"\"");
    server.calls[0].land();
    await settle();
    assert(moved[0]?.draft.note === "AI's first draft" && server.rows.get("e1")!.layout.note === "AI's first draft", "…refused, and the AI's draft is handed back");
  }

  // ── A save that fails (offline) is kept for the next flush, unless a newer edit replaced it ──
  {
    const { server, clock, queue } = setup();
    await queue.read("e1", server.fetch("e1"));
    queue.edit("e1", { note: "offline" });
    clock.tick();
    await settle();
    server.calls[0].fail();
    await settle();
    const retry = queue.flush();
    await settle();
    assert(server.calls.length === 2 && server.calls[1].layout.note === "offline", "a failed save is sent again by the next flush");
    server.calls[1].land();
    assert((await retry).size === 0 && server.rows.get("e1")!.layout.note === "offline", "…and lands");
    queue.edit("e1", { note: "x" });
    clock.tick();
    await settle();
    queue.edit("e1", { note: "newer" });
    server.calls[2].fail();
    await settle();
    void queue.flush();
    await settle();
    assert(server.calls[3]?.layout.note === "newer", "a newer edit takes a failed one's place");
    server.calls[3].land();
    await settle();
  }

  // ── With no screen listening (it has gone), a refused save is still dropped, not retried ──
  {
    const { server, clock, queue } = setup();
    await queue.read("e1", server.fetch("e1"));
    queue.listen(undefined);
    queue.edit("e1", { note: "last keystroke" });
    clock.tick();
    await settle();
    server.elsewhere("e1", { note: "AI" });
    server.calls[0].land();
    await queue.flush();
    assert(server.calls.length === 1 && server.rows.get("e1")!.layout.note === "AI", "a refused save with nobody listening is dropped; the AI's draft stands");
  }

  // ── PR #104 QA: a tab that never saw the AI's change, with nothing typed, presses share ──
  {
    const { server, queue, moved } = setup();
    server.elsewhere("e1", { note: "74,000" });
    await queue.read("e1", server.fetch("e1"));
    // Another tab (or the AI) moves the draft; this tab types nothing, so there is nothing to flush.
    server.elsewhere("e1", { note: "78,000" });
    assert((await queue.flush()).size === 0, "nothing typed: the flush has nothing to refuse");
    const since = queue.revisionOf("e1") ?? "";
    const issued = await queue.writeAt("e1", since, (at) => server.writeNow("e1", { note: "74,000" }, at));
    assert(issued.conflict === true && server.rows.get("e1")!.layout.note === "78,000", "issuing the old layout at the old revision is refused; the newer draft stands");
    assert(moved.length === 1 && moved[0].draft.note === "78,000" && queue.revisionOf("e1") === issued.revision, "…the screen is handed the newer draft and its revision");
    const again = await queue.writeAt("e1", queue.revisionOf("e1") ?? "", (at) => server.writeNow("e1", moved[0].draft, at));
    assert(!again.conflict && queue.revisionOf("e1") === again.revision && server.rows.get("e1")!.layout.note === "78,000", "pressed again on the reloaded draft, it issues, and the revision moves on");
  }

  // ── Issuing waits its turn, and is sent at the revision taken when it was pressed ──
  {
    const { server, clock, queue, moved } = setup();
    await queue.read("e1", server.fetch("e1"));
    queue.edit("e1", { note: "typed" });
    clock.tick();
    await settle();
    // A save is in the air; the issue was decided on the revision before it.
    const since = queue.revisionOf("e1") ?? "";
    let ranAt: string | undefined;
    const issuing = queue.writeAt("e1", since, (at) => {
      ranAt = at;
      return server.writeNow("e1", { note: "stale layout" }, at);
    });
    await settle();
    assert(ranAt === undefined, "an issue waits for the save in the air");
    server.calls[0].land();
    const result = await issuing;
    assert(ranAt === since && result.conflict === true && server.rows.get("e1")!.layout.note === "typed", "…and is sent at its own revision, so it never writes over the save that landed first");
    assert(moved.length === 1, "…the refusal reaches the screen like a save's");
    // A save queued behind a successful issue goes at the revision the issue left.
    const ok = await queue.writeAt("e1", queue.revisionOf("e1") ?? "", (at) => server.writeNow("e1", { note: "typed" }, at));
    queue.edit("e1", { note: "after issuing" });
    clock.tick();
    await settle();
    assert(!ok.conflict && server.calls[1].since === ok.revision, "a save after an issue is sent at the issue's revision");
    server.calls[1].land();
    await settle();
  }

  // ── A rejected issue reaches its caller, and the line goes on ──
  {
    const { server, clock, queue } = setup();
    await queue.read("e1", server.fetch("e1"));
    const failed = await queue.writeAt("e1", "", () => Promise.reject(new Error("offline"))).then(
      () => "resolved",
      () => "rejected",
    );
    queue.edit("e1", { note: "still saving" });
    clock.tick();
    await settle();
    assert(failed === "rejected" && server.calls.length === 1, "a failed issue rejects for its caller, and the next save still goes");
    server.calls[0].land();
    await settle();
  }

  // ── The screen hears every save that landed (it clears a "reloaded" notice then) ──
  {
    const { server, clock, queue, saved } = setup();
    await queue.read("e1", server.fetch("e1"));
    queue.edit("e1", { note: "a" });
    clock.tick();
    await settle();
    assert(saved.length === 0, "nothing heard before the save lands");
    server.calls[0].land();
    await settle();
    assert(saved.length === 1 && saved[0] === "e1", "a landed save is heard, with its event");
  }

  console.log("draft-queue: all checks passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
