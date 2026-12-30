"use client";

import { useState } from "react";
import { Move3d } from "lucide-react";
import { Shot } from "@/components/marketing/shot";
import { HALL_PICTURE, type HallLook } from "@/lib/marketing/hall/views";
import { HallRoom } from "./hall-room";

/** The film's hall as a picture, in the page's own light: brown by day, midnight blue by night (`Shot`). There
 *  is nothing to choose in it (Alik, 2026-12-30); a button opens the same hall live. */
export function HallShow() {
  const [open, setOpen] = useState<HallLook | null>(null);
  return (
    <div className="relative overflow-hidden rounded-lg bg-[#120b08]">
      <Shot
        name={HALL_PICTURE}
        width={2200}
        height={1238}
        sizes="(min-width: 1160px) 1096px, 100vw"
        alt="אולם אירועים בתלת־ממד: וילונות אסופים, נברשות קריסטל, פרחים לבנים ונרות על השולחנות"
        className="max-md:aspect-[4/5] md:aspect-[16/9]"
      />
      <div className="absolute inset-x-0 bottom-0 flex justify-center p-5 lg:p-8">
        <button
          type="button"
          onClick={() => setOpen(document.documentElement.dataset.theme === "dark" ? "night" : "day")}
          className="press inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-[#fffdf8] px-6 text-[15px] font-bold whitespace-nowrap text-[#3b2418] shadow-dialog transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fffdf8]"
        >
          <Move3d className="h-5 w-5" strokeWidth={1.8} aria-hidden />
          להיכנס לאולם בתלת־ממד
        </button>
      </div>
      {open && <HallRoom look={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
