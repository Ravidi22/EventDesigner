"use client";

import { useState } from "react";
import { PencilRuler, Shapes, Sprout } from "lucide-react";
import type { ArrangementSpec, Product } from "@/lib/catalog/types";
import { defaultFlowerForm, FLOWER_FORM_LABEL, isFlowerForm } from "@/lib/catalog/flower-draw";
import { arrangementPatch, flowerDrawSpecOf, followsShape } from "@/lib/catalog/flower-spec";
import { isTemplateForm, TEMPLATE_FORMS, templateStructure, type TemplateForm } from "@/lib/catalog/flower-structure";
import { productVessel } from "@/lib/catalog/vessel";
import { resolve } from "@/lib/studio/catalog-resolver";
import { footprintBounds, resolveFootprint } from "@/lib/studio/footprint";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Note, PanelRow } from "@/components/inspector-bar";
import { Select } from "@/components/select";

// A STRUCTURED arrangement in the appearance editor (spec 2026-12-15-flower-library, step 3): turning
// the automatic drawing into stems set in a base ("הפיכה לסידור חופשי"), laying them again from a
// template, or going back. Moving single stems is step 4's part mode; this is the switch and the
// templates; moving single stems is part mode (./stem-view.tsx). The stems live in the row's appearance (lib/catalog/flower-structure.ts); the counts and
// the size are derived from them on save.

const BASE_LABEL = { foam: "ספוג", vessel: "פי הכלי", ball: "כדור" } as const;

/** The vessel a row is made in, as its outer size — its mouth becomes the base. */
function vesselSize(p: Product): { wMm: number; dMm: number; hMm: number } | undefined {
  const id = productVessel(p);
  const v = id ? resolve(id)?.product : undefined;
  if (!v) return undefined;
  const d = v.dimensions;
  const w = d.diameterMm ?? d.widthMm ?? 0;
  return w > 0 && d.heightMm > 0 ? { wMm: w, dMm: d.diameterMm ?? d.depthMm ?? w, hMm: d.heightMm } : undefined;
}

export function StructureFields({ preview, tone, onArrangement, onEdit }: { preview: Product; tone?: string; onArrangement: (a: ArrangementSpec | undefined) => void; onEdit?: () => void }) {
  const a = preview.appearance?.arrangement;
  const st = a?.structure;
  const fp = resolveFootprint(preview);
  const b = footprintBounds(fp);
  const chosen = preview.appearance?.symbolStyle;
  const current = followsShape(fp) ? "shape" : isFlowerForm(chosen) ? chosen : defaultFlowerForm(preview.dimensions.heightMm, b.w, b.h);
  const [form, setForm] = useState<TemplateForm>(isTemplateForm(current) ? current : "dome");
  const [asking, setAsking] = useState<"relay" | "auto" | null>(null);
  const named = (preview.flowers ?? []).filter((l) => l.name.trim() !== "");

  /** The template's stems, from the row's automatic drawing at its size — the lines, shade and seed. */
  const lay = (f: TemplateForm) => {
    const bare: Product = {
      ...preview,
      appearance: preview.appearance && {
        ...preview.appearance,
        arrangement: arrangementPatch(a, { structure: undefined }),
      },
    };
    const structure = templateStructure({
      form: f,
      spec: flowerDrawSpecOf(bare, resolveFootprint(bare), tone),
      heightMm: preview.dimensions.heightMm || 300,
      vessel: vesselSize(preview),
    });
    if (structure) onArrangement(arrangementPatch(a, { structure }));
  };

  if (!st) {
    // What keeps a row automatic: a form no template lays, an envelope (צללית — a ball, a tower: its
    // side is step 4's), a hung piece, or no lines to make stems of.
    const why =
      preview.layer === "ceiling"
        ? "סידור תלוי נשאר אוטומטי בשלב הזה."
        : !named.length
          ? "הוסיפו שורות למפרט הפרחים — מהן נעשים הגבעולים."
          : !isTemplateForm(current)
            ? `צורה "${FLOWER_FORM_LABEL[current]}" נשארת אוטומטית; בחרו כיפה, כרית, גן, מפל או ראנר.`
            : preview.appearance?.revolve && preview.appearance.revolve.length >= 2
              ? "סידור עם צללית נשאר אוטומטי בשלב הזה."
              : null;
    return (
      <div className="space-y-1.5">
        <Button type="button" variant="outline" size="sm" disabled={!!why} onClick={() => lay(form)}>
          <Sprout className="h-4 w-4" strokeWidth={2} />
          הפיכה לסידור חופשי
        </Button>
        <Note>{why ?? "הסידור יהפוך לגבעולים נעוצים בבסיס, כפי שהוא מצויר עכשיו. מאז הכמויות והמידות נספרות מהגבעולים."}</Note>
      </div>
    );
  }

  const n = st.stems.length;
  return (
    <div className="space-y-2">
      <PanelRow label="סידור חופשי">
        <span className="nums text-sm text-ink">
          {n} גבעולים · בסיס: {BASE_LABEL[st.base.kind]}
        </span>
      </PanelRow>
      <PanelRow label="תבנית" stack>
        <div className="flex items-center gap-2">
          <Select
            aria-label="תבנית לסידור"
            value={form}
            onChange={(v) => isTemplateForm(v) && setForm(v)}
            options={TEMPLATE_FORMS.map((f) => ({
              value: f,
              label: FLOWER_FORM_LABEL[f],
            }))}
            className="flex-1"
          />
          <Button type="button" variant="outline" size="sm" onClick={() => setAsking("relay")}>
            <Shapes className="h-4 w-4" strokeWidth={2} />
            התחלה מתבנית
          </Button>
        </div>
      </PanelRow>
      {onEdit && (
        <Button type="button" variant="outline" size="sm" className="w-full" onClick={onEdit}>
          <PencilRuler className="h-4 w-4" strokeWidth={2} />
          עריכת הסידור
        </Button>
      )}
      <Note>הכמויות והמידות נספרות מהגבעולים. הוספה, הזזה, הטיה וקיצור של גבעולים — בעריכת הסידור.</Note>
      <Button type="button" variant="ghost" size="sm" onClick={() => setAsking("auto")}>
        חזרה לסידור אוטומטי
      </Button>
      <ConfirmDialog
        open={asking === "relay"}
        tone="neutral"
        title={`להניח את הסידור מחדש כ"${FLOWER_FORM_LABEL[form]}"?`}
        body={`כל ${n} הגבעולים שבסידור יוחלפו בגבעולים של התבנית.`}
        confirmLabel="הנחה מתבנית"
        onConfirm={() => {
          setAsking(null);
          lay(form);
        }}
        onClose={() => setAsking(null)}
      />
      <ConfirmDialog
        open={asking === "auto"}
        title="לחזור לסידור אוטומטי?"
        body="הגבעולים יימחקו, והסידור יצויר שוב מהמפרט בצורה שנבחרה."
        confirmLabel="חזרה לאוטומטי"
        onConfirm={() => {
          setAsking(null);
          onArrangement(arrangementPatch(a, { structure: undefined }));
        }}
        onClose={() => setAsking(null)}
      />
    </div>
  );
}
