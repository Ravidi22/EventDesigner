"use client";
// The strip's button that opens and closes a screen's 3D card (components/scene-preview.tsx). Its own
// file ON PURPOSE: the card pulls in the whole scene builder, and a screen's always-rendered strip must
// not — this imports nothing from lib/scene, only React's JSX and an icon.
import { Box } from "lucide-react";

export function SceneToggleButton({ open, onToggle, title }: { open: boolean; onToggle: () => void; title: string }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={open}
      title={title}
      className={
        "inline-flex h-8 items-center gap-1.5 rounded-sm px-2.5 text-[13px] font-bold transition-colors " +
        (open ? "bg-accent-wash text-accent-deep" : "text-accent hover:bg-accent-tint")
      }
    >
      <Box className="h-4 w-4" strokeWidth={2} aria-hidden />
      תלת־ממד
    </button>
  );
}
