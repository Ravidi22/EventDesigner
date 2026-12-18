"use client";

import {
  cloneElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
} from "react";
import { createPortal } from "react-dom";
import { placeTooltip, type TooltipSide } from "./tooltip-place";

// THE TOOLTIP (EVE-141) — the one way a control says what it is, instead of the browser's native
// `title=` (unstyled, LTR-positioned, ~1.5s late, never on keyboard focus, never on touch).
//
//   <Tooltip label="הסרה"><button aria-label="הסרה">…</button></Tooltip>
//
// It wraps ONE element and adds nothing to the layout: no wrapper node. The element gets the
// handlers and `aria-describedby` through cloneElement (its own handlers still run first), and the
// bubble is drawn apart, so a tooltip never changes how its control sits in a toolbar.
//
// WHEN IT OPENS
//   · hover (a mouse or a pen) after a short pause — and at once when another tooltip was open a
//     moment ago, so sweeping along a toolbar reads as one gesture, not six delays;
//   · keyboard focus (`:focus-visible` only — a click's focus ring must not summon it), at once;
//   · touch, on a LONG PRESS (a tap is the button's own click). The press that opened it is not
//     also a click: the click that ends THAT press is swallowed, or reading a label would fire the
//     action. Real phones often end a long press in a context menu and no click at all, so the flag
//     is dropped when the finger lifts (a click follows within a frame, or never) and when the next
//     finger lands — it can never eat a later, ordinary tap. A scroll that starts on a control ends
//     in pointercancel, which stops the hold before it opens anything.
//   It closes on leave, blur, press, Escape (without stopping it — a dialog around it still closes
//   on the same key), and by itself ~2s after a touch opened it.
//
// WHERE IT DRAWS: in the TOP LAYER (the Popover API), not in a portal's z-index — most icon buttons
// live in a modal `<dialog>`, which is itself in the top layer, and nothing with a z-index can sit
// over it. `side` is logical (`start` / `end`: right / left in RTL) and flips when there is no room
// (tooltip-place.ts, `check:tooltip`).
//
// A11Y: the bubble is `role="tooltip"`, the control is `aria-describedby` it while it is open. When
// the control's own `aria-label` already IS the label (every icon button), the description is left
// off — a screen reader would otherwise say the same words twice.
//
// NOT HERE: a disabled button gets no pointer events from the browser, so it shows no tooltip. If
// the reason it is disabled matters, wrap it in a `<span>` and put the Tooltip on the span.

const HOVER_DELAY_MS = 450;
/** A tooltip closed this recently means the next opens with no delay. */
const WARM_MS = 300;
const TOUCH_HOLD_MS = 450;
const TOUCH_SHOWN_MS = 2000;
/** How long after the finger lifts a long-press click may still arrive and be swallowed. */
const SWALLOW_GRACE_MS = 120;

/** When a tooltip was last closed — shared by every tooltip on the page, which is the point. */
let lastClosedAt = 0;

/** The open/close machine of ONE tooltip: which element it is open for, and the timers behind that.
 *  A hook rather than inline handlers because everything here lives in refs and clocks — read only
 *  from events, never while rendering — and the component only sees plain methods. */
function useTooltipState(delay: number) {
  // The element the bubble is for; null = closed. State, not a ref, so rendering never reads a ref.
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const holdTimer = useRef<number | undefined>(undefined);
  const shownTimer = useRef<number | undefined>(undefined);
  const graceTimer = useRef<number | undefined>(undefined);
  /** A touch long press opened it, so the click that ends the press is not the button's. */
  const swallowClick = useRef(false);
  /** Whether the bubble is open — a ref, so a timer started while it was closed (the touch auto-hide)
   *  still sees the truth when it fires, instead of the `target` it closed over. */
  const isOpen = useRef(false);
  /** The open one came from a long press, so the context menu that follows it is not wanted. */
  const byTouch = useRef(false);

  const clearTimers = () => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(holdTimer.current);
    window.clearTimeout(shownTimer.current);
  };

  // Never leaves a timer running past the unmount.
  useEffect(
    () => () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(holdTimer.current);
      window.clearTimeout(shownTimer.current);
      window.clearTimeout(graceTimer.current);
    },
    [],
  );

  const show = (el: HTMLElement, wait: number) => {
    window.clearTimeout(openTimer.current);
    const open = () => {
      isOpen.current = true;
      byTouch.current = false;
      setTarget(el);
    };
    if (wait <= 0) open();
    else openTimer.current = window.setTimeout(open, wait);
  };
  const close = () => {
    clearTimers();
    // Stamped HERE, in the event, not in an effect after the commit: sweeping from one control to the
    // next fires this leave and the next control's enter in ONE event, and the enter has to see it.
    if (isOpen.current) lastClosedAt = Date.now();
    isOpen.current = false;
    byTouch.current = false;
    setTarget(null);
  };

  return {
    target,
    close,
    /** A mouse or pen came over the control. */
    hover(el: HTMLElement) {
      show(el, Date.now() - lastClosedAt < WARM_MS ? 0 : delay);
    },
    /** Keyboard focus — at once. */
    focus(el: HTMLElement) {
      show(el, 0);
    },
    /** A finger went down: open if it stays. */
    touchDown(el: HTMLElement) {
      window.clearTimeout(holdTimer.current);
      window.clearTimeout(graceTimer.current);
      // A new finger: whatever the last long press left armed is over.
      swallowClick.current = false;
      holdTimer.current = window.setTimeout(() => {
        swallowClick.current = true;
        isOpen.current = true;
        byTouch.current = true;
        setTarget(el);
        shownTimer.current = window.setTimeout(close, TOUCH_SHOWN_MS);
      }, TOUCH_HOLD_MS);
    },
    /** The finger lifted — or the browser took the gesture (pointercancel: a scroll began on the
     *  control, or a context menu opened). Before the hold that is a tap or a scroll and nothing opens;
     *  after it, the click that ends a long press may still arrive, and only for a moment. An open
     *  bubble is left to its own auto-hide: a context menu's pointercancel must not shut it at once. */
    touchUp() {
      window.clearTimeout(holdTimer.current);
      if (swallowClick.current) {
        window.clearTimeout(graceTimer.current);
        graceTimer.current = window.setTimeout(() => {
          swallowClick.current = false;
        }, SWALLOW_GRACE_MS);
      }
    },
    /** A long press opened it and the OS now wants its own menu (or a link preview) on top: no. */
    wantsNoContextMenu() {
      return byTouch.current && isOpen.current;
    },
    /** True once after a long press opened it — that click was reading, not pressing. */
    takeSwallowedClick() {
      const swallowed = swallowClick.current;
      swallowClick.current = false;
      return swallowed;
    },
  };
}

type TriggerProps = {
  title?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  onPointerEnter?: (e: PointerEvent<HTMLElement>) => void;
  onPointerLeave?: (e: PointerEvent<HTMLElement>) => void;
  onPointerDown?: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp?: (e: PointerEvent<HTMLElement>) => void;
  onPointerCancel?: (e: PointerEvent<HTMLElement>) => void;
  onContextMenu?: (e: MouseEvent<HTMLElement>) => void;
  onFocus?: (e: FocusEvent<HTMLElement>) => void;
  onBlur?: (e: FocusEvent<HTMLElement>) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
  onClick?: (e: MouseEvent<HTMLElement>) => void;
};

export function Tooltip({
  label,
  side = "top",
  delay = HOVER_DELAY_MS,
  describe,
  children,
}: {
  /** What it says. Short — a noun or a verb, not a sentence. Empty or null = no tooltip, and the
   *  element is returned as it came (a nav row that explains itself only while the sidebar is
   *  collapsed). */
  label: string | null | undefined;
  side?: TooltipSide;
  /** The hover pause, in ms. */
  delay?: number;
  /** Whether the control is `aria-describedby` the bubble while it is open. Default: yes, unless the
   *  control's own `aria-label` is already these words. Pass `false` where its accessible name is made
   *  of the label some other way (a visually hidden span), or a screen reader says it twice. */
  describe?: boolean;
  /** The ONE element it describes. */
  children: ReactElement<TriggerProps>;
}) {
  const id = useId();
  const tip = useTooltipState(delay);
  const own = children.props;

  // ONE SHAPE whether or not there is a label: always a fragment of [the control, the bubble or
  // nothing]. Returning the bare child for "no label" would put a different tree at this spot, and a
  // sidebar that collapses and expands would unmount and remount every link in it (focus lost, DOM
  // nodes replaced). With no label the handlers below simply never open anything.
  const live = Boolean(label);
  // `title` is stripped while there is a label: a control wearing both would show the native one over this one.
  const described =
    live && tip.target && (describe ?? own["aria-label"] !== label)
      ? [own["aria-describedby"], id].filter(Boolean).join(" ")
      : own["aria-describedby"];

  return (
    <>
      {cloneElement(children, {
        title: live ? undefined : own.title,
        "aria-describedby": described,
        onPointerEnter: (e) => {
          own.onPointerEnter?.(e);
          // A touch fires a compatibility pointerenter before its press; hover is for a mouse and a pen.
          if (live && e.pointerType !== "touch") tip.hover(e.currentTarget);
        },
        onPointerLeave: (e) => {
          own.onPointerLeave?.(e);
          if (e.pointerType !== "touch") tip.close();
        },
        onPointerDown: (e) => {
          own.onPointerDown?.(e);
          if (live && e.pointerType === "touch") tip.touchDown(e.currentTarget);
          else tip.close();
        },
        onPointerUp: (e) => {
          own.onPointerUp?.(e);
          tip.touchUp();
        },
        onPointerCancel: (e) => {
          own.onPointerCancel?.(e);
          tip.touchUp();
        },
        onContextMenu: (e) => {
          own.onContextMenu?.(e);
          if (tip.wantsNoContextMenu()) e.preventDefault();
        },
        onFocus: (e) => {
          own.onFocus?.(e);
          // Keyboard focus only: a mouse click focuses a button too, and must not open this.
          if (live && e.currentTarget.matches(":focus-visible")) tip.focus(e.currentTarget);
        },
        onBlur: (e) => {
          own.onBlur?.(e);
          tip.close();
        },
        onKeyDown: (e) => {
          own.onKeyDown?.(e);
          if (e.key === "Escape") tip.close();
        },
        onClick: (e) => {
          if (tip.takeSwallowedClick()) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          own.onClick?.(e);
        },
      })}
      {label && tip.target && createPortal(<Bubble id={id} label={label} target={tip.target} side={side} />, document.body)}
    </>
  );
}

function Bubble({ id, label, target, side }: { id: string; label: string; target: HTMLElement; side: TooltipSide }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Into the top layer first: it is `display: none` until shown, and a hidden box has no size.
    // Where the Popover API is missing the box is just a fixed element, which still draws.
    try {
      el.showPopover();
    } catch {
      /* unsupported, or already open */
    }
    const place = () => {
      const r = target.getBoundingClientRect();
      const p = placeTooltip({
        anchor: { x: r.left, y: r.top, w: r.width, h: r.height },
        size: { w: el.offsetWidth, h: el.offsetHeight },
        viewport: { w: window.innerWidth, h: window.innerHeight },
        side,
        rtl: getComputedStyle(target).direction === "rtl",
      });
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
      el.dataset.side = p.side;
    };
    place();
    // The page moves under an open tooltip (a scrolled list, a resized window) — follow the control.
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [target, side, label]);

  return (
    <div
      ref={ref}
      id={id}
      role="tooltip"
      popover="manual"
      dir="auto"
      className="tooltip pointer-events-none fixed inset-auto z-[100] m-0 max-w-64 overflow-visible rounded-sm border-0 bg-ink px-2.5 py-1.5 text-start text-xs font-medium leading-snug text-canvas shadow-floating [text-wrap:balance]"
    >
      {label}
    </div>
  );
}
