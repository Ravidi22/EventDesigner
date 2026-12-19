"use client";

// The end panel's two place-setting groups (EVE-132): the TABLE's "סט כלי שולחן" — a preset, the
// spare share, take it all off — and the PICKED PIECE's — swap its row, של האולם or ours, a napkin's
// fold, take it away. Both are fields over the one setting the whole unit wears: every change is a
// new setting written to every table of the table (or block) by one setTableSetting.
import { useState } from "react";
import { BookmarkPlus, Check, Trash2, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { TextField } from "@/components/text-field";
import type { PlaceSetting, SettingPiece } from "@/lib/design-document/types";
import { DEFAULT_SPARE_RATE, PRESET_LABEL, SETTING_PRESETS, type SettingPreset } from "@/lib/design-document/place-setting";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { Popover } from "@/components/popover";
import { Segmented } from "@/components/segmented";
import { PickRow } from "@/components/end-panel";
import { Note, PanelRow } from "@/components/inspector-bar";

/** What the studio hands the end panel for the selected table's setting. */
export type PlaceSettingPanel = {
  /** The unit's setting; absent = it has none yet. */
  setting?: PlaceSetting;
  /** How many places it is laid at (the unit's seats). */
  places: number;
  onPreset: (kind: SettingPreset) => void;
  onRemove: () => void;
  onSpare: (pct: number) => void;
  /** Saves it as a "סט כלי שולחן" row in the catalog under this name. Absent = not offered. */
  onSave?: (name: string) => void;
  /** The piece picked on the sketch, if any. */
  piece?: PickedPiecePanel;
};

export type PickedPiecePanel = {
  piece: SettingPiece;
  name: string;
  /** Its category's word — "צלחות ותחתיות". */
  kind: string;
  swatch?: string;
  /** Its category's icon, for the group's heading. */
  icon?: LucideIcon;
  /** The studio's rows of the same category, by product id. */
  options: { value: string; label: string }[];
  productId: string;
  /** A napkin is folded: flat, in a ring, in a pocket. */
  folds: boolean;
  onSwap: (productId: string) => void;
  onVenue: (venue: boolean) => void;
  onFold: (fold: NonNullable<SettingPiece["fold"]>) => void;
  onRemove: () => void;
};

/** "9 חלקים · 12 מקומות", or "אין סט" — the group read back. */
export function settingSummary(setting: PlaceSetting | undefined, places: number): string {
  const n = setting?.pieces.length ?? 0;
  if (!n) return "אין סט";
  return `${n === 1 ? "חלק אחד" : `${n} חלקים`} · ${places === 1 ? "מקום אחד" : `${places} מקומות`}`;
}

export function SettingFields({ panel }: { panel: PlaceSettingPanel }) {
  const has = !!panel.setting?.pieces.length;
  return (
    <>
      <PanelRow label={has ? "סט מוכן במקום הזה" : "סט מוכן"}>
        <Popover label="סט מוכן" icon={UtensilsCrossed} variant="picker" trigger="pill" triggerText="בחירה" side="beside">
          {(close: () => void) => (
            <ul className="flex flex-col gap-0.5">
              {SETTING_PRESETS.map((k) => (
                <li key={k}>
                  <button
                    type="button"
                    onClick={() => {
                      panel.onPreset(k);
                      close();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-sm p-1.5 text-start text-sm font-medium text-ink transition-colors hover:bg-bg"
                  >
                    {PRESET_LABEL[k]}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Popover>
      </PanelRow>
      {has ? (
        <>
          <PanelRow label="רזרבה (%)">
            <NumberField
              id="setting-spare"
              decimals={0}
              min={0}
              max={100}
              commitOnBlur
              value={panel.setting?.spareRate ?? DEFAULT_SPARE_RATE}
              onChange={panel.onSpare}
              className="w-20"
            />
          </PanelRow>
          <Note>גוררים צלחת, כוס או סכו״ם מהסרגל אל השולחן — הם נערכים בכל המקומות. לחיצה על חלק בוחרת אותו, גרירה מזיזה אותו בכולם.</Note>
          {panel.onSave && <SaveSet onSave={panel.onSave} />}
          <Button size="sm" variant="danger" className="mt-1 w-full" onClick={panel.onRemove}>
            <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
            הסרת הסט
          </Button>
        </>
      ) : (
        <Note>סט מוכן נערך מהצלחות, הכוסות והסכו״ם שבקטלוג. אפשר גם לגרור חלק בודד מהסרגל אל השולחן.</Note>
      )}
    </>
  );
}

/** "שמירה כסט בקטלוג" — a name, and the set becomes a row the rail lays on any table. */
function SaveSet({ onSave }: { onSave: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div className="mt-3">
      <Popover label="שמירה כסט בקטלוג" icon={BookmarkPlus} variant="picker" trigger="pill" triggerText="שמירה כסט בקטלוג" side="beside">
        {(close: () => void) => (
          <>
            <TextField label="שם הסט" value={name} onChange={setName} placeholder="קלאסי זהב" />
            <Button
              size="sm"
              className="mt-3 w-full"
              disabled={!name.trim()}
              onClick={() => {
                onSave(name.trim());
                setName("");
                close();
              }}
            >
              <Check className="h-3.5 w-3.5" strokeWidth={2} />
              שמירה
            </Button>
          </>
        )}
      </Popover>
    </div>
  );
}

export function PieceFields({ p }: { p: PickedPiecePanel }) {
  return (
    <>
      {p.options.length > 1 ? (
        <PickRow swatch={p.swatch} name={p.name} meta={p.kind} pickerLabel="החלפת החלק">
          {(close) => (
            <ul className="scroll-slim -mx-1 flex max-h-72 flex-col gap-0.5 overflow-y-auto px-1">
              {p.options.map((o) => {
                const on = o.value === p.productId;
                return (
                  <li key={o.value}>
                    <button
                      type="button"
                      disabled={on}
                      aria-current={on || undefined}
                      onClick={() => {
                        p.onSwap(o.value);
                        close();
                      }}
                      className={"flex w-full items-center gap-2.5 rounded-sm p-1.5 text-start transition-colors " + (on ? "cursor-default bg-accent-tint" : "hover:bg-bg")}
                    >
                      <span className={"min-w-0 flex-1 truncate text-sm font-medium " + (on ? "text-accent" : "text-ink")}>{o.label}</span>
                      {on && <Check className="h-4 w-4 shrink-0 text-accent" strokeWidth={2} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </PickRow>
      ) : (
        <PanelRow label={p.kind}>
          <span className="truncate text-sm font-semibold text-ink">{p.name}</span>
        </PanelRow>
      )}
      <div className="mt-3">
        <Segmented
          label="של מי"
          value={p.piece.venue ? "venue" : "ours"}
          options={[
            ["venue", "של האולם"],
            ["ours", "שלנו"],
          ]}
          onChange={(v) => p.onVenue(v === "venue")}
        />
      </div>
      <Note>{p.piece.venue ? "האולם מביא אותו — לא נספר בהעמסה ולא בהצעת המחיר." : "נספר בהעמסה ובהצעת המחיר, בכל מקום ובתוספת הרזרבה."}</Note>
      {p.folds && (
        <div className="mt-3">
          <Segmented
            label="קיפול"
            value={p.piece.fold ?? "flat"}
            options={[
              ["flat", "שטוחה"],
              ["ring", "בחבק"],
              ["pocket", "כיס"],
            ]}
            onChange={p.onFold}
          />
        </div>
      )}
      <Button size="sm" variant="danger" className="mt-3 w-full" onClick={p.onRemove}>
        <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
        הסרה מהסט
      </Button>
    </>
  );
}
