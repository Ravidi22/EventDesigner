"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronLeft, ChevronRight, Move3d, Pause, Play, X } from "lucide-react";
import { SUPPLIER_ITEMS, itemPhoto, type SupplierItem } from "@/lib/marketing/supplier-items";
import { RoomFrame } from "./room-frame";
import { speedAt, wrapped } from "./drift";

const ItemScene = dynamic(() => import("./item-scene"), { ssr: false });

/** A real supplier's products in one line that drifts by itself, slowly. It stops under a finger or a pointer,
 *  while the keyboard is in it, behind a window, and for good with its own button; a visitor who asked for less
 *  motion gets it standing still. The line has no end: the products are laid twice or more and the offset goes
 *  round one lap. */
export function SupplierRow() {
  const row = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLUListElement>(null);
  const offset = useRef(0);
  const push = useRef(0);
  const held = useRef(false);
  const hovered = useRef(false);
  const [laps, setLaps] = useState(2);
  const [stopped, setStopped] = useState(false);
  const [open, setOpen] = useState<{ item: SupplierItem; from: DOMRect } | null>(null);
  const still = stopped || open !== null;

  /** One lap's length: from a product to the same product again. */
  const lap = () => {
    const l = line.current;
    const [a, b] = [l?.children[0], l?.children[SUPPLIER_ITEMS.length]] as (HTMLElement | undefined)[];
    return a && b ? Math.abs(a.offsetLeft - b.offsetLeft) : 0;
  };
  const step = () => lap() / SUPPLIER_ITEMS.length;
  const show = () => {
    const size = lap();
    if (!size || !line.current) return;
    offset.current = wrapped(offset.current, size);
    line.current.style.transform = `translate3d(${offset.current}px,0,0)`;
  };

  // A very wide window needs the products laid more than twice.
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const fit = () => setLaps(Math.max(2, Math.ceil(el.clientWidth / Math.max(1, lap())) + 1));
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;
    let speed = 0;
    let visible = false;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const s = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (held.current) {
        speed = 0;
        return;
      }
      const rest = still || calm.matches || hovered.current || el.querySelector(":focus-visible") !== null;
      speed = speedAt(speed, rest, s);
      push.current *= Math.exp(-s * 3.5);
      if (Math.abs(push.current) < 2) push.current = 0;
      const move = (speed + push.current) * s;
      if (!move) return;
      offset.current += move;
      show();
    };
    // Nothing runs while the row is off the screen.
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting === visible) return;
      visible = e.isIntersecting;
      cancelAnimationFrame(frame);
      if (visible) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    });
    seen.observe(el);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `show` reads refs alone
  }, [still]);

  // A finger or the mouse carries the row; let go, it runs on a little.
  const drag = useRef<{ x: number; y: number; at: number; v: number; moved: boolean } | null>(null);
  const down = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, v: 0, moved: false };
    held.current = true;
    push.current = 0;
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      d.moved = true;
      row.current?.setPointerCapture(e.pointerId);
    }
    const s = Math.max(1, e.timeStamp - d.at) / 1000;
    d.v = 0.6 * (dx / s) + 0.4 * d.v;
    d.x = e.clientX;
    d.at = e.timeStamp;
    offset.current += dx;
    show();
  };
  const up = (e: ReactPointerEvent) => {
    const d = drag.current;
    held.current = false;
    if (d?.moved && e.timeStamp - d.at < 80) push.current = Math.max(-1800, Math.min(1800, d.v));
    // The click that ends a drag is not a click on the card under it.
    if (d?.moved) window.addEventListener("click", swallow, { capture: true, once: true });
    if (d?.moved) window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 60);
    drag.current = null;
  };

  const slide = (by: number) => {
    // Under the constant drag of 3.5 a push of v runs v / 3.5 px.
    push.current = by * step() * 3.5;
  };
  /** The keyboard reached a card: it is brought to the middle of the screen. */
  const bring = (card: HTMLElement) => {
    const el = row.current;
    if (!el || !card.matches(":focus-visible")) return;
    const [r, c] = [el.getBoundingClientRect(), card.closest("li")!.getBoundingClientRect()];
    if (c.left >= r.left && c.right <= r.right) return;
    offset.current += r.left + r.width / 2 - (c.left + c.width / 2);
    show();
  };

  return (
    <>
      <div
        ref={row}
        role="group"
        aria-label="מוצרים של ספק"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        // The mouse only: a phone goes on "hovering" where it was last tapped.
        onPointerEnter={(e) => (hovered.current = e.pointerType === "mouse")}
        onPointerLeave={() => (hovered.current = false)}
        onDragStart={(e) => e.preventDefault()}
        className="touch-pan-y overflow-clip py-3 select-none md:[mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]"
      >
        <ul ref={line} className="relative flex w-max gap-3.5 ps-5 will-change-transform md:gap-5.5">
          {Array.from({ length: laps }, (_, n) =>
            SUPPLIER_ITEMS.map((item) => (
              <li key={`${item.key}-${n}`} aria-hidden={n > 0 || undefined} className="w-[256px] shrink-0 md:w-[300px]">
                <button
                  type="button"
                  tabIndex={n > 0 ? -1 : undefined}
                  onFocus={(e) => bring(e.currentTarget)}
                  onClick={(e) => setOpen({ item, from: e.currentTarget.getBoundingClientRect() })}
                  className="press relative block aspect-[3/4] w-full cursor-pointer overflow-hidden rounded-lg bg-[#17171b] text-start focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-accent"
                >
                  <Image src={itemPhoto(item.key)} fill sizes="300px" alt="" draggable={false} className="object-cover" style={{ objectPosition: item.focus }} />
                  <span className="absolute inset-x-0 bottom-0 block bg-gradient-to-t from-black/85 via-black/55 to-transparent p-4 pt-20 text-white">
                    <ItemName item={item} />
                    <span className="mt-3 flex h-11 w-fit items-center gap-2 rounded-full bg-[#fffdf8] px-5 text-[14px] font-bold text-[#3b2418]">
                      <Move3d className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />
                      לראות בתלת־ממד
                    </span>
                  </span>
                </button>
              </li>
            )),
          )}
        </ul>
      </div>
      <div className="mx-auto mt-5 flex w-full max-w-[1160px] items-center gap-2 px-5 sm:px-8">
        <button type="button" onClick={() => setStopped((s) => !s)} className={`${rowButton} gap-2 px-5 text-[14px] font-bold motion-reduce:hidden`}>
          {stopped ? <Play className="h-4 w-4 -scale-x-100" strokeWidth={1.8} aria-hidden /> : <Pause className="h-4 w-4" strokeWidth={1.8} aria-hidden />}
          {stopped ? "להמשיך את התנועה" : "לעצור את התנועה"}
        </button>
        <button type="button" aria-label="למוצרים הקודמים" onClick={() => slide(-2)} className={`${rowButton} ms-auto w-11`}>
          <ChevronRight className="h-5 w-5" strokeWidth={1.8} aria-hidden />
        </button>
        <button type="button" aria-label="למוצרים הבאים" onClick={() => slide(2)} className={`${rowButton} w-11`}>
          <ChevronLeft className="h-5 w-5" strokeWidth={1.8} aria-hidden />
        </button>
      </div>
      {open && <ItemWindow {...open} onClose={() => setOpen(null)} />}
    </>
  );
}

const rowButton = "press inline-flex h-11 items-center justify-center rounded-full border border-control-line text-ink transition-colors hover:bg-tray";
const swallow = (e: Event) => {
  e.preventDefault();
  e.stopPropagation();
};

function ItemName({ item, large = false }: { item: SupplierItem; large?: boolean }) {
  return (
    <>
      <span className={`block font-bold ${large ? "text-[1.25rem]" : "text-[1.125rem]"}`}>{item.name}</span>
      <span className="mt-0.5 block text-[0.875rem] text-white/85">
        <span dir="ltr" className="nums">
          {item.size}
        </span>{" "}
        ס״מ
      </span>
    </>
  );
}

const GROW = { duration: 420, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "both" } as const;

/** The card grown into a window: the product's photograph, which gives way to its 3D once that is drawn. */
function ItemWindow({ item, from, onClose }: { item: SupplierItem; from: DOMRect; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const [wanted, setWanted] = useState<"photo" | "room">("room");
  /** The window's own proportions, once it has grown: the room is framed for them. */
  const [build, setBuild] = useState<number | null>(null);
  const [drawn, setDrawn] = useState(false);
  const room = wanted === "room" && drawn;

  const grow = (back: boolean) => {
    const el = panel.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
    const to = el.getBoundingClientRect();
    const small = { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, borderRadius: "22px" };
    const full = { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, borderRadius: "22px" };
    return el.animate(back ? [full, small] : [small, full], { ...GROW, fill: back ? "forwards" : "none" });
  };
  // The room is built only once the card has grown: a phone cannot do both smoothly.
  useLayoutEffect(() => {
    const growing = grow(false);
    const start = () => setBuild(panel.current ? panel.current.clientWidth / Math.max(1, panel.current.clientHeight) : 1);
    if (growing) growing.onfinish = start;
    else start();
    return () => growing?.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the window opens
  }, []);
  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    setWanted("photo");
    const shrinking = grow(true);
    if (shrinking) shrinking.onfinish = onClose;
    else onClose();
  };

  return (
    <RoomFrame label={item.name} onClose={close} className="backdrop:bg-black/65">
      <div className="absolute inset-0" onClick={close} />
      <div ref={panel} className="fixed inset-x-0 bottom-0 h-[min(78dvh,680px)] overflow-hidden rounded-t-lg bg-[#17171b] text-white md:inset-0 md:m-auto md:h-[min(86dvh,760px)] md:w-[min(92vw,860px)] md:rounded-lg">
        {build !== null && (
          <div className="absolute inset-0">
            <ItemScene item={item.key} aspect={build} onDrawn={() => setDrawn(true)} />
          </div>
        )}
        <div className={`absolute inset-0 bg-[#17171b] transition-opacity duration-500 motion-reduce:transition-none ${room ? "pointer-events-none opacity-0" : "opacity-100"}`}>
          {/* The whole photograph, clear of the name above it and the buttons below. */}
          <div className="absolute inset-x-3 top-[84px] bottom-[max(88px,calc(env(safe-area-inset-bottom)+68px))]">
            <Image src={itemPhoto(item.key)} fill sizes="(min-width: 768px) 860px, 100vw" alt={item.name} className="object-contain" />
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 bg-gradient-to-b from-black/75 to-transparent p-5 pb-14">
          <h3>
            <ItemName item={item} large />
          </h3>
          <button
            type="button"
            aria-label="סגירה"
            onClick={close}
            className="press pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#fffdf8] text-[#3b2418] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fffdf8]"
          >
            <X className="h-5 w-5" strokeWidth={2.2} aria-hidden />
          </button>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-[max(20px,env(safe-area-inset-bottom))] flex flex-col items-center gap-3">
          <p role="status" className="rounded-full bg-black/55 px-4 py-1.5 text-[13px] font-semibold empty:hidden">
            {wanted === "photo" ? "" : drawn ? "גוררים כדי לסובב" : "התלת־ממד נבנה, כמה שניות"}
          </p>
          <div role="group" aria-label="מה רואים" className="pointer-events-auto flex rounded-full bg-[#fffdf8] p-1 text-[14px] font-bold text-[#3b2418]">
            {(
              [
                ["photo", "תמונה"],
                ["room", "תלת־ממד"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={wanted === id}
                onClick={() => setWanted(id)}
                className={`flex h-11 items-center rounded-full px-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fffdf8] ${wanted === id ? "bg-[#3b2418] text-white" : "hover:bg-[#f1e7da]"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </RoomFrame>
  );
}
