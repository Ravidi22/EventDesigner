"use client";

// "פינה אחורה" (EVE-217): the area pen's Backspace as a button, for a hand with no keys. The corners are
// the canvas's own (canvas-stage.tsx) and the button is in a bar beside it, so the two meet here, outside
// the studio's tree: a corner put down must not render the whole screen again.
import { useEffect, useSyncExternalStore } from "react";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/button";
import { isTouch, useTouch } from "@/lib/ui/use-touch";

let pen: { corners: number; back: () => void } | null = null;
let buttons = 0;
const listeners = new Set<() => void>();
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** The canvas's side: how many corners are down, and how to take the last one back. */
export function usePenCorners(drawing: boolean, corners: number, back: () => void) {
  useEffect(() => {
    pen = drawing ? { corners, back } : null;
    listeners.forEach((tell) => tell());
  }, [drawing, corners, back]);
  useEffect(
    () => () => {
      pen = null;
      listeners.forEach((tell) => tell());
    },
    [],
  );
}

/** What takes the last corner back, named for the hand that reads it. The key where no bar has the button. */
export const penBackName = () => (isTouch() && buttons > 0 ? "״פינה אחורה״" : "Backspace");

/** `again`: in the bar of a thing drawn again, a row taller than the pen's own (app/phone-canvas.css). */
export function PenBackButton({ again = false }: { again?: boolean }) {
  const none = useSyncExternalStore(subscribe, () => !pen?.corners, () => true);
  useEffect(() => {
    buttons++;
    return () => void buttons--;
  }, []);
  // The word only where a finger draws: beside a mouse it sent ביטול to a row of its own at 1440.
  const named = useTouch();
  return (
    <Button data-pen-back={again ? "again" : ""} size="sm" variant="ghost" disabled={none} onClick={() => pen?.back()} title="מחיקת הפינה האחרונה · Backspace">
      <Undo2 className="h-3.5 w-3.5" strokeWidth={2} />
      <span className={named ? "" : "sr-only"}>פינה אחורה</span>
    </Button>
  );
}
