// The keys of a tab row laid out right-to-left: the first tab sits at the right,
// so ← moves forward and → moves back. Pure — no React — so the self-check can run it.
export function tabKeyTarget(key: string, index: number, count: number): number | null {
  if (count < 2) return null;
  switch (key) {
    case "ArrowRight":
      return (index - 1 + count) % count;
    case "ArrowLeft":
      return (index + 1) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
