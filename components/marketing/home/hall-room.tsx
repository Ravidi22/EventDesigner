"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { X } from "lucide-react";
import { hallPicture, type HallChoice } from "@/lib/marketing/hall/choices";
import { HALL_VIEWS } from "@/lib/marketing/hall/views";
import { RoomFrame } from "./room-frame";

// The hall is built and drawn only once somebody asks to walk into it: its code is five times the page's.
const HallScene = dynamic(() => import("./hall-scene"), { ssr: false });

/** The visitor's hall, live: the room its picture was taken in. The picture stands in its place until the
 *  room is drawn, so the wait looks like the hall and not like a wait. */
export function HallRoom({ choice, onClose }: { choice: HallChoice; onClose: () => void }) {
  const [at, setAt] = useState<string | null>(HALL_VIEWS[0].id);
  const [again, setAgain] = useState(0);
  const [drawn, setDrawn] = useState(false);
  const onDrawn = useCallback(() => setDrawn(true), []);
  const leave = useCallback(() => setAt(null), []);

  return (
    <RoomFrame label="האולם בתלת־ממד" onClose={onClose}>
      <div data-drawn={drawn} className="relative h-full w-full bg-[#120b08]">
        <HallScene choice={choice} at={at} again={again} onHandMove={leave} onDrawn={onDrawn} />
        <div data-over className={`pointer-events-none absolute inset-0 bg-[#120b08] transition-opacity duration-500 motion-reduce:transition-none ${drawn ? "opacity-0" : "opacity-100"}`} aria-hidden={drawn}>
          <Image src={hallPicture(choice)} fill sizes="100vw" alt="" className="object-cover" />
          <p role="status" className="absolute inset-x-0 bottom-24 mx-auto w-fit rounded-full bg-black/60 px-5 py-2.5 text-[15px] font-semibold text-white">
            {drawn ? "" : "האולם נבנה, כמה שניות"}
          </p>
        </div>
        <button
          type="button"
          data-over
          data-close
          onClick={onClose}
          className="press absolute end-4 top-4 inline-flex h-11 items-center gap-2 rounded-full bg-[#fffdf8] px-5 text-[15px] font-bold text-[#3b2418] shadow-dialog hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fffdf8]"
        >
          <X className="h-4 w-4" strokeWidth={2.2} aria-hidden />
          סגירה
        </button>
        {drawn && (
          <div data-over className="absolute inset-x-0 bottom-[max(20px,env(safe-area-inset-bottom))] flex flex-col items-center gap-3 px-4">
            <p className="rounded-full bg-black/55 px-4 py-1.5 text-[13px] font-semibold text-white">גוררים כדי להסתובב באולם</p>
            <div role="group" aria-label="לאן להסתכל" className="flex max-w-full overflow-x-auto rounded-full bg-[#fffdf8] p-1 shadow-dialog">
              {HALL_VIEWS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={at === v.id}
                  onClick={() => {
                    setAt(v.id);
                    setAgain((n) => n + 1);
                  }}
                  className={`h-11 shrink-0 rounded-full px-4 text-[14px] font-bold whitespace-nowrap transition-colors ${at === v.id ? "bg-[#3b2418] text-white" : "text-[#3b2418] hover:bg-[#f1e7da]"}`}
                >
                  {v.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </RoomFrame>
  );
}
