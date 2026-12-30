"use client";
// Carrying guests from the list onto a table with a mouse or a pen (EVE-213, spec §4.2). A finger scrolls
// the list, so on touch the same is done by ticking and "שיבוץ לשולחן".
//
// Whatever carries `data-seat-unit` is a place to let go: a table on the plan or its card. It is found by
// what is under the pointer, so the plan's zoom and the cards' scroll need no sums here.
//
// The unit UNDER the pointer is told only to the units themselves (`useIsOver`): it changes many times in
// one drag, and as the screen's state it drew the whole list and the whole plan again each time.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { startPointerGesture } from "@/lib/studio/gesture";

export interface OverUnit {
  get: () => string | null;
  set: (id: string | null) => void;
  subscribe: (tell: () => void) => () => void;
}

function overUnit(): OverUnit {
  let id: string | null = null;
  const all = new Set<() => void>();
  return {
    get: () => id,
    set: (next) => {
      if (next === id) return;
      id = next;
      for (const tell of all) tell();
    },
    subscribe: (tell) => {
      all.add(tell);
      return () => all.delete(tell);
    },
  };
}

/** Whether guests are being carried over this unit. */
export function useIsOver(over: OverUnit, unitId: string): boolean {
  return useSyncExternalStore(over.subscribe, () => over.get() === unitId, () => false);
}

export interface SeatDrag {
  /** What is being carried, said beside the pointer. */
  carrying: { ids: string[]; text: string } | null;
  /** The unit under it. The same object for the screen's life. */
  over: OverUnit;
  /** Put on the element that follows the pointer. */
  ghost: (el: HTMLElement | null) => void;
  start: (e: React.PointerEvent, ids: string[], text: string) => void;
}

const unitAt = (e: PointerEvent): string | null => document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-seat-unit]")?.getAttribute("data-seat-unit") ?? null;

export function useSeatDrag(onDrop: (ids: string[], unitId: string) => void): SeatDrag {
  const [carrying, setCarrying] = useState<SeatDrag["carrying"]>(null);
  const [over] = useState(overUnit);
  const el = useRef<HTMLElement | null>(null);
  const at = useRef({ x: 0, y: 0 });
  const drop = useRef(onDrop);
  useEffect(() => {
    drop.current = onDrop;
  });

  const place = () => {
    if (el.current) el.current.style.transform = `translate(${at.current.x + 14}px, ${at.current.y + 14}px)`;
  };
  const ghost = useCallback((node: HTMLElement | null) => {
    el.current = node;
    place();
  }, []);

  const start = useCallback((e: React.PointerEvent, ids: string[], text: string) => {
    if (e.pointerType === "touch" || e.button !== 0 || ids.length === 0) return;
    const follow = (ev: PointerEvent) => {
      at.current = { x: ev.clientX, y: ev.clientY };
      place();
      over.set(unitAt(ev));
    };
    startPointerGesture(
      e,
      {
        onStart: (ev) => {
          setCarrying({ ids, text });
          follow(ev);
        },
        onMove: follow,
        onEnd: (ev, moved) => {
          setCarrying(null);
          over.set(null);
          const unit = moved && ev.type === "pointerup" ? unitAt(ev) : null;
          if (unit) drop.current(ids, unit);
        },
      },
      { thresholdPx: 6, capture: null },
    );
  }, [over]);

  return { carrying, over, ghost, start };
}
