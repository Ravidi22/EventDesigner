"use client";
// The product dialog (./product-viewer.tsx) as its own chunk: it reaches the scene builder and the
// viewer, which /catalog, /marketplace and the drawer must not load until a "3D" chip is first pressed.
// `next/dynamic` with `ssr: false`, called from a client component (Next 16 refuses `ssr: false` in a
// server component); nothing in its place while it loads — the dialog opens when it comes.
import dynamic from "next/dynamic";
import type { ProductViewer3DProps } from "./product-viewer";

export const LazyProductViewer3D = dynamic<ProductViewer3DProps>(() => import("./product-viewer").then((m) => m.ProductViewer3D), {
  ssr: false,
  loading: () => null,
});
