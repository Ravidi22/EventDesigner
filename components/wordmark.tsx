type Tone = "gradient" | "solid" | "mono" | "on-dark" | "gold" | "outline";

// Flat ink, always, with the dot in plum (DESIGN.md "Paper & Ink"): the wordmark is printed, not
// lit. The tone names are the old system's so no caller had to change. "on-dark" / "outline" sit on
// the always-dark ink sheet, so their colours do not turn with the theme.
const tones: Record<Tone, { word: string; dot: string }> = {
  gradient: { word: "text-ink", dot: "text-accent" },
  solid: { word: "text-ink", dot: "text-accent" },
  mono: { word: "text-ink", dot: "text-accent" },
  "on-dark": { word: "text-on-ink", dot: "text-on-ink-accent" },
  gold: { word: "text-ink", dot: "text-accent" },
  outline: { word: "text-on-ink", dot: "text-on-ink-accent" },
};

/**
 * The Eve wordmark. Latin, always LTR, never re-spaced or stretched — keep clear space
 * equal to the cap height of the "E" on every side. Sized in absolute px, outside the type
 * scale: the mark's -1.5px track is absolute too, so the two have to move together.
 */
export function Wordmark({
  tone = "mono",
  className = "text-[22px]",
}: {
  tone?: Tone;
  className?: string;
}) {
  const t = tones[tone];
  return (
    <span dir="ltr" className={`wordmark inline-block ${t.word} ${className}`}>
      Eve<span className={t.dot}>.</span>
    </span>
  );
}
