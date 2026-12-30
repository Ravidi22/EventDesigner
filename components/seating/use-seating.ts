"use client";
// The state behind every seating screen (EVE-213): the list, the drawing it is seated on, and the writes.
//
// A write is drawn at once and sent after the one before it. Each answers with the list's new revision:
// one more than ours means nobody else wrote, anything else means fetch. A refusal says why and puts the
// true list back. Between writes a poll every 15 s asks for the two stamps and fetches the half that
// moved (DECIDE 15).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchGuestList, fetchSeating, fetchSeatingPlan, fetchSeatingStamp } from "@/lib/seating/actions";
import { benchLookupIn } from "@/lib/seating/benches";
import { seatedByUnit, seatingTotals, seatingUnits, unitIndex } from "@/lib/seating/units";
import { canEditSeating, type SeatingList, type SeatingPlan, type SeatingView } from "@/lib/seating/view";

const POLL_MS = 15_000;
const FAILED = "השינוי לא נשמר. כדאי לבדוק את החיבור ולנסות שוב";

export interface Seating {
  view: SeatingView;
  plan: SeatingPlan | null;
  canEdit: boolean;
  units: ReturnType<typeof seatingUnits>;
  index: ReturnType<typeof unitIndex>;
  seated: Map<string, number>;
  totals: ReturnType<typeof seatingTotals>;
  error: string | null;
  clearError: () => void;
  /** Draw `change`, send `call`. Resolves to its answer, or null when it was refused or failed. `settle`
   *  draws what the answer says was really done, when that may differ from `change`. */
  write: <T extends { revision: number }>(change: ((list: SeatingList) => SeatingList) | null, call: () => Promise<T | { error: string }>, settle?: (list: SeatingList, answer: T) => SeatingList) => Promise<T | null>;
  reload: () => Promise<void>;
  setGuestTotal: (guests: number) => void;
  /** The person may no longer read this list: the names are gone from the screen. */
  closed: boolean;
}

export function useSeating(initial: SeatingView, initialPlan: SeatingPlan | null): Seating {
  const eventId = initial.eventId;
  const [view, setView] = useState(initial);
  const [plan, setPlan] = useState(initialPlan);
  const [error, setError] = useState<string | null>(null);
  const known = useRef(initial.list.revision);
  const drawn = useRef(initialPlan?.updatedAt ?? null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const behind = useRef(false);

  const [closed, setClosed] = useState(false);
  const shut = useRef(false);

  const reload = useCallback(async () => {
    // Until it is here we are behind, so a fetch that fails is asked for again by the poll.
    behind.current = true;
    const list = await fetchGuestList(eventId);
    // Something was written while it was on its way: that write's own answer decides.
    if (waiting.current > 0) {
      behind.current = true;
      return;
    }
    behind.current = false;
    known.current = list.revision;
    setView((v) => ({ ...v, list }));
  }, [eventId]);

  const write = useCallback(
    <T extends { revision: number }>(change: ((list: SeatingList) => SeatingList) | null, call: () => Promise<T | { error: string }>, settle?: (list: SeatingList, answer: T) => SeatingList): Promise<T | null> => {
      setError(null);
      if (change) setView((v) => ({ ...v, list: change(v.list) }));
      waiting.current += 1;
      const run = async (): Promise<T | null> => {
        const answer = await call().catch(() => ({ error: FAILED }));
        let done: T | null = null;
        if ("revision" in answer) {
          if (answer.revision !== known.current + 1) behind.current = true;
          known.current = answer.revision;
          done = answer;
          // With another change already drawn over this one, the list is fetched once they are all in.
          if (settle && waiting.current > 1) behind.current = true;
          else if (settle) setView((v) => ({ ...v, list: settle(v.list, answer) }));
        } else {
          setError(answer.error);
          behind.current = true;
        }
        waiting.current -= 1;
        if (waiting.current === 0 && behind.current) await reload().catch(() => {});
        return done;
      };
      const next = queue.current.then(run);
      queue.current = next.catch(() => null);
      return next;
    },
    [reload],
  );

  useEffect(() => {
    let live = true;
    const poll = async () => {
      if (document.visibilityState !== "visible" || waiting.current > 0) return;
      try {
        const stamp = await fetchSeatingStamp(eventId);
        if (!live || waiting.current > 0) return;
        if (!stamp) {
          behind.current = true;
          shut.current = true;
          drawn.current = null;
          setPlan(null);
          setView((v) => ({ ...v, mayWrite: false, canManage: false, list: { revision: 0, sideLabels: [], lockedAt: null, groups: [], guests: [] } }));
          setClosed(true);
          return;
        }
        if (shut.current) {
          // Let in again: what they may do is read anew with the list.
          const back = await fetchSeating(eventId);
          if (!live || waiting.current > 0) return;
          shut.current = false;
          behind.current = false;
          known.current = back.list.revision;
          setView(back);
          setClosed(false);
        }
        if (behind.current || stamp.revision !== known.current) await reload();
        if (live && stamp.drawingAt !== drawn.current) {
          const next = await fetchSeatingPlan(eventId);
          drawn.current = next?.updatedAt ?? null;
          if (live) setPlan(next);
        }
      } catch {
        // The next one asks again; a write says it failed by itself.
      }
    };
    const timer = setInterval(() => void poll(), POLL_MS);
    const now = () => void poll();
    window.addEventListener("focus", now);
    document.addEventListener("visibilitychange", now);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", now);
      document.removeEventListener("visibilitychange", now);
    };
  }, [eventId, reload]);

  const units = useMemo(() => (plan ? seatingUnits(plan.content, benchLookupIn(plan.products)) : []), [plan]);
  const index = useMemo(() => unitIndex(units), [units]);
  const seated = useMemo(() => seatedByUnit(view.list.guests, index), [view.list.guests, index]);
  const totals = useMemo(() => seatingTotals(view.list.guests, index), [view.list.guests, index]);

  return {
    view,
    plan,
    canEdit: canEditSeating(view),
    units,
    index,
    seated,
    totals,
    error,
    clearError: useCallback(() => setError(null), []),
    write,
    reload,
    closed,
    setGuestTotal: useCallback((guests: number) => setView((v) => ({ ...v, event: { ...v.event, guests } })), []),
  };
}
