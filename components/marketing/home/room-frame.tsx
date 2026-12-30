"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { ViewerHandle } from "@/components/scene/viewer-handle";

/** The window a 3D room of the home page opens in: the whole screen, over the page. A native modal dialog, so
 *  the keyboard stays inside it, Escape leaves it, and the button that opened it has the focus back. */
export function RoomFrame({ label, onClose, className = "", children }: { label: string; onClose: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // A layout effect: its cleanup runs while the window is still on the page, and only then can it be closed.
  useLayoutEffect(() => {
    const d = ref.current;
    const scroll = document.documentElement.style.overflow;
    if (d && !d.open) d.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = scroll;
      // Closed, not only taken away: closing is what gives the focus back to the button that opened it.
      d?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 ${className}`}
    >
      {children}
    </dialog>
  );
}

/** Calls `done` once the room is on the screen: the viewer hands itself over before its first picture. */
export function whenDrawn(handle: ViewerHandle | null, done: () => void): void {
  if (!handle) return;
  const before = handle.scene.onAfterRender;
  handle.scene.onAfterRender = (...args) => {
    handle.scene.onAfterRender = before;
    before.apply(handle.scene, args);
    requestAnimationFrame(() => requestAnimationFrame(done));
  };
  handle.invalidate();
}
