"use client";
// "מאיפה להתחיל?" (EVE-212, spec 2026-12-28 §4.2): the studio's sketch, the hall with no tables in it, or
// one of the layouts the studio offered. Shown only when the studio offers more than its own sketch.
// Whatever is picked is a proposal like any other, and nothing of the studio's changes.
import { useMemo } from "react";
import { DoorOpen, Map as MapIcon, type LucideIcon } from "lucide-react";
import { Drawer } from "@/components/drawer";
import { LayoutCard } from "@/components/layout-card";
import type { Product } from "@/lib/catalog/types";
import { startLayouts, startRoom } from "@/lib/client-portal/layouts";
import type { StartOffer } from "@/lib/client-portal/types";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { EventPlan } from "@/lib/events/plan";

/** What was picked. A layout by its key: it is laid again on the drawing the proposal opens on. */
export type StartPick = "studio" | "empty" | { layout: string };

export function StartChoice({
  offer,
  plan,
  base,
  products,
  busy,
  error,
  onPick,
  onClose,
}: {
  offer: StartOffer;
  plan: EventPlan;
  base: DesignDocumentContent;
  products: readonly Product[];
  busy: boolean;
  error: string | null;
  onPick: (pick: StartPick) => void;
  onClose: () => void;
}) {
  const { templates, guests, saved } = offer;
  const layouts = useMemo(() => {
    let n = 0;
    return templates ? startLayouts({ offer: templates, plan, base, products, guests, saved, newId: () => `layout-${++n}` }) : [];
  }, [templates, plan, base, products, guests, saved]);
  const room = useMemo(() => startRoom(plan, base), [plan, base]);
  return (
    <Drawer title="מאיפה להתחיל?" subtitle={busy ? "מכינים את הסקיצה לעריכה…" : "הסקיצה של הסטודיו לא משתנה עד שהוא מאשר"} onClose={onClose}>
      <div className="scroll-slim flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-5">
        {error && (
          <p role="alert" className="text-[13px] font-semibold text-alert-ink">
            {error}
          </p>
        )}
        <Way icon={MapIcon} title="מהסקיצה של הסטודיו" body="להזיז, להוסיף ולהסיר ממה שכבר מונח" disabled={busy} onClick={() => onPick("studio")} />
        {offer.emptyHall && <Way icon={DoorOpen} title="מאולם ריק" body="בלי השולחנות והפריטים שפתוחים לכם. מניחים אותם אחד אחד" disabled={busy} onClick={() => onPick("empty")} />}
        {templates && (
          <section className="mt-2">
            <h3 className="text-sm font-bold text-ink">מתבנית</h3>
            <p className="mt-1 mb-3 text-[13px] text-muted">
              {layouts.length === 0 ? "אין כרגע סידור שמתאים למקום הזה." : guests ? `סידורים מוכנים ל־⁦${guests}⁩ אורחים. אחרי הבחירה אפשר לשנות כל שולחן.` : "סידורים מוכנים. אחרי הבחירה אפשר לשנות כל שולחן."}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {layouts.map((l) => (
                <LayoutCard key={l.key} layout={l} room={room} disabled={busy} onPick={() => onPick({ layout: l.key })} />
              ))}
            </div>
          </section>
        )}
      </div>
    </Drawer>
  );
}

function Way({ icon: Icon, title, body, disabled, onClick }: { icon: LucideIcon; title: string; body: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 rounded-md border border-border bg-surface p-3.5 text-start transition-colors hover:border-accent-line hover:bg-accent-tint disabled:opacity-50"
    >
      <Icon className="h-5 w-5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="block text-[13px] text-muted">{body}</span>
      </span>
    </button>
  );
}
