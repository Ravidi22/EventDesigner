"use client";
// THE "3D" CHIP ON A PRODUCT CARD (the design board "ProductCards", 2026-12-03): always visible in the
// card's bottom-end corner — never a hover reveal — and it opens the product's 3D dialog
// (./use-product-viewer.tsx). Whether a card shows it is the caller's: lib/scene/has-item-scene.ts
// `hasItemScene(product, where)`, a category check, never a build.
//
// Light on purpose: a card imports it, so it must never reach the scene builder.
import { Box } from "lucide-react";
import type { MouseEvent } from "react";
import type { Product } from "@/lib/catalog/types";
import { Tooltip } from "@/components/tooltip";

export function View3DChip({ product, onOpen, className = "" }: { product: Product; onOpen: () => void; className?: string }) {
  const open = (e: MouseEvent<HTMLButtonElement>) => {
    // The card under it opens its own drawer on a click (and a card may be a link): the chip's press is
    // the chip's alone.
    e.stopPropagation();
    e.preventDefault();
    onOpen();
  };
  return (
    <Tooltip label="הפריט בתלת־ממד">
      <button
        type="button"
        aria-label={`3D - תלת־ממד של ${product.name}`}
        onClick={open}
        className={
          "pointer-events-auto absolute bottom-2 end-2 z-10 inline-flex h-[26px] items-center gap-1 rounded-pill border border-border bg-surface px-[9px] text-xs font-bold text-ink-soft shadow-floating transition-colors hover:border-accent-line hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
          className
        }
      >
        <Box className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
        <span dir="ltr">3D</span>
      </button>
    </Tooltip>
  );
}
