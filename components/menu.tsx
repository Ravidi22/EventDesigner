"use client";

import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ChevronDown, Ellipsis, type LucideIcon } from "lucide-react";
import { IconButton } from "./icon-button";

// The "…" menu — a row of actions folded behind one button.
//
// It exists because the alternative does not scale: a card that reveals its actions on hover has to
// find room for every one of them, they land on top of whatever the card was already showing there,
// and on a touch screen there is no hover at all. One quiet button that is always there says the
// same thing in a quarter of the space, and it can hold a third action later without the card
// having to be redesigned around it.
//
// Built by hand for the same reason Select is (components/select.tsx): the native control cannot
// take the EvE treatment and its popup ignores this app's RTL logical properties. The keyboard
// contract is Select's, deliberately — ↑↓ to move, Enter/Space to choose, Escape to close, Tab to
// leave. One thing differs: the focus goes INTO the panel while it is open (EVE-10). A Select's
// trigger is a combobox, which may point at a row with aria-activedescendant; a plain button may not,
// so a screen reader heard the menu open and then nothing as the arrows moved. The panel (role="menu")
// may, and closing hands the focus back to the trigger.
export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  /** Destructive — drawn in the alert ink so it reads as different from the rows above it before
   *  it is read as a word. */
  danger?: boolean;
  /** Starts a new group of rows — a hairline above it. A long "…" reads as its subjects (how it is
   *  drawn, what to select, its catalog row) rather than as one list of verbs. */
  separated?: boolean;
  /** Told when the row is AIMED AT — under the pointer, or reached with the arrow keys — and again
   *  with `false` when the aim leaves it or the menu closes. For a row whose effect can be shown
   *  before it is chosen (יישור draws the line the others will go to) rather than explained. */
  onHover?: (hovering: boolean) => void;
  /** Classes for the row's icon — its own ink, as a diary kind wears its kind's colour in the
   *  calendar's quick-add (app/(app)/dashboard/quick-add.ts). Absent = the row's ink. */
  iconClassName?: string;
  /** A word at the row's END, quieter than the label — what the row is called elsewhere ("אילוץ"
   *  beside "חסימת היום"). Never a second action. */
  hint?: string;
  /** The row the menu is mostly FOR — drawn in the accent ink, semibold ("אירוע חדש בתאריך הזה"). */
  emphasis?: boolean;
}

export function Menu({
  label,
  items,
  icon: Icon = Ellipsis,
  side = "bottom",
  onOpenChange,
  className = "",
  trigger = "icon",
  triggerText,
  align = "end",
  heading,
  panelClassName = "",
  fixed = false,
}: {
  /** Place the panel against the WINDOW (position: fixed, measured off the trigger, opened below
   *  unless there is more room above, held 12px inside the screen) instead of hanging it absolutely
   *  off the trigger. For a trigger inside a box that clips — the calendar's sideways-scrolling grid,
   *  where a nine-row quick-add menu opened from a mid-month day was cut off at the grid's foot.
   *  `side` is then only the preference when both fit. */
  fixed?: boolean;
  /** "icon" — the round icon button (the "…"). "chip" — icon + words + chevron, a choice read at a
   *  glance (the venue ▾ over the canvas). "pill" — a quick bar's verb that opens a list (the wall's
   *  "פתח" → דלת / חלון, יישור) in the ModeVerb outline (components/inspector-bar.tsx). "link" —
   *  icon + words in the accent ink, no box: a verb in a panel's footer ("הוספה ביום הזה" in the
   *  calendar's day popover). */
  trigger?: "icon" | "chip" | "pill" | "link";
  /** A line over the rows saying what they are for — "הוספה ביום ד׳, 18 בנוב׳". NOT a row: the
   *  arrows skip it and it is never aimed at; it names the menu for a screen reader. */
  heading?: string;
  /** Classes for the panel, mostly its width ("w-[232px]"). The panel is at least `min-w-40`. */
  panelClassName?: string;
  /** The words on a chip or pill trigger. Defaults to the label. */
  triggerText?: string;
  /** Which edge of the trigger the list hangs from — "end" (the default) keeps a menu on a card
   *  inside the card; "start" is for a trigger at the canvas's start corner. */
  align?: "start" | "end";
  /** What the button is, for a screen reader and the tooltip — "אפשרויות לשולחן עגול 180", not
   *  "אפשרויות": in a grid of a hundred cards the bare word names all hundred of them. */
  label: string;
  items: MenuItem[];
  /** The "…" by default. A named group of actions inside a toolbar — "סדר בערימה", "בחירה" — wears
   *  its own glyph instead, so a bar of them reads as a row of subjects rather than a row of
   *  identical dots. */
  icon?: LucideIcon;
  /** Which way the panel opens. "bottom" for a menu on a card; "top" for one in a bar that is
   *  itself along the bottom of a canvas, where a downward panel would open off the screen. */
  side?: "top" | "bottom";
  /** Told when the panel opens and closes. The caller needs it because a panel that overflows its
   *  card is painted UNDER the next card unless that card is lifted while it is open — see the
   *  z-index note in app/(app)/catalog/product-card.tsx. */
  onOpenChange?: (open: boolean) => void;
  className?: string;
}) {
  const [open, setOpenState] = useState(false);
  // -1 = "open, but nothing is aimed at yet" — where a click on the trigger leaves it, so that
  // opening with the mouse does not pre-highlight a row the pointer is nowhere near.
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState<CSSProperties | null>(null);
  const menuId = useId();

  // The fixed placement, measured before paint and again on any scroll or resize while open.
  useLayoutEffect(() => {
    if (!open || !fixed) return;
    const place = () => {
      const root = rootRef.current;
      const panel = panelRef.current;
      if (!root || !panel) return;
      const r = root.getBoundingClientRect();
      const w = panel.offsetWidth;
      const h = panel.offsetHeight;
      const M = 12;
      const below = window.innerHeight - r.bottom - 6 - M;
      const above = r.top - 6 - M;
      const down = side === "top" ? !(above >= h || above >= below) : below >= h || below >= above;
      const top = Math.min(Math.max(down ? r.bottom + 6 : r.top - 6 - h, M), window.innerHeight - M - h);
      // "end" lines the panel's end edge up with the trigger's: its LEFT edge in a right-to-left screen.
      const rtl = getComputedStyle(root).direction === "rtl";
      const atStart = align === "start";
      const left = rtl === atStart ? r.right - w : r.left;
      const x = Math.min(Math.max(left, M), window.innerWidth - M - w);
      setPlaced((p) => (p && p.top === top && p.left === x ? p : { position: "fixed", top, left: x }));
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, fixed, side, align]);

  // The aimed-at row's `onHover`: true when the aim arrives, false when it leaves — by pointer, by
  // the arrow keys, or because the menu closed under it. The rows are read through a ref so that a
  // caller rebuilding its items every render does not fire a leave/arrive pair on each one.
  const itemsRef = useRef(items);
  // eslint-disable-next-line react-hooks/refs -- the "latest value" ref described above; deliberate
  itemsRef.current = items;
  const aimed = open ? activeIndex : -1;
  useEffect(() => {
    const item = itemsRef.current[aimed];
    item?.onHover?.(true);
    return () => item?.onHover?.(false);
  }, [aimed]);

  // Into the panel as it opens. Never scrolls: the panel hangs beside a trigger that is already in view.
  useEffect(() => {
    if (open) panelRef.current?.focus({ preventScroll: true });
  }, [open]);
  /** Back to the trigger, before the panel that holds the focus goes: a dialog the choice opens then
   *  returns there too when it closes. */
  const toTrigger = () => {
    if (panelRef.current?.contains(document.activeElement)) rootRef.current?.querySelector<HTMLElement>("[aria-haspopup=menu]")?.focus({ preventScroll: true });
  };

  // Memoised only so the outside-click listener below can depend on it honestly. A caller that
  // passes an inline arrow re-binds one document listener per render, which costs nothing.
  const setOpen = useCallback(
    (next: boolean) => {
      setOpenState(next);
      if (!next) setPlaced(null);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );

  // A press anywhere else closes it. On pointerdown rather than click, matching Select: the panel
  // is gone before the click lands, so a press on the card underneath does what a press on that
  // card normally does.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, setOpen]);

  const openAt = (index: number) => {
    setActiveIndex(index);
    setOpen(true);
  };

  const choose = (index: number) => {
    const item = items[index];
    toTrigger();
    setOpen(false);
    setActiveIndex(-1);
    item?.onSelect();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (open) setActiveIndex((i) => Math.min(items.length - 1, i + 1));
        else openAt(0);
        break;
      case "ArrowUp":
        e.preventDefault();
        if (open) setActiveIndex((i) => Math.max(0, i - 1));
        else openAt(items.length - 1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (open && activeIndex >= 0) choose(activeIndex);
        else if (!open) openAt(0);
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          // …and stops here. A screen may bind its own Escape to the window — the studio clears the
          // selection on it — and one press that both closed this menu and wiped the selection would
          // take the menu's own trigger off the screen with it.
          e.stopPropagation();
          toTrigger();
          setOpen(false);
        }
        break;
      case "Tab":
        // From the trigger, so Tab goes on to what follows it.
        if (open) {
          toTrigger();
          setOpen(false);
        }
        break;
    }
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {trigger === "icon" ? (
        <IconButton
          label={label}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={(e) => (open ? setOpen(false) : openAt(e.detail === 0 ? 0 : -1))}
          onKeyDown={onKeyDown}
          className={open ? "bg-accent-tint text-accent-hover" : ""}
        >
          <Icon className="h-4 w-4" strokeWidth={2} />
        </IconButton>
      ) : trigger === "link" ? (
        <button
          type="button"
          aria-label={label}
          title={label}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={(e) => (open ? setOpen(false) : openAt(e.detail === 0 ? 0 : -1))}
          onKeyDown={onKeyDown}
          className={
            "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-sm text-[13px] font-semibold transition-colors hover:text-accent-hover " +
            (open ? "text-accent-hover" : "text-accent")
          }
        >
          <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
          <span className="truncate">{triggerText ?? label}</span>
        </button>
      ) : (
        <button
          type="button"
          aria-label={label}
          title={label}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={(e) => (open ? setOpen(false) : openAt(e.detail === 0 ? 0 : -1))}
          onKeyDown={onKeyDown}
          className={
            trigger === "pill"
              ? "inline-flex h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border-[1.5px] border-accent-line px-3 text-[13px] font-bold text-accent transition-colors hover:bg-accent-tint " +
                (open ? "bg-accent-wash" : "bg-surface")
              : "inline-flex h-8 max-w-56 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold text-ink-soft transition-colors hover:bg-accent-tint hover:text-accent-hover " +
                (open ? "bg-accent-tint text-accent-hover" : "")
          }
        >
          <Icon className={trigger === "pill" ? "h-3.5 w-3.5 shrink-0" : "h-4 w-4 shrink-0 text-accent"} strokeWidth={trigger === "pill" ? 2 : 1.75} />
          <span className="truncate">{triggerText ?? label}</span>
          {trigger === "chip" && <ChevronDown className="h-3 w-3 shrink-0 opacity-60" strokeWidth={2.5} />}
        </button>
      )}

      {open && (
        // Aligned END-to-END with the trigger, which in an RTL screen means the panel hangs to the
        // right of it and stays inside the card rather than off the edge of it.
        <div
          id={menuId}
          role="menu"
          aria-label={heading ? undefined : label}
          aria-labelledby={heading ? `${menuId}-heading` : undefined}
          aria-activedescendant={activeIndex >= 0 ? `${menuId}-${activeIndex}` : undefined}
          tabIndex={-1}
          onKeyDown={onKeyDown}
          ref={panelRef}
          // Fixed: hidden for the one frame before it is measured, so it never flashes at 0,0.
          style={fixed ? (placed ?? { position: "fixed", top: 0, left: 0, visibility: "hidden" }) : undefined}
          className={`${fixed ? "" : `absolute ${align === "start" ? "start-0" : "end-0"} ${side === "top" ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)]"} `}z-40 min-w-40 rounded-md border border-border bg-surface p-1 shadow-lifted${
            panelClassName ? ` ${panelClassName}` : ""
          }`}
        >
          {heading && (
            // Outside the rows' numbering: ids, aria-activedescendant and the arrows all index
            // `items`, so this line can never be aimed at or chosen.
            <div id={`${menuId}-heading`} role="presentation" className="px-2.5 pt-1.5 pb-1 text-xs font-semibold text-muted">
              {heading}
            </div>
          )}
          {items.map((item, index) => {
            const Icon = item.icon;
            // A hairline wherever the list turns destructive — no flag to pass, and it means the
            // last ordinary row and the one that destroys something are never flush against each
            // other under a moving cursor.
            const separated = index > 0 && (item.separated || (item.danger && !items[index - 1].danger));
            return (
              // A Fragment, not a wrapper element: role="menu" wants its menuitems as direct
              // children, and a div in between is a div in between.
              <Fragment key={item.label}>
                {separated && <div role="separator" className="my-1 h-px bg-border" />}
                <button
                  type="button"
                  id={`${menuId}-${index}`}
                  role="menuitem"
                  // Focus stays on the panel (aria-activedescendant), so these are not tab stops.
                  tabIndex={-1}
                  data-active={index === activeIndex || undefined}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(index)}
                  className={`flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-start text-sm transition-colors ${
                    item.danger
                      ? index === activeIndex
                        ? "bg-alert-tint text-alert-ink"
                        : "text-alert-ink"
                      : item.emphasis
                        ? index === activeIndex
                          ? "bg-accent-tint font-semibold text-accent"
                          : "font-semibold text-accent"
                        : index === activeIndex
                          ? "bg-accent-tint text-ink"
                          : "text-ink-soft"
                  }`}
                >
                  {Icon && <Icon className={`h-3.5 w-3.5 shrink-0${item.iconClassName ? ` ${item.iconClassName}` : ""}`} strokeWidth={2} />}
                  <span className={item.hint ? "min-w-0 flex-1 truncate" : "truncate"}>{item.label}</span>
                  {item.hint && <span className="shrink-0 text-xs text-muted">{item.hint}</span>}
                </button>
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
