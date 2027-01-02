"use client";

import type { ReactNode } from "react";
import { CANDLE_STYLE_HINT, CANDLE_STYLE_LABEL, CANDLE_STYLES, CHAIR_STYLE_LABEL, CHAIR_STYLES, chairStyleOf, type DrawStyle, drawStyleOf, SYMBOL_STYLES, symbolCount, type SymbolKind, symbolOf } from "@/lib/catalog/symbols";
import type { ChandelierCrystals, ChandelierSpec, ChuppahFinish, ChuppahFlowers, ChuppahRoof, ChuppahSpec, MapAppearance, PendantFitting, Product, RevolvePoint } from "@/lib/catalog/types";
import { type Footprint, footprintBounds, resolveFootprint } from "@/lib/studio/footprint";
import { PLAN_ONLY_STYLES } from "@/lib/scene/items";
import { chairDrawOf, lampDrawOf } from "@/lib/catalog/plan-draw";
import { asksStrands, CHANDELIER_CRYSTALS, CHANDELIER_PROFILE_FORMS, CHANDELIER_PROFILE_LABEL, CHANDELIER_PROFILES, CHANDELIER_TIERS_MAX, chandelierDrawOf, chandelierHint, chandelierOf, chandelierPatch, CRYSTAL_STYLES, CRYSTALS_LABEL, FITTING_LABEL, PENDANT_FITTINGS, PENDANT_GLASS, PENDANT_GLASS_FORMS, PENDANT_GLASS_LABEL, PROFILED_STYLES, strandsLabel, TIERED_STYLES } from "@/lib/catalog/chandelier";
import { CHUPPAH_FINISH_LABEL, CHUPPAH_FINISHES, CHUPPAH_FLOWER_SPOTS, CHUPPAH_FLOWERS_LABEL, CHUPPAH_PROFILE_FORMS, CHUPPAH_PROFILE_LABEL, CHUPPAH_PROFILES, CHUPPAH_ROOF_LABEL, CHUPPAH_ROOFS, chuppahDrawOf, chuppahLayout, chuppahOf, chuppahPatch } from "@/lib/catalog/chuppah";
import { ARM_SHAPE_LABEL, CANDLE_DROPS_LABEL, CANDLE_GUARD_LABEL, CANDLE_GUARDS, CANDLE_HEIGHTS, CANDLE_HEIGHTS_LABEL, CANDLE_KIND_LABEL, CANDLE_KINDS, CANDLE_SIZE, type CandleHeights, candlePatch, candleSpecOf, GUARD_SIZE, styleDrops, styleGuard } from "@/lib/catalog/candles";
import { FIRE_FLAME_LABEL, FIRE_FLAMES, FIRE_STONES, FIRE_STONES_LABEL, fireDefaults, fireFlameOf, firePatch, fireSpecOf } from "@/lib/catalog/fire";
import { defaultFlowerForm, FLOWER_FORM_HINT, FLOWER_FORM_LABEL, FLOWER_FORMS, FLOWER_PROFILE_FORMS, FLOWER_PROFILE_LABEL, FLOWER_PROFILES, type FlowerDrawSpec, isFlowerForm } from "@/lib/catalog/flower-draw";
import { BODY_WORD, LAMP_PROFILES, LAMP_SHADE_KEYS, LAMP_SHADE_LABEL, TREE_CROWN_KEYS, TREE_CROWN_LABEL, TREE_CROWNS } from "@/lib/catalog/body-profiles";
import { REVOLVE_FORMS, REVOLVE_LABEL, REVOLVE_PRESETS } from "@/lib/element/revolve";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { plantOfLine } from "@/lib/catalog/flower-library";
import { STALKED } from "@/lib/scene/flowers";
import { arrangementPatch, drawLinesOf, followsShape } from "@/lib/catalog/flower-spec";
import { FootprintShape } from "@/components/footprint-shape";
import { fieldLabelClassName } from "@/components/control";
import { ItemSymbol } from "@/components/item-symbol";
import { Note, PanelRow } from "@/components/inspector-bar";
import { Segmented } from "@/components/segmented";
import { ColorField } from "@/components/style-fields";
import { NumberField } from "@/components/number-field";
import { SwitchRow } from "@/components/toggle";
import { Select } from "@/components/select";
import { FlowerDrawing } from "@/components/flower-symbol";
import { SwatchField } from "@/components/swatch-field";
import { RevolveFields, type RevolveTiles } from "../revolve-editor";
import { StructureFields } from "./structure-fields";

/** The shape picker on a shape's bar: every shape as its own picture, plus "draw it yourself". A grid
 *  of cards rather than a Select — the bar sits on the bottom edge of the canvas, and a list that
 *  opens downward from there opens off it. The three hollow shapes a solid one now draws
 *  (PICKER_SHAPES) show a card only on a shape that already is one, so the grid still says what it is. */

/** The versions of a category's picture (SYMBOL_STYLES) as tiles, each drawn at a typical size of
 *  that version in THIS row's shade and count, so the designer picks by looking. The first tile is
 *  what the category always drew, and picking it stores no style at all. A sofa drawn round is a
 *  pouf whatever its style, so a round one is offered none. */
/** Whether the category's picture has a grid of versions of its own here (StyleTiles, or the chairs',
 *  candlesticks' or arrangements' own tiles) — the grid the "ללא" tile leads. */
function hasStyleTiles(kind: SymbolKind, product: Product): boolean {
  if (product.category === "chairs" || product.category === "candlesticks" || product.category === "flower-arrangements" || product.category === "centerpieces") return true;
  if (!SYMBOL_STYLES[kind]) return false;
  return !(kind === "sofa" && resolveFootprint(product).kind !== "rect");
}

const tileClass = (on: boolean) =>
  "flex flex-col items-center gap-0.5 rounded-sm border p-1 transition-colors " + (on ? "border-accent bg-accent-tint" : "border-border-soft hover:border-accent-line");

/** "ללא" — the first tile of the picture's versions (2026-11-09, the user: in place of the "ציור כ…"
 *  switch, "just add an option of ללא"): the item drawn as its plain shape, with its name or icon
 *  (MapAppearance.symbol false); any other tile turns the picture back on. Drawn as the item's own
 *  outline, empty and dashed. */
function NoneTile({ on, footprint, onPick }: { on: boolean; footprint: Footprint; onPick: () => void }) {
  const b = footprintBounds(footprint);
  const pad = Math.max(b.w, b.h) * 0.12;
  return (
    <button type="button" role="radio" aria-checked={on} title="ללא ציור - הפריט מצויר כצורה, עם שם או אייקון" onClick={onPick} className={tileClass(on)}>
      <svg viewBox={`${-b.w / 2 - pad} ${-b.h / 2 - pad} ${b.w + pad * 2} ${b.h + pad * 2}`} className="h-10 w-full" aria-hidden>
        <FootprintShape footprint={footprint} fill="var(--color-surface)" stroke="var(--color-faint)" strokeWidth={1.25} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="w-full truncate text-center text-[10px] leading-tight text-ink-soft">ללא</span>
    </button>
  );
}

function StyleTiles({ kind, product, onPick, off, lead, title }: { kind: SymbolKind; product: Product; onPick: (style: DrawStyle | undefined) => void; off?: boolean; lead?: ReactNode; title?: ReactNode }) {
  const set = SYMBOL_STYLES[kind];
  if (!set) return null;
  if (kind === "sofa" && resolveFootprint(product).kind !== "rect") return null;
  const chosen = drawStyleOf(product) ?? set.styles[0];
  const tone = product.variants.find((v) => !v.archived && v.swatch)?.swatch ?? product.appearance?.style?.fill;
  const count = symbolCount(product, kind);
  const n = set.styles.length + (lead ? 1 : 0);
  const cols = n <= 2 ? "grid-cols-2" : n === 3 ? "grid-cols-3" : "grid-cols-4";
  // A kind whose versions the room builds as one body (none now; lib/scene/items.ts PLAN_ONLY_STYLES,
  // SH-3): the tiles say so rather than promise the 3D.
  const planOnly = PLAN_ONLY_STYLES.has(kind);
  return (
    <div>
      <span className={fieldLabelClassName}>
        {title ?? set.title}
        {planOnly && <span className="ms-1.5 font-normal text-muted">· בתוכנית בלבד</span>}
      </span>
      <div className={`grid ${cols} gap-1`} role="radiogroup" aria-label={title ? "נקודת התחלה" : set.title}>
        {lead}
        {set.styles.map((st, i) => {
          const f = set.sample(st);
          const b = footprintBounds(f);
          const pad = Math.max(b.w, b.h) * 0.06;
          const on = !off && chosen === st;
          return (
            <button
              key={st}
              type="button"
              role="radio"
              aria-checked={on}
              title={set.hint?.[st] ?? set.label[st]}
              onClick={() => onPick(i === 0 ? undefined : st)}
              className={tileClass(on)}
            >
              <svg viewBox={`${-b.w / 2 - pad} ${-b.h / 2 - pad} ${b.w + pad * 2} ${b.h + pad * 2}`} className="h-10 w-full" aria-hidden>
                <ItemSymbol kind={kind} footprint={f} count={count} tone={tone} drawStyle={st} lamp={lampDrawOf(product, product.id)} chandelier={chandelierDrawOf(product.appearance, product.variants)} chuppah={chuppahDrawOf(product.appearance)} candles={candleSpecOf(product.appearance)} fire={fireSpecOf(product.appearance)} />
              </svg>
              <span className="w-full truncate text-center text-[10px] leading-tight text-ink-soft">{set.label[st]}</span>
            </button>
          );
        })}
      </div>
      {planOnly && <Note>הסוג משנה את הציור בתוכנית בלבד - בתלת־ממד כל הסוגים נבנים עדיין באותה צורה.</Note>}
    </div>
  );
}

/** The item drawn as its category's picture, and which version of it — the "ציור" panel on the item's
 *  bar. A chair's style, a candle piece's, an arrangement's form, and every other picture's versions
 *  (SYMBOL_STYLES). */
/** A chandelier's body is its SILHOUETTE (lib/catalog/chandelier.ts): its own outlines as the tiles,
 *  on the chandelier panel and on its first shape's "גוף". */
export const CHANDELIER_SILHOUETTES: RevolveTiles = {
  title: "צללית - צורת השנדליר מהצד",
  none: "לפי הסוג",
  forms: CHANDELIER_PROFILE_FORMS.map((f) => ({ key: f, label: CHANDELIER_PROFILE_LABEL[f], points: CHANDELIER_PROFILES[f] })),
  note: "הקומות, המוטות והמחרוזות נפרשים בתוך הצללית - כל קומה ברוחב הצללית בגובה שלה; לא גוף מלא. הרוחב הגדול ביותר הוא הקוטר על התוכנית.",
};

/** A glass pendant's body is its GLASS'S shape (lib/catalog/chandelier.ts PENDANT_GLASS). */
export const PENDANT_GLASS_TILES: RevolveTiles = {
  title: "צורת הזכוכית",
  none: "כדור",
  nonePoints: PENDANT_GLASS.globe,
  forms: PENDANT_GLASS_FORMS.filter((f) => f !== "globe").map((f) => ({ key: f, label: PENDANT_GLASS_LABEL[f], points: PENDANT_GLASS[f] })),
  note: "כל גלובוס בקבוצה באותה צורה; הקוטר על התוכנית הוא הרוחב שלו.",
};

/** A round chuppah's body is its ROOF'S section (lib/catalog/chuppah.ts CHUPPAH_PROFILES): a flat
 *  cloth when none is picked. */
export const CHUPPAH_ROOF_TILES: RevolveTiles = {
  title: "צורת הגג - חופה עגולה",
  none: "שטוח",
  forms: CHUPPAH_PROFILE_FORMS.map((f) => ({ key: f, label: CHUPPAH_PROFILE_LABEL[f], points: CHUPPAH_PROFILES[f] })),
  note: "העמודים עולים עד המקום שבו הצללית מתחילה להתקמר, ומשם הגג (בד, שיפון, ענן פרחים או צלעות) בצורת הצללית. לא גוף מלא.",
};

/** A flower arrangement's body is its ENVELOPE (lib/catalog/flower-draw.ts FLOWER_PROFILES): the
 *  form's own dome when none is picked. */
export const FLOWER_ENVELOPES: RevolveTiles = {
  title: "צללית - צורת הסידור מהצד",
  none: "כיפה",
  forms: FLOWER_PROFILE_FORMS.map((f) => ({ key: f, label: FLOWER_PROFILE_LABEL[f], points: FLOWER_PROFILES[f] })),
  note: "הפרחים נפרשים על הצללית (מלמעלה ומהצדדים) והירק ממלא אותה; לא גוף מלא. הרוחב הגדול ביותר הוא הקוטר על התוכנית; חלק צר מדי לפרחים (גזע) הוא צרור גבעולים.",
};

/** A lamp's body is the WHOLE lamp from the side (lib/catalog/body-profiles.ts lampParts): its base
 *  below the neck, its shade above. Each tile is a shade on its stem. */
const LAMP_TILES: RevolveTiles = {
  title: "צורת האהיל - המנורה מהצד",
  none: "לפי הסוג",
  nonePoints: LAMP_PROFILES.empire,
  forms: LAMP_SHADE_KEYS.map((k) => ({ key: k, label: LAMP_SHADE_LABEL[k], points: LAMP_PROFILES[k] })),
  note: "הצללית היא המנורה כולה: מתחת לנקודה הצרה ביותר - הבסיס, ממתכת; מעליה - האהיל, מבד ומואר מבפנים. צללית בלי צוואר (חרוט, פנס) היא אהיל שעומד על השולחן.",
};

/** A tree's body is its CROWN's envelope (lib/catalog/body-profiles.ts TREE_CROWNS): leaves where it
 *  is wide, trunk where it is thin. */
const TREE_TILES: RevolveTiles = {
  title: "צורת הצמרת - העץ מהצד",
  none: "צמרת רגילה",
  forms: TREE_CROWN_KEYS.map((k) => ({ key: k, label: TREE_CROWN_LABEL[k], points: TREE_CROWNS[k] })),
  note: "העלים ממלאים את הצללית; חלק צר שלה הוא גזע. הרוחב הגדול ביותר הוא קוטר הצמרת על התוכנית.",
};

/** What each other picture makes of its first shape's profile, in a line (lib/catalog/body-profiles.ts). */
const BODY_NOTE: Partial<Record<SymbolKind, string>> = {
  vase: "הכלי נבנה בצורת הצללית - חלול, בזכוכית, במתכת או בזיגוג של הגוון שלו.",
  column: "העמוד נחרט בצורת הצללית - בסיס, גוף וכותרת כיחידה אחת, באבן המלוטשת שלו.",
  fountain: "האבן נחרטת בצורת הצללית; מים עומדים בכל קערה שהיא יוצרת, והסילון עולה מראשה.",
  candlestick: "גוף הפמוט נחרט בצורת הצללית, במתכת או בקריסטל שלו; הנרות עומדים עליו.",
  chair: "מושב עגול נבנה כהדום בצורת הצללית, בבד שלו.",
  sofa: "מושב עגול נבנה כהדום בצורת הצללית, בבד שלו.",
};

/** The tiles a first shape's body is offered with, by the picture it is drawn as (the kinds whose
 *  recipe READS the profile — lib/scene/items.ts PROFILE_IS_PICTURE): the category's own shapes for a
 *  lamp and a tree, the turned vessels under the category's own word for the rest. Undefined = the
 *  plain "גוף" (an item with no picture, or one the profile is simply added to). */
export function bodyTilesOf(kind: SymbolKind | null): RevolveTiles | undefined {
  if (kind === "lamp") return LAMP_TILES;
  if (kind === "tree") return TREE_TILES;
  const word = kind ? BODY_WORD[kind] : undefined;
  if (!kind || !word) return undefined;
  return {
    title: word,
    none: "לפי הציור",
    forms: REVOLVE_FORMS.map((k) => ({ key: k, label: REVOLVE_LABEL[k], points: REVOLVE_PRESETS[k] })),
    note: BODY_NOTE[kind] ?? "",
  };
}

export function PictureFields({
  arms,
  onArms,
  product,
  preview,
  symbol,
  onChange,
  onProfile,
  onEditInView,
  onEditStems,
  onStyle,
  startPoint,
}: {
  product: Product;
  preview: Product;
  symbol: SymbolKind | null;
  onChange: (p: Partial<MapAppearance>) => void;
  /** Sets the FIRST shape's body (its `revolve`) — a chandelier's silhouette. Absent when the first
   *  shape cannot have one (not round). */
  onProfile?: (revolve: RevolvePoint[] | undefined) => void;
  /** A candlestick's arm count (categoryFields.arms), edited here beside its picture (§5.3). */
  arms?: number;
  onArms?: (n: number) => void;
  /** Goes to the חזית view with the first shape selected, where its body is dragged at full size. */
  onEditInView?: () => void;
  /** Opens part mode on a structured arrangement's stems (flower library step 4). */
  onEditStems?: () => void;
  /** A style tile picked (undefined = the first) — the host's to switch, asking first when parts were
   *  shaped by hand (the starting point, plan 6b L14). Absent = switched here. */
  onStyle?: (symbolStyle: string | undefined) => void;
  /** On a kind with parts: the style group is "נקודת התחלה", this its summary ("ברוק · 3 חלקים שונו"). */
  startPoint?: string;
}) {
  const category = CATEGORY_BY_ID[product.category];
  const tone = preview.variants.find((v) => !v.archived && v.swatch)?.swatch ?? preview.appearance?.style?.fill;
  // Drawn as its plain shape ("ללא"): `symbol` is then null, so the picture it WOULD be — what the
  // tiles offer to go back to — is asked of the row with the picture on.
  const off = product.appearance?.symbol === false;
  const footprint = resolveFootprint(preview);
  const kind = symbol ?? symbolOf({ ...preview, appearance: preview.appearance && { ...preview.appearance, symbol: undefined } }, footprint);
  // Any version picked turns the picture back on.
  const pick = (p: Partial<MapAppearance>) => onChange({ symbol: undefined, ...p });
  const pickStyle = (symbolStyle: string | undefined) => (onStyle ? onStyle(symbolStyle) : pick({ symbolStyle }));
  /** The style group's heading: "נקודת התחלה · <summary>" on a kind with parts, else its own. */
  const styleTitle = (own: string) =>
    startPoint !== undefined ? (
      <>
        נקודת התחלה<span className="ms-1.5 font-normal text-muted">{`· ${startPoint}`}</span>
      </>
    ) : (
      own
    );
  const none = <NoneTile on={off} footprint={footprint} onPick={() => onChange({ symbol: false })} />;
  if (!kind) return <Note>הציור מצויר בתוך הצורה הראשונה של הפריט. הצורה הזו היא ברובה אוויר (טבעת, קשת, רצועה או קווים בלבד) ואין בה מקום לציור, ולכן מוצג תוכן במקומו.</Note>;
  return (
    <div className="space-y-3">
      {/* A picture with no versions of its own: itself, or ללא. */}
      {!hasStyleTiles(kind, preview) && (
        <div>
          <span className={fieldLabelClassName}>ציור</span>
          <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="ציור">
            {none}
            {(() => {
              const b = footprintBounds(footprint);
              const pad = Math.max(b.w, b.h) * 0.08;
              return (
                <button type="button" role="radio" aria-checked={!off} title="הפריט מצויר על התוכנית לפי הקטגוריה שלו, במידות ובגוון שלו" onClick={() => pick({})} className={tileClass(!off)}>
                  <svg viewBox={`${-b.w / 2 - pad} ${-b.h / 2 - pad} ${b.w + pad * 2} ${b.h + pad * 2}`} className="h-10 w-full" aria-hidden>
                    <ItemSymbol kind={kind} footprint={footprint} count={symbolCount(preview, kind)} tone={tone} drawStyle={drawStyleOf(preview)} chair={chairDrawOf(preview, preview.id)} lamp={lampDrawOf(preview, preview.id)} />
                  </svg>
                  <span className="w-full truncate text-center text-[10px] leading-tight text-ink-soft">{category?.label ?? "ציור"}</span>
                </button>
              );
            })()}
          </div>
        </div>
      )}

      {/* Which chair it is — a Chiavari and a ghost chair are both "a chair" to the category. */}
      {product.category === "chairs" && (
        <div>
          <span className={fieldLabelClassName}>{styleTitle("סוג הכיסא")}</span>
          <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label={startPoint !== undefined ? "נקודת התחלה" : "סוג הכיסא"}>
            {none}
            {CHAIR_STYLES.map((st) => {
              const on = !off && (chairStyleOf(preview) ?? "dining") === st;
              return (
                <button
                  key={st}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  title={CHAIR_STYLE_LABEL[st]}
                  onClick={() => pickStyle(st === "dining" ? undefined : st)}
                  className={tileClass(on)}
                >
                  <svg viewBox="-330 -330 660 660" className="h-9 w-9" aria-hidden>
                    <ItemSymbol
                      kind="chair"
                      footprint={st === "stool" ? { kind: "circle", diameterMm: 440 } : st === "bench" ? { kind: "rect", widthMm: 620, depthMm: 260 } : { kind: "rect", widthMm: st === "armchair" ? 560 : 440, depthMm: st === "armchair" ? 560 : 460 }}
                      count={1}
                      chairStyle={st}
                      // A tile is the STYLE's drawing, nothing of this row's own (its model, seat, colours).
                      chair={undefined}
                    />
                  </svg>
                  <span className="w-full truncate text-center text-[10px] leading-tight text-ink-soft">{CHAIR_STYLE_LABEL[st]}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Which candle piece it is — a ring of arms, a planar row, crystal tiers, a solitaire cluster,
          floating candles, a fire trough… (CandleStyle). Each tile draws THIS row's count of candles in
          that style; "אוטומטי" is what it drew before there was a choice. */}
      {product.category === "candlesticks" && (
        <div>
          <span className={fieldLabelClassName}>{styleTitle("סוג הפמוט")}</span>
          <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label={startPoint !== undefined ? "נקודת התחלה" : "סוג הפמוט"}>
            {none}
            {[undefined, ...CANDLE_STYLES].map((st) => {
              const on = !off && st === drawStyleOf(preview);
              const n = symbolCount(preview, "candlestick");
              const f: Footprint =
                st === undefined
                  ? resolveFootprint(preview)
                  : st === "fire"
                    ? { kind: "rect", widthMm: 640, depthMm: 180 }
                    : st === "row"
                      ? { kind: "rect", widthMm: 520, depthMm: 200 }
                      : { kind: "circle", diameterMm: 420 };
              const b = footprintBounds(f);
              const pad = Math.max(b.w, b.h) * 0.08;
              return (
                <button
                  key={st ?? "auto"}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  title={st ? CANDLE_STYLE_HINT[st] : "לפי הצורה: פריט ארוך - נרות בשורה, אחרת קנים במעגל"}
                  onClick={() => pickStyle(st)}
                  className={tileClass(on)}
                >
                  <svg viewBox={`${-b.w / 2 - pad} ${-b.h / 2 - pad} ${b.w + pad * 2} ${b.h + pad * 2}`} className="h-9 w-full" aria-hidden>
                    <ItemSymbol kind="candlestick" footprint={f} count={st === "tiered" ? Math.max(n, 13) : st === "lantern" ? 1 : n} tone={tone} drawStyle={st} />
                  </svg>
                  <span className="w-full truncate text-center text-[10px] leading-tight text-ink-soft">{st ? CANDLE_STYLE_LABEL[st] : "אוטומטי"}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* The candles themselves (lib/catalog/candles.ts CandleSpec — §5.3): what burns, how big, in
          what glass, how high each arm stands, what crystal hangs, how the arms curve — and how many
          arms. Every field blank = the candlestick it always was; a default is never stored. */}
      {/* A fire trough's look (lib/catalog/fire.ts, §5.4): candles in glasses or a gas burner, its
          stones, their colour and size, a burner's glass guard, the body's height — its material is the
          item's "גימור" (none = a white painted box, a burner's concrete). */}
      {product.category === "candlesticks" &&
        drawStyleOf(preview) === "fire" &&
        (() => {
          const fs = fireSpecOf(preview.appearance);
          const shape = resolveFootprint(preview).kind;
          const round = shape === "circle" || shape === "ellipse";
          const flame = fireFlameOf(fs, round);
          const own = fireDefaults(flame);
          const set = (patch: Parameters<typeof firePatch>[1]) => onChange({ fire: firePatch(fs, patch, round) as Record<string, unknown> | undefined });
          return (
            <div className="space-y-2.5">
              {!round && <Segmented label="האש" value={flame} options={FIRE_FLAMES.map((v) => [v, FIRE_FLAME_LABEL[v]] as const)} onChange={(v) => set({ flame: v })} />}
              <Segmented label="אבנים" value={fs?.stones ?? own.stones} options={FIRE_STONES.map((v) => [v, FIRE_STONES_LABEL[v]] as const)} onChange={(v) => set({ stones: v })} />
              {(fs?.stones ?? own.stones) !== "none" && (
                <>
                  <ColorField label="צבע האבנים" value={fs?.stoneColour ?? own.stoneColour} opacity={undefined} emptyLabel={own.stoneColour ? "לבן" : "מעורב"} onChange={(v) => set({ stoneColour: v ?? null })} onClear={() => set({ stoneColour: null })} />
                  <PanelRow label="גודל אבן (ס״מ)" htmlFor="fire-stone">
                    <NumberField id="fire-stone" decimals={1} min={0.8} max={10} value={(fs?.stoneSizeMm ?? own.stoneSizeMm) / 10} onChange={(v) => set({ stoneSizeMm: Math.round(v * 10) })} className="w-20" />
                  </PanelRow>
                </>
              )}
              <PanelRow label="גובה הגוף (ס״מ)" htmlFor="fire-body">
                <NumberField id="fire-body" decimals={0} min={3} max={100} value={Math.round((fs?.bodyHeightMm ?? own.bodyHeightMm) / 10)} onChange={(v) => set({ bodyHeightMm: Math.round(v * 10) })} className="w-20" />
              </PanelRow>
              {flame === "burner" && <SwitchRow checked={!!fs?.guard} onChange={(on) => set({ guard: on })} label="מגן זכוכית סביב המבער" hint="לוחות זכוכית שקופים סביב האש - מגן רוח." />}
            </div>
          );
        })()}
      {product.category === "candlesticks" &&
        drawStyleOf(preview) !== "fire" &&
        (() => {
          const spec = candleSpecOf(preview.appearance);
          const set = (patch: Parameters<typeof candlePatch>[1]) => onChange({ candles: candlePatch(spec, patch, drawStyleOf(preview)) as Record<string, unknown> | undefined });
          const kind = spec?.kind ?? "taper";
          const guard = spec?.guard ?? styleGuard(drawStyleOf(preview));
          const n = Math.max(1, arms ?? 0);
          const cm = (mm?: number) => (mm ? Math.round(mm / 10) : 0);
          return (
            <div className="space-y-2.5">
              {onArms && (
                <PanelRow label="מספר קנים / נרות" htmlFor="cs-arms">
                  <NumberField id="cs-arms" decimals={0} min={1} max={49} value={n} onChange={(v) => onArms(Math.max(1, Math.round(v)))} className="w-20" />
                </PanelRow>
              )}
              <Segmented label="סוג הנר" value={kind} options={CANDLE_KINDS.map((k) => [k, CANDLE_KIND_LABEL[k]] as const)} onChange={(k) => set({ kind: k })} />
              <div className="grid grid-cols-2 gap-2">
                <PanelRow label="קוטר הנר (ס״מ)" htmlFor="cs-d" stack>
                  <NumberField id="cs-d" decimals={1} min={0.5} max={30} value={(spec?.diameterMm ?? CANDLE_SIZE[kind].d) / 10} onChange={(v) => set({ diameterMm: Math.round(v * 10) })} className="w-20" />
                </PanelRow>
                <PanelRow label="גובה הנר (ס״מ)" htmlFor="cs-h" stack>
                  <NumberField id="cs-h" decimals={0} min={1} max={100} value={cm(spec?.heightMm ?? CANDLE_SIZE[kind].h)} onChange={(v) => set({ heightMm: Math.round(v * 10) })} className="w-20" />
                </PanelRow>
              </div>
              <Segmented label="מגן רוח" value={guard} options={CANDLE_GUARDS.map((g) => [g, CANDLE_GUARD_LABEL[g]] as const)} onChange={(g) => set({ guard: g })} />
              {guard !== "none" && (
                <div className="grid grid-cols-2 gap-2">
                  <PanelRow label="קוטר הזכוכית (ס״מ)" htmlFor="cs-gd" stack>
                    <NumberField id="cs-gd" decimals={0} min={2} max={60} value={cm(spec?.guardDiameterMm ?? GUARD_SIZE[guard].d)} onChange={(v) => set({ guard, guardDiameterMm: Math.round(v * 10) })} className="w-20" />
                  </PanelRow>
                  <PanelRow label="גובה הזכוכית (ס״מ)" htmlFor="cs-gh" stack>
                    <NumberField id="cs-gh" decimals={0} min={5} max={150} value={cm(spec?.guardHeightMm ?? GUARD_SIZE[guard].h)} onChange={(v) => set({ guard, guardHeightMm: Math.round(v * 10) })} className="w-20" />
                  </PanelRow>
                </div>
              )}
              <PanelRow label="גובה הקנים" htmlFor="cs-heights" stack>
                <Select id="cs-heights" value={spec?.heights ?? "equal"} onChange={(v) => set({ heights: v as CandleHeights })} options={CANDLE_HEIGHTS.map((h) => ({ value: h, label: CANDLE_HEIGHTS_LABEL[h] }))} />
              </PanelRow>
              {spec?.heights === "typed" && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="גובה כל קנה">
                  {Array.from({ length: n }, (_, i) => (
                    <NumberField
                      key={i}
                      aria-label={`גובה קנה ${i + 1} (ס״מ)`}
                      decimals={0}
                      min={0}
                      max={300}
                      value={cm(spec.stepHeightsMm?.[i])}
                      onChange={(v) => {
                        const next = Array.from({ length: n }, (_, k) => spec.stepHeightsMm?.[k] ?? 0);
                        next[i] = Math.round(v * 10);
                        set({ stepHeightsMm: next });
                      }}
                      className="w-14"
                    />
                  ))}
                </div>
              )}
              <Segmented label="טיפות קריסטל" value={spec?.drops ?? styleDrops(drawStyleOf(preview))} options={(["none", "some", "full"] as const).map((dv) => [dv, CANDLE_DROPS_LABEL[dv]] as const)} onChange={(dv) => set({ drops: dv })} />
              <Segmented label="צורת הזרוע" value={spec?.armShape ?? "straight"} options={(["straight", "s"] as const).map((a) => [a, ARM_SHAPE_LABEL[a]] as const)} onChange={(a) => set({ armShape: a })} />
              <SwitchRow checked={!!spec?.holderOnly} onChange={(on) => set({ holderOnly: on || null })} label="הגובה הוא של הפמוט, בלי הנר" hint="הפמוט נבנה בכל הגובה שהוזן, והנר עומד מעליו בגודל שלו." />
              <SwitchRow checked={!!spec?.shades} onChange={(on) => set({ shades: on || null })} label="אהילונים על הנרות" hint="אהילון קטן מעל כל נר - בצבע ובחומר של חלק ״אהיל״, ואם אין: בד שמנת מואר." />
              <SwitchRow checked={!!spec?.holderSet} onChange={(on) => set({ holderSet: on || null })} label="ערכת מחזיקים - נר על כל צורה מסובבת" hint="סט של כמה פמוטים בשורה אחת: על כל צורה עם גוף מסובב עומד נר משלו. כבוי - הצורות הנוספות נבנות לצד הפמוט, בלי נר." />
              <Note>הנרות נבנים בתלת־ממד בגודל האמיתי שלהם; על התוכנית הם מצוירים גדולים יותר כדי שייראו. מגן רוח מצויר על התוכנית כטבעת זכוכית סביב הנר.</Note>
            </div>
          );
        })()}

      {/* Which version of the picture — a chuppah's colonnade, a chandelier's crystal tiers, a corner
          sofa, a palm, a gate's round entrance… (SYMBOL_STYLES). */}
      {SYMBOL_STYLES[kind] && <StyleTiles kind={kind} product={preview} off={off} lead={none} title={startPoint !== undefined ? styleTitle("") : undefined} onPick={(symbolStyle) => pickStyle(symbolStyle)} />}

      {/* A chandelier's build beyond its style (lib/catalog/chandelier.ts): how many TIERS of lights
          stand one above the other and what CRYSTAL hangs from them — the plan and the room read one
          layout. The style's own answers are not stored (chandelierPatch), so a row follows its
          style until it says otherwise. */}
      {symbol === "chandelier" &&
        (() => {
          const style = drawStyleOf(preview);
          const built = chandelierOf(style, chandelierDrawOf(preview.appearance));
          const set = (patch: ChandelierSpec) => onChange({ chandelier: chandelierPatch(style, preview.appearance?.chandelier, patch) });
          const tiered = TIERED_STYLES.includes(built.style);
          const crystalled = CRYSTAL_STYLES.includes(built.style);
          const stranded = asksStrands(built);
          // THE SILHOUETTE is the base shape's body (the shape bar's "גוף"), offered here too with a
          // chandelier's own outlines, since this is where a chandelier is built.
          const profiled = PROFILED_STYLES.includes(built.style) && !!onProfile;
          const pendants = built.style === "pendants";
          if (!tiered && !crystalled && !stranded && !profiled && !pendants) return null;
          return (
            <div className="space-y-2">
              {profiled && (
                <RevolveFields value={preview.appearance?.revolve} onChange={(revolve) => onProfile!(revolve)} tiles={pendants ? PENDANT_GLASS_TILES : CHANDELIER_SILHOUETTES} onEditInView={onEditInView} />
              )}
              {/* GLASS PENDANTS: the glass is the shade (גוונים וצבעים — ענבר, עשן, שקוף, כרום), so here
                  only the metal, whether every globe takes its own shade, and their sizes. */}
              {pendants && (
                <>
                  <PanelRow label="מתכת - כובע וכבל" stack>
                    <Select
                      aria-label="מתכת"
                      value={built.fitting}
                      onChange={(v) => set({ fitting: v as PendantFitting })}
                      options={PENDANT_FITTINGS.map((f) => ({ value: f, label: FITTING_LABEL[f] }))}
                      className="w-full"
                    />
                  </PanelRow>
                  <SwitchRow
                    checked={built.glassMix}
                    onChange={(on) => set({ glassMix: on })}
                    label="כל גלובוס בגוון אחר"
                    hint={(preview.variants.filter((v) => !v.archived && v.swatch).length || 0) > 1 ? "הגלובוסים מתחלפים לפי הגוונים של הפריט, לפי הסדר." : "הוסיפו לפריט כמה גוונים (ענבר, עשן, שקוף, כרום) - וכל גלובוס יקבל את הבא."}
                  />
                  <SwitchRow checked={built.equal} onChange={(on) => set({ equal: on })} label="כל הגלובוסים באותו גודל" hint={built.equal ? "גלובוסים זהים סביב המרכז." : "בגדלים שונים, צפופים זה ליד זה."} />
                  {/* The supplier gaps round 3: the glass IS the bulb (an Edison, a globe, a tube), and a
                      cloud of drops — every globe on a cord of its own length. */}
                  <SwitchRow checked={built.bare} onChange={(on) => set({ bare: on })} label="נורה חשופה" hint="הזכוכית היא הנורה עצמה - חוט להט גבוה בפנים, בלי נורה נוספת. בחרו צורה ״נורת אדיסון״ או ״נורת צינור״." />
                  <Segmented<"steps" | "cloud" | "level">
                    label="הגלובוסים תלויים"
                    value={built.level ? "level" : built.cloud ? "cloud" : "steps"}
                    options={[
                      ["steps", "מדורג"],
                      ["cloud", "ענן"],
                      ["level", "בגובה אחד"],
                    ]}
                    onChange={(v) => set({ drops: v === "steps" ? undefined : v })}
                  />
                  <Note>{built.level ? "כל הגלובוסים תלויים מטבעת אחת, בגובה אחד." : built.cloud ? "הגלובוסים פזורים לכל עומק הפריט, כל אחד בגובה אחר." : "הגלובוסים יורדים במדרגות שוות."}</Note>
                </>
              )}
              {crystalled && built.style !== "linear" && built.style !== "hoop" && (
                <Segmented<"none" | "shade" | "tube">
                  label="אהילונים על הקנים"
                  value={built.armShades === "tube" ? "tube" : built.armShades ? "shade" : "none"}
                  options={[
                    ["none", "בלי"],
                    ["shade", "אהילון"],
                    ["tube", "צינור זכוכית"],
                  ]}
                  onChange={(v) => set({ armShades: v === "none" ? undefined : v === "tube" ? "tube" : true })}
                />
              )}
              {tiered && (
                <PanelRow label="קומות" htmlFor="chandelier-tiers">
                  <NumberField id="chandelier-tiers" decimals={0} min={1} max={CHANDELIER_TIERS_MAX} commitOnBlur value={built.tiers} onChange={(v) => set({ tiers: Math.round(v) })} className="w-20" />
                </PanelRow>
              )}
              {crystalled && (
                <PanelRow label="קריסטל" stack>
                  <Select
                    aria-label="קריסטל"
                    value={built.crystals}
                    onChange={(v) => set({ crystals: v as ChandelierCrystals })}
                    options={CHANDELIER_CRYSTALS.map((k) => ({ value: k, label: CRYSTALS_LABEL[k] }))}
                    className="w-full"
                  />
                </PanelRow>
              )}
              {stranded && (
                <PanelRow label={strandsLabel(built.style)} htmlFor="chandelier-strands">
                  <NumberField id="chandelier-strands" decimals={0} min={0} commitOnBlur value={built.strands} onChange={(v) => set({ strands: Math.round(v) })} className="w-20" />
                </PanelRow>
              )}
              <Note>{chandelierHint(built)}</Note>
            </div>
          );
        })()}

      {/* Which form an arrangement takes — a dome, a low cushion, a wild garden, a cascade, a runner,
          bud vases (lib/catalog/flower-draw.ts). Absent = by its height. The flowers in each tile are
          the row's own spec in its first shade, so the tiles show THIS arrangement six ways. */}
      {/* FLOWERS FOLLOW THEIR SHAPE (lib/catalog/flower-cover.ts): drawn as anything but a circle, an
          ellipse or a rectangle — a ring, an arc, a spiral, lines, several shapes — the arrangement has
          no form to pick: every shape is covered, at its own height. */}
      {(product.category === "flower-arrangements" || product.category === "centerpieces") && followsShape(resolveFootprint(preview)) && (
        <div className="space-y-2">
          <span className={fieldLabelClassName}>צורת הסידור</span>
          <Note>הפרחים מכסים כל צורה כפי שצוירה (טבעת, קשת, ספירלה, קו או קיר בחזית) כל אחת בגובה שלה. צורה גבוהה היא עמוד או שרוול של פרחים.</Note>
        </div>
      )}
      {(product.category === "flower-arrangements" || product.category === "centerpieces") && !followsShape(resolveFootprint(preview)) && !preview.appearance?.arrangement?.structure && (
        <div>
          <span className={fieldLabelClassName}>צורת הסידור</span>
          <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="צורת הסידור">
            {none}
            {[undefined, ...FLOWER_FORMS].map((form) => {
              const chosen = preview.appearance?.symbolStyle;
              const on = !off && (form === undefined ? !isFlowerForm(chosen) : chosen === form);
              const b = footprintBounds(resolveFootprint(preview));
              const shown = form ?? defaultFlowerForm(preview.dimensions.heightMm, b.w, b.h);
              const wide = shown === "runner";
              // "By the shape" is shown on a box a round form would not fill.
              const spec: FlowerDrawSpec = { form: shown, w: wide ? 1600 : 600, h: wide ? 360 : shown === "shape" ? 400 : 600, lines: drawLinesOf(preview), shade: tone, seed: 11 };
              return (
                <button
                  key={form ?? "auto"}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  title={form ? FLOWER_FORM_HINT[form] : "לפי גובה הסידור"}
                  onClick={() => pick({ symbolStyle: form })}
                  className={tileClass(on)}
                >
                  <svg viewBox={wide ? "-840 -340 1680 680" : "-340 -340 680 680"} className="h-10 w-full" aria-hidden>
                    <FlowerDrawing spec={spec} />
                  </svg>
                  <span className="w-full truncate text-center text-[10px] leading-tight text-ink-soft">{form ? FLOWER_FORM_LABEL[form] : `אוטומטי (${FLOWER_FORM_LABEL[shown]})`}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* A chuppah's build beyond its style (lib/catalog/chuppah.ts): its posts, their finish, its roof
          — on a round one the roof's section is the base's body — where its flowers are and in what
          colour, a meadow at the posts' feet, sheer drapes. The plan and the room read one layout; a
          plain chuppah stores nothing (chuppahPatch). The rotunda is its own build. */}
      {symbol === "chuppah" &&
        drawStyleOf(preview) !== "rotunda" &&
        (() => {
          const built = chuppahOf(chuppahDrawOf(preview.appearance));
          const set = (patch: ChuppahSpec) => onChange({ chuppah: chuppahPatch(preview.appearance?.chuppah, patch) });
          const fp = resolveFootprint(preview);
          const round = fp.kind === "circle" || fp.kind === "ellipse";
          // What the posts are when the row says nothing: four, or a drawn outline's corners.
          const fpBox = footprintBounds(fp);
          const ownPosts = chuppahLayout(fpBox.w, fpBox.h, round, { ...built, posts: null }, fp.kind === "custom" ? fp.outline : undefined).posts.length;
          const flowered = built.flowers !== "none" || built.roof === "flowers" || built.meadow;
          return (
            <div className="space-y-2">
              {round && onProfile && <RevolveFields value={preview.appearance?.revolve} onChange={(revolve) => onProfile(revolve)} tiles={CHUPPAH_ROOF_TILES} onEditInView={onEditInView} />}
              <PanelRow label="עמודים" htmlFor="chuppah-posts">
                <NumberField id="chuppah-posts" decimals={0} min={0} max={12} commitOnBlur value={built.posts ?? ownPosts} onChange={(v) => set({ posts: Math.round(v) === ownPosts ? undefined : Math.round(v) })} className="w-20" />
              </PanelRow>
              <Note>{built.posts === 0 ? "בלי עמודים - החופה תלויה מהתקרה בכבלים." : round ? "העמודים מסביב, והחזית פתוחה." : "בפינות הצורה; יותר מארבעה - גם לאורך הצלעות הארוכות. 0 = תלויה מהתקרה."}</Note>
              {built.posts !== 0 && (
                <PanelRow label="חומר העמודים" stack>
                  <Select aria-label="חומר העמודים" value={built.finish} onChange={(v) => set({ finish: v as ChuppahFinish })} options={CHUPPAH_FINISHES.map((f) => ({ value: f, label: CHUPPAH_FINISH_LABEL[f] }))} className="w-full" />
                </PanelRow>
              )}
              <PanelRow label="גג" stack>
                <Select aria-label="גג החופה" value={built.roof} onChange={(v) => set({ roof: v as ChuppahRoof })} options={CHUPPAH_ROOFS.map((f) => ({ value: f, label: CHUPPAH_ROOF_LABEL[f] }))} className="w-full" />
              </PanelRow>
              <PanelRow label="פרחים" stack>
                <Select aria-label="פרחי החופה" value={built.flowers} onChange={(v) => set({ flowers: v as ChuppahFlowers })} options={CHUPPAH_FLOWER_SPOTS.map((f) => ({ value: f, label: CHUPPAH_FLOWERS_LABEL[f] }))} className="w-full" />
              </PanelRow>
              {flowered && (
                <PanelRow label="צבע הפרחים">
                  <SwatchField value={built.bloom} onChange={(bloom) => onChange({ chuppah: chuppahPatch({ ...preview.appearance?.chuppah, bloom: undefined }, bloom ? { bloom } : {}) })} label="צבע הפרחים" />
                </PanelRow>
              )}
              <SwitchRow checked={built.meadow} onChange={(on) => set({ meadow: on })} label="פרחים על הרצפה סביב העמודים" />
              {built.posts !== 0 && <SwitchRow checked={built.drapes} onChange={(on) => set({ drapes: on })} label="וילון שיפון בכל עמוד" hint="בד שקוף אסוף בכל עמוד, ומלמעלה ביניהם." />}
            </div>
          );
        })()}

      {/* THE ENVELOPE is the base shape's body (the shape bar's "צללית"), offered here too with an
          arrangement's own outlines: the room lays the heads on it and fills it (lib/scene/flowers.ts).
          A runner and bud vases have none. */}
      {(symbol === "flowers" || symbol === "centerpiece") &&
        onProfile &&
        !preview.appearance?.arrangement?.structure &&
        (() => {
          const fp = resolveFootprint(preview);
          if (followsShape(fp)) return null;
          const b = footprintBounds(fp);
          const chosen = preview.appearance?.symbolStyle;
          const form = isFlowerForm(chosen) ? chosen : defaultFlowerForm(preview.dimensions.heightMm, b.w, b.h);
          if (form === "runner" || form === "bud" || form === "single") return null;
          return <RevolveFields value={preview.appearance?.revolve} onChange={(revolve) => onProfile(revolve)} tiles={FLOWER_ENVELOPES} onEditInView={onEditInView} />;
        })()}

      {/* How FULL it is drawn, a runner's fall off its table, a hung piece's strands (ArrangementSpec,
          lib/catalog/flower-spec.ts). Drawing only — the stems ordered and quoted are the spec's rows. */}
      {(product.category === "flower-arrangements" || product.category === "centerpieces") &&
        (() => {
          const a = preview.appearance?.arrangement;
          const set = (patch: Parameters<typeof arrangementPatch>[1]) => onChange({ arrangement: arrangementPatch(a, patch) });
          const fp = resolveFootprint(preview);
          const b = footprintBounds(fp);
          const chosen = preview.appearance?.symbolStyle;
          const form = followsShape(fp) ? "shape" : isFlowerForm(chosen) ? chosen : defaultFlowerForm(preview.dimensions.heightMm, b.w, b.h);
          // A STRUCTURED row (./structure-fields.tsx) is its stems: what lays an automatic one is not asked.
          if (a?.structure) return <StructureFields preview={preview} tone={tone} onArrangement={(arrangement) => onChange({ arrangement })} onEdit={onEditStems} />;
          return (
            <div className="space-y-2">
              {/* …nor may a flower area's mix (EVE-211) be put together stem by stem: its flowers are per m². */}
              {!a?.area && <StructureFields preview={preview} tone={tone} onArrangement={(arrangement) => onChange({ arrangement })} />}
              {/* A TABLE GARDEN (lib/catalog/table-bed.ts, §7.2): on a table it takes the table's own
                  shape, smaller — a band down a long table, a disc on a round one. */}
              {product.layer === "table" && (
                <>
                  <SwitchRow
                    checked={!!a?.bed}
                    onChange={(on) => set({ bed: on ? {} : undefined })}
                    label="גינת ירק על השולחן"
                    hint="על השולחן הסידור מקבל את צורת השולחן, קטנה יותר: פס לאורך שולחן ארוך (40 ס״מ מכל צד לכלים, 30 מהקצוות), עיגול 40 ס״מ פנימה בשולחן עגול. נמדד לפי אורך הערוגה."
                  />
                  {a?.bed && (
                    <PanelRow label="רוחב הערוגה (ס״מ)" htmlFor="arr-bed-w">
                      <NumberField id="arr-bed-w" decimals={0} min={0} max={300} commitOnBlur value={Math.round((a.bed.widthMm ?? 0) / 10)} onChange={(v) => set({ bed: v > 0 ? { widthMm: Math.round(v * 10) } : {} })} className="w-20" />
                    </PanelRow>
                  )}
                </>
              )}
              {form === "shape" && (
                <>
                  <PanelRow label="ליפוף ספירלי (סיבובים)" htmlFor="arr-spiral">
                    <NumberField id="arr-spiral" decimals={1} min={0} max={12} commitOnBlur value={a?.spiral ?? 0} onChange={(v) => set({ spiral: v > 0 ? v : undefined })} className="w-20" />
                  </PanelRow>
                  <Note>0 = כיסוי מלא מכל הצדדים. מספר - הפרחים מטפסים בספירלה סביב צורה גבוהה (עמוד).</Note>
                </>
              )}
              {form !== "shape" && form !== "bud" && (
                <SwitchRow checked={a?.fullness !== "spec"} onChange={(on) => set({ fullness: on ? undefined : "spec" })} label="סידור מלא" hint="הפרחים מכסים את כל הסידור, בתמהיל של המפרט. כבוי - מצוירים בדיוק הגבעולים שבמפרט." />
              )}
              {/* Spikes and blossom branches (lib/scene/flowers.ts STALKED) stand out of full flowers: where. */}
              {(form === "dome" || form === "cushion" || form === "garden" || form === "runner") && a?.fullness !== "spec" && preview.layer !== "ceiling" && (product.flowers ?? []).some((l) => STALKED.has(plantOfLine(l)?.id ?? "")) && (
                <SwitchRow checked={a?.branches === "up"} onChange={(on) => set({ branches: on ? "up" : undefined })} label="ענפים זקופים" hint="בתלת־ממד, ענפי הפריחה עומדים מעל הפרחים. כבוי - הם יוצאים לכל הצדדים." />
              )}
              {form === "runner" && (
                <PanelRow label="נפילה מקצה השולחן" stack>
                  <Select
                    aria-label="נפילה מקצה השולחן"
                    value={a?.fall ?? "none"}
                    onChange={(v) => set({ fall: v === "none" ? undefined : (v as "start" | "end" | "both") })}
                    options={[
                      { value: "none", label: "בלי נפילה" },
                      { value: "end", label: "מקצה אחד" },
                      { value: "start", label: "מהקצה השני" },
                      { value: "both", label: "משני הקצוות" },
                    ]}
                    className="w-full"
                  />
                </PanelRow>
              )}
              {preview.layer === "ceiling" && (
                <>
                  <PanelRow label="גדילים נופלים (ס״מ)" htmlFor="arr-trail">
                    <NumberField id="arr-trail" decimals={0} min={0} max={400} commitOnBlur value={Math.round((a?.trailMm ?? 0) / 10)} onChange={(v) => set({ trailMm: v > 0 ? Math.round(v * 10) : undefined })} className="w-20" />
                  </PanelRow>
                  <Note>גדילי פרחים תלויים מתחת לסידור (ויסטריה) - האורך של הארוך שבהם. 0 = בלי.</Note>
                </>
              )}
            </div>
          );
        })()}
    </div>
  );
}

/** What the "ציור" group reads back: the picture's version as it is set (its style's label), or
 *  nothing to say when the category has a single drawing. */
export function pictureLabel(p: Product, symbol: SymbolKind | null): string | null {
  if (!symbol) return null;
  if (symbol === "chair") return CHAIR_STYLE_LABEL[chairStyleOf(p) ?? "dining"];
  const style = drawStyleOf(p);
  if (symbol === "candlestick") return style ? (CANDLE_STYLE_LABEL[style as keyof typeof CANDLE_STYLE_LABEL] ?? null) : null;
  const set = SYMBOL_STYLES[symbol];
  return set?.label[style ?? set.styles[0]] ?? null;
}
