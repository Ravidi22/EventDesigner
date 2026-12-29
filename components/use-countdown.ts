"use client";

import { useCallback, useEffect, useState } from "react";

/** Seconds counting down to 0, and the way to start them again: "send again in 42 seconds". Counted from
 *  the clock, not from the ticks, so a tab that slept wakes with the right number. */
export function useCountdown(initial: number): [number, (seconds: number) => void] {
  const [left, setLeft] = useState(initial);
  const [until, setUntil] = useState<number | null>(null);
  const start = useCallback((seconds: number) => {
    setLeft(seconds);
    setUntil(Date.now() + seconds * 1000);
  }, []);
  useEffect(() => {
    if (left <= 0) return;
    const end = until ?? Date.now() + left * 1000;
    const timer = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 500);
    return () => clearInterval(timer);
    // The interval lives for one countdown: a tick must not rebuild it.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- left is read once, to know there is one to run
  }, [until, left > 0]);
  return [left, start];
}
