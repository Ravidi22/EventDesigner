import type { DesignDocumentContent, PlaceSetting } from "@/lib/design-document/types";
import type { PlanSheet } from "@/lib/outputs/sheets";
import { settingKinds, type SeatFrame, type SettingUnit } from "@/lib/design-document/place-setting";
import { byUnitOrder, numberedUnits } from "@/lib/design-document/groups";
import { settingShapes, type PieceShape } from "@/lib/studio/setting-draw";
import { glyphTurns, pieceTopView } from "@/lib/catalog/piece-glyph";
import { PieceGlyph } from "@/components/setting-glyph";
import { resolve } from "@/lib/studio/catalog-resolver";
import { tablesPhrase } from "@/lib/outputs/table-kits";
import { SheetFrame, LINE_WEIGHTS, type NoteRow, type SheetFrameProps } from "./sheet-frame";

// A PLACE-SETTING CARD — כרטיס סט כלי שולחן (EVE-132, spec §Outputs — the crew): one place of one
// setting, drawn from above large enough to lay a table from, every piece numbered and the numbers
// listed beside it — ours or the venue's ("מהאולם": the crew expects it on site, nothing in the
// crate) — with the tables that wear it and their seat counts. One card per DISTINCT setting
// (`settingKinds`); the room-scale plan draws no settings. Ink only, no price.

const INK = "#1b1725";
const MUTED = "#7c7889";
const PAD_MM = 30;
/** The band above the setting the numbered bubbles ride in. */
const CALLOUT_MM = 100;
/** The diner's chair, sketched under the table's edge so the card reads which way the place faces. */
const CHAIR_W_MM = 450;
const CHAIR_FROM_MM = 30;
const CHAIR_D_MM = 110;

/** One place, the diner at the bottom of the page facing up into the table: F = up the page, the
 *  diner's right = the page's right (seen from above, no mirror). */
const FRAME: SeatFrame = { origin: { x: 0, y: 0 }, angleDeg: -90 };

const FOLD_WORDS: Record<string, string> = { ring: "מגולגלת בחבק", pocket: "בכיס" };

/** The card's drawing: the shapes of one place, its extent, and where the drawing's top-left is. */
function cardFrame(setting: PlaceSetting) {
  const shapes = settingShapes(setting, [FRAME], (v) => resolve(v));
  let minX = -CHAIR_W_MM / 2;
  let maxX = CHAIR_W_MM / 2;
  let minY = 0;
  for (const s of shapes) {
    const r = s.kind === "circle" ? s.widthMm / 2 : Math.hypot(s.widthMm, s.depthMm) / 2;
    minX = Math.min(minX, s.x - r);
    maxX = Math.max(maxX, s.x + r);
    minY = Math.min(minY, s.y - r);
  }
  const top = minY - CALLOUT_MM;
  const bottom = CHAIR_FROM_MM + CHAIR_D_MM;
  const offset = { x: PAD_MM - minX, y: PAD_MM - top };
  return { shapes, minX, maxX, minY, offset, world: { widthMm: maxX - minX + PAD_MM * 2, heightMm: bottom - top + PAD_MM * 2 } };
}

/** What a setting's card draws, for choosing its paper before it renders. */
export function settingCardWorld(setting: PlaceSetting) {
  return cardFrame(setting).world;
}

/** The event's cards — one per distinct setting — for the set's page list. */
export function settingCards(doc: DesignDocumentContent) {
  return settingKinds(doc);
}

function Glyph({ s, venue }: { s: PieceShape; venue: boolean }) {
  // The piece's own silhouette (EVE-147) — a fork's tines, a knife's blade, a charger's beads — in
  // ink: a white body inside an ink outline, its lines and dots in ink. The venue's dashed.
  const weights = { body: LINE_WEIGHTS.furniture, line: LINE_WEIGHTS.annotation };
  if (!s.look.design) {
    const w = s.widthMm;
    const d = s.depthMm;
    const common = { fill: "#ffffff", stroke: INK, strokeWidth: weights.body, strokeDasharray: venue ? "1.2 0.9" : undefined, vectorEffect: "non-scaling-stroke" as const };
    if (s.kind === "circle") return <circle cx={s.x} cy={s.y} r={w / 2} {...common} />;
    return <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={Math.min(w, d) / 3} transform={`translate(${s.x} ${s.y}) rotate(${s.rotationDeg})`} {...common} />;
  }
  const prims = pieceTopView(s.look.design, s.look.widthMm, s.look.depthMm, s.look.colour, { fold: s.look.fold, material: s.look.material });
  const turn = glyphTurns(s.look.design) ? ` rotate(${s.rotationDeg})` : "";
  return (
    <g transform={`translate(${s.x} ${s.y})${turn}`}>
      <PieceGlyph prims={prims} uid="card" colour="#ffffff" idBase={`card-${s.key}`} ink dashed={venue} weights={weights} />
    </g>
  );
}

export function PlaceSettingCard({
  setting,
  units,
  seats,
  doc,
  ...frame
}: {
  setting: PlaceSetting;
  units: readonly SettingUnit[];
  seats: number;
  doc: DesignDocumentContent;
} & Omit<SheetFrameProps, "world" | "children" | "sheet" | "notes" | "legend">) {
  const { shapes, minX, maxX, minY, offset, world } = cardFrame(setting);
  const byId = new Map(setting.pieces.map((p) => [p.id, p]));

  // One mark per distinct row-and-role (ours / the venue's), in the order the pieces are drawn.
  const markOf = new Map<string, string>();
  const rows: NoteRow[] = [];
  const keyOf = (pieceId: string) => {
    const p = byId.get(pieceId)!;
    return `${p.variantId}|${p.venue ? "v" : "o"}|${p.fold ?? ""}`;
  };
  const counts = new Map<string, number>();
  for (const p of setting.pieces) {
    const k = `${p.variantId}|${p.venue ? "v" : "o"}|${p.fold ?? ""}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  for (const s of shapes) {
    const k = keyOf(s.pieceId);
    if (markOf.has(k)) continue;
    markOf.set(k, String(markOf.size + 1));
    const p = byId.get(s.pieceId)!;
    const n = counts.get(k) ?? 1;
    rows.push({
      mark: markOf.get(k),
      text: `${resolve(p.variantId)?.label ?? "פריט"}${n > 1 ? ` ×${n}` : ""}`,
      detail: [p.venue ? "מהאולם - לא נארז" : "שלנו", p.fold ? FOLD_WORDS[p.fold] : ""].filter(Boolean).join(" · "),
      image: p.venue ? undefined : resolve(p.variantId)?.variant?.imageUrl || resolve(p.variantId)?.product.imageUrl || undefined,
    });
  }

  // The tables that wear it, by the numbers the plan prints, each with its places.
  const numbered = numberedUnits(doc);
  const unitOf = (u: SettingUnit) => numbered.find((n) => n.tableIds.includes(u.tableIds[0]));
  const named = units.map((u) => ({ u, n: unitOf(u) })).filter((e): e is { u: SettingUnit; n: NonNullable<typeof e.n> } => !!e.n);
  // The numbered first, in number order, then the ones out of the numbering — a reserve table by
  // its R name (EVE-175), after the numbers as the lists print it. RLM either side of the separator
  // (as `sub` below): between two Latin names a bare "·" runs left to right, and a Hebrew reader
  // met "R2 (8)" before "R1 (10)".
  const perTable = named
    .sort((a, b) => byUnitOrder(a.n, b.n))
    .map(({ u, n }) => `${n.reserve ?? (n.unnumbered ? "ללא מספר" : n.number)} (${u.seats})`)
    .join("‏ · ‏");
  rows.push({ text: "שולחנות (מקומות)", detail: perTable });

  const from = setting.fromId ? resolve(setting.fromId) : undefined;
  const heading = from?.product.category === "place-settings" ? from.product.name : "סט כלי שולחן";
  // RLM either side of the separator, as on the table details: "12" next to a bare "·" flips order.
  const sub = [tablesPhrase(named.map((e) => e.n)), `${seats} מקומות`].filter(Boolean).join("‏ · ‏");
  const sheet: PlanSheet = { id: "setting", label: `כרטיס סט כלי שולחן - ${heading}`, layers: ["table"], tables: "full", chairs: false, numbers: false };

  // Bubbles along the top band, in order across the page, each led to its pieces.
  const firstOf = new Map<string, PieceShape[]>();
  for (const s of shapes) firstOf.set(keyOf(s.pieceId), [...(firstOf.get(keyOf(s.pieceId)) ?? []), s]);
  const marks = [...firstOf.entries()]
    .map(([k, list]) => ({ k, list, x: list.reduce((n, s) => n + s.x, 0) / list.length }))
    .sort((a, b) => a.x - b.x);
  const bandY = minY - CALLOUT_MM / 2;
  const step = marks.length > 1 ? (maxX - minX) / marks.length : 0;

  return (
    <SheetFrame {...frame} world={world} sheet={sheet} notes={{ heading, sub, rows }}>
      {(den: number) => {
        const r = 2.6 * den;
        return (
          <g transform={`translate(${offset.x} ${offset.y})`}>
            {/* The table: its top above the edge, the diner's chair below it. */}
            <rect x={minX} y={minY - CALLOUT_MM / 4} width={maxX - minX} height={-(minY - CALLOUT_MM / 4)} fill="#f3f2f6" stroke="none" />
            <line x1={minX} y1={0} x2={maxX} y2={0} stroke={INK} strokeWidth={LINE_WEIGHTS.feature} vectorEffect="non-scaling-stroke" />
            <rect
              x={-CHAIR_W_MM / 2}
              y={CHAIR_FROM_MM}
              width={CHAIR_W_MM}
              height={CHAIR_D_MM}
              rx={40}
              fill="none"
              stroke={MUTED}
              strokeWidth={LINE_WEIGHTS.annotation}
              vectorEffect="non-scaling-stroke"
            />
            {shapes.map((s) => (
              <Glyph key={s.key} s={s} venue={!!byId.get(s.pieceId)?.venue} />
            ))}
            {marks.map((m, i) => {
              const bx = marks.length > 1 ? minX + step * (i + 0.5) : m.x;
              return (
                <g key={m.k}>
                  {m.list.map((s) => (
                    <line key={s.key} x1={bx} y1={bandY + r} x2={s.x} y2={s.y} stroke={MUTED} strokeWidth={LINE_WEIGHTS.annotation} vectorEffect="non-scaling-stroke" />
                  ))}
                  {m.list.map((s) => (
                    <circle key={`d-${s.key}`} cx={s.x} cy={s.y} r={0.5 * den} fill={INK} />
                  ))}
                  <circle cx={bx} cy={bandY} r={r} fill="#ffffff" stroke={INK} strokeWidth={LINE_WEIGHTS.furniture} vectorEffect="non-scaling-stroke" />
                  <text x={bx} y={bandY} textAnchor="middle" dominantBaseline="central" fontSize={2.8 * den} fontWeight={700} fontFamily="Assistant, sans-serif" fill={INK} className="nums">
                    {markOf.get(m.k)}
                  </text>
                </g>
              );
            })}
          </g>
        );
      }}
    </SheetFrame>
  );
}
