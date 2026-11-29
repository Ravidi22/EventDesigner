"use client";

import { useCallback, useSyncExternalStore } from "react";
import { loadPref, readPref, savePref } from "@/lib/ui/storage";

// One per-device UI preference (lib/ui/storage.ts) as an external store, the way the end panel keeps
// its open/closed state (components/end-panel.tsx useStoredOpen): read straight from storage, told of
// a change by this tab's event or another tab's `storage`, never copied into state by an effect.
//
// The server snapshot is the default, so a hard reload hydrates with it and moves to the stored value
// on the next render — one frame (spec DECIDE 10). A client navigation reads the stored value at once.

const CHANGE_EVENT = "eve:pref-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function usePref<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (value: T) => void] {
  const raw = useSyncExternalStore(subscribe, () => loadPref(key), () => null);
  const set = useCallback(
    (value: T) => {
      savePref(key, value);
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [key],
  );
  return [readPref(raw, fallback, allowed), set];
}
