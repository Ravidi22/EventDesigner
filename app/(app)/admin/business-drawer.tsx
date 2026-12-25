"use client";
// One business, opened from the עסקים table (EVE-41, the Business board): "צפייה כעסק" (a read-only
// view of the real app as its owner sees it, the drawer's one filled button), its activity, its halls,
// its people, its storage (counted from the bucket when the drawer opens, D3), and stopping it —
// which is stopping each of its people (DECIDE 4a).
import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Eye } from "lucide-react";
import { Drawer } from "@/components/drawer";
import { Button } from "@/components/button";
import { StatusChip } from "@/components/status-chip";
import { fetchBusiness, fetchStorage, restorePerson, startView } from "@/lib/admin/actions";
import { KIND_WORD, ROLE_WORD, VIEW_MINUTES, drawsHalls, formatBytes, lastSeenLabel } from "@/lib/admin/rules";
import type { BusinessDetail, PersonRow, StorageUse } from "@/lib/admin/types";
import { DisableDialog, type DisableTarget } from "./disable-dialog";

const fullDate = (iso: string) => new Date(iso).toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Asia/Jerusalem" });
/** "לפני שעה", "אתמול", "ב־22.12" — a relative day, or a date after ב־. */
const when = (iso: string) => {
  const label = lastSeenLabel(iso);
  return /^\d/.test(label) ? `ב־${label}` : label;
};
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });

function Section({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-md bg-surface px-5 py-4">
      <h3 className="text-[15px] font-bold text-ink">{title}</h3>
      {children}
    </section>
  );
}

function Tile({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="rounded-sm border border-inset-border bg-inset px-3 py-2.5">
      <div className="nums text-[22px] font-bold leading-tight text-ink">{value}</div>
      <div className="text-[13px] text-ink-soft">{label}</div>
    </div>
  );
}

/** A person's line in the drawer: who, and the one fact that matters most about them now. */
function PersonLine({ p }: { p: PersonRow }) {
  const fact = p.disabledAt ? (
    <StatusChip tone="alert">מושבת</StatusChip>
  ) : p.invited ? (
    <StatusChip tone="warn">הזמנה ממתינה</StatusChip>
  ) : !p.verified ? (
    <StatusChip tone="warn">בהמתנה לאימות</StatusChip>
  ) : (
    <span className="text-ink-soft">{lastSeenLabel(p.lastSeenAt)}</span>
  );
  return (
    <li className="flex items-center justify-between gap-2 border-b border-border-soft py-2 text-sm last:border-0">
      <span className="min-w-0 truncate">
        <b className="font-semibold">{p.name || p.email}</b> · {p.role ? ROLE_WORD[p.role] : ""}
      </span>
      {fact}
    </li>
  );
}

export function BusinessDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [detail, setDetail] = useState<BusinessDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [storage, setStorage] = useState<{ use: StorageUse; at: number } | { error: string } | "counting" | null>(null);
  const [asking, setAsking] = useState<DisableTarget | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [viewRefused, setViewRefused] = useState<string | null>(null);
  const [opening, startOpening] = useTransition();
  // On success the action redirects into the business; only a refusal comes back.
  const view = () =>
    startOpening(async () => {
      setViewRefused(null);
      try {
        const r = await startView({ id });
        if (r && "error" in r) setViewRefused(r.error);
      } catch {
        setViewRefused("לא ניתן לפתוח צפייה כרגע. נסו שוב.");
      }
    });

  const load = useCallback(async () => {
    try {
      const d = await fetchBusiness({ id });
      if ("error" in d) setError(d.error);
      else setDetail(d);
    } catch {
      setError("לא ניתן לפתוח את העסק כרגע.");
    }
  }, [id]);

  const count = useCallback(async () => {
    setStorage("counting");
    try {
      const r = await fetchStorage({ id });
      setStorage("error" in r ? r : { use: r, at: Date.now() });
    } catch {
      setStorage({ error: "לא ניתן לחשב את האחסון כרגע. נסו שוב." });
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the drawer reads its business and counts its storage when it opens (D3); both answers land in state
    void load();
    void count();
  }, [load, count]);

  const b = detail?.business;
  // Everyone the operator may stop: not their own account, not another operator's, not already stopped.
  const stoppable = detail ? detail.people.filter((p) => !p.isSelf && !p.isOperator && !p.disabledAt) : [];
  const stopped = detail ? detail.people.filter((p) => !!p.disabledAt) : [];

  const restoreAll = async () => {
    setBusy(true);
    setNote(null);
    let failed = 0;
    for (const p of stopped) {
      try {
        const r = await restorePerson({ userId: p.id });
        if ("error" in r) failed++;
      } catch {
        failed++;
      }
    }
    setBusy(false);
    setNote(failed ? "חלק מהאנשים לא הוחזרו. נסו שוב." : "כל האנשים בעסק הוחזרו.");
    await load();
    onChanged();
  };

  return (
    <Drawer
      title={b?.name ?? (error ? "עסק" : "טוען…")}
      subtitle={b ? `${KIND_WORD[b.kind]} · נרשם ב־${fullDate(b.signedUpAt)}` : undefined}
      closeLabel={b ? `סגירת פרטי ${b.name}` : "סגירה"}
      onClose={onClose}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 pb-6 pt-4">
        {error && (
          <p role="alert" className="text-[13px] font-medium text-alert-ink">
            {error}
          </p>
        )}
        {detail && b && (
          <>
            {!detail.isOperatorsOwn && (
              <section className="flex flex-col gap-2 rounded-md bg-surface px-5 py-4">
                {b.state === "closed" ? (
                  <p className="text-[13px] text-ink-soft">העסק סגור, ולכן אין בו צפייה.</p>
                ) : (
                  <>
                    <Button className="self-start" icon={<Eye className="h-4 w-4 text-accent" strokeWidth={1.8} />} disabled={opening} onClick={view}>
                      {opening ? "פותחים…" : "צפייה כעסק"}
                    </Button>
                    <p className="text-[13px] text-ink-soft">
                      קריאה בלבד, עד {VIEW_MINUTES} דקות, כפי שהבעלים רואים את העסק. כל שינוי חסום, והצפייה נרשמת ביומן הפעולות של העסק.
                    </p>
                  </>
                )}
                {viewRefused && (
                  <p role="alert" className="text-[13px] font-medium text-alert-ink">
                    {viewRefused}
                  </p>
                )}
              </section>
            )}

            <Section title="פעילות">
              <div className="grid grid-cols-4 gap-2">
                <Tile value={drawsHalls(b.kind) ? b.hallsDrawn : "—"} label="אולמות משורטטים" />
                <Tile value={drawsHalls(b.kind) ? b.events : "—"} label="אירועים" />
                <Tile value={b.products} label="פריטי קטלוג" />
                <Tile value={detail.billingDocuments} label="מסמכי חיוב" />
              </div>
              <ul className="flex flex-col gap-1 text-sm text-ink-soft">
                {detail.hallsList.map((h) => (
                  <li key={h.id}>
                    {h.name}: {h.walls > 0 ? `${h.walls === 1 ? "קיר אחד" : `${h.walls} קירות`}${h.updatedAt ? `, שורטט ${when(h.updatedAt)}` : ""}` : "טרם שורטט"}
                  </li>
                ))}
                {drawsHalls(b.kind) && detail.hallsList.length === 0 && <li>עוד לא נוסף אולם.</li>}
                <li>שינוי אחרון בעיצוב: {detail.lastDesignAt ? dateTime(detail.lastDesignAt) : "אין עדיין"}</li>
                <li>פעילות אחרונה: {lastSeenLabel(b.lastSeenAt)}</li>
              </ul>
            </Section>

            <Section
              title={
                <>
                  אנשים <span className="font-normal text-ink-soft">({detail.people.length})</span>
                </>
              }
            >
              <ul className="flex flex-col">
                {detail.people.map((p) => (
                  <PersonLine key={p.id} p={p} />
                ))}
              </ul>
              <Link href={`/admin/people?q=${encodeURIComponent(b.name)}`} className="self-start text-sm font-semibold text-accent hover:underline">
                כל האנשים בעסק בלשונית אנשים
              </Link>
            </Section>

            <section className="flex items-center justify-between gap-3 rounded-md bg-surface px-5 py-4">
              <div>
                <h3 className="text-[15px] font-bold text-ink">אחסון</h3>
                <div className="nums mt-0.5 text-sm text-ink-soft" aria-live="polite">
                  {storage === "counting" || storage === null ? (
                    "מחשב…"
                  ) : "error" in storage ? (
                    <span className="text-alert-ink">{storage.error}</span>
                  ) : (
                    <>
                      <b className="text-[17px] text-ink">{formatBytes(storage.use.bytes)}</b> · {storage.use.files} קבצים · חושב לפני רגע
                    </>
                  )}
                </div>
              </div>
              <Button size="sm" variant="outline" disabled={storage === "counting"} onClick={() => void count()}>
                חישוב מחדש
              </Button>
            </section>

            {!detail.isOperatorsOwn && (stoppable.length > 0 || stopped.length > 0) && (
              <Section title="עצירת העסק">
                {stoppable.length > 0 ? (
                  <>
                    <p className="text-[13px] text-ink-soft">
                      {stoppable.length === 1 ? "האדם בעסק יתנתק" : `כל ${stoppable.length} האנשים בעסק יתנתקו`} מכל מכשיר ולא יוכלו להיכנס עד שתחזירו אותם. שום דבר לא נמחק.
                    </p>
                    <button
                      type="button"
                      onClick={() => setAsking({ kind: "business", name: b.name, people: stoppable })}
                      className="-ms-3.5 inline-flex h-9 items-center self-start rounded-pill px-3.5 text-sm font-semibold text-alert-ink transition-colors hover:bg-alert-tint"
                    >
                      השבתת כל האנשים בעסק
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-[13px] text-ink-soft">כל האנשים בעסק מושבתים. החזרה מחזירה להם את הכניסה, ושום דבר לא נמחק בינתיים.</p>
                    <Button size="sm" variant="outline" className="self-start" disabled={busy} onClick={() => void restoreAll()}>
                      {busy ? "מחזירים…" : "החזרת כל האנשים בעסק"}
                    </Button>
                  </>
                )}
                {note && (
                  <p role="status" className="text-[13px] text-ink-soft">
                    {note}
                  </p>
                )}
              </Section>
            )}
          </>
        )}
      </div>
      <DisableDialog
        target={asking}
        onClose={() => setAsking(null)}
        onDone={async ({ done, error: refused }) => {
          setNote(refused ? `הושבתו ${done}. ${refused}` : done === 1 ? "האדם הושבת." : `הושבתו ${done} אנשים.`);
          await load();
          onChanged();
        }}
      />
    </Drawer>
  );
}
