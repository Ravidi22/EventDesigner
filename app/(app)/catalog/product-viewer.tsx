"use client";
// A PRODUCT IN 3D, IN A DIALOG (the design board "ProductViewer", 2026-12-03): a catalog card, the
// item drawer or a marketplace card opens ONE window of the item standing in a room of its own — the
// shape editor's one-item room (lib/scene/item-scene.ts itemScene), framed on it, turned by a drag.
//
// Lazy, whole: this file reaches the scene builder, so a screen reaches it only through
// ./product-viewer-lazy.tsx, opened by ./use-product-viewer.tsx on the first press of a "3D" chip
// (./view-3d-chip.tsx). A card never imports it.
//
// NOTHING OF THE STUDIO'S MONEY: the room is built from `clientProduct(product)` — the allow-list a
// client receives (lib/client-portal/safe-product.ts) — whatever the caller hands in, so no price,
// cost, supplier or stock reaches the viewer, in the studio's catalog or the marketplace.
//
// THE STUDIO CARD'S RULES (app/(app)/studio/scene-preview.tsx, ./scene-pane.tsx): the build waits for
// the subject to settle; closing HIDES the viewer (the <dialog> closes, the viewer's frame loop is
// held) and never unmounts it — one GL context per screen, the next opening swaps the product; the
// viewer sits behind a memo (PaneViewer).
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Box } from "lucide-react";
import type { Product } from "@/lib/catalog/types";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { formatSize } from "@/lib/catalog/format";
import { clientProduct } from "@/lib/client-portal/safe-product";
import { itemScene, opensInStudio } from "@/lib/scene/item-scene";
import { detectDevice } from "@/components/scene/device";
import { MODAL_CLASS, ModalFooter, ModalHeader } from "@/components/modal-frame";
import { Button } from "@/components/button";
import { BackdropSwitch, NO_ZONES, PaneViewer, useFollowedFocus, useSceneBackdrop, useSettledScene, type SceneSubject } from "./scene-pane";
import { ShadePicker } from "./shade-picker";
import { productViewerKey, shownShade } from "./product-viewer-key";

/** The caller's one verb in the footer — "עריכת הפריט" in the catalog, "הוספה לקטלוג שלי" in the
 *  marketplace. */
export interface ViewerAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export interface ProductViewer3DProps {
  /** Null only before anything was opened. */
  product: Product | null;
  open: boolean;
  onClose: () => void;
  action?: ViewerAction;
}

/** The live shades a row is drawn in — what the shade picker offers. */
const liveShades = (p: Product | null) => p?.variants.filter((v) => !v.archived) ?? [];

export function ProductViewer3D({ product, open, onClose, action }: ProductViewer3DProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const id = product?.id ?? null;
  const shades = useMemo(() => liveShades(product), [product]);
  const firstShade = shades[0]?.id;

  // The shade shown: back to the row's first live shade whenever the row is another, or the shade
  // picked is no longer one of its live shades (state derived from a prop, adjusted in the render that
  // sees the change — never in an effect).
  const [picked, setPicked] = useState<{ id: string | null; shade: string | undefined }>({ id, shade: firstShade });
  const shade = shownShade(picked.id === id ? picked.shade : undefined, shades);
  if (picked.id !== id || picked.shade !== shade) setPicked({ id, shade });

  // Every opening counts: the camera flies to the item again, even the same item orbited away from.
  const [opens, setOpens] = useState({ open, n: open ? 1 : 0 });
  if (opens.open !== open) setOpens({ open, n: opens.n + (open ? 1 : 0) });

  const safe = useMemo(() => (product ? clientProduct(product) : null), [product]);
  // useSettledScene holds a subject by its key; the key (clientProduct + the item scene's key over the
  // whole row) is worked out once per row and shade, never per render.
  const subject: SceneSubject | null = useMemo(
    () => (product && safe ? { key: productViewerKey(product, shade), build: () => itemScene(safe, shade) } : null),
    [product, safe, shade],
  );
  const studioFirst = useMemo(() => opensInStudio(safe ?? undefined), [safe]);
  const { scene: built, focus, pending } = useSettledScene(subject);
  const { scene, backdrop, pickBackdrop, settings } = useSceneBackdrop(built, studioFirst);

  // Which row the room on show was built for: while another row's room is still settling, the old
  // one is covered — a dialog titled with one row never shows another.
  const [shownId, setShownId] = useState<string | null>(null);
  if (!pending && built && shownId !== id) setShownId(id);
  const stale = shownId !== id;

  // The item's focus names "the one item" whichever row it is: tie it to the row and the opening, so a
  // new row or a new opening flies there and the camera is the designer's only within one look.
  const shownFocus = useMemo(() => (focus ? { ...focus, id: `${focus.id}:${shownId ?? ""}:${opens.n}` } : null), [focus, shownId, opens.n]);
  const { viewpoints, activeId, recentre, onLeave } = useFollowedFocus(shownFocus);
  const [device] = useState(() => (typeof window !== "undefined" ? detectDevice() : undefined));

  const label = product ? CATEGORY_BY_ID[product.category]?.label : undefined;
  const facts = product ? [label, formatSize(product)].filter(Boolean).join(" · ") : undefined;

  return (
    <dialog
      ref={ref}
      // A dialog opened inside this one (none today) closes on its own: only our own close is ours.
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby={titleId}
      // ⚠ NEVER PUT A `display` UTILITY ON THE <dialog> ITSELF (components/modal-frame.tsx). The
      // height cap and the column live on the div inside.
      className={`${MODAL_CLASS} w-[min(96vw,800px)]`}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col text-start">
        <ModalHeader tile={<Box className="h-[18px] w-[18px]" strokeWidth={1.75} />} title={product?.name ?? ""} titleId={titleId} facts={facts} onClose={onClose} />
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto px-5 pb-5 pt-4">
          <div className="relative h-[440px] shrink-0 overflow-hidden rounded-md bg-inset">
            {scene && (
              <PaneViewer
                scene={scene}
                settings={settings}
                mode="author"
                author
                device={device}
                viewpoints={viewpoints}
                zones={NO_ZONES}
                activeId={activeId}
                recentre={recentre}
                tour={null}
                playing={false}
                onLeave={onLeave}
                hidden={!open}
                compact
                className="h-full w-full"
              />
            )}
            {(!scene || stale) && (
              <div className="absolute inset-0 flex items-center justify-center bg-inset px-4 text-center text-caption text-muted">
                {pending ? "בונה את החלל…" : "אין מה להציג בתלת־ממד"}
              </div>
            )}
            {/* On the picture: the shade at the start, the backdrop in the corner the item editor's 3D view keeps
                it in (the first in the DOM, so on a phone it keeps the top line and the shade goes under it);
                the hint takes the foot. */}
            <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-row-reverse flex-wrap items-start justify-between gap-2">
              <BackdropSwitch value={backdrop} onChange={pickBackdrop} tabbable={open} className="pointer-events-auto shrink-0" />
              {shades.length >= 2 && (
                <ShadePicker
                  label="גוון"
                  options={shades.map((v) => ({ id: v.id, name: v.name || "ללא שם", swatch: v.swatch }))}
                  value={shade ?? null}
                  onChange={(next) => next !== null && setPicked({ id, shade: next })}
                  floating
                  className="pointer-events-auto max-w-full"
                />
              )}
            </div>
            <span className="pointer-events-none absolute bottom-3 start-3 rounded-pill bg-surface/85 px-3 py-1 text-[11px] text-muted shadow-lifted">
              גרירה מסובבת · גלגלת מקרבת
            </span>
          </div>
        </div>
        <ModalFooter>
          <Button size="sm" variant="ghost" onClick={onClose}>
            סגירה
          </Button>
          {action && (
            <Button size="sm" variant="primary" disabled={action.disabled} onClick={action.onClick}>
              {action.label}
            </Button>
          )}
        </ModalFooter>
      </div>
    </dialog>
  );
}
