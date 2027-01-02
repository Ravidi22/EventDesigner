"use client";

import { Eye, EyeOff } from "lucide-react";
import type { EditorView } from "@/lib/catalog/editor-tree";
import { Segmented } from "@/components/segmented";
import { IconButton } from "@/components/icon-button";

const VIEW_TABS = [
  ["3d", "תלת־ממד"],
  ["plan", "תוכנית"],
  ["front", "חזית"],
  ["side", "צד"],
] as const;

/** The view switch at the top-start of the item editor's view: the item in its room, its plan, its
 *  front, its side. In חזית / צד the room's eye stands beside it — the room drawn under the drawing,
 *  or not. */
export function ViewTabs({ view, onChange, roomShown, onRoomShown }: { view: EditorView; onChange: (v: EditorView) => void; roomShown: boolean; onRoomShown: (shown: boolean) => void }) {
  const side = view === "front" || view === "side";
  return (
    <div className="absolute top-4 start-4 z-20 flex items-center gap-2">
      <div className="w-[308px]">
        <Segmented label="מבט" hideLabel value={view} options={VIEW_TABS} onChange={onChange} floating />
      </div>
      {side && (
        <span className="flex rounded-full border border-border bg-surface p-0.5 shadow-floating">
          <IconButton label="החדר מאחורי השרטוט" pressed={roomShown} onClick={() => onRoomShown(!roomShown)}>
            {roomShown ? <Eye className="h-[18px] w-[18px]" strokeWidth={1.4} /> : <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.4} />}
          </IconButton>
        </span>
      )}
    </div>
  );
}
