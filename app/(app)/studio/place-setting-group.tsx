"use client";

// The end panel's two place-setting groups (EVE-132): the TABLE's "סט כלי שולחן" — a preset, the
// spare share, take it all off — and the PICKED PIECE's — swap its row, של האולם or ours, a napkin's
// fold, take it away. Both are fields over the one setting the whole unit wears: every change is a
// new setting written to every table of the table (or block) by one setTableSetting.
import type { ReactNode } from "react";
import { memo, useState } from "react";
import { Ban, BookmarkPlus, Check, Plus, RefreshCw, Trash2, type LucideIcon } from "lucide-react";
import { SetDrawing } from "@/components/set-drawing";
import { TextField } from "@/components/text-field";
import type { PlaceSetting, SettingPiece } from "@/lib/design-document/types";
import { DEFAULT_SPARE_RATE } from "@/lib/design-document/place-setting";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { Popover } from "@/components/popover";
import { Segmented } from "@/components/segmented";
import { PickRow } from "@/components/end-panel";
import { Note, PanelRow } from "@/components/inspector-bar";

/** One picture tile of the group (EVE-147, board 3): a saved set of the studio's, or a preset. */
export type SetTile = {
  key: string;
  label: string;
  /** What it lays — drawn as one place. */
  setting: PlaceSetting;
  /** The table wears it now (a saved set by its row). */
  on?: boolean;
  onPick: () => void;
};

/** What the studio hands the end panel for the selected table's setting. */
export type PlaceSettingPanel = {
  /** The unit's setting; absent = it has none yet. */
  setting?: PlaceSetting;
  /** How many places it is laid at (the unit's seats). */
  places: number;
  /** The studio's saved sets first, then the presets (laid with the catalog's rows). */
  tiles: SetTile[];
  /** "סט חדש": the catalog's set editor, opened with this table's setting. Absent = not offered (crew
   *  edits no catalog row, EVE-182 — nor `changed`'s update or `onSave`). */
  onNewSet?: () => void;
  /** The table wears a saved set and was changed HERE since — DERIVED (`changedFromSet`: against the
   *  stamp of the recipe it was given, or the row's recipe when unstamped). */
  changed?: { name: string; onUpdate: () => void };
  onRemove: () => void;
  onSpare: (pct: number) => void;
  /** Saves it as a "סט כלי שולחן" row in the catalog under this name. Absent = not offered. */
  onSave?: (name: string) => void;
  /** The piece picked on the sketch, if any. */
  piece?: PickedPiecePanel;
  /** "החלת הסט על שולחנות נוספים…" — opens the דפוס dialog for the set alone (EVE-148). Absent = no set. */
  applyButton?: ReactNode;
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

const tileClass = "flex min-w-0 flex-col items-center gap-0.5 rounded-md border p-1 text-[11px] leading-tight transition-colors";

export function SettingFields({ panel }: { panel: PlaceSettingPanel }) {
  const has = !!panel.setting?.pieces.length;
  return (
    <>
      {/* The studio's sets, then the presets, as one place each — and the two ways out of a set. */}
      <div role="group" aria-label="סט לשולחן" className="grid grid-cols-3 gap-1.5">
        {panel.tiles.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={!!t.on}
            onClick={t.onPick}
            className={`${tileClass} ${t.on ? "border-accent bg-accent-tint font-semibold text-accent" : "border-border bg-surface text-ink hover:bg-inset"}`}
          >
            <TileDrawing setting={t.setting} />
            <span className="w-full truncate text-center">{t.label}</span>
          </button>
        ))}
        {has && (
          <button type="button" onClick={panel.onRemove} className={`${tileClass} border-border bg-surface text-ink hover:bg-inset`}>
            <Ban className="my-2 h-5 w-5 text-muted" strokeWidth={1.6} aria-hidden />
            <span>ללא סט</span>
          </button>
        )}
        {panel.onNewSet && (
          <button type="button" onClick={panel.onNewSet} className={`${tileClass} border-dashed border-border bg-surface text-ink hover:bg-inset`}>
            <Plus className="my-2 h-5 w-5 text-muted" strokeWidth={1.6} aria-hidden />
            <span>סט חדש</span>
          </button>
        )}
      </div>
      {panel.changed && (
        // Derived, never stored: this table's pieces against its set's row (DECIDE 6).
        <div className="mt-3 rounded-md border border-warn bg-warn-tint p-2.5">
          <p className="text-caption leading-relaxed text-warn-ink">הוזז על השולחן - שונה מ״{panel.changed.name}״ בקטלוג</p>
          <Button size="sm" variant="outline" className="mt-2 w-full" onClick={panel.changed.onUpdate}>
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
            עדכון הסט
          </Button>
        </div>
      )}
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
          <Note>גוררים צלחת, כוס או סכו״ם מהסרגל אל השולחן - הם נערכים בכל המקומות. לחיצה על חלק בוחרת אותו, גרירה מזיזה אותו בכולם.</Note>
          {panel.applyButton && <div className="mt-3">{panel.applyButton}</div>}
          {panel.onSave && <SaveSet onSave={panel.onSave} />}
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
      <Note>{p.piece.venue ? "האולם מביא אותו - לא נספר בהעמסה ולא בהצעת המחיר." : "נספר בהעמסה ובהצעת המחיר, בכל מקום ובתוספת הרזרבה."}</Note>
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

/** A tile's drawing, redrawn only when its setting object changes — the panel re-renders on every drag
 *  frame (review), and the studio hands each tile the same setting while the catalog stands. */
const TileDrawing = memo(function TileDrawing({ setting }: { setting: PlaceSetting }) {
  return <SetDrawing setting={setting} className="h-10 w-full" />;
});
