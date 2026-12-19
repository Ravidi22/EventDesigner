"use client";

// A saved PLACE SETTING's price when none is typed (EVE-132): the sum of its pieces of ours. The set
// itself is edited in ./set-editor.tsx (EVE-147).
import type { PlaceSetting } from "@/lib/design-document/types";
import { settingPrice } from "@/lib/design-document/place-setting";
import { resolve } from "@/lib/studio/catalog-resolver";

/** One place's price from its pieces' rows — the studio's pieces only. */
export function derivedSettingPrice(setting: PlaceSetting): number {
  return settingPrice(setting, (v) => resolve(v)?.price);
}
