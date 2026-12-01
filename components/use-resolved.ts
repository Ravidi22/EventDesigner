"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

// A screen's data, given either as the value or as the read the server started and did not wait for
// (spec 2026-11-29 §3.6). The page hands the PENDING read down as a prop — Next streams its result
// in the same response — so the screen can draw its bar at once and its data when it lands, with no
// second request.
//
// Two rules the spec makes, both here so no screen has to remember them:
//  - once a value is on screen, a NEW read (a save revalidated the page, which re-renders it and hands
//    down a fresh promise) never takes it away: the old value stays until the new one settles;
//  - a failed read keeps any value it had and says so; `retry` asks the server for the page again.

const isThenable = <T,>(x: T | Promise<T>): x is Promise<T> =>
  typeof x === "object" && x !== null && typeof (x as { then?: unknown }).then === "function";

interface Resolved<T> {
  value: T | undefined;
  error: boolean;
  /** The source this state answers — a plain value is adopted during render when it changes. */
  from: unknown;
}

export function useResolved<T>(source: T | Promise<T>): { value: T | undefined; error: boolean; retry: () => void } {
  const router = useRouter();
  const [state, setState] = useState<Resolved<T>>(() =>
    isThenable(source) ? { value: undefined, error: false, from: undefined } : { value: source, error: false, from: source },
  );

  // A plain value is taken during render, not in an effect — the same pattern as useCatalog's seed.
  if (!isThenable(source) && state.from !== source) {
    setState({ value: source, error: false, from: source });
  }

  useEffect(() => {
    if (!isThenable(source)) return;
    let live = true;
    source.then(
      (value) => {
        if (live) setState({ value, error: false, from: source });
      },
      () => {
        if (live) setState((s) => ({ ...s, error: true, from: source }));
      },
    );
    return () => {
      live = false;
    };
  }, [source]);

  return { value: state.value, error: state.error, retry: () => router.refresh() };
}
