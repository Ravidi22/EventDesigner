"use client";
// A SAIL's and a CEILING DRAPE's rail, typed (spec 2026-11-07 §6.3/§6.4; lib/studio/ceiling-cloth.ts):
// a sail's tie heights and its sag; a run's height, width, sag and scallops; a canopy's height, width,
// spacing, direction and sag — and "ציור מחדש". Where each tie IS, where a run ends and the area's
// corners are, is the grips on the plan.
//
// The fields of the studio's end-panel group ״מסילה״ (components/end-panel.tsx), the group being their
// frame: PanelRow per field, a width on every NumberField, the actions outline. Every edit is the
// host's one setPlacementRail. Absent field = the default, shown as the placeholder — a blank box
// says "as the cloth would be".
import { starArmCount, starRimHeightMm, STAR_MAX_ARMS, STAR_MIN_ARMS, type Rail, type RailSheet, type SailRail, type CanopyRail, type RunRail, type StarRail } from "@/lib/studio/rail";
import { clothRuns, CLOTH_WIDTH_MM, maxSagMm, RUN_SAG_MM, runClothLengthMm, runEndHeight, runEndHeights, runFromStar, runLowestMm, sailTieHeight, starClothMm, starFromRun, starGoreAreaMm2, starGores, starGoreSagMm, starTailsMm, starTails, starWithClosed, starWithTails, starWithWalls, swagSagFor } from "@/lib/studio/ceiling-cloth";
import { Segmented } from "@/components/segmented";
import type { VenueStructure } from "@/lib/venues/structure";
import { Note, PanelRow } from "@/components/inspector-bar";
import { NumberField } from "@/components/number-field";
import { Button } from "@/components/button";
import { SwitchRow } from "@/components/toggle";
import { Asterisk, LayoutGrid, Minus, PenLine } from "lucide-react";

const cm = (mm: number) => Math.round(mm / 10);

/** A field that is the rail's own when typed and the default when blank (0 = blank). */
function own<T extends object>(rail: T, key: keyof T & string, v: number): T {
  const next = { ...rail } as Record<string, unknown>;
  if (v > 0) next[key] = v;
  else delete next[key];
  return next as T;
}

export function CeilingClothPopover({
  rail,
  sheet,
  structure,
  onRail,
  onRedraw,
}: {
  rail: Rail;
  /** The room as this event arranged it — where a star "עד הקירות" ends its arms. */
  structure?: VenueStructure;
  /** A sail as it hangs (lib/studio/ceiling-cloth.ts sailSheet) — its area and its own posts. */
  sheet?: RailSheet | null;
  onRail: (rail: Rail) => void;
  /** Draw it again on the canvas — a sail tie by tie, a drape as a run or as an area. */
  onRedraw?: (kind: "sail" | "run" | "canopy") => void;
}) {
  if (rail.type === "sail") return <SailPanel rail={rail} sheet={sheet} onRail={onRail} onRedraw={onRedraw} />;
  if (rail.type === "run" || rail.type === "canopy") return <DrapePanel rail={rail} onRail={onRail} onRedraw={onRedraw} />;
  if (rail.type === "star") return <StarPanel rail={rail} structure={structure} onRail={onRail} onRedraw={onRedraw} />;
  return null;
}

function SailPanel({ rail, sheet, onRail, onRedraw }: { rail: SailRail; sheet?: RailSheet | null; onRail: (rail: Rail) => void; onRedraw?: (kind: "sail") => void }) {
  return (
    <>
      {rail.ties.map((t, i) => {
        const what = t.to?.kind === "wall" ? "על קיר" : t.to?.kind === "feature" ? "על פינה" : "עמוד";
        return (
          <PanelRow key={i} label={`קשירה ${i + 1} - ${what} (ס״מ)`} htmlFor={`sail-tie-${i}`}>
            <NumberField id={`sail-tie-${i}`} decimals={0} min={50} max={1500} step={10} commitOnBlur value={cm(t.heightMm)} onChange={(v) => onRail(sailTieHeight(rail, i, v * 10))} className="w-24" />
          </PanelRow>
        );
      })}
      <PanelRow label="שקיעה באמצע (ס״מ)" htmlFor="sail-sag">
        <NumberField
          id="sail-sag"
          decimals={0}
          min={0}
          max={500}
          hideZero
          placeholder={sheet ? `${cm(sheet.sagMm)}` : "אוטו׳"}
          value={rail.sagMm ? cm(rail.sagMm) : 0}
          onChange={(v) => onRail(own(rail, "sagMm", v * 10))}
          className="w-24"
        />
      </PanelRow>
      {onRedraw && (
        <Button size="sm" variant="outline" className="mt-2 w-full" onClick={() => onRedraw("sail")}>
          <PenLine className="h-3.5 w-3.5" strokeWidth={2} />
          ציור מחדש
        </Button>
      )}
      <Note>
        הגובה של כל קשירה מהרצפה. ריק בשקיעה - 8% מהאלכסון הארוך. גוררים קשירה על התוכנית: ליד קיר או פינה של מבנה היא נקשרת אליהם, אחרת עמוד (Alt - תמיד עמוד). המפרש מתומחר לפי שטחו
        {sheet && sheet.posts.length > 0 ? ` · ${sheet.posts.length} עמודים` : ""}.
      </Note>
    </>
  );
}

function DrapePanel({ rail, onRail, onRedraw }: { rail: RunRail | CanopyRail; onRail: (rail: Rail) => void; onRedraw?: (kind: "run" | "canopy") => void }) {
  const runs = clothRuns(rail);
  const autoWaves = runs[0]?.waves ?? 1;
  const canopy = rail.type === "canopy" ? rail : null;
  // ONE SWAG's two ends, each at its own height (2026-11-13) — א the end it was drawn from.
  const swag = rail.type === "run" ? rail : null;
  const ends = swag ? runEndHeights(swag) : null;
  const one = swag ? runs[0] : undefined;
  return (
    <>
      {swag && ends ? (
        <>
          <PanelRow label="גובה קצה א׳ (ס״מ)" htmlFor="drape-ha">
            <NumberField id="drape-ha" decimals={0} min={50} max={1500} step={10} commitOnBlur value={cm(ends[0])} onChange={(v) => onRail(runEndHeight(swag, 0, v * 10))} className="w-24" />
          </PanelRow>
          <PanelRow label="גובה קצה ב׳ (ס״מ)" htmlFor="drape-hb">
            <NumberField id="drape-hb" decimals={0} min={50} max={1500} step={10} commitOnBlur value={cm(ends[1])} onChange={(v) => onRail(runEndHeight(swag, 1, v * 10))} className="w-24" />
          </PanelRow>
        </>
      ) : (
        <PanelRow label="גובה (ס״מ)" htmlFor="drape-h">
          <NumberField id="drape-h" decimals={0} min={100} max={1500} step={10} commitOnBlur value={cm(rail.heightMm)} onChange={(v) => onRail({ ...rail, heightMm: v * 10 })} className="w-24" />
        </PanelRow>
      )}
      <PanelRow label="רוחב הבד (ס״מ)" htmlFor="drape-w">
        <NumberField id="drape-w" decimals={0} min={10} max={600} hideZero placeholder={`${cm(CLOTH_WIDTH_MM)}`} value={rail.widthMm ? cm(rail.widthMm) : 0} onChange={(v) => onRail(own(rail, "widthMm", v * 10))} className="w-24" />
      </PanelRow>
      {canopy && (
        <>
          <PanelRow label="מרווח בין הרצועות (ס״מ)" htmlFor="drape-gap">
            <NumberField id="drape-gap" decimals={0} min={10} max={1000} commitOnBlur value={cm(canopy.spacingMm)} onChange={(v) => onRail({ ...canopy, spacingMm: Math.max(100, v * 10) })} className="w-24" />
          </PanelRow>
          <PanelRow label="כיוון (°)" htmlFor="drape-dir">
            <NumberField id="drape-dir" decimals={0} min={0} max={179} commitOnBlur value={Math.round(canopy.directionDeg)} onChange={(v) => onRail({ ...canopy, directionDeg: ((v % 180) + 180) % 180 })} className="w-20" />
            <Button size="sm" variant="outline" onClick={() => onRail({ ...canopy, directionDeg: (canopy.directionDeg + 90) % 180 })}>
              90°
            </Button>
          </PanelRow>
        </>
      )}
      <PanelRow label={swag ? "עומק הקימור (ס״מ)" : "שקיעה באמצע (ס״מ)"} htmlFor="drape-sag">
        <NumberField id="drape-sag" decimals={0} min={0} max={one ? Math.max(300, cm(maxSagMm(one))) : 300} hideZero placeholder={`${cm(RUN_SAG_MM)}`} value={rail.sagMm ? cm(rail.sagMm) : 0} onChange={(v) => onRail(own(rail, "sagMm", v * 10))} className="w-24" />
      </PanelRow>
      <PanelRow label={canopy ? "גלים בכל רצועה" : "גלים לאורך"} htmlFor="drape-waves">
        <NumberField id="drape-waves" decimals={0} min={0} max={40} hideZero placeholder={`${autoWaves}`} value={rail.waves ?? 0} onChange={(v) => onRail(own(rail, "waves", v))} className="w-20" />
      </PanelRow>
      {/* Fairy lights woven in (RunRail.lights — the user's photograph of אמרה's dance floor): a
          drawing fact for the plan and the room, never counted. */}
      <SwitchRow
        checked={rail.lights === true}
        onChange={(on) => {
          const { lights: _off, ...rest } = rail;
          void _off;
          onRail(on ? { ...rail, lights: true } : (rest as Rail));
        }}
        label="אורות שזורים בבד"
        hint="נקודות אור קטנות לאורך כל רצועה, על התוכנית ובחדר. ציור בלבד - לא נספר ולא מתומחר."
      />
      {onRedraw && (
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="outline" className="flex-1" onClick={() => onRedraw("run")}>
            <PenLine className="h-3.5 w-3.5" strokeWidth={2} />
            {canopy ? "קו אחד" : "ציור מחדש"}
          </Button>
          <Button size="sm" variant="outline" className="flex-1" onClick={() => onRedraw("canopy")}>
            <LayoutGrid className="h-3.5 w-3.5" strokeWidth={2} />
            {canopy ? "ציור השטח מחדש" : "פריסה על שטח"}
          </Button>
        </div>
      )}
      {/* "אוהל כוכב" (spec 2026-12-25 §3): this swag turned into a star IN PLACE — its start the centre,
          its length the radius, its bearing the first arm's. */}
      {swag && (
        <Button size="sm" variant="outline" className="mt-2 w-full" onClick={() => onRail(starFromRun(swag))}>
          <Asterisk className="h-3.5 w-3.5" strokeWidth={2} />
          אוהל כוכב
        </Button>
      )}
      <Note>
        {canopy
          ? "רצועות מקבילות לכל רוחב השטח, בכיוון ובמרווח שנבחרו - גוררים פינה על התוכנית כדי לשנות את השטח."
          : "בד בין שתי נקודות - גוררים את הקצוות על התוכנית, ואת המעוין שבאמצע כדי להעמיק את הקימור (הקו המקווקו הוא הבד במבט מהצד)."}{" "}
        ריק - ברירת המחדל. מתומחר לפי אורך הקו על התוכנית.
        {one ? ` הנקודה הנמוכה ${cm(runLowestMm(one))} ס״מ מהרצפה · אורך הבד לאורך הקימור ${(runClothLengthMm(one) / 1000).toFixed(2)} מ׳.` : ""}
      </Note>
    </>
  );
}

/** A star's two looks: a swag per arm, or a tent of gores between them. */
const LOOK_OPTIONS = [
  ["open", "פתוח"],
  ["closed", "סגור"],
] as const;

/** A STAR TENT's fields (spec 2026-12-25 §3): its arms, its two heights, its radius and turn, each
 *  arm's depth and cloth, the lights — and the ways back to one swag or an area. Where the centre is
 *  and where arm 0 ends are the two grips on the plan. */
function StarPanel({ rail, structure, onRail, onRedraw }: { rail: StarRail; structure?: VenueStructure; onRail: (rail: Rail) => void; onRedraw?: (kind: "run" | "canopy") => void }) {
  const walls = rail.toWalls === true;
  const closed = rail.closed === true;
  // Closed: the gores' sag, gore 0's default as the placeholder; open: each arm's depth.
  const gores = closed ? starGores(rail, structure) : [];
  const autoSag = closed ? starGoreSagMm(rail, structure) : swagSagFor(rail.rimMm);
  return (
    <>
      <PanelRow label="מספר זרועות" htmlFor="star-arms">
        <NumberField id="star-arms" decimals={0} min={STAR_MIN_ARMS} max={STAR_MAX_ARMS} commitOnBlur value={starArmCount(rail)} onChange={(v) => onRail({ ...rail, arms: Math.max(STAR_MIN_ARMS, Math.min(STAR_MAX_ARMS, Math.round(v))) })} className="w-20" />
      </PanelRow>
      <PanelRow label="גובה במרכז (ס״מ)" htmlFor="star-h">
        <NumberField id="star-h" decimals={0} min={100} max={1500} step={10} commitOnBlur value={cm(rail.heightMm)} onChange={(v) => onRail({ ...rail, heightMm: v * 10 })} className="w-24" />
      </PanelRow>
      <PanelRow label="גובה בקצוות (ס״מ)" htmlFor="star-rim-h">
        <NumberField id="star-rim-h" decimals={0} min={100} max={1500} step={10} commitOnBlur value={cm(starRimHeightMm(rail))} onChange={(v) => onRail({ ...rail, rimHeightMm: v * 10 })} className="w-24" />
      </PanelRow>
      <SwitchRow
        checked={walls}
        onChange={(on) => onRail(starWithWalls(rail, on))}
        label="עד הקירות"
        hint="כל זרוע נגמרת על הקיר הראשון בכיוונה. בלי קיר בטווח 30 מ׳ - על המעגל."
      />
      {walls ? null : (
        <PanelRow label="רדיוס (מ׳)" htmlFor="star-r">
          <NumberField id="star-r" decimals={2} min={0.5} max={30} step={0.1} commitOnBlur value={rail.rimMm / 1000} onChange={(v) => onRail({ ...rail, rimMm: Math.max(100, Math.round(v * 1000)) })} className="w-24" />
        </PanelRow>
      )}
      <PanelRow label="סיבוב (°)" htmlFor="star-turn">
        <NumberField id="star-turn" decimals={0} min={0} max={359} commitOnBlur value={Math.round(((rail.turnDeg % 360) + 360) % 360)} onChange={(v) => onRail({ ...rail, turnDeg: ((v % 360) + 360) % 360 })} className="w-20" />
      </PanelRow>
      <Segmented label="מראה" value={closed ? "closed" : "open"} options={LOOK_OPTIONS} onChange={(v) => onRail(starWithClosed(rail, v === "closed"))} />
      <PanelRow label={closed ? "שקיעה (ס״מ)" : "עומק הקימור (ס״מ)"} htmlFor="star-sag">
        <NumberField id="star-sag" decimals={0} min={0} max={300} hideZero placeholder={`${cm(autoSag)}`} value={rail.sagMm ? cm(rail.sagMm) : 0} onChange={(v) => onRail(own(rail, "sagMm", v * 10))} className="w-24" />
      </PanelRow>
      {closed ? null : (
        <PanelRow label="רוחב הבד (ס״מ)" htmlFor="star-w">
          <NumberField id="star-w" decimals={0} min={10} max={600} hideZero placeholder={`${cm(CLOTH_WIDTH_MM)}`} value={rail.widthMm ? cm(rail.widthMm) : 0} onChange={(v) => onRail(own(rail, "widthMm", v * 10))} className="w-24" />
        </PanelRow>
      )}
      <SwitchRow
        checked={rail.lights === true}
        onChange={(on) => {
          const { lights: _off, ...rest } = rail;
          void _off;
          onRail(on ? { ...rail, lights: true } : rest);
        }}
        label="אורות שזורים בבד"
        hint="נקודות אור קטנות לאורך כל זרוע, על התוכנית ובחדר. ציור בלבד - לא נספר ולא מתומחר."
      />
      <SwitchRow checked={!!rail.tails} onChange={(on) => onRail(starWithTails(rail, on))} label="זנבות" hint="בקצה כל זרוע רצועת בד עד הרצפה, קשורה באמצע. לא מתומחר." />
      {rail.tails && (
        <PanelRow label="גובה קשירה (ס״מ)" htmlFor="star-tail-tie">
          <NumberField
            id="star-tail-tie"
            decimals={0}
            min={10}
            max={1500}
            step={10}
            commitOnBlur
            value={cm(starTails(rail, structure)[0]?.tie.heightMm ?? rail.tails.tieMm)}
            onChange={(v) => onRail({ ...rail, tails: { tieMm: Math.round(v * 10) } })}
            className="w-24"
          />
        </PanelRow>
      )}
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="outline" className="flex-1" onClick={() => onRail(runFromStar(rail, structure))}>
          <Minus className="h-3.5 w-3.5" strokeWidth={2} />
          קו אחד
        </Button>
        {onRedraw && (
          <Button size="sm" variant="outline" className="flex-1" onClick={() => onRedraw("run")}>
            <PenLine className="h-3.5 w-3.5" strokeWidth={2} />
            ציור מחדש
          </Button>
        )}
      </div>
      {onRedraw && (
        <Button size="sm" variant="outline" className="mt-2 w-full" onClick={() => onRedraw("canopy")}>
          <LayoutGrid className="h-3.5 w-3.5" strokeWidth={2} />
          פריסה על שטח
        </Button>
      )}
      <Note>
        {`${walls ? "זרועות מהמרכז אל הקירות - גוררים את המרכז או את קצה הזרוע הראשונה (סיבוב בלבד) על התוכנית." : "זרועות מהמרכז אל המעגל - גוררים את המרכז או את קצה הזרוע הראשונה על התוכנית (Shift - רדיוס בלבד)."} המרכז נצמד לנברשת קרובה (Alt - חופשי). בחוץ, בלי תקרה, הקצוות והמרכז עומדים על עמודים. ריק - ברירת המחדל. מתומחר לפי אורך הזרועות על התוכנית${closed ? `, פתוח או סגור. בד ≈ ${(starGoreAreaMm2(gores) / 1_000_000).toFixed(1)} מ״ר${rail.tails ? `, וזנבות ≈ ${(starTailsMm(rail, structure) / 1000).toFixed(1)} מ׳` : ""}` : `. בד לחיתוך ≈ ${(starClothMm(rail, structure) / 1000).toFixed(1)} מ׳${rail.tails ? " כולל הזנבות" : ""}`}.`}
      </Note>
    </>
  );
}
