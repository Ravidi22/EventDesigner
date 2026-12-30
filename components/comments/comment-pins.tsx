"use client";
// The pins on the plan (EVE-212): a numbered chip for each thread, in the canvas's `pressOverlay`, so a
// chip is pressed and everything beside it is still the canvas's. While a pin is being placed, the whole
// plan is one press.
import { useRef } from "react";
import { MessageSquarePlus } from "lucide-react";
import { placementFootprint, tableUnder } from "@/components/footprint-shape";
import type { CanvasLayerContext } from "@/components/plan-canvas";
import { Tooltip } from "@/components/tooltip";
import { anchorOn, pinPoint } from "@/lib/comments/pins";
import type { CommentThread } from "@/lib/comments/types";
import type { DesignDocumentContent, Point } from "@/lib/design-document/types";
import { footprintBounds } from "@/lib/studio/footprint";
import { toLocalFrame } from "@/lib/studio/geometry";
import type { Comments } from "./use-comments";

/** What a pin dropped here is dropped on: a table, else the smallest thing on the floor under it. */
function thingUnder(doc: DesignDocumentContent, at: Point): { kind: "table" | "placement"; id: string } | null {
  const table = tableUnder(doc.tables, at);
  if (table) return { kind: "table", id: table.id };
  let best: { id: string; area: number } | null = null;
  for (const p of doc.placements) {
    if (p.tableId || p.layer !== "floor") continue;
    const box = footprintBounds(placementFootprint(p));
    const scale = p.scale || 1;
    const local = toLocalFrame(at, p.position, p.rotation);
    const area = box.w * box.h;
    if (Math.abs(local.x) <= (box.w * scale) / 2 && Math.abs(local.y) <= (box.h * scale) / 2 && (!best || area < best.area)) best = { id: p.id, area };
  }
  return best && { kind: "placement", id: best.id };
}

const R = 13;

export function CommentPins({ comments, doc, ctx }: { comments: Comments; doc: DesignDocumentContent; ctx: Pick<CanvasLayerContext, "mm" | "clientToMm"> }) {
  const { threads, view, placing } = comments;
  /** Where the press under way began: a finger that moved the plan has not chosen a spot. */
  const down = useRef<{ x: number; y: number } | null>(null);
  const openId = view.kind === "thread" ? view.id : null;
  // The open one last, so nothing lies over it; the resolved ones under the rest.
  const drawn = [...(threads ?? [])].sort((a, b) => rank(a, openId) - rank(b, openId));
  return (
    <g>
      {drawn.map((t) => (
        <Pin key={t.id} thread={t} at={pinPoint(t.anchor, doc).at} open={t.id === openId} mm={ctx.mm} onOpen={() => comments.show({ kind: "thread", id: t.id })} />
      ))}
      {view.kind === "new" && (
        <g data-comment-pin="new">
          <Chip at={pinPoint(view.anchor, doc).at} mm={ctx.mm} fill="var(--color-cta)" ink="var(--color-on-cta)" ring text="+" />
        </g>
      )}
      {placing && (
        <rect
          data-comment-place
          x={-1e7}
          y={-1e7}
          width={2e7}
          height={2e7}
          fill="transparent"
          className="cursor-crosshair"
          onPointerDown={(e) => {
            // A finger may still pan and pinch on the way to the spot; a mouse's press is the pin.
            if (e.button === 0 && e.pointerType === "mouse") e.stopPropagation();
            down.current = { x: e.clientX, y: e.clientY };
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (down.current && Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 8) return;
            const at = ctx.clientToMm(e.clientX, e.clientY);
            comments.placed(anchorOn(at, thingUnder(doc, at), doc));
          }}
        />
      )}
    </g>
  );
}

const rank = (t: CommentThread, openId: string | null) => (t.id === openId ? 2 : t.resolvedAt ? 0 : 1);

function Pin({ thread, at, open, mm, onOpen }: { thread: CommentThread; at: Point; open: boolean; mm: (px: number) => number; onOpen: () => void }) {
  const done = !!thread.resolvedAt;
  return (
    <g
      role="button"
      tabIndex={0}
      data-comment-pin={thread.number}
      aria-label={`תגובה ${thread.number}${done ? ", נפתרה" : ""}`}
      aria-pressed={open}
      className="group cursor-pointer outline-none [pointer-events:all]"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        e.stopPropagation();
        onOpen();
      }}
    >
      {/* A finger's width round a chip half as wide. */}
      <circle cx={at.x} cy={at.y - mm(R)} r={mm(22)} fill="transparent" />
      <Chip at={at} mm={mm} fill={done ? "var(--color-surface)" : "var(--color-cta)"} ink={done ? "var(--color-ink)" : "var(--color-on-cta)"} ring={open} text={String(thread.number)} />
    </g>
  );
}

/** The chip stands ON its spot: a drop whose tip is the point it speaks of. */
function Chip({ at, mm, fill, ink, ring, text }: { at: Point; mm: (px: number) => number; fill: string; ink: string; ring?: boolean; text: string }) {
  const r = mm(R);
  const cy = at.y - r * 1.35;
  const d = `M ${at.x} ${at.y} L ${at.x - r * 0.62} ${cy + r * 0.78} A ${r} ${r} 0 1 1 ${at.x + r * 0.62} ${cy + r * 0.78} Z`;
  return (
    <g pointerEvents="none">
      {ring && <path d={d} fill="none" stroke="var(--color-accent)" strokeWidth={8} strokeOpacity={0.35} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      <path d={d} fill={fill} stroke="var(--color-ink)" strokeWidth={1.25} strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="group-focus-visible:[stroke-width:4px]" />
      <text x={at.x} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={mm(text.length > 2 ? 10 : 12.5)} fontWeight={700} fill={ink} className="nums">
        {text}
      </text>
    </g>
  );
}

/** The button that puts the pins up, for a canvas's own strip or bar. */
export function CommentsButton({ comments, className = "" }: { comments: Comments; className?: string }) {
  const { on, waiting, toggle } = comments;
  return (
    <Tooltip label={on ? "הסתרת התגובות" : "תגובות על הסקיצה"}>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={on}
        className={"inline-flex h-8 items-center gap-1.5 rounded-sm px-2.5 text-[13px] font-bold transition-colors " + (on ? "bg-accent-wash text-accent-deep" : "text-accent hover:bg-accent-tint") + " " + className}
      >
        <MessageSquarePlus className="h-4 w-4" strokeWidth={2} aria-hidden />
        תגובות
        {waiting > 0 && <span className="nums">({waiting})</span>}
      </button>
    </Tooltip>
  );
}
