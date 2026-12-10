"use client";
// The manufacturing drawing's dialog (./build-sheet-dialog.tsx) as its own chunk: it reaches the sheets,
// the PDF libraries' caller and the settings read, none of which /catalog loads until "מפרט ייצור" is first
// pressed. `next/dynamic` with `ssr: false`, called from a client component.
import dynamic from "next/dynamic";

export const LazyBuildSheetDialog = dynamic(() => import("./build-sheet-dialog").then((m) => m.BuildSheetDialog), {
  ssr: false,
  loading: () => null,
});
