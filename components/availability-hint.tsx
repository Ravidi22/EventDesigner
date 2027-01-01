import type { Availability } from "@/lib/events/availability";

/** Is the zone free that morning or evening (lib/events/availability.ts): the line under the date in
 *  the event's details and in a venue's booking. A hint — it never stops the save. */
export function AvailabilityHint({ value }: { value: Availability | null }) {
  if (!value) return null;
  const { tone, text } = value;
  return (
    <p className={`flex items-start gap-1.5 text-xs leading-relaxed ${tone === "free" ? "text-success-ink" : tone === "busy" ? "text-warn-ink" : "text-muted"}`}>
      <span aria-hidden className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-pill ${tone === "free" ? "bg-success" : tone === "busy" ? "bg-warn" : "bg-quiet"}`} />
      {text}
    </p>
  );
}
