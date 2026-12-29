"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { CloseButton } from "./close-button";

/** The app's side drawer: a floating `.drawer` <dialog> with a titled header and a body that
 *  scrolls inside it.
 *
 *  It was written twice — the dashboard's event detail and the catalog's product form — and the
 *  copies drifted apart on all three things a drawer is made of:
 *
 *  - **Geometry.** One floated off the viewport edge (rounded-md, shadow-floating, like the
 *    sidebar) and the other was a flush, square-cornered panel pinned to the inline edge with a
 *    hand-rolled shadow. The floating one is the shape the app settled on, so it is the one here.
 *  - **The scrollbar.** A <dialog> scrolls itself by UA default, so a drawer whose body ALSO
 *    scrolls shows two bars side by side and the outer one drags the header out of view.
 *    `overflow-hidden` on the dialog is what keeps the scroll on the body where it belongs — it
 *    is not decoration, and it belongs to the shell rather than to whoever renders next.
 *  - **The header.** Same hairline, same padding, same close button — the version in the catalog
 *    happened to put its close button inside the form, where it is one missing `type="button"`
 *    away from submitting it.
 *
 *  Mounting it opens it, unmounting closes it (both callers render `null` while there is nothing
 *  to show), so there is no `open` prop to keep in sync with the caller's own state.
 *
 *  The children are the body and, usually, a footer: a form drawer wants both INSIDE its <form>,
 *  so this component does not own that split. `flex min-h-0 flex-1 flex-col` on whatever is
 *  passed, and an `overflow-y-auto` body inside it. */
export function Drawer({
  title,
  titleAside,
  subtitle,
  onClose,
  canClose,
  closeLabel = "סגירה",
  actions,
  children,
}: {
  title: ReactNode;
  /** Something that belongs right after the title rather than at the far end — the product drawer's
   *  category pill ("מוצר חדש [שולחנות ▾]"). The title then takes only its own width. */
  titleAside?: ReactNode;
  /** A line of facts under the title — the event drawer's "חתונה · יום ה׳ 12 בנוב׳ · 240 אורחים", so
   *  the header says WHICH wedding before anything is read (2026-11-10, the board's 3b). A drawer
   *  with one becomes a two-line header: a little tighter, its title bold over its facts. */
  subtitle?: ReactNode;
  /** Fired by Esc and by the header's close button — the caller unmounts the drawer. */
  onClose: () => void;
  /** Asked first, by Esc and the ✕, in a drawer holding something a close would throw away (a changed
   *  form): true = close; false = stay open — the caller asks its own question (a ConfirmDialog) and
   *  calls `onClose` itself on a yes. Absent = always close. */
  canClose?: () => boolean;
  closeLabel?: string;
  /** What this drawer can DO to the thing it is showing, beside the close button — in practice a
   *  `Menu`. It is a slot rather than an `items` prop because the shell has no business knowing
   *  what a delete means; it only knows where the trigger goes. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    // The left edge is pinned with a physical `left`, not a logical one: `inset-inline-start`
    // resolves to the RIGHT in this RTL app, and this drawer sits on the left by request.
    // `top`/`bottom`/`height` are inline styles for a reason too — a shown <dialog> lives in the
    // top layer, where its height does not stretch to fill top+bottom offsets on its own.
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Its OWN close only. `close` does not bubble in the DOM, but React dispatches it up the fiber
      // tree, so a ConfirmDialog opened inside the drawer (the client-access card's "הסרת הגישה")
      // shut the whole drawer when it was answered — the appearance editor carried its own guard
      // against exactly this; every drawer needs it.
      onClose={(e) => {
        if (e.target !== e.currentTarget) return;
        // A close the cancel below could not hold — a browser makes the next Esc uncancelable when no
        // click came between it and the one already held — opens again, and `canClose` asks.
        if (canClose && !canClose()) {
          e.currentTarget.showModal();
          return;
        }
        onClose();
      }}
      // Esc asks `canClose` before the dialog closes itself — its OWN Esc only, for the same reason
      // as above (a nested dialog's cancel reaches here through React too).
      onCancel={(e) => {
        if (e.target === e.currentTarget && canClose && !canClose()) e.preventDefault();
      }}
      style={{ left: "8px", right: "auto", top: "4px", bottom: "4px", height: "calc(100dvh - 8px)" }}
      className="drawer fixed m-0 w-full max-w-md max-md:w-[calc(100%-16px)] overflow-hidden rounded-lg bg-bg text-ink shadow-dialog"
    >
      {/* An installed Eve has no browser bar under it: a phone's home bar would lie over the drawer's foot. */}
      <div className="flex h-full flex-col max-md:pb-[env(safe-area-inset-bottom)]">
        <header
          className={
            "flex shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-5 " + (subtitle ? "py-3" : "py-3.5")
          }
        >
          {subtitle ? (
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <h2 id={titleId} className="min-w-0 shrink truncate whitespace-nowrap text-base font-bold">{title}</h2>
                {titleAside}
              </div>
              <p className="nums truncate text-xs text-muted">{subtitle}</p>
            </div>
          ) : titleAside ? (
            <>
              <h2 id={titleId} className="min-w-0 shrink truncate whitespace-nowrap text-base font-semibold">{title}</h2>
              {titleAside}
              <div className="flex-1" />
            </>
          ) : (
            <h2 id={titleId} className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h2>
          )}
          {actions}
          <CloseButton
            label={closeLabel}
            onClick={() => {
              if (!canClose || canClose()) onClose();
            }}
          />
        </header>
        {children}
      </div>
    </dialog>
  );
}
