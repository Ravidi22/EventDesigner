type Tone = "gradient" | "solid" | "mono" | "on-dark" | "gold" | "outline";

// Flat ink, always (DESIGN.md, 2026-12-06): the wordmark is printed, not lit. The tone names are
// the old system's so no caller had to change; "gradient", "solid" and "mono" are all ink now, the
// dot in the blueprint blue. On a dark ground the word is white and the dot the one warm mark.
const tones: Record<Tone, { word: string; dot: string }> = {
  gradient: { word: "text-ink", dot: "text-accent" },
  solid: { word: "text-ink", dot: "text-accent" },
  mono: { word: "text-ink", dot: "text-ink" },
  "on-dark": { word: "text-canvas", dot: "text-gold" },
  gold: { word: "text-ink", dot: "text-accent" },
  outline: { word: "text-canvas", dot: "text-gold" },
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
