"use client";

import { createContext, useContext } from "react";

// The shell's <main> (components/app-shell.tsx) is the scroller of every page under (app) — the
// window never scrolls. A virtual list (components/virtual-grid.tsx) measures and listens to the
// element that scrolls, so the shell hands it down. Null while the shell is mounting; UNDEFINED where
// there is no shell above at all (a modal, the meeting, /present), which a virtual list must know —
// with nothing to virtualise against it draws every item (lib/ui/grid-columns.ts gridDraw).
const MainScrollContext = createContext<HTMLElement | null | undefined>(undefined);

export const MainScrollProvider = MainScrollContext.Provider;

export function useMainScroll(): HTMLElement | null | undefined {
  return useContext(MainScrollContext);
}
