"use client";

// The "חלקים" group of the shape editor (the supplier gaps round 1, lib/catalog/pieces.ts): each
// piece of the item's picture — a chair's frame · seat · cushion, a lamp's base · shade, a
// chandelier's frame · arms · shade · crystal, a candlestick's frame · arms · candles — in its own
// colour and material. A row with shades may give the shade being looked at its own answer ("לגוון
// … בלבד"): the black chair's black cushion. Nothing set = the picture as it always was.
import { useState } from "react";
import type { MapAppearance } from "@/lib/catalog/types";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { PICTURE_PIECES, PIECE_DEFAULT_WORD, PIECE_LABEL, piecesOf, withPiece, withShadePiece, type PieceKey, type PieceLook, type PieceLooks } from "@/lib/catalog/pieces";
import { chairDesignOf, cushionOf } from "@/lib/catalog/chair";
import { isMaterial, MATERIAL_LABEL, MATERIALS } from "@/lib/catalog/material";
import { ColorField } from "@/components/style-fields";
import { Select } from "@/components/select";
import { PanelRow, Note } from "@/components/inspector-bar";
import { Segmented } from "@/components/segmented";
import { SwitchRow } from "@/components/toggle";
import { Swatch } from "@/components/swatch-field";

/** The pieces this picture has (none = no group). */
export const piecesFor = (kind: SymbolKind | null | undefined): PieceKey[] => (kind ? (PICTURE_PIECES[kind] ?? []) : []);

/** What the group reads back: how many pieces have a look of their own, with their colours. */
export function PiecesSummary({ appearance, shadeId }: { appearance: MapAppearance | undefined; shadeId?: string }) {
  const p = piecesOf(appearance, shadeId);
  const set = p ? (Object.entries(p) as [PieceKey, PieceLook][]) : [];
  if (!set.length) return <span>כמו הגוון</span>;
  return (
    <span className="flex items-center gap-1">
      {set.map(([k, l]) => (l.colour ? <Swatch key={k} color={l.colour} size={12} /> : null))}
      <span>{set.map(([k]) => PIECE_LABEL[k]).join(" · ")}</span>
    </span>
  );
}

export function PiecesFields({
  kind,
  appearance,
  shade,
  onChange,
}: {
  kind: SymbolKind;
  appearance: MapAppearance | undefined;
  /** The shade being looked at, when the row has shades. */
  shade?: { id: string; name: string };
  onChange: (patch: Partial<MapAppearance>) => void;
}) {
  const [perShade, setPerShade] = useState(false);
  const keys = piecesFor(kind);
  const chairDesign = kind === "chair" ? chairDesignOf(appearance) : undefined;
  const cushion = cushionOf(chairDesign);
  const own = perShade && shade ? ((appearance?.shadePieces?.[shade.id] ?? {}) as PieceLooks) : ((appearance?.pieces ?? {}) as PieceLooks);
  const set = (piece: PieceKey, look: PieceLook | null) =>
    perShade && shade
      ? onChange({ shadePieces: withShadePiece(appearance?.shadePieces, shade.id, piece, look) })
      : onChange({ pieces: withPiece(appearance?.pieces, piece, look) });
  const shown = keys.filter((k) => k !== "cushion" || cushion !== "none");
  return (
    <div className="space-y-3">
      {shade && <SwitchRow checked={perShade} onChange={setPerShade} label={`לגוון ״${shade.name || "ללא שם"}״ בלבד`} hint="כבוי: לכל הגוונים. דולק: רק לגוון שבתצוגה — הכרית השחורה של הכיסא השחור." />}
      {shown.map((k) => {
        const look = own[k];
        return (
          <div key={k} className="space-y-1.5 rounded-sm border border-border p-2">
            <ColorField
              label={PIECE_LABEL[k]}
              value={look?.colour}
              opacity={undefined}
              emptyLabel={PIECE_DEFAULT_WORD[k]}
              onChange={(colour) => set(k, { ...look, colour })}
              // Only the colour goes: the material and an open frame stay (withPiece drops the piece
              // once nothing is left of it — PR #8 review).
              onClear={() => set(k, { ...look, colour: undefined })}
            />
            {k !== "candles" && (
              <PanelRow label="חומר" htmlFor={`piece-${k}`} stack>
                <Select
                  id={`piece-${k}`}
                  value={isMaterial(look?.material) ? look!.material! : ""}
                  onChange={(v) => set(k, { ...look, material: isMaterial(v) ? v : undefined })}
                  options={[{ value: "", label: k === "shade" ? "כמו הציור" : "כמו הפריט" }, ...MATERIALS.map((m) => ({ value: m, label: MATERIAL_LABEL[m] }))]}
                />
              </PanelRow>
            )}
            {k === "shade" && (
              // An open frame (the supplier gaps round 3): ribs and rings, the bulb seen through them.
              <SwitchRow checked={!!look?.open} onChange={(open) => set(k, { ...look, open: open || undefined })} label="מסגרת פתוחה" hint="כלוב חוטי מתכת, במבוק או חבל — צלעות וטבעות לפי צורת האהיל, והנורה נראית דרכן." />
            )}
          </div>
        );
      })}
      <Note>
        {kind === "chair"
          ? "מסגרת זהב ומושב קטיפה, כרית לבנה על כיסא צ׳יברי — כל חלק בצבע ובחומר שלו, על התוכנית ובתלת־ממד."
          : kind === "lamp"
            ? "בסיס קרמיקה או שיש מתחת לאהיל פשתן או קש — כל חלק בצבע ובחומר שלו."
            : kind === "chandelier"
              ? "זרועות זכוכית (מריה תרזה), קריסטל ענבר, אהיל קש או בד לגוף תלוי — כל חלק בצבע ובחומר שלו."
              : "זרועות זכוכית, נרות שחורים — כל חלק בצבע ובחומר שלו."}
      </Note>
    </div>
  );
}
