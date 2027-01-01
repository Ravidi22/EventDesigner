"use client";

// "עיצוב החלק" — one short form per kind of table piece (EVE-147, spec §3, DECIDE 4a): what a plate,
// a glass, a fork… IS, asked as picture tiles where the choice is the picture and as a segmented row
// where it is a word. Above it, the piece from above and from the side, drawn by the same code as the
// plan (lib/catalog/piece-glyph.ts) and the room (lib/catalog/piece-look.ts pieceProfile); the 3D is
// the drawer's own button. Every choice goes back to the drawer's draft as `appearance.piece`, holding
// only what differs from what the row already reads as (lib/catalog/piece-form.ts piecePatch).
import { useId, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import type { Product } from "@/lib/catalog/types";
import { pieceDesignOf, pieceMaterialOf, pieceProfile, type PieceDesign } from "@/lib/catalog/piece-look";
import { glyphColour, pieceTopView } from "@/lib/catalog/piece-glyph";
import { pieceFormFields, piecePatch, type PieceFormField } from "@/lib/catalog/piece-form";
import { uploadFile } from "@/lib/files/upload";
import { GlyphDefs, PieceGlyph } from "@/components/setting-glyph";
import { Segmented } from "@/components/segmented";
import { ColourPopover } from "@/components/colour-picker";
import { Button } from "@/components/button";
import { fieldLabelClassName } from "@/components/control";

/** The piece's size from above, in mm: a round row's ⌀ both ways, else its width × depth. */
function sizeOf(product: Product): { W: number; L: number; H: number } {
  const d = product.dimensions;
  const round = !!d.diameterMm;
  return { W: round ? d.diameterMm! : (d.widthMm || 100), L: round ? d.diameterMm! : (d.depthMm || 100), H: d.heightMm || 20 };
}

/** A plate's usual ⌀ per role, mm — the role tiles are drawn to it, so a charger reads bigger than a
 *  side plate before either is picked. Drawing only: the row's own size is what is stored. */
const ROLE_MM: Record<string, number> = { charger: 330, dinner: 270, dessert: 210, side: 180, bowl: 170 };

/** One drawing from above, framed to its own box — or, with `frameMm`, to a box that size around the
 *  middle (tiles of one row drawn to one scale). */
function TopView({ design, product, uid, className, sizeMm, frameMm }: { design: PieceDesign; product: Product; uid: string; className?: string; sizeMm?: number; frameMm?: number }) {
  const own = sizeOf(product);
  const W = sizeMm ?? own.W;
  const L = sizeMm ?? own.L;
  const colour = glyphColour(design, product.appearance?.style?.fill);
  const material = pieceMaterialOf(product);
  const prims = pieceTopView(design, W, L, colour, material ? { material } : {});
  const pad = Math.max(W, L) * 0.08;
  const box = frameMm ? `${-frameMm / 2} ${-frameMm / 2} ${frameMm} ${frameMm}` : `${-W / 2 - pad} ${-L / 2 - pad} ${W + 2 * pad} ${L + 2 * pad}`;
  return (
    <svg viewBox={box} className={className} aria-hidden>
      <defs>
        <GlyphDefs uid={uid} />
      </defs>
      <PieceGlyph prims={prims} uid={uid} colour={colour} idBase={`${uid}-g`} />
    </svg>
  );
}

/** The turned pieces from the side — the profile the room turns, mirrored about the axis. */
function SideView({ design, product, className }: { design: PieceDesign; product: Product; className?: string }) {
  const { W, H } = sizeOf(product);
  const prof = pieceProfile(design, { R: W / 2, H });
  if (!prof || prof.length < 2) return null;
  const right = prof.map((p) => `${p.r.toFixed(1)} ${(-p.z).toFixed(1)}`);
  const left = [...prof].reverse().map((p) => `${(-p.r).toFixed(1)} ${(-p.z).toFixed(1)}`);
  const top = Math.max(...prof.map((p) => p.z));
  const pad = Math.max(W, top) * 0.08;
  return (
    <svg viewBox={`${-W / 2 - pad} ${-top - pad} ${W + 2 * pad} ${top + 2 * pad}`} className={className} aria-hidden>
      <path d={`M${right.join(" L")} L${left.join(" L")} Z`} fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth={Math.max(W, top) / 160} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** One field asked as tiles: each option drawn as the piece would be with it. */
function Tiles({ field, design, product, onPick }: { field: PieceFormField; design: PieceDesign; product: Product; onPick: (value: string) => void }) {
  const uid = useId().replace(/:/g, "");
  const current = (design as unknown as Record<string, unknown>)[field.field];
  const byRole = design.kind === "plate" && field.field === "role";
  return (
    <div>
      <span className={fieldLabelClassName}>{field.label}</span>
      <div role="radiogroup" aria-label={field.label} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {field.options.map(([value, label]) => {
          const on = current === value;
          const shown = { ...design, [field.field]: value } as PieceDesign;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onPick(value)}
              className={`flex flex-col items-center gap-1 rounded-md border p-1.5 text-xs transition-colors ${on ? "border-accent bg-accent-tint font-semibold text-accent" : "border-border bg-surface text-ink hover:bg-inset"}`}
            >
              <TopView design={shown} product={product} uid={`${uid}-${value}`} className="h-12 w-full" {...(byRole ? { sizeMm: ROLE_MM[value], frameMm: 360 } : {})} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** `onChange` takes the change as a function of the row AS IT IS when applied (#86 review): a field
 *  picked while a pattern picture uploads is not lost when the upload lands. */
export function PieceForm({ product, onColour, onChange }: { product: Product; /** The row's own colour, asked here for a napkin. */ onColour?: (hex: string) => void; onChange: (make: (current: Product) => Record<string, unknown> | undefined) => void }) {
  const uid = useId().replace(/:/g, "");
  const fileRef = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const design = pieceDesignOf(product);
  if (!design) return null;
  const fields = pieceFormFields(design.kind);
  const turned = !!pieceProfile(design, { R: 50, H: 20 });
  const pick = (field: string, value: string) => onChange((cur) => piecePatch(cur, field, value));

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUpload({ busy: true });
    try {
      const { url } = await uploadFile(file, "product");
      // The pattern becomes "image" and the picture is stored with it, in one change.
      onChange((cur) => {
        const withImage = piecePatch(cur, "pattern", "image");
        return piecePatch({ ...cur, appearance: { ...cur.appearance!, piece: withImage } }, "patternImage", url);
      });
      setUpload({ busy: false });
    } catch (e) {
      setUpload({ busy: false, error: e instanceof Error ? e.message : "ההעלאה נכשלה" });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      {/* Only a turned piece (a plate, a glass) has a side to show; cutlery, a napkin, a card are flat. */}
      <div className={`grid gap-2 rounded-md border border-inset-border bg-inset p-2.5 ${turned ? "grid-cols-2" : "grid-cols-1"}`}>
        <figure className="flex flex-col items-center gap-1">
          <TopView design={design} product={product} uid={`${uid}-top`} className="h-28 w-full" />
          <figcaption className="text-xs text-muted">מלמעלה</figcaption>
        </figure>
        {turned && (
          <figure className="flex flex-col items-center justify-end gap-1">
            <SideView design={design} product={product} className="h-28 w-full" />
            <figcaption className="text-xs text-muted">מהצד</figcaption>
          </figure>
        )}
      </div>
      {onColour && (
        <div>
          <span className={fieldLabelClassName}>צבע</span>
          <ColourPopover label="צבע המפית" value={product.appearance?.style?.fill} onChange={onColour} swatchClassName="h-8 w-8" />
        </div>
      )}
      {fields.map((f) =>
        f.tiles ? (
          <Tiles key={f.field} field={f} design={design} product={product} onPick={(v) => pick(f.field, v)} />
        ) : (
          <div key={f.field}>
            <Segmented label={f.label} value={String((design as unknown as Record<string, unknown>)[f.field])} options={f.options} onChange={(v) => pick(f.field, v)} />
            {design.kind === "plate" && f.field === "pattern" && design.pattern === "image" && (
              <div className="mt-2 flex items-center gap-2">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
                <Button type="button" variant="outline" size="sm" disabled={upload.busy} onClick={() => fileRef.current?.click()}>
                  <ImagePlus className="h-4 w-4" aria-hidden />
                  {upload.busy ? "מעלה…" : design.patternImage ? "החלפת התמונה" : "העלאת תמונה לדוגמה"}
                </Button>
                {upload.error && <span role="alert" className="text-xs text-alert-ink">{upload.error}</span>}
              </div>
            )}
          </div>
        ),
      )}
    </div>
  );
}
