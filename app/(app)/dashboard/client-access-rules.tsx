"use client";
// "מה אפשר לשנות בסקיצה" (EVE-212, spec 2026-12-28 §4.1): what this event's clients may do on the
// sketch besides moving tables. The rules are lib/client-portal/access.ts; the server cleans whatever
// is sent, and its filter is what holds them, not this window.
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, SlidersHorizontal, X } from "lucide-react";
import { ProductImage } from "@/app/(app)/catalog/product-image";
import { Button } from "@/components/button";
import { Drawer } from "@/components/drawer";
import { SearchInput } from "@/components/search-input";
import { Segmented } from "@/components/segmented";
import { useRoleCan } from "@/components/studio-role-context";
import { Switch } from "@/components/toggle";
import { ClientStartRules } from "./client-start-rules";
import { CATEGORY_BY_ID, CATEGORY_GROUPS } from "@/lib/catalog/categories";
import { CLIENT_OPENABLE, type ClientAccess, type ClientPrices } from "@/lib/client-portal/access";
import { fetchClientAccess, saveClientAccess, type AccessRow, type AccessView } from "@/lib/client-portal/access-actions";

const PRICE_OPTIONS: readonly (readonly [ClientPrices, string])[] = [
  ["off", "בלי מחירים"],
  ["quote", "הצעת המחיר"],
  ["items", "הצעה ופריטים"],
];

/** Past this many rows a category's list is searched rather than read. */
const SEARCH_FROM = 12;

const without = (list: string[], id: string) => list.filter((x) => x !== id);
const isOpen = (row: AccessRow, a: ClientAccess) => (a.openCategories.includes(row.category) ? !a.closedItems.includes(row.id) : a.openItems.includes(row.id));

/** What is open, in one line. */
function summaryOf({ access, rows }: AccessView): string {
  const open = rows.filter((r) => isOpen(r, access)).length;
  const parts = [open === 0 ? "רק השולחנות" : open === 1 ? "השולחנות ופריט אחד" : `השולחנות ו־${open} פריטים`];
  parts.push(access.prices === "off" ? "הצעת המחיר לא מוצגת" : access.prices === "quote" ? "הצעת המחיר מוצגת" : "מחירים מוצגים");
  if (access.start) parts.push(access.start.templates ? (access.start.emptyHall ? "אולם ריק או תבנית" : "אפשר להתחיל מתבנית") : "אפשר להתחיל מאולם ריק");
  return parts.join(" · ");
}

/** The card's row: what is open now, and the window that changes it. */
export function ClientAccessRules({ eventId }: { eventId: string }) {
  const [view, setView] = useState<AccessView | "failed" | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    let live = true;
    fetchClientAccess(eventId)
      .then((v) => live && setView(v))
      .catch(() => live && setView("failed"));
    return () => {
      live = false;
    };
  }, [eventId]);

  return (
    <div className="mt-3 border-t border-border-soft pt-3">
      <h4 className="text-[13px] font-semibold text-ink">מה אפשר לשנות בסקיצה</h4>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="min-w-0 text-[13px] text-ink-soft">{view === null ? "טוען…" : view === "failed" ? "לא ניתן לטעון את ההגדרה" : summaryOf(view)}</p>
        {view && view !== "failed" && (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.8} aria-hidden />
            שינוי
          </Button>
        )}
      </div>
      {editing && view && view !== "failed" && (
        <RulesDrawer
          eventId={eventId}
          view={view}
          onSaved={(access) => {
            setView({ ...view, access });
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

function RulesDrawer({ eventId, view, onSaved, onClose }: { eventId: string; view: AccessView; onSaved: (access: ClientAccess) => void; onClose: () => void }) {
  const [access, setAccess] = useState(view.access);
  const [asDefault, setAsDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const money = useRoleCan("money");
  const groups = useMemo(
    () =>
      CATEGORY_GROUPS.map((g) => ({
        ...g,
        categories: CLIENT_OPENABLE.filter((c) => CATEGORY_BY_ID[c]?.group === g.id)
          .map((id) => ({ id: id as string, rows: view.rows.filter((r) => r.category === id) }))
          .filter((c) => c.rows.length > 0),
      })).filter((g) => g.categories.length > 0),
    [view.rows],
  );

  const setCategory = (id: string, rows: AccessRow[], on: boolean) => {
    const own = new Set(rows.map((r) => r.id));
    setAccess((a) => ({
      ...a,
      openCategories: on ? [...a.openCategories, id] : without(a.openCategories, id),
      // The exceptions of the other state mean nothing in this one.
      openItems: a.openItems.filter((x) => !own.has(x)),
      closedItems: a.closedItems.filter((x) => !own.has(x)),
    }));
  };
  const setRow = (row: AccessRow, on: boolean) =>
    setAccess((a) =>
      a.openCategories.includes(row.category)
        ? { ...a, closedItems: on ? without(a.closedItems, row.id) : [...a.closedItems, row.id] }
        : { ...a, openItems: on ? [...a.openItems, row.id] : without(a.openItems, row.id) },
    );

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await saveClientAccess(eventId, access, asDefault);
      if ("error" in r) setError(r.error);
      else return onSaved(r.access);
    } catch {
      setError("לא ניתן לשמור כרגע. אפשר לנסות שוב.");
    }
    setBusy(false);
  };

  return (
    <Drawer title="מה אפשר לשנות בסקיצה" subtitle="לכל הלקוחות של האירוע שיכולים להציע שינויים" onClose={onClose}>
      <div className="scroll-slim flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
        <section>
          <h3 className="mb-2 text-xs font-semibold text-muted">פריטים</h3>
          <p className="mb-3 text-[13px] leading-relaxed text-ink-soft">השולחנות תמיד פתוחים. פריט פתוח אפשר להוסיף, להחליף, להזיז ולהסיר, וכל שינוי מחכה לאישור שלכם.</p>
          {groups.length === 0 ? (
            <p className="text-[13px] text-muted">עוד אין בקטלוג פריטים שאפשר לפתוח.</p>
          ) : (
            groups.map((g) => (
              <div key={g.id} className="mb-3 last:mb-0">
                <h4 className="mb-1 text-xs font-semibold text-muted">{g.label}</h4>
                <ul className="rounded-lg bg-surface shadow-card">
                  {g.categories.map((c) => (
                    <CategoryRow key={c.id} id={c.id} rows={c.rows} access={access} onCategory={(on) => setCategory(c.id, c.rows, on)} onRow={setRow} />
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>

        <ClientStartRules eventId={eventId} start={access.start} tables={view.tables} sketches={view.sketches} onChange={(start) => setAccess((a) => ({ ...a, start }))} />

        {money && (
          <section>
            <h3 className="mb-2 text-xs font-semibold text-muted">מחירים בפורטל</h3>
            <Segmented label="מחירים בפורטל" hideLabel value={access.prices} options={PRICE_OPTIONS} onChange={(prices) => setAccess((a) => ({ ...a, prices }))} />
            <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
              {access.prices === "off"
                ? "הלקוח לא רואה שום מחיר."
                : access.prices === "quote"
                  ? "הלקוח רואה את הצעת המחיר האחרונה שהנפקתם, כמו שהיא, ויכול לאשר אותה."
                  : "הלקוח רואה את ההצעה ויכול לאשר אותה, וגם את המחיר של כל פריט פתוח ואת השינוי המשוער של מה שהציע."}
            </p>
            {access.prices !== "off" && <p className="mt-1 text-[13px] text-muted">את ההצעה מאשר מי שיכול להציע שינויים. האישור מסמן את האירוע כמאושר, ואתם מקבלים הודעה. עלויות ומלאי לעולם לא מוצגים.</p>}
          </section>
        )}
      </div>
      <footer className="flex shrink-0 flex-col gap-3 border-t border-border bg-surface px-5 py-3.5">
        <div className="flex items-center gap-3">
          <Switch checked={asDefault} onChange={setAsDefault} label="שמירה כברירת מחדל לאירועים הבאים" />
          <span aria-hidden className="text-[13px] text-ink-soft">שמירה כברירת מחדל לאירועים הבאים</span>
        </div>
        {error && (
          <p role="alert" className="text-[13px] font-semibold text-alert-ink">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button onClick={() => void save()} disabled={busy} className="flex-1">
            {busy ? "שומר…" : "שמירה"}
          </Button>
          <Button variant="outline" onClick={onClose}>
            ביטול
          </Button>
        </div>
      </footer>
    </Drawer>
  );
}

function CategoryRow({ id, rows, access, onCategory, onRow }: { id: string; rows: AccessRow[]; access: ClientAccess; onCategory: (on: boolean) => void; onRow: (row: AccessRow, on: boolean) => void }) {
  const [unfolded, setUnfolded] = useState(false);
  const [query, setQuery] = useState("");
  const label = CATEGORY_BY_ID[id]?.label ?? "";
  const on = access.openCategories.includes(id);
  const exceptions = rows.filter((r) => isOpen(r, access) !== on);
  const shown = rows.filter((r) => !query.trim() || r.name.includes(query.trim()));
  const Chevron = unfolded ? ChevronUp : ChevronDown;
  return (
    <li className="border-t border-border-soft px-4 py-3 first:border-t-0">
      <div className="flex items-center gap-3">
        <Switch checked={on} onChange={onCategory} label={`${label} · ${rows.length}`} />
        <span aria-hidden className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
          {label} <span className="nums font-normal text-muted">· {rows.length}</span>
        </span>
        <button
          type="button"
          aria-expanded={unfolded}
          onClick={() => setUnfolded((v) => !v)}
          className="inline-flex shrink-0 items-center gap-1 rounded-sm px-2 py-1 text-[13px] font-semibold text-accent-deep hover:bg-accent-tint"
        >
          פריטים מסוימים
          <Chevron className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
        </button>
      </div>
      {!unfolded && exceptions.length > 0 && (
        <ul className="mt-2 flex flex-wrap items-center gap-1.5" aria-label={on ? "פריטים סגורים" : "פריטים פתוחים"}>
          <li className="text-xs text-muted">{on ? "חוץ מ:" : "רק:"}</li>
          {exceptions.map((r) => (
            <li key={r.id} className="inline-flex max-w-full items-center gap-1 rounded-pill border border-border bg-canvas py-0.5 ps-2.5 pe-1 text-xs text-ink">
              <span className="truncate">{r.name}</span>
              <button type="button" aria-label={on ? `לפתוח שוב: ${r.name}` : `לסגור: ${r.name}`} onClick={() => onRow(r, on)} className="rounded-full p-0.5 text-muted hover:bg-inset hover:text-ink">
                <X className="h-3 w-3" strokeWidth={2} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {unfolded && (
        <div className="mt-2">
          {rows.length > SEARCH_FROM && <SearchInput value={query} onChange={setQuery} aria-label={`חיפוש ב${label}`} placeholder="חיפוש פריט" className="mb-2" />}
          <ul className="flex flex-col gap-0.5">
            {shown.map((r) => (
              <li key={r.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 hover:bg-inset">
                  <input type="checkbox" checked={isOpen(r, access)} onChange={(e) => onRow(r, e.target.checked)} className="h-4 w-4 shrink-0 accent-[var(--color-accent)]" />
                  <span className="h-9 w-9 shrink-0 overflow-hidden rounded-sm bg-inset">
                    <ProductImage product={r} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{r.name}</span>
                </label>
              </li>
            ))}
            {shown.length === 0 && <li className="px-2 text-[13px] text-muted">לא נמצא פריט כזה</li>}
          </ul>
        </div>
      )}
    </li>
  );
}
