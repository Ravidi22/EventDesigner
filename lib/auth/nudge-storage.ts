"use client";
// Whether THIS DEVICE has put away the owner's two-step reminder on the dashboard (B6, EVE-49). A
// per-device UI position, like the drawers' folds: the settings line is never put away.
import { storageKey } from "@/lib/storage-keys";

const KEY = storageKey("nudge.twoStep");

export function twoStepNudgeDismissed(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissTwoStepNudge(): void {
  try {
    window.localStorage.setItem(KEY, "1");
  } catch {
    // Private mode or a full store: the reminder comes back on the next visit, which is all.
  }
}
