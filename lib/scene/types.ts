// The 3D scene's vocabulary — what the pure builder (./build.ts) emits and the one viewer
// (components/scene/) draws. Spec: docs/superpowers/specs/2026-10-23-3d-scene-design.md §1, §3.
//
// Everything here is in PLAN millimetres: x to the right, +y DOWN the plan (the SVG world every
// other renderer draws in), z UP from the venue floor at 0. The single mapping into three.js's
// y-up metres is `toWorld` in ./frame.ts and nowhere else — a builder never thinks in metres, a
// viewer never thinks in the plan's frame.
//
// The vocabulary is deliberately closed and small: a BODY is a list of primitive parts in its own
// frame, placed at one or many transforms (one chair geometry, six hundred instances); an EMITTER
// is a thing that glows at night; a LABEL is an author-only name floating over a thing. There is
// no "chair node" or "stage node": a chair is parts, and the proportions that make it a chair live
// in the builder where `check:scene` can assert them, not in the viewer where nothing can.
import type { LightPool } from "./light-plan";
import type { HangOptions } from "./hanging";
import type { Point } from "@/lib/studio/hall";
import type { BuiltOutline } from "@/lib/studio/footprint";
import type { Bounds } from "@/lib/studio/geometry";
import type { Texture, TextureImage } from "@/lib/catalog/textures";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { EventPlan } from "@/lib/events/plan";
import type { VenueStructure } from "@/lib/venues/structure";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { ShellPleats, ShellSides } from "@/lib/catalog/part-forms";
import type { DrawnPattern, Grain, PatternColour, Shine } from "@/lib/catalog/finish";
import type { ExportSetup } from "./export-setup";
import type { RodSection } from "@/lib/catalog/part-forms";
import type { StoneShape } from "@/lib/catalog/stones";
import type { BulbKind } from "@/lib/catalog/types";

/** A point in plan mm with a height: +y down the plan, z up from the floor. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Where a body (or one instance of it) stands, in the frame of whatever contains it: the canvas's
 *  own order — translate · rotate · mirror · scale (canvas-stage.tsx:3990) — so a chip's transform
 *  inside a table's transform composes exactly as the 2D draws it (./frame.ts `compose`). `at.z`
 *  is the height of the body's own floor (a chip on a table: the table's top). `scale` is the
 *  drawing scale of a placement (planar; z is never scaled). */
export interface Transform {
  at: Vec3;
  rotationDeg: number;
  mirrored?: boolean;
  scale?: number;
  /** A lean about the thing's own x axis after `rotationDeg` turns it, positive tipping its top
   *  toward its own +y — a box part's `tiltDeg`, for a whole instance: a flower head facing out of
   *  the side of its arrangement. Only ever on an INNER transform (./frame.ts compose). */
  tiltDeg?: number;
  /** A turn about the thing's own up axis BEFORE the lean, so a head's petals are not stamped. */
  spinDeg?: number;
}

/** `leaves` is a crown's leaf cards: a sprite of a leaf cluster cut out by its own alpha, two-sided,
 *  casting no shadow of its own (the clumps under it do). `petal` is a flower's: two-sided (a petal
 *  is a thin sheet seen from both faces) and shaded by its geometry's vertex colours. */
/** A turned body's SURFACE (lib/catalog/glass.ts, the supplier gaps round 2): ribs, lobes, cut-crystal
 *  diamonds, hobnail bumps or a swirl pressed into it — `count` round it, `depthMm` deep — and its lip
 *  scalloped or waved. Built in the geometry, never a texture: clear glass shows its relief by the
 *  light it catches. */
export interface LatheRelief {
  kind?: "ribbed" | "fluted" | "cut" | "hobnail" | "swirl";
  count: number;
  depthMm: number;
  rim?: "scalloped" | "wavy";
  rimCount?: number;
  rimDepthMm?: number;
  /** Optional vertical zone [0..1] where relief applies (defaults to 0.1..0.985). */
  zMin?: number;
  zMax?: number;
  /** The WHOLE body's frame when this lathe is one part of a body split at a seam — a lamp's traced
   *  foot and stem (lamps.ts stemApart, PR #70 review #4), a vase's foot and its outside (Part.whole):
   *  its lowest z and its height in the profile's own coordinates, and its widest r (mm). The pattern, its
   *  fades and its rows are laid in it, so the halves press the one pattern the joined lathe did; only the
   *  half that holds the whole's lip has a rim. Absent = the lathe's own. */
  whole?: { z0: number; height: number; rMax: number };
}

export type MaterialKind = "matte" | "fabric" | "gloss" | "glass" | "metal" | "water" | "foliage" | "leaves" | "petal" | "florets" | "blooms" | "emissive" | "lit" | "glow" | "crystal" | "contact";
/** A surface lit from within that keeps its own shading — a cloth, paper or opal shade with its bulb on
 *  (supplier fidelity round 2a): opaque, shaded by the room in its own colour, glowing by the MOOD
 *  (the viewer's LIT_BY_MOOD, a uniform). `emissive` stays for what IS the light — a bulb, a flame, a
 *  filament, a diffuser seen through a shade — which is flat and clips to white. */
export const selfLit = (kind: MaterialKind | undefined): boolean => kind === "emissive" || kind === "lit";
// `florets` and `blooms` wear one picture of a flower area's heads (./area-heads.ts): `florets` cut out along
// it, `blooms` the heads that fill their part of it, drawn plain, since a cut-out surface costs the GPU its
// early depth test and there are ten thousand of them.
// `contact` is a contact shadow (./contact.ts): black, unlit, its alpha falling off from its middle,
// its strength the mood's (components/scene/scene-rules.ts CONTACT_BY_MOOD) — never a thing's surface.
// `crystal` is cut glass — a chandelier's beads, drops and rods: faceted (flat-shaded, so a low sphere
// is an octagon bead), mirror-bright and clearer-than-clear but never invisible. Plain `glass` at a
// fifth opacity is a window pane's; on a bead 2 cm across it was a ghost (2026-11-08, the photographs).
// `glow` is a surface that is its own light — an LED strip's face, a screen's (spec 2026-11-07 §7):
// emissive, its strength set by the MOOD (faint by day, full at night; the viewer's GLOW_BY_MOOD),
// and never a point light — the viewer's light pool stays the size it is (.claude/rules/scene-3d.md, 2026-10-27).

/** A flower head's family of petals (./flowers.ts bloomMesh): a rose's spiral, a peony's ruffled
 *  layers, a tulip's cup, a lily's star, a gerbera's ring round its disc, an orchid's five. */
export type BloomForm = "rose" | "peony" | "cup" | "star" | "face" | "orchid" | AreaForm | PlantForm;

/** A flower area's own light heads (./area-heads.ts): a mophead near, on the foliage under the others, and far, a cloud of small flowers, a
 *  rose, a peony, a daisy, any other flower from afar. */
export type AreaForm = "mop" | "mop-low" | "mop-far" | "cloud" | "rosette" | "rosette-full" | "rosette-far" | "ray" | "bump";

/** A flower-library plant's model (./plant-mesh.ts), its `plant` the library id: its HEAD (about its
 *  centre, `r` its widest ring, as any bloom); a green's SPRIG (from `at` along +x, `r` long); its
 *  whole STEM standing up from `at` (`r` tall) — the heads, the green parts and its accent (a calla's
 *  spadix, a lily's anthers, a twig's fruit), each its own part in its own material. A head's or a
 *  sprig's accent is its own part too, in its head's or sprig's frame. */
export type PlantForm = "plant-head" | "plant-head-accent" | "plant-sprig" | "plant-sprig-accent" | "plant-stem" | "plant-stem-green" | "plant-stem-accent";

/** Whether a bloom form is one of a plant's models. */
export const isPlantForm = (form: BloomForm): form is PlantForm => form.startsWith("plant-");

/** What a surface is made of. `colour` is the designer's (a shade's swatch, a style's fill) or the
 *  kind's default tone; a `texture` is one of the plan's materials drawn procedurally by the viewer
 *  at its real repeat (./materials.ts TEXTURE_REPEAT_MM) tinted by `colour`; an `image` is the
 *  designer's own picture and wins over `texture`, as on the plan. */
/** A texture the ROOM draws: one of the plan's (lib/catalog/textures.ts), or `timber`, the scene's own —
 *  solid furniture wood, no plank seams, its grain running along each part (a chair's frame and seat;
 *  the plan's `wood` is a run of 180 mm floor planks). Never offered to a designer, never on the plan. */
export type SceneTexture = Texture | "timber";

/** What KIND of glass a part is (Track G, QA fix cycle 4 — glass-kinds.md): a vase's or a bell's thin
 *  wall, a solid crystal block, tinted, smoked or frosted glass, frosted glass round a bulb, a strung
 *  bead, a mirror, a bulb's envelope. A FACT the builder states — the row's Material and the piece it
 *  is making — never read off a colour or an opacity. Absent = the glass as it was always drawn. */
export type GlassKind = "clear-wall" | "clear-solid" | "tinted" | "smoked" | "frosted" | "frosted-lit" | "beads" | "mirror" | "bulb";

/** Every glass kind (components/scene/glass-materials.ts GLASS_KINDS must hold each). */
export const GLASS_KIND_NAMES: readonly GlassKind[] = ["clear-wall", "clear-solid", "tinted", "smoked", "frosted", "frosted-lit", "beads", "mirror", "bulb"];

export type { BulbKind };

/** Where the up-lights stand under a cloth (./wash.ts), plan mm. `line`: a lamp every `everyMm` along the
 *  unit direction (x, y), one of them at `atMm` along it, `power` times as strong (absent = 1). `even`: no lamp of its own — a bend, a ring, the
 *  cloth in the air, which takes what the walls send up. */
export type ClothWash = { kind: "line"; x: number; y: number; atMm: number; everyMm: number; power?: number } | { kind: "even"; share: number };

export interface MaterialRef {
  colour: string;
  kind: MaterialKind;
  texture?: SceneTexture;
  image?: TextureImage;
  /** A STRETCHED `image` spread over this box (mm, centred on the body's own origin, plan x × plan y)
   *  rather than over the body's own extent — a rug's print cut by the rug's edge keeps its proportion
   *  (lib/scene/rug-print.ts) — and the right way up: its top toward plan −y, as the plan draws it.
   *  Absent = the body's extent, as before. */
  imageFrameMm?: { w: number; d: number };
  /** The `image` lies OVER what is under the surface — a rug's print: its clear pixels (a logo or a
   *  monogram on a clear PNG) show the rug round it, as the plan does, and the whole of it shows the
   *  rug until the picture is in (a JPEG's too, EVE-169). The viewer CUTS the picture out along its
   *  clear pixels, opaque, as the leaf cards are — never blended (a blended film was sorted against
   *  glass and could paint over a vase on the rug). Absent = a SURFACE's own picture, laid over the
   *  surface's own colour (EVE-165): nothing is under a surface to show. */
  imageAlpha?: boolean;
  /** The body is drawn MIRRORED (its instances' transforms are) and its picture — `image`, stretched or
   *  tiled, or a fabric photo `pattern` — is laid flipped across in its own frame, so in the room it
   *  reads the right way round: a picture is printed on one face and never reads backwards (EVE-184).
   *  Set only by the collector (./collect.ts `readRight`), never by a builder; absent = as laid. */
  pictureFlipped?: boolean;
  /** This part of a body that casts (BodyNode.castShadow) does not: the flowers on a flower area's mound. */
  noShadow?: true;
  /** Petals hung overhead (`petal`, `florets`), seen from below against the light: they pass some of it on,
   *  as much as the MOOD says (BOUNCE_BY_MOOD), so white ones are white and not the grey of their shade. */
  hung?: true;
  /** A flower's head, its middle at its body's origin: petals are thin, so light passes from one to the next and
   *  the whole head is lit as the round thing it is, more than petal by petal (the viewer leans its normals). */
  head?: true;
  /** What lies under packed flowers, in their shade: it throws back no shine of the room's, and half the light. */
  under?: true;
  /** Cloth lit by the hall's up-lights (SceneSettings.upLights): the viewer adds the light to the cloth's own
   *  colour, as much as the MOOD says (WASH_BY_MOOD) — no light in the room, so a phone has it too. */
  wash?: ClothWash;
  /** Every part in it carries its own shade (./hanging.ts): dark in a fold's hollow, where no light of the
   *  room's can be that fine. */
  shaded?: true;
  /** A rug's or a runner's face: cut pile, brushed this way and that (scene-rules.ts SurfaceDetail). */
  pile?: true;
  /** 0–1; absent = opaque. Glass and halos use it. */
  opacity?: number;
  /** Seen from both faces — a lamp shade, a pendant's shade open underneath: its inside shows. */
  twoSided?: boolean;
  /** Which faces of a one-sided surface are drawn, for a surface finished INSIDE and OUT (a lamp shade
   *  whose `shade.inside` has a finish of its own — ./items.ts lampBody): "back" is the inner shell,
   *  built on the outside's own lathe and drawn from its back faces only (their normals turned in —
   *  three's BackSide); "front" is the outside over it, its front faces only even on a mirrored copy,
   *  where every other one-sided surface is drawn from both. Absent = as before. */
  side?: "front" | "back";
  /** The surface's own PATTERN, laid at real size (the item editor round, lib/catalog/finish.ts):
   *  stripes of any colours and widths, checks, a chevron, dots, cane, bouclé, a fabric photo — and
   *  rattan's basket weave. Its colour WORDS ("tone", "darker") are read against `colour` by
   *  ./pattern.ts; the viewer's texture only ever sees hex. Never the plan's texture (`texture`). */
  pattern?: ScenePattern;
  /** מט · סאטן · מבריק — the surface's roughness (components/scene/scene-rules.ts SHINE_ROUGHNESS).
   *  Absent = the material kind's own. */
  shine?: Shine;
  /** A solid wood's finish drawn into its grain (lib/catalog/finish.ts Grain — limed, brushed, washed,
   *  tortoise, figured; components/scene/timber-grain.ts): only beside `texture` "timber" (./materials.ts
   *  dressedIn). Absent = the timber as it always was. */
  grain?: Grain;
  /** A `lit` cloth's bulb behind it, for a shade whose bulb shows through: `colour` at height `zMm` (the
   *  body's own frame), fading to the cloth's own over `mm` up and down. */
  hot?: { colour: string; zMm: number; mm: number };
  /** Cut crystal strung stone by stone (./gems.ts): drawn by components/scene/cut-crystal.ts. */
  cut?: true;
  /** The KIND of glass this surface is (GlassKind), set by the builder that knows the piece; absent = the
   *  glass as it always was. Only a crystal vessel's clear kinds are drawn by it (cut-crystal.ts
   *  isCutVessel); the others are tags still (glass-materials.ts). */
  glass?: GlassKind;
  /** A `contact` shadow under something laid on a table: it lies exactly where it is put. */
  laid?: true;
  /** A `contact` shadow lying on the room's FLOOR: drawn before the furniture, so a hem or a chair's foot
   *  stands in front of it (components/scene/scene-rules.ts CONTACT_ORDER). */
  floor?: true;
  /** Blown thin — a drinking glass: seen through but for its outline, with none of a pressed wall's lit ribs. */
  thin?: true;
  /** A bulb envelope's type (`glass: "bulb"`): amber, clear or warm — the row's `appearance.bulb`
   *  (lib/catalog/types.ts bulbKindOf), never a guess; absent = the builder's own look. */
  bulb?: BulbKind;
}

/** A pattern the room draws: a finish's (never plain — a plain finish is a surface with NO pattern,
 *  lib/catalog/finish.ts drawnPattern), or a woven material's basket weave (rattan, straw), which no
 *  finish offers — it is the material's own surface. `lattice` (שבכה) is a cut part's opening filled
 *  with a diagonal lattice (plan 2026-12-11 part shapes 4, C11): room-only like `basket`, never offered
 *  as a finish — bars in `colour` (else the surface's) over a darker ground. `pierced` is a sheet of
 *  metal PIERCED with small round holes cut clean through, so what is behind it (a lantern's lit core)
 *  shows in them (Sami 34988, Ravid W1c 2026-12-28: "small hollow dots that the light goes through"):
 *  room-only, never offered as a finish. */
/** Cane as a model sets it: `pitchMm` hole to hole (absent = the usual 12). */
export type CanePattern = { kind: "cane"; colour?: PatternColour; pitchMm?: number };
/** Twisted paper cord laid side by side, each `mm` thick, running along v (a cord seat, a bound post);
 *  `deep`: a field of it that lies in its own shadow. */
export type CordPattern = { kind: "cord"; mm: number; deep?: true };
/** `fine`: the split-rattan skin of a chair's seat, flat strips two over two, in place of the coarse basket. */
export type BasketPattern = { kind: "basket"; colour?: string; fine?: true };
export type ScenePattern = DrawnPattern | CanePattern | CordPattern | BasketPattern | { kind: "lattice"; colour?: string } | PiercedPattern | TwillPattern | ClothPrintPattern | FringePattern;

/** A pierced metal sheet (ScenePattern `pierced`): round holes `holeMm` across, one in the middle of each
 *  `pitchMm` square and one at its corners — rows staggered by half a pitch. `glow`: the light seen
 *  through the holes (hex). The holes also glow in it, so that from far off, where a mip level averages
 *  the holes away and the cut sheet reads solid, the sheet still reads as lit specks, not plain metal.
 *  Absent = no glow. */
export interface PiercedPattern {
  kind: "pierced";
  holeMm: number;
  pitchMm: number;
  glow?: string;
}

/** A lamp band's or a shade's own cloth (lib/catalog/lamp.ts LampBand.pattern, LampSpec.cloth — Sami
 *  034, Ravid SRV1 2026-12-27; wave 1 2026-12-28): `linen` a plain weave of threads in the surface's
 *  colour, lighter and darker, mottled, with slubs and dark flecks (linen, burlap); `floral` a dense
 *  printed damask of flower clusters and leaves over the surface's colour, in `colour` (else a muted
 *  grey-lilac cut of it); `crinkle` fine vertical crinkle pleats, lighter and darker, with a deeper
 *  fold here and there (Sami 003, and 210's cap). A `fine` linen is a lamp band's lighter burlap — its
 *  weave faint, its texture the specks and flecks of the cloth (Sami 034, third try 2026-12-28: "the
 *  pattern is more light"). `velvet` a crushed velvet's pile: soft blotches a few centimetres across,
 *  lighter and darker, where the pile lies one way or the other, over a fine speckle (wave 2
 *  2026-12-28, Sami 068 CABARET אדום: "the texture" — a velvet). Room-only like twill, never offered as a finish. */
export type ClothPrintPattern = { kind: "linen"; colour?: string; fine?: boolean; /** A lamp shade's clean cloth: its weave alone, no clouds or flecks. */ even?: true } | { kind: "floral"; colour?: string } | { kind: "crinkle"; colour?: string } | { kind: "velvet"; colour?: string };

/** A FRINGE (wave 1 2026-12-28, Sami 377/376/053 — Ravid: "make real fringe"): a curtain of fine
 *  strands in the surface's colour, lighter and darker, with clear gaps between them (cut out, as cane
 *  is) and a ragged hem — every strand ending at its own length over the bottom few centimetres. Laid
 *  on a ribbon `lengthMm` tall, so one repeat runs from its hem (v 0) to its top. Room-only. */
export interface FringePattern {
  kind: "fringe";
  lengthMm: number;
  /** A bulb hanging inside the curtain, this far down from its top (mm): the strands glow brighter
   *  round that height, so the bulb reads as a warm glow THROUGH a full fringe (wave 1d, Ravid: "less
   *  see-through"). Absent = no bulb behind it. */
  glowAtMm?: number;
  /** The strands' ends in another colour over their last `mm` (Sami 054 BARELLA's golden hem, wave 2
   *  2026-12-28: "the waves cut at the bottom" — a light scalloped edge under the rust strands). Absent
   *  = the strands one colour to their tips. */
  tip?: { mm: number; colour: string };
  /** A tablecloth's fringe (./cloth-trim.ts): thick twisted cords, each strand's lay showing. */
  cords?: true;
}

/** A ribbon CUT IN WAVES (wave 2 2026-12-28 — Sami 054/056/068, Ravid: "the waves cut at the bottom"):
 *  `count` scallops along the ribbon's path, each dipping `depthMm` at its middle and rising to a point
 *  where two meet (|sin|), the path's start on a point. `level`: the top stays level and only the hem
 *  is cut (a shade's cloth cut in lobes); else the whole strip follows the waves (a fringe hung from a
 *  lobed edge — its hem the same waves). Its texture's v stays the strip's own height above its hem, so
 *  a fringe's strands and ragged ends follow the waves. Absent = the straight strip. */
export interface RibbonScallop {
  count: number;
  depthMm: number;
  level?: boolean;
}

/** A French bistro chair's woven chevron (Ravid's RV1, 2026-12-27 — Kiss 003 "too rough and thick"):
 *  rows of `colours[1]` strands lying across (u), each a float over TWILL_OVER warps of `colours[0]`
 *  standing along (v), stepped one warp a row so the floats line up into diagonals, the diagonals
 *  mirrored at u = 0 (and again at u = spanMm / 2) into ONE V whose point is toward low v — down a
 *  back, toward the back on a seat. `rowMm` is a row's pitch along v, `unitMm` a warp's across u;
 *  `spanMm` is the repeat across, wider than twice the part's half-width so only the one V shows.
 *  Room-only, never offered as a finish: a recipe lays it in place of a finish's chevron
 *  (lib/scene/chairs.ts, "bistro-paris"). */
export interface TwillPattern {
  kind: "twill";
  colours: [PatternColour, PatternColour];
  rowMm: number;
  unitMm: number;
  spanMm: number;
}

/** A chamfer round a flat outline's two faces (a cut stone's facets, a rounded seat's edge): `mm` in
 *  from the outline on each face and `mm` deep, in `segments` (1 = a straight chamfer, more = rounded).
 *  The SILHOUETTE stays the outline as drawn and the thickness stays the part's: the faces shrink. */
export interface Bevel {
  mm: number;
  segments: number;
}

/** One primitive in a body's own frame. Every `at` is the primitive's BASE centre — x/y its
 *  middle, z its bottom — except a sphere's, which is its centre; a part grows UP from `at.z`.
 *  Outlines and paths are in the part's frame about `at` (a part's own rotation is `rotDeg`). */
export type PartShape =
  /** `tiltDeg` leans a box or cylinder about its own x axis AFTER `rotDeg` turns it on the plan
   *  (a crossback's X bar, a garden flower's leaning stem, a chuppah's sagging drape): positive
   *  tips the top toward +y. `bevelMm` (a box or an extrude) rounds its edges that much — a table
   *  top, a bar counter, a stage deck catch a lit edge (EVE-106); the viewer builds it, the outline
   *  stays the outline. Absent = sharp. */
  | { shape: "box"; w: number; d: number; h: number; at: Vec3; rotDeg?: number; tiltDeg?: number; bevelMm?: number; material?: MaterialRef }
  | { shape: "cylinder"; rTop: number; rBottom: number; h: number; at: Vec3; segments?: number; rotDeg?: number; tiltDeg?: number; material?: MaterialRef }
  | { shape: "sphere"; r: number; at: Vec3; segments?: number; material?: MaterialRef }
  /** A ring lying flat at `at.z`: `r` to the tube's centre line, `tube` its radius (a chandelier's
   *  ring, a rotunda's entablature, a vase's rim). `tiltDeg` leans it about its own x axis through
   *  its centre, AFTER `rotDeg` turns that axis on the plan (a floating ring of light). */
  | { shape: "torus"; r: number; tube: number; at: Vec3; segments?: number; rotDeg?: number; tiltDeg?: number; material?: MaterialRef }
  /** A closed outline (bezier edges honoured) extruded `h` up from `at.z`; `holes` are cut out; a
   *  `bevel` chamfers its top and bottom exactly as asked, its plan outline and its height kept; without
   *  one, `bevelMm` rounds its edges (clamped, never with holes — EVE-106). */
  | { shape: "extrude"; outline: BuiltOutline; holes?: BuiltOutline[]; h: number; at: Vec3; rotDeg?: number; bevel?: Bevel; bevelMm?: number; material?: MaterialRef }
  /** A profile of (radius, height) pairs, bottom to top, revolved about the vertical axis at `at`;
   *  `scaleY` stretches it along the plan's y (an oval bowl: its depth over its width). */
  /** A lathe turned in `segments` steps from `phiStartDeg` (a box shade's 4 flat sides square to the
   *  axes); `faceted` gives each face its own normal (a polygon shade, not a rounded one). */
  | { shape: "lathe"; profile: { r: number; z: number }[]; at: Vec3; segments?: number; phiStartDeg?: number; faceted?: boolean; scaleY?: number; relief?: LatheRelief; material?: MaterialRef }
  /** A flat closed outline at `at.z`, facing up unless told otherwise (a ceiling faces down);
   *  `holes` are cut out (a floor round a recessed pool). */
  | { shape: "plane"; outline: BuiltOutline; holes?: BuiltOutline[]; at: Vec3; side?: "up" | "down" | "both"; rotDeg?: number; material?: MaterialRef }
  /** A vertical strip `h` high standing on `path` (a skirt along a stage edge, a curtain along a
   *  wall): `pleatMm` is the wavelength of its pleats, absent/0 = flat. `hung`: real cloth, in the uneven
   *  folds of its style (./hanging.ts hangingCloth), each point with its own shade — its material says
   *  `shaded`; `pleatMm` is then only what the plan calls it. */
  | { shape: "ribbon"; path: Point[]; h: number; at: Vec3; pleatMm?: number; amplitudeMm?: number; scallop?: RibbonScallop; hung?: HangOptions; material?: MaterialRef }
  /** A cloth hanging from a closed RIM (`outline`, the cloth's edge where it leaves the table, a
   *  flattened polygon about `at`) down `h`: folds every `foldPitchMm` that deepen to `foldDepthMm`
   *  at the hem, the hem flaring `flareMm` out. Smooth-shaded — fabric, not facets. With `foot` (a
   *  closed line inside the rim — a skirt that turns in, ./cloth.ts) each rim point turns in to its
   *  nearest point on it along `skirtEase` over the top SKIRT_TURN_MM, then falls straight, folding
   *  as it goes. */
  | {
      shape: "drape";
      outline: Point[];
      h: number;
      at: Vec3;
      /** The rim's rounded edge: the cloth starts this far inside `outline`, level, and turns down over it. */
      roundMm?: number;
      foldPitchMm?: number;
      foldDepthMm?: number;
      flareMm?: number;
      foot?: Point[];
      material?: MaterialRef;
    }
  /** An organic mass — a canopy's clump, a shrub, a hydrangea's mophead: a ball `r` across its
   *  middle whose surface seeded lumps push in and out (`lumps` round its girth, `rough` of r deep,
   *  ./organic.ts lumpField), `squash` its height over its width. `at` is its CENTRE, as a sphere's;
   *  `detail` its subdivision (2 a far shrub, 3 a near canopy or a floret head). */
  | { shape: "blob"; r: number; at: Vec3; seed: number; lumps?: number; rough?: number; squash?: number; detail?: number; /** Its texture laid from above: a clump flat enough that the crown's oblique one would smear. */ flatUv?: boolean; material?: MaterialRef }
  /** A leaf or a palm frond grown from `at` along its own +y (turned `rotDeg`): `len` long, rising
   *  `liftDeg` above level and drooping `droopDeg` by its tip. A blade `w` wide at its widest, its
   *  halves folded `foldDeg` up; or, with `leaflets`, pinnate — that many pairs of leaflets up to `w`
   *  long off a thin rachis, hanging `foldDeg` below it (./organic.ts frondTriangles). */
  | { shape: "frond"; len: number; w: number; at: Vec3; rotDeg?: number; liftDeg?: number; droopDeg?: number; leaflets?: number; foldDeg?: number; material?: MaterialRef }
  /** A rod swept along a PLANAR path (./sweep.ts): `path` in the part's frame about `at` (mm, z up,
   *  at least 2 points), its radius running from r[0] at the start to r[1] at the end, its section
   *  (P8 of plan 2026-12-10). Both ends closed. */
  | { shape: "sweep"; path: Vec3[]; r: [number, number]; section: RodSection; at: Vec3; segments?: number; material?: MaterialRef }
  /** A crown's LEAF CARDS (./plants.ts): square sprites of a leaf cluster, cut out by the `leaves`
   *  material's alpha — what breaks a canopy's outline into leaves and lets the sky through, where
   *  the clumps under them keep its mass. Each card stands about `at`; every card is lit as if the
   *  crown were round, its normal pointing away from `centre` (about `at` too). */
  | { shape: "leaves"; at: Vec3; centre: Vec3; cards: LeafCard[]; material?: MaterialRef }
  /** A flower head of real petals (./flowers.ts bloomMesh), opening up +z, `r` across its widest
   *  ring as the plan draws it. `at` is its CENTRE, as a sphere's; `seed` varies its petals; a face
   *  has `petals` round a `disc` (#rrggbb) of its own colour — a sunflower's brown. */
  | { shape: "bloom"; form: BloomForm; r: number; at: Vec3; seed: number; /** Leant this far about its own middle, and turned: a blossom on a bush (./plants.ts). An instanced head is turned by its instance. */ tiltDeg?: number; rotDeg?: number; disc?: string; petals?: number; plant?: string; /** A plant's whole stem arched this many degrees toward its +y over its length (a structured stem's `bend`). */ bendDeg?: number; /** A weeping green's stem that hangs: how far its instance leans, so its leaves are built falling (./plant-mesh.ts HANGING_PLANTS). */ leanDeg?: number; material?: MaterialRef }
  /** A cloth stretched in the air — a sail, a swag across a ceiling (./overhead.ts sailBody,
   *  ceilingDrapeBody): a GRID of points, rows × columns (every row the same length), in the part's
   *  frame about `at`. The builder works out every point's sag; the viewer only stitches the grid into
   *  a smooth surface seen from both faces. `closed`: every row is a LOOP (its last point joined to its
   *  first, not repeated), so the grid is the skin of a solid — a fork's handle, a folded napkin
   *  (./table-pieces.ts) — drawn once, from outside, with no seam.
   *  `facing: "front"` lays a closed skin's weave or pattern on its face as seen from the front (an
   *  upholstered back), not from above; `"own"` (an open sheet) measures it along the sheet itself, across a
   *  row and up from row to row — a woven petal that hangs. `laid` (a closed skin): where each point lies
   *  on the cloth, mm — measured along it by the builder (lib/catalog/soft-shapes.ts); points standing in one
   *  place are then shaded as one, so a cloth may end and another begin with no crease. `only` (a
   *  closed skin): which cells are drawn, loop by loop — one skin in two cloths is two parts, shaded as one.
   *  `shade` (an open sheet in a `shaded` material): how lit each point is, 0–1, on the two faces
   *  (./hanging.ts ClothGrid). */
  | { shape: "sheet"; rows: Vec3[][]; shade?: { left: number[][]; right: number[][] }; closed?: true; facing?: "front" | "own"; laid?: Point[][]; only?: boolean[][]; at: Vec3; material?: MaterialRef }
  /** A FRONT shape (lib/element/front.ts): its FACE — `face` outlines in the face's own frame, x
   *  across about its middle, y = −up about its middle, `widthMm` × `faceHeightMm` the face's box —
   *  pushed back `thicknessMm` (the face toward plan +y), bent `bendDeg` along an arc on the plan
   *  (lib/element/front.ts panelPoint), turned `rotDeg` on the plan. `at` is the centre of its plan
   *  band's box, z its bottom. `holes` (in the face's frame, each cut from the face outline round it)
   *  and `bevel` (its front and back chamfered, the silhouette and thickness kept) are a FLAT panel's:
   *  a bent one ignores both. `boxUv` (a WALL's face round its openings, ./envelope.ts doorPieces):
   *  its faces are laid as a box's are, metres from its start and its base, so a wall's plaster sits
   *  the same with a door in it and without (a flat panel's only). */
  | {
      shape: "panel";
      face: BuiltOutline[];
      widthMm: number;
      faceHeightMm: number;
      thicknessMm: number;
      bendDeg: number;
      at: Vec3;
      rotDeg?: number;
      holes?: BuiltOutline[];
      bevel?: Bevel;
      boxUv?: boolean;
      material?: MaterialRef;
    }
  /** A smooth 3D swept rod/tube along `points` in the part's frame (plan mm, z up) about `at`:
   *  for bentwood chair hoops, S-scroll chandelier/candelabra arms, arched floor-lamp necks,
   *  and curving botanical stems. `radii` (optional, same length as `points`) tapers the radius. */
  | {
      shape: "tube";
      points: Vec3[];
      r: number;
      radii?: number[];
      radialSegments?: number;
      tubularSegments?: number;
      closed?: boolean;
      smooth?: boolean;
      /** How far along the piece it is cut from it starts, mm: its grain runs on from the part before it. */
      startMm?: number;
      at: Vec3;
      rotDeg?: number;
      material?: MaterialRef;
    };

/** A primitive and, when a recipe built it as one, the PART of its item it is (lib/catalog/
 *  part-registry.ts — a chair's seat, a lamp's shade outside, a chandelier's tier:0): what a finish
 *  dresses and what the editor picks by clicking the model. Never geometry — the parity guard
 *  (./parity.ts) strips it. Absent = a part no registry names (the room, an unconverted kind). */
export type Part = PartShape & {
  piece?: PartKey;
  /** On a lathe the reshape pass made (./part-forms.ts withForms): the radius of the stack it
   *  replaced — r 1 of the part's form — so the editor draws the form at its own scale. Never geometry;
   *  the parity guard strips it. */
  stackR?: number;
  /** On a primitive the shell pass redrew (./shell-forms.ts): the radius r 1 of its shell's form stands
   *  for — its copy's widest as built, × its typed ⌀ — so the editor draws the form at its own scale while
   *  the build follows the drawing. Never geometry; the parity guard strips it. */
  shellR?: number;
  /** On the FIRST primitive of a copy the shell pass redrew (./shell-forms.ts): the copy AS BUILT,
   *  before its form and size — its outline (fractions: r of its widest, z of its height), sides, pleats,
   *  ends and wall — so the editor's "לפי הציור" tile and its grey values show what taking the form out
   *  gives back, not the form (PR #55 review). Never geometry; the parity guard strips it. */
  shellAsBuilt?: { outline: { r: number; z: number }[]; sides: ShellSides; pleats: ShellPleats; topOpen: boolean; bottomOpen: boolean; wallMm: number };
  /** The arm (one copy of a repeated rod part) this primitive is, or a piece of — named by the recipe.
   *  Never geometry; the parity guard strips it. */
  run?: string;
  /** On a sweep the rod pass made (./rod-forms.ts): the run as the recipe built it — its start, end,
   *  radius, section and points, about the part's `at` as its `path` is — so the editor reads the chord
   *  as built, never the moved end. Never geometry. */
  asBuilt?: { a: Vec3; b: Vec3; r: number; section: "round" | "square"; path: Vec3[] };
  /** Hung ALONG a rod part's runs, not on an end (ruling R17 — a chandelier's garland hangs where it
   *  crosses the tier-0 arm, a candlestick's "full" chain at 0.7 of its arm): `piece` the rod part,
   *  `runs` the run it hangs from or the prefix of a set of them ("0" = "0" and every "0:…"), `f` the
   *  length fraction along the run as built. The rod pass (./rod-forms.ts) moves it by how far that
   *  point of its arm moved; `from` is where the recipe put it, set once the pass has moved it, so a
   *  second pass never moves it twice — in the item frame, so a flip or a turn of the part moves it as it
   *  moves `at` (overhead.ts flipPart, items.ts / floor-kinds.ts turnPart). `near` is where the part
   *  meets its runs when its `at` is no point of it (a chair's stretcher, a tube laid about the body's
   *  origin — plan 2026-12-16 part shapes 7, G8): a set of runs' move is read round their centre AT it,
   *  and it moves with `from`. Read by nothing else — never geometry; the parity guard strips it. */
  tie?: { piece: PartKey; runs: string; f: number; from?: Vec3; near?: Vec3 };
  /** One stone of a strand (./stone-parts.ts): its shape, its size along its hanging axis (mm), the
   *  colour its strand's sequence gave it, a drawn stone's name and hang hole, and the tier it hangs from
   *  (absent = the piece's own crystal, a candlestick's drops) — what the build sheet counts
   *  (lib/build-sheet/derive.ts). `trimmed`: the item's stones passed STONES_MAX and its strands were laid
   *  shorter (lib/catalog/strand-layout.ts `budgeted`) — what the strand card notes. Never geometry: the colour that is SEEN rides on the part's MaterialRef;
   *  the parity guard strips it. */
  stone?: { shape: StoneShape; sizeMm: number; colour?: string; name?: string; hang?: "top" | "both"; tier?: number; trimmed?: true };
  /** The LINK between two stones of a strand (./stone-parts.ts strungParts): a pin or a wire, which the
   *  build sheet names and stocks by this role whatever its primitive reads as (a 1 mm link is a disc).
   *  Never geometry; the parity guard strips it. */
  link?: true;
  /** On the ONE primitive the cut pass made a chair's seat, back or back fill into (./cut-forms.ts): the
   *  envelope its fractions are of — the part's box AS BUILT, in the body's frame — and whether it was
   *  round as built, so the editor draws a part cut smaller in the frame it was cut in (ruling P4). Never
   *  geometry; the parity guard strips it. */
  cutFrame?: { min: Vec3; max: Vec3; round: boolean };
  /** On a primitive tagged a SHELL part that is no part of the shell (plan 2026-12-15 part shapes 5,
   *  W13): glass tagged a candlestick's `guards` that is no wind guard — a הידורית's cup, a floating
   *  candle's bowl and its water, a lantern's or a burner's panes — and a tassel tagged a pendant's
   *  `globes`, hanging under it on its ropes. It keeps the part's finish, but the shell pass
   *  (./shell-forms.ts) leaves it as built, as it leaves the ropes. Never geometry; the parity guard
   *  strips it. */
  notShell?: true;
  /** Which COPY of its shell part a primitive is (plan 2026-12-15 part shapes 5, W4): primitives of one
   *  part with the same number are one copy, touching or not — a crystal shade built of beads, rods or
   *  strips that never touch (a crystal drum lamp's 192 beads are ONE shade). Set by the recipe where
   *  touching cannot tell; never geometry; the parity guard strips it. */
  copy?: number;
  /** On a lathe split out of ONE lathe (a vase's foot and its outside — ./items.ts vaseBody, plan 2026-12-16
   *  part shapes 7, G11): that lathe's frame — its lowest z, its height, its widest r (mm). withGlass presses
   *  each half in it (`LatheRelief.whole`) and lays its bands and its rim once, where the one lathe had them,
   *  so the split cannot be seen. Never geometry; the parity guard strips it. */
  whole?: { z0: number; h: number; r: number };
  /** On a vessel's outside (./items.ts vaseBody, plan 2026-12-16 part shapes 7, G12): its BODY as built — the
   *  clean line (no closed bottom, no lip turned in) as a form's fractions, r of its widest and z of its own
   *  height, and that widest in mm (r 1 of its form) — so the editor reads the body's card and part mode off
   *  the vessel, not off the lathe's construction points, and a form laid never moves its scale — and its
   *  wall (mm), which the build sheet states (Task 16). Never geometry; the parity guard strips it. */
  vesselAsBuilt?: { outline: { r: number; z: number }[]; r: number; wallMm: number };
};

/** `p` as part `piece` of its item. */
export const tagged = <P extends Part>(piece: PartKey, p: P): P => ({ ...p, piece });

/** Every part of `parts` that no recipe has named yet named `piece` — what is left of a picture once
 *  its named parts are tagged (a candelabrum's foot, stem and bar are its frame). In place. */
export function tagRest(parts: Part[], piece: PartKey): Part[] {
  for (let i = 0; i < parts.length; i++) if (parts[i].piece === undefined) parts[i] = { ...parts[i], piece };
  return parts;
}

/** One leaf card: `size` across, centred at (x, y, z), turned `yawDeg` on the plan and tipped
 *  `pitchDeg` back from upright (0 = a vertical card, 90 = lying flat), showing atlas `tile` (0–3)
 *  at `shade` of the material's colour. */
export interface LeafCard {
  x: number;
  y: number;
  z: number;
  size: number;
  yawDeg: number;
  pitchDeg: number;
  tile: number;
  shade: number;
}

export type NodeType =
  | "ground" | "floor" | "wall" | "door" | "window" | "ceiling" | "feature"
  | "table" | "cloth" | "chair" | "item" | "flowers" | "tableware"
  | "stage" | "deck" | "edge" | "skirt" | "corner" | "railing"
  /** A contact shadow under a standing thing (./contact.ts) — never picked, never a shadow's target. */
  | "contact";

/** What a body is, for the author's hover name and for the self-check's counts. `id` is the
 *  document/venue id of the thing it belongs to, when it has one. */
export interface NodeTag {
  type: NodeType;
  id?: string;
  label?: string;
  /** Tableware nothing is laid on — a fork, a glass (components/scene/scene-forms.ts stretchOf). */
  loose?: true;
}

/** One geometry (its parts, in the body's own frame), placed once or many times. A body with many
 *  instances is drawn as ONE instanced mesh — every chair of one style and colour in the room, every
 *  rose head of one colour — so the builder groups what can share a geometry, and the viewer never
 *  has to. Parts with no `material` take the body's. */
export interface BodyNode {
  kind: "body";
  id: string;
  parts: Part[];
  material: MaterialRef;
  instances: Transform[];
  tag: NodeTag;
  /** A near/far pair: the `near` body hides beyond `beyondMm` from the camera and the `far` one
   *  shows beyond it (flower fills vanish, chairs become boxes). Absent = always drawn. `area`: a drawn
   *  flower area's flowers, whose distance a light computer shortens on its own (DeviceProfile.areaScale). */
  lod?: { tier: "near" | "far"; beyondMm: number; area?: true };
  /** Absent = casts a shadow (walls, tables, big things). Flowers, chairs and small items say
   *  false: six hundred shadow casters is what sinks a phone. */
  castShadow?: boolean;
  /** One small piece of an item that hangs hundreds of times (a bead, a chain, a wire, a lit bud): nothing lies
   *  on it, so far off it is drawn in a simpler form (components/scene/scene-forms.ts). */
  fine?: true;
  /** The one-item scene (lib/scene/item-scene.ts) sets this: the viewer then builds every part a
   *  recipe NAMED (`Part.piece`) as a geometry of its own, and never merges the body with another, so
   *  a click can say which part it hit. The room never sets it — it keeps merging by material. */
  keepPieces?: boolean;
  /** Built once and handed to every rebuild as the SAME object (./flower-area-nodes.ts): the viewer keeps
   *  its mesh while it is. Never written to. */
  kept?: true;
}

/** A thing that glows in the evening and at night — a flame, a bulb, a lamp's shade. The viewer
 *  dims it by mood and decides which few get a real light; the builder only says where. */
export interface EmitterNode {
  kind: "emitter";
  id: string;
  at: Vec3;
  radiusMm: number;
  colour: string;
  /** 0–1. A candle flame ~0.4, a chandelier bulb ~0.7, a lamp ~1. */
  strength: number;
  /** Drawn as a glow alone, never given a REAL light: one candle of a close row, whose few real lights are
   *  emitters of their own, held off its white stones (./fire-trough.ts). */
  glowOnly?: true;
}

/** Author mode only: a name floating over a thing (a table number for setting a viewpoint). */
export interface LabelNode {
  kind: "label";
  id: string;
  at: Vec3;
  text: string;
}

export type SceneNode = BodyNode | EmitterNode | LabelNode;

/** `studio` is the catalog pane's dark photo backdrop for glass (the supplier gaps round 2) — never
 *  offered for a room: it is not in MOODS. */
export type Mood = "day" | "evening" | "night" | "studio";
export const MOODS: readonly Mood[] = ["day", "evening", "night"];
export const MOOD_LABEL: Record<Mood, string> = { day: "יום", evening: "ערב", night: "לילה", studio: "סטודיו" };

/** A saved camera: where the eye is and what it looks at, in plan mm with z up. */
export interface Viewpoint {
  id: string;
  name: string;
  eye: Vec3;
  look: Vec3;
  /** Vertical field of view; absent = DEFAULT_FOV_DEG. */
  fovDeg?: number;
  /** How wide what it frames is, in shares of the frame's height: a canvas narrower than the view was composed
   *  for opens the lens only as far as THIS needs. Absent = the whole composed breadth. */
  breadth?: number;
}

export interface TourStop {
  viewpointId: string;
  dwellMs: number;
  travelMs: number;
}

export interface Tour {
  stops: TourStop[];
  loop: boolean;
}

/** Everything about the 3D view that is NOT the drawing: the designer's camera work and the mood.
 *  Stored per event (event_scenes.settings), never inside the design document. */
export interface SceneSettings {
  mood: Mood;
  /** Empty = the generated defaults (./viewpoints.ts defaultViewpoints). */
  viewpoints: Viewpoint[];
  tour: Tour | null;
  /** A place setting at every seat (./tableware.ts) — an illustration, never counted or quoted.
   *  Absent = on. */
  tableware?: boolean;
  /** The hall's walls and ceiling are dark (an event hall draped in the dark). Absent = the light plaster. */
  darkHall?: true;
  /** Up-lights along the foot of every curtain, in the evening and at night (./wash.ts). A picture of the
   *  room: never counted, packed or quoted. Absent = none. */
  upLights?: true;
  /** The designer's last 3D-export choices (./export-setup.ts). The designer's alone: `forClient`
   *  (./clean.ts) strips it from everything a client or a share link reads. */
  exportSetup?: ExportSetup;
}

/** The settings the BUILDER reads (the mood and the camera work are the viewer's): what a screen that
 *  rebuilds only when one of them changes hands `buildScene`. */
export const builtSettings = (s: Pick<SceneSettings, "tableware" | "darkHall" | "upLights">): SceneSettings => ({ ...DEFAULT_SETTINGS, tableware: s.tableware, darkHall: s.darkHall, upLights: s.upLights });

export const DEFAULT_SETTINGS: SceneSettings = { mood: "evening", viewpoints: [], tour: null };
/** The author camera's and every generated viewpoint's vertical field of view. 45° since 2026-12-10
 *  (EVE-107): 55° gave a game camera's wide-angle stretch at the frame's edges. A saved viewpoint
 *  keeps the fovDeg it was saved with (viewpoints-panel.tsx stores it). */
export const DEFAULT_FOV_DEG = 45;
export const EYE_MM = 1600;
export const SEATED_EYE_MM = 1200;
export const MAX_VIEWPOINTS = 40;
export const DEFAULT_DWELL_MS = 4000;
export const DEFAULT_TRAVEL_MS = 1500;

/** The envelope's constants (spec §3.1, DECIDE 6). Nothing in the venue stores these yet. */
export const WALL_THICK_MM = 200;
export const GARDEN_WALL_MM = 1000;
export const KERB_MM = 150;
export const KERB_THICK_MM = 100;
export const DOOR_HEIGHT_MM = 2100;
export const DOOR_LEAF_MM = 40;
export const GROUND_MARGIN_MM = 20000;
export const WATER_DEPTH_MM = 300;

/** One straight stretch of a wall on the plan and how high it stands (./sight-walls.ts). */
export interface SightWall {
  a: Point;
  b: Point;
  topMm: number;
}

export interface Scene {
  nodes: SceneNode[];
  /** The plan's frame (EventPlan.bounds), for the ground, the sky and the default camera. */
  bounds: Bounds;
  /** The tallest roofed zone's ceiling, or null when nothing on the plan has a ceiling — what a
   *  chandelier's chain reaches for and the author camera's upper clamp. */
  roofedMm: number | null;
  /** The venue's walls, which an upright canvas's eye never steps back through (camera-rules.ts
   *  uprightEye). Absent = a scene with no venue (a product's preview). */
  walls?: SightWall[];
  /** What the event's own lamps are focused on (./light-plan.ts): its tables, carpets, stage and bar. The
   *  viewer then lights a roofed room as an event is lit (components/scene/room-light.ts). Absent = the plain
   *  house light (a product's own room, the home page's hall, which carries its light in its pieces). */
  pools?: LightPool[];
  stats: { bodies: number; instances: number; emitters: number };
}

/** What `buildScene` takes. `structure` is the venue's structure WITH this event's moves and
 *  removals applied (arrangedStructure) — the walls come from it too, they never move. The catalog
 *  must be primed (lib/catalog/storage.ts primeCatalog) before building, as for the printed map. */
export interface SceneInput {
  doc: DesignDocumentContent;
  plan: EventPlan;
  structure: VenueStructure;
  settings: SceneSettings;
  /** The designer's view: labels, missing stage pieces, stats. Never true on a client surface. */
  author: boolean;
  /** The studio's stage railing rule (settings → במות, studio_settings.stage_railing_above_mm):
   *  a stage higher than this wears a railing on its open sides. Absent/null = off. */
  railingAboveMm?: number | null;
  /** The item editor's own view (./item-scene.ts itemScene `seams`, plan 2026-12-16 part shapes 7, G1 b):
   *  every placement's context gets ItemContext.seams. Never set for a room. */
  seams?: boolean;
  /** A phone or a small machine is looking (components/scene/device.ts): the flower areas take a phone's
   *  budget. Absent = a capable one. */
  phone?: boolean;
}

// --- small constructors, so builders read as geometry rather than as object literals -----------

export const vec3 = (x: number, y: number, z = 0): Vec3 => ({ x, y, z });

export function transform(at: Vec3, rotationDeg = 0, mirrored = false, scale = 1): Transform {
  const t: Transform = { at, rotationDeg };
  if (mirrored) t.mirrored = true;
  if (scale !== 1) t.scale = scale;
  return t;
}

export function body(id: string, tag: NodeTag, material: MaterialRef, parts: Part[], instances: Transform[], extra?: Partial<Pick<BodyNode, "lod" | "castShadow">>): BodyNode {
  return { kind: "body", id, parts, material, instances, tag, ...extra };
}

export function emitter(id: string, at: Vec3, radiusMm: number, colour: string, strength: number): EmitterNode {
  return { kind: "emitter", id, at, radiusMm, colour, strength };
}
