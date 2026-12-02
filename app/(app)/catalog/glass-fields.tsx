"use client";

// The "זכוכית" group of the shape editor (the supplier gaps round 2, lib/catalog/glass.ts): what is
// pressed into a turned glass piece — ribs, lobes, cut-crystal diamonds, hobnail bumps, a swirl —
// how many round it, its lip (plain, scalloped, wavy), a band of gold round the lip, and lustre.
// Nothing set = smooth, as it always was.
import type { MapAppearance } from "@/lib/catalog/types";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { GLASS_COUNT, GLASS_RELIEFS, GLASS_RELIEF_LABEL, GLASS_RIMS, GLASS_RIM_LABEL, glassCountOf, glassPatch, glassSpecOf, type GlassRelief, type GlassRim, type GlassSpec } from "@/lib/catalog/glass";
import { Segmented } from "@/components/segmented";
import { NumberField } from "@/components/number-field";
import { PanelRow, Note } from "@/components/inspector-bar";
import { ColorField } from "@/components/style-fields";
import { SwitchRow } from "@/components/toggle";

/** The pictures built as turned bodies a relief can be pressed into. */
const TURNED: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["vase", "candlestick", "lamp", "chandelier"]);
export const takesGlass = (kind: SymbolKind | null | undefined, turned: boolean): boolean => (kind ? TURNED.has(kind) : false) || turned;

export function glassSummary(appearance: MapAppearance | undefined): string {
  const g = glassSpecOf(appearance);
  if (!g) return "חלק";
  return [g.relief ? GLASS_RELIEF_LABEL[g.relief] : null, g.rim ? `שפה ${GLASS_RIM_LABEL[g.rim]}` : null, g.rimBand ? "פס בשפה" : null, g.lustre ? "ברק" : null].filter(Boolean).join(" · ");
}

export function GlassFields({ appearance, onChange }: { appearance: MapAppearance | undefined; onChange: (patch: Partial<MapAppearance>) => void }) {
  const spec = glassSpecOf(appearance);
  const set = (patch: Partial<GlassSpec>) => onChange({ glass: glassPatch(spec, patch) as MapAppearance["glass"] });
  const relief: GlassRelief = spec?.relief ?? "smooth";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="תבליט">
        {GLASS_RELIEFS.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={relief === r}
            onClick={() => set({ relief: r, count: undefined })}
            className={"rounded-sm border px-1 py-1.5 text-[11px] font-semibold " + (relief === r ? "border-accent bg-accent-wash text-accent-deep" : "border-border text-ink-soft hover:border-accent")}
          >
            {GLASS_RELIEF_LABEL[r]}
          </button>
        ))}
      </div>
      {relief !== "smooth" && (
        <PanelRow label="כמה סביב" htmlFor="glass-count">
          <NumberField id="glass-count" className="w-20" value={glassCountOf(spec ?? {})} min={3} max={80} size="sm" aria-label="כמה סביב" onChange={(v) => set({ count: v || GLASS_COUNT[relief] })} />
        </PanelRow>
      )}
      <Segmented<GlassRim> label="שפה" value={spec?.rim ?? "plain"} options={GLASS_RIMS.map((r) => [r, GLASS_RIM_LABEL[r]] as [GlassRim, string])} onChange={(rim) => set({ rim })} />
      <ColorField label="פס בשפה" value={spec?.rimBand} opacity={undefined} emptyLabel="ללא" onChange={(rimBand) => set({ rimBand })} onClear={() => set({ rimBand: undefined })} />
      <SwitchRow checked={!!spec?.lustre} onChange={(lustre) => set({ lustre })} label="ברק מתכתי" hint="זכוכית צבעונית בברק פנינה־מתכת." />
      <Note>התבליט נבנה בגוף עצמו בתלת־ממד — פסים, חריטת יהלום, נקודות — כך שזכוכית שקופה נראית לפי האור שהיא תופסת.</Note>
    </div>
  );
}
