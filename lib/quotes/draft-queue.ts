// THE QUOTE DRAFT'S SAVE QUEUE — how /outputs' choices for a quote reach quote_drafts (EVE-154).
//
// Debounced, like every autosave (a note is typed one character at a time), and SEQUENCED: one
// request in the air at a time, so the screen never clashes with its own previous save. Every save
// names the REVISION the draft on screen was read at (lib/quotes/draft-write.ts). When something
// else wrote the draft in between (an AI app's update_quote_draft, another device), the save is
// refused and handed the draft as it now stands; the screen takes that (`listen`) and says so.
//
// WHAT A SAVE SENDS IS DECIDED WHEN ITS TURN COMES, never when it was asked for (PR #104 review).
// An edit made while an earlier save is in the air waits as its event's pending layout, and the step
// that sends it reads it only as it starts. So when the earlier save is refused, the edit waiting
// behind it (made on the draft that was just replaced) is dropped with it. Nothing built on the old
// draft can then land on the new one at the revision the refusal handed back. Before this, a save
// queued behind a refused one carried its layout from the moment it was queued, and wrote it over
// the AI's draft.
//
// READS GO THROUGH THE SAME LINE (`read`). A screen that opens an event reads its draft only after
// every save already asked for has landed, and keeps the revision it read. So it never opens on a
// draft older than its own last write, and its next save is never refused as "changed elsewhere" by
// its own previous one (a remount, or A → B → A). quote.tsx keeps ONE queue per tab, at module level,
// so the last save of a quote screen that has gone is in the same line as the next one's read.
//
// `flush` answers which events had a save refused while it waited. "שיתוף PDF" flushes before it
// issues, and must not issue the layout it was pressed with when that layout has just been replaced.
// Issuing then goes through the same line too (`writeAt`): it writes the layout it issues as the
// draft, AT the revision that layout was saved or read at, so a tab that never saw an AI's change
// (nothing typed, nothing to flush) is refused instead of issuing its old layout (PR #104 QA).
//
// Plain module: no React, no server action. `npm run check:draft-queue`.

/** What a save answers: the draft as stored, its revision, and `conflict` when it was refused. */
export type SaveResult<L> = { layout: L; revision: string; conflict?: true };

/** The screen's ears: a refused write (the draft as it now stands), and a save that landed. */
export interface DraftListener<L> {
  moved: (eventId: string, draft: L) => void;
  saved?: (eventId: string) => void;
}

export interface DraftQueueOptions<L> {
  /** Write `layout` only while the event's draft is still at `since` ("" = there is none yet). */
  save: (eventId: string, layout: L, since: string) => Promise<SaveResult<L>>;
  /** How long an edit waits for the next one before it is written. */
  delayMs: number;
  /** The timers it waits with: the self-check's own clock, else the global ones. */
  timers?: { set: (fn: () => void, ms: number) => unknown; clear: (handle: unknown) => void };
}

const TIMERS = {
  set: (fn: () => void, ms: number): unknown => setTimeout(fn, ms),
  clear: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export class DraftQueue<L> {
  /** The newest layout per event that has not been sent yet. */
  private readonly pending = new Map<string, L>();
  /** The revision each event's draft was last read or written at ("" = none). */
  private readonly revisions = new Map<string, string>();
  /** Every save and read, one after another. Never rejects. */
  private chain: Promise<void> = Promise.resolve();
  /** A save step is on the chain and has not taken the pending edits yet. */
  private queued = false;
  private timer: unknown = undefined;
  /** How many saves were refused so far, and that count at each event's latest refusal. */
  private refusals = 0;
  private readonly refusedAt = new Map<string, number>();
  private listener?: DraftListener<L>;
  private readonly timers: NonNullable<DraftQueueOptions<L>["timers"]>;

  constructor(private readonly opts: DraftQueueOptions<L>) {
    this.timers = opts.timers ?? TIMERS;
  }

  /** Told of every refused write (the event and its draft as it now stands) and of every save that
   *  landed. One listener, the mounted screen's; none once it has gone (a refused edit is still
   *  dropped, and the next read shows the stored draft). */
  listen(listener?: DraftListener<L>): void {
    this.listener = listener;
  }

  /** The revision the next save of `eventId` will be sent at (undefined: never read). */
  revisionOf(eventId: string): string | undefined {
    return this.revisions.get(eventId);
  }

  /** The draft of `eventId` on screen changed. Sent once the edits stop for `delayMs`. Only edits
   *  made on a draft this queue has READ belong here (quote.tsx gates them until its load lands). */
  edit(eventId: string, layout: L): void {
    this.pending.set(eventId, layout);
    this.cancelTimer();
    this.timer = this.timers.set(() => {
      this.timer = undefined;
      void this.flush();
    }, this.opts.delayMs);
  }

  /** Send whatever is waiting now. Resolves once it, and everything before it, has landed, with the
   *  events whose save was refused meanwhile (their screen was handed the stored draft). */
  async flush(): Promise<Set<string>> {
    const mark = this.refusals;
    this.cancelTimer();
    if (this.pending.size && !this.queued) {
      this.queued = true;
      this.chain = this.chain.then(() => this.send());
    }
    await this.chain;
    return new Set([...this.refusedAt].filter(([, at]) => at > mark).map(([eventId]) => eventId));
  }

  /** Read the draft of `eventId` after every save asked for so far has landed, and keep the revision
   *  it was read at for the saves that follow. */
  read<D extends { revision: string } | null>(eventId: string, fetch: () => Promise<D>): Promise<D> {
    void this.flush();
    const step = this.chain.then(async () => {
      const draft = await fetch();
      this.revisions.set(eventId, draft?.revision ?? "");
      return draft;
    });
    this.chain = step.then(
      () => undefined,
      () => undefined,
    );
    return step;
  }

  /** A write of the event's draft other than a save (issuing the quote writes the layout it issues),
   *  in line with the saves. It is sent AT `since`, the revision the caller's layout was saved or read
   *  at, taken when it decided to write. Never at whatever revision the queue holds when its turn
   *  comes: a save landing in between then refuses it, instead of being written over. Its answer is
   *  kept like a save's: the revision moves on, and a refusal hands the screen the stored draft and
   *  drops the edit waiting. A rejection reaches the caller; the line goes on. */
  writeAt<R extends SaveResult<L>>(eventId: string, since: string, write: (since: string) => Promise<R>): Promise<R> {
    const step = this.chain.then(async () => {
      const result = await write(since);
      this.landed(eventId, result);
      return result;
    });
    this.chain = step.then(
      () => undefined,
      () => undefined,
    );
    return step;
  }

  private async send(): Promise<void> {
    // From here on an edit waits for the NEXT step, which reads it when it starts.
    this.queued = false;
    const batch = [...this.pending];
    this.pending.clear();
    for (const [eventId, layout] of batch) {
      let saved: SaveResult<L>;
      try {
        saved = await this.opts.save(eventId, layout, this.revisions.get(eventId) ?? "");
      } catch {
        // Not written. Kept for the next flush (the next edit carries it anyway), unless a newer
        // edit has already taken its place.
        if (!this.pending.has(eventId)) this.pending.set(eventId, layout);
        continue;
      }
      this.landed(eventId, saved);
    }
  }

  /** A write's answer: the revision it left, and on a refusal the draft as it now stands. */
  private landed(eventId: string, saved: SaveResult<L>): void {
    this.revisions.set(eventId, saved.revision);
    if (!saved.conflict) {
      this.listener?.saved?.(eventId);
      return;
    }
    // Refused: the draft changed elsewhere. An edit waiting behind this one was made on the draft
    // that is now gone, so it goes with it. The screen takes the stored draft.
    this.refusedAt.set(eventId, ++this.refusals);
    this.pending.delete(eventId);
    if (!this.pending.size) this.cancelTimer();
    this.listener?.moved(eventId, saved.layout);
  }

  private cancelTimer(): void {
    if (this.timer === undefined) return;
    this.timers.clear(this.timer);
    this.timer = undefined;
  }
}
