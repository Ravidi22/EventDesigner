"use client";

import { useRef, type ReactNode } from "react";
import { EventFilm } from "@/components/event-film/event-film";

/** The landing page's first screen: the hall being made, edge to edge, and the promise on a card over it — the
 *  sign-in's own picture and card, so the door a visitor walks to next is one they know. Under `lg` the
 *  picture is a band and the card a sheet under it, as there; here the page scrolls, so nothing is measured
 *  to fit. The film stops drawing once it is scrolled away (event-film/director.ts). */
export function LandingFilm({ children }: { children: ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  return (
    <section
      id="top"
      className="film-ground relative scroll-mt-[68px] overflow-hidden lg:flex lg:h-[calc(100dvh-68px)] lg:min-h-[560px] lg:max-h-[1100px]"
    >
      <EventFilm scene="hall" beside={card} className="h-[46dvh] min-h-[260px] lg:absolute lg:inset-0 lg:h-full" />
      <div className="relative flex w-full lg:items-end lg:px-(--gutter) lg:pb-[clamp(40px,4vw,72px)]">
        <div ref={card} className="film-card -mt-6 w-full rounded-t-lg px-6 pb-12 pt-9 sm:px-12 lg:mt-0 lg:w-[clamp(520px,36vw,960px)] lg:rounded-lg lg:p-[clamp(40px,2.6vw,68px)]">
          {children}
        </div>
      </div>
    </section>
  );
}
