"use client";
// A PART'S סידור (plan docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md L11, board S5a): how
// many copies of a part there are and where — a chandelier's tiers of arms, an empire's rings, a
// cascade's bands, a candlestick's rings (or fan) of arms. Under מידות, above גימור.
//
// The header says it all at once ("8 זרועות · שתי קומות · טבעת"); under it the front sketch, the layout
// where the part takes one, and one row per level, bottom first ("קומה 1 · 4 זרועות · גובה 38 ס״מ"). The
// open row has its fields — each empty over the level AS BUILT (grey, Plan 5 W2), a number typed its own —
// "צורה משלה לקומה הזו", and a menu: למעלה · למטה · הסרה (never the last level). "+ קומה" adds one over the
// top. Every change is ONE undo step: the host writes it through lib/catalog/arrange-edit.ts
// (`arrangedDraft` — cleaned, a candlestick's count on the row, the item grown to a ⌀ or a height typed
// past its box). The first edit mints the levels' ids (the derived ones' indexes, spec 2026-11-29 §2.5).
//
// A part whose levels are another's (a chandelier's crystal, a candlestick's drops: `mirrors`) lists that
// part's levels with the switch alone.
import { Layers, Plus } from "lucide-react";
import { ARRANGE_LEVELS_MAX, LAYOUT_LABEL, LEVEL_COUNT_MAX, arrangeSummary, copiesWord, levelFieldsOf, levelLine, styleLayout, type ArrangeablePart, type Arrangement, type Layout, type LevelSpec } from "@/lib/catalog/arrange";
import type { SymbolKind } from "@/lib/catalog/symbols";
import type { LevelView } from "@/lib/scene/pieces";
import { FoldRow } from "@/components/fold-row";
import { Button } from "@/components/button";
import { Menu, type MenuItem } from "@/components/menu";
import { NumberField } from "@/components/number-field";
import { Segmented } from "@/components/segmented";
import { Switch } from "@/components/toggle";
import { ArrangeSketch } from "./arrange-sketch";

/** The working list: what the row stored, else the levels as built (their ids the derived indexes). */
export function workingLevels(stored: Arrangement | undefined, views: readonly LevelView[]): LevelSpec[] {
  return stored?.levels?.length ? stored.levels : views.map((v) => ({ id: v.id })).sort((a, b) => Number(a.id) - Number(b.id));
}

export function ArrangeCard({
  kind,
  style,
  part,
  stored,
  levelsOf,
  views,
  heightMm,
  openId,
  onOpen,
  onChange,
  onOwnForm,
  bespoke,
  grew,
  open,
  onToggle,
}: {
  kind: SymbolKind | undefined;
  style: string | undefined;
  part: ArrangeablePart;
  /** This part's arrangement as stored (a mirrored part: its own levels' forms). */
  stored: Arrangement | undefined;
  /** The levels listed: this part's working list, or — mirrored — the part it mirrors. */
  levelsOf: readonly LevelSpec[];
  /** Its levels as the room built them (the mirrored part's: the arms'), bottom first. */
  views: readonly LevelView[];
  /** The item's height, mm — the sketch's frame. */
  heightMm: number;
  openId: string | null;
  onOpen(id: string | null): void;
  /** The part's new arrangement (null = the style's own) — one undo step. */
  onChange(next: Arrangement | null): void;
  /** "צורה משלה לקומה הזו" on or off for level `id` — one undo step. */
  onOwnForm(id: string, on: boolean): void;
  /** A bespoke model (a Sami chandelier built to its photograph): arranged, it is built by its style's
   *  recipe (the Bridge Rule, L7) — said in one line. */
  bespoke: boolean;
  grew: string | null;
  open: boolean;
  onToggle(): void;
}) {
  const mirrored = !!part.mirrors;
  const layout: Layout = stored?.layout ?? styleLayout(kind, style);
  const fields = mirrored ? (["form"] as const) : levelFieldsOf(part, layout);
  const list = levelsOf;
  const viewOf = (id: string) => views.find((v) => v.id === id);
  const counts = list.map((l) => l.count ?? viewOf(l.id)?.count);
  const summary = arrangeSummary(style, mirrored ? (part.mirrors as string) : part.key, counts, part.layouts.length ? layout : undefined);

  const write = (levels: LevelSpec[], next: Partial<Arrangement> = {}) => onChange({ ...stored, ...next, levels });
  const patchLevel = (id: string, patch: Partial<LevelSpec>, clear: (keyof LevelSpec)[] = []) =>
    write(
      list.map((l) => {
        if (l.id !== id) return l;
        const out: LevelSpec = { ...l, ...patch };
        for (const k of clear) delete out[k];
        return out;
      }),
    );
  const move = (j: number, by: 1 | -1) => {
    const next = list.slice();
    [next[j], next[j + by]] = [next[j + by], next[j]];
    write(next);
  };
  const remove = (id: string) => {
    write(list.filter((l) => l.id !== id));
    if (openId === id) onOpen(null);
  };
  const add = () => {
    const id = String(Math.max(-1, ...list.map((l) => Number(l.id))) + 1);
    write([...list, { id }]);
    onOpen(id);
  };
  const setLayout = (to: Layout) => {
    const next: Arrangement = { ...stored };
    if (to === styleLayout(kind, style)) delete next.layout;
    else next.layout = to;
    onChange(next.levels?.length || next.layout ? next : null);
  };

  return (
    <FoldRow variant="panel" icon={Layers} title="סידור" summary={<span className="nums truncate">{summary}</span>} open={open} onToggle={onToggle}>
      <div className="space-y-3">
        {bespoke && <p className="text-[13px] leading-relaxed text-muted">{stored?.levels?.length ? "דגם מיוחד — נבנה עכשיו לפי הסגנון, בקומות שלכם" : "דגם מיוחד — שינוי בקומות יבנה אותו לפי הסגנון"}</p>}
        {views.length > 0 && <ArrangeSketch levels={views} heightMm={heightMm} openId={openId} />}
        {!mirrored && part.layouts.length > 0 && <Segmented label="פריסה" value={layout} options={part.layouts.map((l) => [l, LAYOUT_LABEL[l]] as const)} onChange={setLayout} />}
        <ol className="space-y-1.5">
          {list.map((l, j) => {
            const v = viewOf(l.id);
            const isOpen = openId === l.id;
            const count = l.count ?? v?.count;
            const z = l.heightMm ?? v?.z;
            const line = levelLine(style, mirrored ? (part.mirrors as string) : part.key, j, count, z);
            const items: MenuItem[] = mirrored
              ? []
              : [
                  ...(j < list.length - 1 ? [{ label: "למעלה", onSelect: () => move(j, 1) }] : []),
                  ...(j > 0 ? [{ label: "למטה", onSelect: () => move(j, -1) }] : []),
                  ...(list.length > 1 ? [{ label: "הסרה", danger: true, separated: true, onSelect: () => remove(l.id) }] : []),
                ];
            return (
              <li key={l.id} className={"rounded-md border " + (isOpen ? "border-accent-line bg-accent-tint/40" : "border-border-soft bg-canvas")}>
                <div className="flex items-center gap-1.5 pe-1">
                  <button type="button" aria-expanded={isOpen} onClick={() => onOpen(isOpen ? null : l.id)} className="nums min-w-0 flex-1 truncate px-3 py-2 text-start text-[13px] font-semibold text-ink">
                    {line}
                    {l.form ? <span className="font-normal text-accent-deep"> · צורה משלה</span> : null}
                  </button>
                  {items.length > 0 && <Menu label={`אפשרויות לקומה ${j + 1}`} items={items} />}
                </div>
                {isOpen && (
                  <div className="space-y-2.5 border-t border-border-soft px-3 py-2.5">
                    {fields.includes("count") && (
                      <NumberField
                        layout="inline"
                        label={`${copiesWord(style, part.key, 2).slice(2)} בקומה`}
                        wrapperClassName="justify-between"
                        className="w-16"
                        min={1}
                        max={LEVEL_COUNT_MAX}
                        commitOnBlur
                        blank={l.count === undefined}
                        value={l.count ?? v?.count ?? 1}
                        emptyValue={v?.count ?? 1}
                        placeholder={v?.count !== undefined ? String(v.count) : "לפי הסגנון"}
                        onChange={(n) => n !== l.count && patchLevel(l.id, { count: Math.round(n) })}
                        onEmpty={() => l.count !== undefined && patchLevel(l.id, {}, ["count"])}
                      />
                    )}
                    {fields.includes("height") && (
                      <NumberField
                        layout="inline"
                        label="גובה (ס״מ)"
                        wrapperClassName="justify-between"
                        className="w-16"
                        min={0}
                        max={1000}
                        commitOnBlur
                        blank={l.heightMm === undefined}
                        value={l.heightMm !== undefined ? Math.round(l.heightMm / 10) : Math.round((v?.z ?? 0) / 10)}
                        emptyValue={Math.round((v?.z ?? 0) / 10)}
                        placeholder={v ? String(Math.round(v.z / 10)) : undefined}
                        onChange={(cm) => Math.round(cm) * 10 !== l.heightMm && patchLevel(l.id, { heightMm: Math.round(cm) * 10 })}
                        onEmpty={() => l.heightMm !== undefined && patchLevel(l.id, {}, ["heightMm"])}
                      />
                    )}
                    {fields.includes("diameter") && (
                      <NumberField
                        layout="inline"
                        label={layout === "fan" ? "רוחב (ס״מ)" : "קוטר (ס״מ)"}
                        wrapperClassName="justify-between"
                        className="w-16"
                        min={4}
                        max={1000}
                        commitOnBlur
                        blank={l.diameterMm === undefined}
                        value={l.diameterMm !== undefined ? Math.round(l.diameterMm / 10) : Math.round(((v?.r ?? 0) * 2) / 10)}
                        emptyValue={Math.round(((v?.r ?? 0) * 2) / 10)}
                        placeholder={v ? String(Math.round((v.r * 2) / 10)) : undefined}
                        onChange={(cm) => Math.round(cm) * 10 !== l.diameterMm && patchLevel(l.id, { diameterMm: Math.round(cm) * 10 })}
                        onEmpty={() => l.diameterMm !== undefined && patchLevel(l.id, {}, ["diameterMm"])}
                      />
                    )}
                    {fields.includes("turn") && j > 0 && (
                      <Segmented
                        label="סיבוב"
                        value={l.turn ?? builtTurn(views, l.id)}
                        muted={l.turn === undefined}
                        options={[
                          ["same", "כמו קומה 1"],
                          ["half", "חצי צעד"],
                        ]}
                        onChange={(t) => patchLevel(l.id, { turn: t })}
                      />
                    )}
                    {fields.includes("form") && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[13px] text-ink">צורה משלה לקומה הזו</span>
                        <Switch label="צורה משלה לקומה הזו" checked={!!(mirrored ? stored?.levels?.find((x) => x.id === l.id)?.form : l.form)} onChange={(on) => onOwnForm(l.id, on)} />
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {!mirrored && list.length < ARRANGE_LEVELS_MAX && (
          <Button type="button" variant="outline" size="sm" onClick={add}>
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
            קומה
          </Button>
        )}
        <p aria-live="polite" className={grew ? "nums text-[13px] font-semibold text-accent-deep" : "sr-only"}>
          {grew}
        </p>
      </div>
    </FoldRow>
  );
}

/** How a level is turned as built: half a step off level 1's first copy, or with it. */
function builtTurn(views: readonly LevelView[], id: string): "same" | "half" {
  const first = views[0];
  const v = views.find((x) => x.id === id);
  if (!first || !v || !v.count) return "same";
  const step = 360 / v.count;
  const off = (((v.turnDeg - first.turnDeg) % step) + step) % step;
  return Math.min(off, step - off) > 1 ? "half" : "same";
}
