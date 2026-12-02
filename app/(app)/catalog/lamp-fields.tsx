"use client";

// The "מנורה" group of the shape editor (the supplier gaps round 4, lib/catalog/lamp.ts): a lamp's
// construction — a box or hexagonal shade, fringe and trim, pleats, several heads or an arc, a wall
// lamp, a totem of stacked shades, a bare bulb. Nothing set = the lamp it always was. The trim's and
// the fringe's COLOURS are their parts' finishes (the editor's finish card, Plan 2): here only
// whether they are there, and the fringe's length.
import type { MapAppearance } from "@/lib/catalog/types";
import {
  FRINGE_MM,
  LAMP_ARMS,
  LAMP_ARMS_LABEL,
  LAMP_SIDES,
  LAMP_SIDES_LABEL,
  WALL_MOUNT_MM,
  lampPatch,
  lampSpecOf,
  type LampArms,
  type LampSpec,
} from "@/lib/catalog/lamp";
import { Segmented } from "@/components/segmented";
import { NumberField } from "@/components/number-field";
import { PanelRow, Note } from "@/components/inspector-bar";
import { withFinish } from "@/lib/catalog/finish";
import { SwitchRow } from "@/components/toggle";

export function lampSummary(appearance: MapAppearance | undefined): string {
  const l = lampSpecOf(appearance);
  const trim = hasTrim(appearance);
  if (!l && !trim) return "רגילה";
  return [
    l?.sides ? LAMP_SIDES_LABEL[l.sides] : null,
    l?.mount === "wall" ? "קיר" : null,
    l?.heads ? `${l.heads} ראשים` : null,
    l?.arms ? LAMP_ARMS_LABEL[l.arms] : null,
    l?.stack ? `${l.stack} בטור` : null,
    l?.fringe ? "פרנזים" : null,
    trim ? "קנט" : null,
    l?.pleats ? "קפלים" : null,
    l?.bare ? "נורה חשופה" : null,
    l?.base === "tripod" ? "חצובה" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Whether the shade has a trim: the old spec's colour, or a trim finish on the row or in a shade —
 *  the room builds one for either (lib/scene/items.ts). */
const hasTrim = (a: MapAppearance | undefined): boolean =>
  !!lampSpecOf(a)?.trim || !!a?.finishes?.trim || Object.values(a?.shadeFinishes ?? {}).some((byPart) => !!byPart.trim);

/** The trim switched on — a metal band (its colour and material are the trim part's finish, Plan 2)
 *  — or off: the old spec colour, the row's trim finish and every shade's taken away. */
function trimPatch(a: MapAppearance | undefined, on: boolean): Partial<MapAppearance> {
  if (on) return hasTrim(a) ? {} : { finishes: withFinish(a?.finishes, "trim", { material: "metal" }) };
  const shadeFinishes = Object.fromEntries(
    Object.entries(a?.shadeFinishes ?? {}).flatMap(([shade, byPart]) => {
      const left = withFinish(byPart, "trim", null);
      return left ? [[shade, left]] : [];
    }),
  );
  return {
    lamp: lampPatch(lampSpecOf(a), { trim: undefined }) as MapAppearance["lamp"],
    finishes: withFinish(a?.finishes, "trim", null),
    shadeFinishes: Object.keys(shadeFinishes).length ? shadeFinishes : undefined,
  };
}

/** `pendant`: a hanging glass/shade pendant — only what a SHADE is (sides, pleats, trim, fringe, a
 *  totem down its cord); its heads, wall mount and bare bulb are the pendant's own fields.
 *  `sidesOnly`: stacked drum shades (a chandelier's "אהילי תוף") — only their shape: round, a box,
 *  a hexagon, an octagon (the supplier audit of 2026-11-25). */
export function LampFields({
  appearance,
  onChange,
  pendant = false,
  sidesOnly = false,
}: {
  appearance: MapAppearance | undefined;
  onChange: (patch: Partial<MapAppearance>) => void;
  pendant?: boolean;
  sidesOnly?: boolean;
}) {
  const spec = lampSpecOf(appearance);
  const set = (patch: Partial<LampSpec>) =>
    onChange({ lamp: lampPatch(spec, patch) as MapAppearance["lamp"] });
  const sides = String(spec?.sides ?? 0);
  const trimmed = hasTrim(appearance);
  return (
    <div className="space-y-3">
      <Segmented<string>
        label="צורת האהיל"
        value={sides}
        options={LAMP_SIDES.map(
          (n) => [String(n), LAMP_SIDES_LABEL[n]] as [string, string],
        )}
        onChange={(v) => set({ sides: Number(v) || undefined })}
      />
      {!sidesOnly && (
        <>
      <SwitchRow
        checked={!!spec?.pleats}
        onChange={(pleats) => set({ pleats })}
        label="אהיל קפלים (פליסה)"
      />
      <SwitchRow
        checked={trimmed}
        onChange={(on) => onChange(trimPatch(appearance, on))}
        label="קנט בשולי האהיל"
        hint="צבעו וחומרו — ב״קנט״ בעץ החלקים."
      />
      <SwitchRow
        checked={!!spec?.fringe}
        onChange={(on) =>
          set({ fringe: on ? { lengthMm: FRINGE_MM } : undefined })
        }
        label="פרנזים"
      />
      {spec?.fringe && (
        <>
          <PanelRow label="אורך הפרנזים (ס״מ)" htmlFor="lamp-fringe">
            <NumberField
              id="lamp-fringe"
              size="sm"
              className="w-20"
              min={1}
              max={60}
              value={Math.round(spec.fringe.lengthMm / 10)}
              onChange={(v) =>
                set({
                  fringe: {
                    ...spec.fringe!,
                    lengthMm: Math.max(10, Math.round(v * 10)),
                  },
                })
              }
            />
          </PanelRow>
        </>
      )}
      {!pendant && (
        <>
          <PanelRow label="ראשים" htmlFor="lamp-heads">
            <NumberField
              id="lamp-heads"
              size="sm"
              className="w-20"
              min={1}
              max={12}
              value={spec?.heads ?? 1}
              onChange={(v) => set({ heads: Math.round(v) || 1 })}
            />
          </PanelRow>
          <Segmented<LampArms>
            label="זרועות"
            value={spec?.arms ?? "tree"}
            options={LAMP_ARMS.map(
              (a) => [a, LAMP_ARMS_LABEL[a]] as [LampArms, string],
            )}
            onChange={(arms) =>
              set({ arms: arms === "tree" ? undefined : arms })
            }
          />
          <Segmented<"stem" | "tripod">
            label="בסיס"
            value={spec?.base === "tripod" ? "tripod" : "stem"}
            options={[
              ["stem", "עמוד על רגל"],
              ["tripod", "חצובה"],
            ]}
            onChange={(v) => set({ base: v === "tripod" ? "tripod" : undefined })}
          />
        </>
      )}
      <PanelRow label="אהילים בטור (טוטם)" htmlFor="lamp-stack">
        <NumberField
          id="lamp-stack"
          size="sm"
          className="w-20"
          min={1}
          max={6}
          value={spec?.stack ?? 1}
          onChange={(v) => set({ stack: Math.round(v) || 1 })}
        />
      </PanelRow>
      {!pendant && (
        <>
          <SwitchRow
            checked={spec?.mount === "wall"}
            onChange={(on) =>
              set({ mount: on ? "wall" : undefined, mountMm: undefined })
            }
            label="מנורת קיר"
            hint="לוחית על הקיר מאחור (הצד העליון בתוכנית), זרוע החוצה, תלויה בגובה."
          />
          {spec?.mount === "wall" && (
            <PanelRow label="גובה התלייה (ס״מ)" htmlFor="lamp-mount">
              <NumberField
                id="lamp-mount"
                size="sm"
                className="w-20"
                min={30}
                max={300}
                value={Math.round((spec.mountMm ?? WALL_MOUNT_MM) / 10)}
                onChange={(v) => set({ mountMm: Math.round(v * 10) })}
              />
            </PanelRow>
          )}
          <SwitchRow
            checked={!!spec?.bare}
            onChange={(bare) => set({ bare })}
            label="נורה חשופה — בלי אהיל"
          />
        </>
      )}
        </>
      )}
      <Note>
        צבע, חומר ודוגמה לאהיל, לבסיס, לקנט ולפרנזים — בעץ החלקים. מסגרת
        פתוחה (כלוב) — שם, באהיל.
      </Note>
    </div>
  );
}
