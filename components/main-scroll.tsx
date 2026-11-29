"use client";

import { createContext, useContext } from "react";

// The shell's <main> (components/app-shell.tsx) is the scroller of every page under (app) — the
// window never scrolls. A virtual list (components/virtual-grid.tsx) measures and listens to the
// element that scrolls, so the shell hands it down. Null until the shell has mounted.
const MainScrollContext = createContext<HTMLElement | null>(null);

export const MainScrollProvider = MainScrollContext.Provider;

export function useMainScroll(): HTMLElement | null {
  return useContext(MainScrollContext);
}
