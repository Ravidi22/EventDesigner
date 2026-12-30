"use client";
// "התחלה משלהם" (EVE-212, spec 2026-12-28 §4.1): what the clients may start a proposal from besides this
// sketch. The layouts under it are worked out here, on this event's plan and guests, by the function the
// client's own screen runs (lib/client-portal/layouts.ts), so what is offered is what is seen.
import { useEffect, useMemo, useState } from "react";
import { LayoutCard } from "@/components/layout-card";
import { NumberField } from "@/components/number-field";
import { Segmented } from "@/components/segmented";
import { TagToggle } from "@/components/tag-toggle";
import { Switch } from "@/components/toggle";
import { LAYOUT_GAPS, LAYOUT_STYLES, type ClientStart, type TemplateOffer } from "@/lib/client-portal/access";
import { fetchStartPreview, type AccessRow, type StartPreview } from "@/lib/client-portal/access-actions";
import { lacksLongTable, LAYOUT_STYLE_LABEL, startLayouts, startRoom } from "@/lib/client-portal/layouts";
import { useCatalog } from "@/lib/catalog/use-catalog";
import { eventPlan } from "@/lib/events/plan";

const NOTHING: ClientStart = { emptyHall: false, templates: null };
const FIRST_OFFER: TemplateOffer = { styles: ["grid", "staggered"], tableIds: [], gapMm: 1500, reserve: 0, savedSketchIds: [] };
/** Six is what the server keeps (access.ts cleanStart). */
const MOST_TABLES = 6;
const GAP_OPTIONS = LAYOUT_GAPS.map((mm) => [String(mm), `${mm / 10} ס״מ`] as const);

export function ClientStartRules({ eventId, start, tables, sketches, onChange }: { eventId: string; start: ClientStart | null; tables: AccessRow[]; sketches: { id: string; name: string }[]; onChange: (start: ClientStart | null) => void }) {
  const now = start ?? NOTHING;
  // An offer switched off and on again in one sitting comes back as it was.
  const [last, setLast] = useState(now.templates ?? FIRST_OFFER);
  const set = (more: Partial<ClientStart>) => {
    const next = { ...now, ...more };
    if (next.templates) setLast(next.templates);
    onChange(next.emptyHall || next.templates ? next : null);
  };
  const offer = now.templates;
  const change = (more: Partial<TemplateOffer>) => offer && set({ templates: { ...offer, ...more } });
  const flip = <T,>(list: readonly T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold text-muted">התחלה משלהם</h3>
      <p className="mb-3 text-[13px] leading-relaxed text-ink-soft">תמיד אפשר להתחיל מהסקיצה שלכם. כאן אפשר להציע גם:</p>
      <div className="rounded-lg bg-surface px-4 shadow-card">
        <div className="flex items-center gap-3 py-3">
          <Switch checked={now.emptyHall} onChange={(emptyHall) => set({ emptyHall })} label="מאולם ריק" />
          <span aria-hidden className="text-sm font-semibold text-ink">
            מאולם ריק
          </span>
        </div>
        <div className="border-t border-border-soft py-3">
          <div className="flex items-center gap-3">
            <Switch checked={!!offer} onChange={(on) => set({ templates: on ? last : null })} label="מתבנית" />
            <span aria-hidden className="text-sm font-semibold text-ink">
              מתבנית
            </span>
          </div>
          {offer && (
            <div className="mt-4 flex flex-col gap-4">
              <Chips label="סידורים">
                {LAYOUT_STYLES.map((s) => (
                  <TagToggle
                    key={s}
                    active={offer.styles.includes(s)}
                    disabled={s === "saved" && sketches.length === 0 && !offer.styles.includes(s)}
                    title={s === "saved" && sketches.length === 0 ? "אין סקיצות שמורות של המקום הזה" : undefined}
                    onClick={() => change({ styles: LAYOUT_STYLES.filter((x) => flip(offer.styles, s).includes(x)) })}
                  >
                    {LAYOUT_STYLE_LABEL[s]}
                  </TagToggle>
                ))}
              </Chips>
              {offer.styles.includes("saved") && sketches.length > 0 && (
                <Chips label="אילו סקיצות שמורות" hint="רק השולחנות עוברים, בלי העיצוב ובלי פרטי האירוע.">
                  {sketches.map((s) => (
                    <TagToggle key={s.id} active={offer.savedSketchIds.includes(s.id)} onClick={() => change({ savedSketchIds: flip(offer.savedSketchIds, s.id) })}>
                      {s.name}
                    </TagToggle>
                  ))}
                </Chips>
              )}
              {tables.length > 0 && (
                <Chips label="שולחנות" hint={offer.tableIds.length === 0 ? "בלי בחירה: השולחן הנפוץ בסקיצה." : undefined}>
                  {tables.map((t) => (
                    <TagToggle
                      key={t.id}
                      active={offer.tableIds.includes(t.id)}
                      disabled={!offer.tableIds.includes(t.id) && offer.tableIds.length >= MOST_TABLES}
                      title={!offer.tableIds.includes(t.id) && offer.tableIds.length >= MOST_TABLES ? `עד ${MOST_TABLES} סוגים` : undefined}
                      onClick={() => change({ tableIds: flip(offer.tableIds, t.id) })}
                    >
                      {t.name}
                    </TagToggle>
                  ))}
                </Chips>
              )}
              <Segmented label="מרווח בין שולחנות (משפה לשפה)" value={String(offer.gapMm)} options={GAP_OPTIONS} onChange={(mm) => change({ gapMm: Number(mm) })} />
              <NumberField label="שולחנות רזרבה" value={offer.reserve} min={0} max={10} decimals={0} onChange={(reserve) => change({ reserve })} />
              <Preview eventId={eventId} offer={offer} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Chips({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <h4 className="mb-1.5 text-[13px] font-semibold text-ink">{label}</h4>
      <div className="flex flex-wrap gap-1.5">{children}</div>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** What the clients would be shown now, on this event. */
function Preview({ eventId, offer }: { eventId: string; offer: TemplateOffer }) {
  const { products, ready, error } = useCatalog();
  const [read, setRead] = useState<StartPreview | "failed" | null>(null);
  useEffect(() => {
    let live = true;
    fetchStartPreview(eventId)
      .then((r) => live && setRead(r))
      .catch(() => live && setRead("failed"));
    return () => {
      live = false;
    };
  }, [eventId]);
  const shown = useMemo(() => {
    if (!ready || !read || read === "failed") return null;
    const plan = eventPlan({ venueId: read.venueId ?? undefined, zoneIds: read.zoneIds }, read.geometry);
    let n = 0;
    const src = { offer, plan, base: read.base, products, guests: read.guests, saved: read.saved, newId: () => `layout-${++n}` };
    return { zones: plan.zones.length, room: startRoom(plan, read.base), layouts: startLayouts(src), noLong: lacksLongTable(src), noVenue: offer.styles.includes("venue") && plan.layoutTables.length === 0 };
  }, [ready, read, products, offer]);
  if (read === "failed" || error) return <p className="text-[13px] text-muted">לא ניתן להציג את הסידורים כרגע.</p>;
  if (!shown || !read) return <p className="text-[13px] text-muted">טוען…</p>;
  const note = !shown.zones
    ? "כדי להציג סידורים צריך לבחור לאירוע מקום ואזור."
    : offer.styles.length === 0
      ? "לא נבחר סידור, ולכן ללקוח לא תוצע תבנית."
      : shown.layouts.length === 0
        ? "אין סידור שמתאים למקום ולשולחנות שנבחרו."
        : null;
  return (
    <div>
      <h4 className="text-[13px] font-semibold text-ink">מה יוצג ללקוח</h4>
      <p className="mt-1 text-xs text-muted">{read.guests ? `לפי ⁦${read.guests}⁩ אורחים. כשהמספר משתנה, גם הסידורים.` : "עוד אין מספר אורחים, ולכן מונחים כמה שולחנות שנכנסים."}</p>
      {note && <p className="mt-2 text-[13px] text-ink-soft">{note}</p>}
      {shown.noLong && <p className="mt-2 text-[13px] text-ink-soft">שורות ארוכות צריכות שולחן מלבני.</p>}
      {shown.noVenue && shown.zones > 0 && <p className="mt-2 text-[13px] text-ink-soft">בתוכנית של המקום אין שולחנות באזור של האירוע.</p>}
      <div className="mt-3 grid grid-cols-2 gap-3">
        {shown.layouts.map((l) => (
          <LayoutCard key={l.key} layout={l} room={shown.room} />
        ))}
      </div>
    </div>
  );
}
