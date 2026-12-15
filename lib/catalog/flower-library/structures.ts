// The STRUCTURES a stem can have — how a plant grows, which is what its model is built from (spec
// 2026-12-15-flower-library §1, the table in plants.md). Fourteen of them cover every plant the
// library knows: a rose and a calla are both one head on a stem; a spray rose and a lisianthus both
// branch into small heads; an oriental lily carries bells; a snapdragon a spike.
//
// Pure, no React. The models themselves are step 2 (lib/scene); this is the vocabulary they share.

export type StructureId =
  | "head"
  | "spray"
  | "bells"
  | "spike"
  | "drape"
  | "ball"
  | "cloud"
  | "orchid"
  | "leafy"
  | "frond"
  | "leaf"
  | "blade"
  | "twig"
  | "bulk";

/** The bloom on a `head`, `spray`, `bells` or `orchid` stem. */
export type HeadForm = "rosette" | "ruffle" | "cup" | "ray" | "pompon" | "spathe" | "trumpet" | "star" | "bract" | "orchid";

export interface StructureDef {
  id: StructureId;
  /** The picker's word for it. */
  label: string;
  /** A stem of this structure is this long when nobody says, in whole ס״מ (0 = not a stem: bulk). */
  lengthCm: number;
  /** A flower (its length is worth reading off a name — "ורד אוולנש 60 ס״מ") rather than a green,
   *  whose numbers are a leaf's size ("ארליה 20 ס״מ"). */
  bloom: boolean;
}

export const STRUCTURES: readonly StructureDef[] = [
  { id: "head", label: "ראש בודד", lengthCm: 60, bloom: true },
  { id: "spray", label: "ענף מסתעף", lengthCm: 60, bloom: true },
  { id: "bells", label: "פעמונים", lengthCm: 70, bloom: true },
  { id: "spike", label: "שיבולת", lengthCm: 70, bloom: true },
  { id: "drape", label: "אשכול נשפך", lengthCm: 60, bloom: true },
  { id: "ball", label: "כדור", lengthCm: 50, bloom: true },
  { id: "cloud", label: "ענן פרחים", lengthCm: 60, bloom: true },
  { id: "orchid", label: "סחלב", lengthCm: 60, bloom: true },
  { id: "leafy", label: "ענף עלים", lengthCm: 50, bloom: false },
  { id: "frond", label: "עלה מנוצה", lengthCm: 50, bloom: false },
  { id: "leaf", label: "עלה גדול", lengthCm: 40, bloom: false },
  { id: "blade", label: "עלי חרב וקנים", lengthCm: 80, bloom: false },
  { id: "twig", label: "זמורה ופרי", lengthCm: 100, bloom: false },
  { id: "bulk", label: "חומר מילוי", lengthCm: 0, bloom: false },
];

export const STRUCTURE_BY_ID: Record<StructureId, StructureDef> = Object.fromEntries(STRUCTURES.map((s) => [s.id, s])) as Record<StructureId, StructureDef>;

/** The structures whose stem carries a bloom of a HeadForm (an orchid spray's is the orchid). */
export const HEADED: ReadonlySet<StructureId> = new Set<StructureId>(["head", "spray", "bells", "orchid"]);

export const HEAD_FORMS: readonly HeadForm[] = ["rosette", "ruffle", "cup", "ray", "pompon", "spathe", "trumpet", "star", "bract", "orchid"];
