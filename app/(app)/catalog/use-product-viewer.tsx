"use client";
// ONE PRODUCT DIALOG PER SCREEN (./product-viewer.tsx): a screen calls this once, renders `viewer`
// anywhere, and hands `open3d` to every "3D" chip (./view-3d-chip.tsx).
//
// Nothing is loaded until the first `open3d`: until then `viewer` is null. From then on it is always
// the lazy dialog — closed, it is HIDDEN (the <dialog> closed, the viewer's frame loop held), never
// unmounted, so the screen keeps ONE GL context and its compiled programs; the next opening swaps the
// product.
//
// Imports only the lazy wrapper (and a type): never the dialog, item-scene or the builder.
import { useCallback, useMemo, useState, type ReactNode } from "react";
import type { Product } from "@/lib/catalog/types";
import type { ViewerAction } from "./product-viewer";
import { LazyProductViewer3D } from "./product-viewer-lazy";

export function useProductViewer(): {
  open3d: (p: Product, action?: ViewerAction) => void;
  viewer: ReactNode;
  /** Back to before the first `open3d`: no product, nothing mounted, nothing built. For a caller that
   *  renders `viewer` inside something unmounted between uses (the item drawer's own fallback) — kept
   *  mounted there, every later opening would remount the dialog over the LAST product and build it,
   *  in a fresh GL context, hidden. */
  release: () => void;
} {
  const [state, setState] = useState<{ product: Product | null; action?: ViewerAction; open: boolean }>({ product: null, open: false });
  // One way while the screen lives: once the dialog is mounted it stays (until `release`).
  const [mounted, setMounted] = useState(false);

  const close = useCallback(() => setState((s) => (s.open ? { ...s, open: false } : s)), []);
  const release = useCallback(() => {
    setMounted(false);
    setState((s) => (s.product || s.open || s.action ? { product: null, open: false } : s));
  }, []);
  const open3d = useCallback((product: Product, action?: ViewerAction) => {
    setMounted(true);
    setState({ product, action, open: true });
  }, []);

  // The caller's verb closes the dialog first: what it opens (the item drawer) must not sit under a
  // modal window.
  const action = state.action;
  const shownAction = useMemo<ViewerAction | undefined>(
    () =>
      action && {
        ...action,
        onClick: () => {
          close();
          action.onClick();
        },
      },
    [action, close],
  );

  const viewer = mounted ? <LazyProductViewer3D product={state.product} open={state.open} onClose={close} action={shownAction} /> : null;
  return { open3d, viewer, release };
}
