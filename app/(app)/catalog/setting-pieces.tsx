"use client";

// A saved PLACE SETTING's pieces in the catalog drawer (EVE-132), read only: what one place is laid
// with, each piece's row, and whose it is. The set is edited on the sketch and saved again — the
// drawer only says what is in it, and what one place costs when no price is typed.
import type { PlaceSetting } from "@/lib/design-document/types";
import { settingPrice } from "@/lib/design-document/place-setting";
import { resolve } from "@/lib/studio/catalog-resolver";
import { formatPrice } from "@/lib/catalog/format";

/** One place's price from its pieces' rows — the studio's pieces only. */
export function derivedSettingPrice(setting: PlaceSetting): number {
  return settingPrice(setting, (v) => resolve(v)?.price);
}

export function SettingPieces({ setting }: { setting: PlaceSetting }) {
  const rows = new Map<string, { name: string; count: number; venue: boolean }>();
  for (const p of setting.pieces) {
    const key = `${p.variantId}:${p.venue ? 1 : 0}`;
    const row = rows.get(key) ?? { name: resolve(p.variantId)?.label ?? "חלק שנמחק מהקטלוג", count: 0, venue: !!p.venue };
    row.count += 1;
    rows.set(key, row);
  }
  const sum = derivedSettingPrice(setting);
  return (
    <div className="mb-3 rounded-md border border-inset-border bg-inset p-2.5">
      <p className="mb-1.5 text-xs font-semibold text-ink">במקום אחד</p>
      <ul className="flex flex-col gap-1">
        {[...rows.entries()].map(([key, r]) => (
          <li key={key} className="flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 truncate text-ink">
              {r.name}
              {r.count > 1 && <span className="nums text-muted"> ×{r.count}</span>}
            </span>
            <span className="shrink-0 text-xs text-muted">{r.venue ? "של האולם" : "שלנו"}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">
        {sum > 0 ? `סכום החלקים שלנו: ${formatPrice(sum)} למקום — המחיר כשלא נקבע אחר.` : "לחלקים שלנו אין עדיין מחיר בקטלוג."} עריכה: על השולחן בסקיצה, ושמירה מחדש.
      </p>
    </div>
  );
}
