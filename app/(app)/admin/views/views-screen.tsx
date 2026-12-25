"use client";
// יומן צפייה (EVE-41): every operator's views, newest first, the last 200. A live one reads
// "צופה עכשיו". Read-only: a view is ended from its own band, never from here.
import { StatusChip } from "@/components/status-chip";
import { VIEW_MINUTES } from "@/lib/admin/rules";
import type { ViewRow } from "@/lib/admin/types";
import { AdminTabs } from "../admin-frame";

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("he-IL", { day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });

export function ViewsScreen({ rows }: { rows: ViewRow[] }) {
  return (
    <>
      <AdminTabs active="views" />
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="nums w-full min-w-[720px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-[13px] text-ink-soft">
              {["מי צפה", "בעסק", "מתי", "כמה זמן"].map((h) => (
                <th key={h} scope="col" className="border-b border-border bg-inset px-3.5 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id} className="[&>*]:border-b [&>*]:border-border-soft last:[&>*]:border-0">
                <th scope="row" className="px-3.5 py-3 text-start font-semibold text-ink">
                  {v.operator.name || v.operator.email}
                  {v.operator.name && (
                    <div dir="ltr" className="text-end text-[12px] font-normal text-muted">
                      {v.operator.email}
                    </div>
                  )}
                </th>
                <td className="px-3.5 py-3">{v.business.name}</td>
                <td className="px-3.5 py-3">{dateTime(v.startedAt)}</td>
                <td className="px-3.5 py-3">{v.minutes === null ? <StatusChip tone="success">צופה עכשיו</StatusChip> : v.minutes === 1 ? "דקה אחת" : `${v.minutes} דק׳`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-ink-soft">עוד לא נפתחה צפייה באף עסק.</p>}
      </div>
      <p className="text-[13px] text-ink-soft">כל צפייה היא לקריאה בלבד, עד {VIEW_MINUTES} דקות, ונרשמת גם ביומן הפעולות של העסק עצמו בשם צוות Eve.</p>
    </>
  );
}
