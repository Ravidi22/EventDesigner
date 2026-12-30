"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { Move3d } from "lucide-react";
import { CHOICES, FIRST_CHOICE, cardPicture, hallInWords, hallPicture, type HallChoice } from "@/lib/marketing/hall/choices";
import { HallRoom } from "./hall-room";

/** A button standing on a picture, the same in both themes. */
const onPicture =
  "press inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-[#fffdf8] px-6 text-[15px] font-bold whitespace-nowrap text-[#3b2418] shadow-dialog transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fffdf8]";

/** The hall a visitor designs without signing up: a card taken on the side, and the picture is that hall. The
 *  pictures are ready-made (lib/marketing/hall/choices.ts), so a choice is instant on any phone; the last
 *  picture stays under the next until it has arrived, so the hall never goes blank. */
export function HallChooser({ children }: { children?: ReactNode }) {
  const [choice, setChoice] = useState<HallChoice>(FIRST_CHOICE);
  const [arrived, setArrived] = useState<HallChoice>(FIRST_CHOICE);
  const [open, setOpen] = useState(false);
  const src = hallPicture(choice);
  const under = hallPicture(arrived);
  const layers = under === src ? [src] : [under, src];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] lg:gap-8">
      {/* On a phone the picture stays in sight while the cards under it are tapped. */}
      <div className="max-lg:sticky max-lg:top-[76px] max-lg:z-10">
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-[#120b08] lg:aspect-auto lg:h-full lg:min-h-[560px]">
          {layers.map((s) => (
            <Image
              key={s}
              src={s}
              fill
              sizes="(min-width: 1024px) 860px, 100vw"
              alt={s === src ? hallInWords(choice) : ""}
              onLoad={() => setArrived((a) => (s === src ? choice : a))}
              className={`object-cover transition-opacity duration-300 motion-reduce:transition-none ${s === under || under === src ? "opacity-100" : "opacity-0"}`}
            />
          ))}
          <div className="absolute inset-x-0 bottom-0 flex justify-center p-4 lg:p-6">
            <button type="button" className={onPicture} onClick={() => setOpen(true)}>
              <Move3d className="h-5 w-5" strokeWidth={1.8} aria-hidden />
              להיכנס לאולם בתלת־ממד
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        {CHOICES.map(({ key, title, options }) => (
          <fieldset key={key} className="min-w-0">
            <legend className="mb-2.5 text-[1.0625rem] font-bold text-ink">{title}</legend>
            <div className="grid grid-cols-3 gap-2.5">
              {options.map((o) => (
                <label key={o.id} className="press relative block cursor-pointer">
                  <input
                    type="radio"
                    name={`hall-${key}`}
                    value={o.id}
                    checked={choice[key] === o.id}
                    onChange={() => setChoice((c) => ({ ...c, [key]: o.id }))}
                    className="peer sr-only"
                  />
                  <span className="block overflow-hidden rounded-md bg-surface shadow-card ring-ink transition-shadow peer-checked:ring-[2.5px] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-accent">
                    <Image
                      src={cardPicture(key, o.id)}
                      width={360}
                      height={270}
                      sizes="(min-width: 1024px) 130px, 33vw"
                      alt=""
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <span className="block px-1 py-2 text-center text-[13px] font-semibold text-ink">{o.name}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        {children}
      </div>

      {open && <HallRoom choice={choice} onClose={() => setOpen(false)} />}
    </div>
  );
}
