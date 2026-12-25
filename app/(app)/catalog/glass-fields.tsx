"use client";

// A glass part's RELIEF (lib/catalog/glass.ts) — what is pressed into a turned glass piece: ribs,
// lobes, cut-crystal diamonds, hobnail bumps, a swirl — how many round it, its lip (plain, scalloped,
// wavy), a band of gold round the lip, and lustre. Nothing set = smooth, as it always was. Since the
// item editor's finish card (Plan 2) it is a part's finish (`Finish.relief`), shown there under
// "תבליט" on a glass or crystal part — no longer a group of its own on the row.
import { GLASS_COUNT, GLASS_RELIEFS, GLASS_RELIEF_LABEL, GLASS_RIMS, GLASS_RIM_LABEL, glassCountOf, glassPatch, type GlassRelief, type GlassRim, type GlassSpec } from "@/lib/catalog/glass";
import { Segmented } from "@/components/segmented";
import { NumberField } from "@/components/number-field";
import { PanelRow, Note } from "@/components/inspector-bar";
import { ColorField } from "@/components/style-fields";
import { SwitchRow } from "@/components/toggle";

export function ReliefFields({ value, onChange }: { value: GlassSpec | undefined; onChange: (v: GlassSpec | undefined) => void }) {
  const set = (patch: Partial<GlassSpec>) => onChange(glassPatch(value, patch));
  const relief: GlassRelief = value?.relief ?? "smooth";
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
          <NumberField id="glass-count" className="w-20" value={glassCountOf(value ?? {})} min={3} max={80} size="sm" aria-label="כמה סביב" onChange={(v) => set({ count: v || GLASS_COUNT[relief] })} />
        </PanelRow>
      )}
      <Segmented<GlassRim> label="שפה" value={value?.rim ?? "plain"} options={GLASS_RIMS.map((r) => [r, GLASS_RIM_LABEL[r]] as [GlassRim, string])} onChange={(rim) => set({ rim })} />
      <ColorField label="פס בשפה" value={value?.rimBand} opacity={undefined} emptyLabel="ללא" onChange={(rimBand) => set({ rimBand })} onClear={() => set({ rimBand: undefined })} />
      <SwitchRow checked={!!value?.lustre} onChange={(lustre) => set({ lustre })} label="ברק מתכתי" hint="זכוכית צבעונית בברק פנינה־מתכת." />
      <Note>התבליט נבנה בגוף עצמו בתלת־ממד — פסים, חריטת יהלום, נקודות — כך שזכוכית שקופה נראית לפי האור שהיא תופסת.</Note>
    </div>
  );
}
