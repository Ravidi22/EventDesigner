import Link from "next/link";
import { Rotate3d } from "lucide-react";
import { FloatStrip, StripDivider } from "@/components/doc-shell";

/** The strip over the room, as the studio's /scene has: how the camera moves, and, only while they have a
 *  proposal open, whose drawing it shows. */
export function SceneStrip({ eventId, shows }: { eventId: string; shows: "studio" | "mine" | null }) {
  const href = `/client/events/${eventId}/scene`;
  const room = (on: boolean, to: string, label: string) => (
    <Link
      href={to}
      aria-current={on ? "page" : undefined}
      className={
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-pill px-3.5 py-1.5 text-[13px] transition-colors " +
        (on ? "bg-accent-tint font-bold text-accent" : "font-semibold text-ink-soft hover:bg-surface hover:text-ink")
      }
    >
      {label}
    </Link>
  );
  return (
    <FloatStrip>
      <span className={"inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] font-semibold text-muted " + (shows ? "phone-hide" : "max-md:min-h-9")}>
        <Rotate3d className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
        גוררים כדי להסתובב
      </span>
      {shows && (
        <>
          <span className="phone-hide contents">
            <StripDivider />
          </span>
          <nav aria-label="מה רואים בתלת-ממד" className="flex items-center gap-0.5">
            {room(shows === "studio", href, "הסקיצה של המעצב")}
            {room(shows === "mine", `${href}?mine=1`, "ההצעה שלכם")}
          </nav>
        </>
      )}
    </FloatStrip>
  );
}
