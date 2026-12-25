"use client";
// The operator's waitlist desk (/admin/access, the רשימת המתנה tab of /admin since EVE-41; lib/access/actions.ts). One column: the switch, the
// people waiting with "אישור", the people let in lately with the WhatsApp message that tells them.
import { useState, useTransition } from "react";
import { DoorOpen, MessageCircle } from "lucide-react";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { segmentClass, segmentFrameClass } from "@/components/segmented";
import { approveAccess, fetchAccessAdmin, setWaitlistOpen, type AccessAdmin, type AccessRow } from "@/lib/access/actions";
import type { OrgKind } from "@/lib/auth/kinds";
import { AdminTabs } from "../admin-frame";

const KIND_WORD: Record<OrgKind, string> = { studio: "מעצב/ת אירועים", supplier: "ספק", venue: "אולם / מתחם" };

const when = (iso: string) =>
  new Date(iso).toLocaleString("he-IL", { day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit" });

export function AccessScreen({ initial }: { initial: AccessAdmin }) {
  const [data, setData] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [askOpen, setAskOpen] = useState(false);

  const reload = async () => setData(await fetchAccessAdmin());

  const approve = (row: AccessRow) => {
    setError(null);
    setBusyId(row.userId);
    startTransition(async () => {
      try {
        const r = await approveAccess(row.userId);
        if ("error" in r) setError(r.error);
        await reload();
      } catch {
        setError("לא ניתן לאשר כרגע. נסו שוב.");
      } finally {
        setBusyId(null);
      }
    });
  };

  const switchTo = (open: boolean) => {
    setError(null);
    startTransition(async () => {
      try {
        await setWaitlistOpen(open);
        await reload();
      } catch {
        setError("לא ניתן לשנות כרגע. נסו שוב.");
      }
    });
  };

  return (
    <>
      <AdminTabs active="access" />
      <div className="flex max-w-4xl flex-col gap-6">
        <section className="flex flex-col gap-3 rounded-md border border-border bg-surface p-5 shadow-floating">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent-tint text-accent">
              <DoorOpen className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink">מי נכנס ל־Eve</h2>
              <p className="text-[13px] text-muted">
                {!data.armed
                  ? "רשימת ההמתנה כבויה בסביבה הזו (ACCESS_WAITLIST לא מוגדר) - מי שנרשם פותח עסק מיד."
                  : data.open
                    ? "פתוח לכולם: מי שנרשם פותח עסק מיד."
                    : "רשימת המתנה: מי שנרשם מחכה לאישור. מי שהוזמן על ידי עסק קיים נכנס בלי לחכות."}
              </p>
            </div>
          </div>
          {data.armed && (
            <div role="group" aria-label="מצב ההרשמה" className={`${segmentFrameClass(false)} self-start`}>
              <button
                type="button"
                aria-pressed={!data.open}
                disabled={pending}
                onClick={() => data.open && switchTo(false)}
                className={`${segmentClass(!data.open, false)} whitespace-nowrap`}
              >
                רשימת המתנה
              </button>
              <button
                type="button"
                aria-pressed={data.open}
                disabled={pending}
                onClick={() => !data.open && setAskOpen(true)}
                className={`${segmentClass(data.open, false)} whitespace-nowrap`}
              >
                פתוח לכולם
              </button>
            </div>
          )}
        </section>

        {error && (
          <p role="alert" className="text-[13px] font-medium text-alert-ink">
            {error}
          </p>
        )}

        <section className="flex flex-col gap-2">
          <h3 className="text-[13px] font-semibold text-muted">ממתינים ({data.waiting.length})</h3>
          {data.waiting.length === 0 ? (
            <p className="rounded-md border border-inset-border bg-inset px-4 py-3 text-[13px] text-ink-soft">אין כרגע בקשות שממתינות.</p>
          ) : (
            <ul className="overflow-hidden rounded-md border border-border bg-surface">
              {data.waiting.map((r) => (
                <li key={r.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border-soft px-4 py-3 last:border-0">
                  <Person row={r} />
                  <span className="nums text-[13px] text-muted">{when(r.requestedAt)}</span>
                  <Button size="sm" onClick={() => approve(r)} disabled={pending} aria-busy={busyId === r.userId}>
                    {busyId === r.userId ? "פותחים…" : "אישור"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {data.approved.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="text-[13px] font-semibold text-muted">אושרו לאחרונה</h3>
            <ul className="overflow-hidden rounded-md border border-border bg-surface">
              {data.approved.map((r) => (
                <li key={r.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border-soft px-4 py-3 last:border-0">
                  <Person row={r} />
                  <span className="nums text-[13px] text-muted">אושר {when(r.approvedAt!)}</span>
                  {r.whatsapp ? (
                    <a
                      href={r.whatsapp}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent hover:underline"
                    >
                      <MessageCircle className="h-4 w-4" strokeWidth={1.6} aria-hidden />
                      הודעה בוואטסאפ
                    </a>
                  ) : (
                    <span className="text-[13px] text-muted">בלי טלפון</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <ConfirmDialog
          open={askOpen}
          tone="neutral"
          icon={DoorOpen}
          title="לפתוח את Eve לכולם?"
          body={
            data.waiting.length > 0
              ? `${data.waiting.length === 1 ? "הבקשה שממתינה תאושר" : `${data.waiting.length} הבקשות שממתינות יאושרו`} עכשיו, ומי שיירשם מעכשיו יפתח עסק מיד. אפשר להחזיר את רשימת ההמתנה בכל רגע.`
              : "מי שיירשם מעכשיו יפתח עסק מיד. אפשר להחזיר את רשימת ההמתנה בכל רגע."
          }
          confirmLabel="פתיחה לכולם"
          onConfirm={() => {
            setAskOpen(false);
            switchTo(true);
          }}
          onClose={() => setAskOpen(false)}
        />
      </div>
    </>
  );
}

function Person({ row }: { row: AccessRow }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold text-ink">{row.studioName}</span>
        <span className="text-[13px] text-muted">{KIND_WORD[row.orgKind]}</span>
      </div>
      <div className="text-[13px] text-ink-soft">
        {row.name || "ללא שם"} · <span dir="ltr">{row.email}</span>
        {row.phone && (
          <>
            {" "}
            · <span dir="ltr">{row.phone}</span>
          </>
        )}
      </div>
    </div>
  );
}
