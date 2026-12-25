// Which frames of a film to render, as a person writes them: "120-131, 150, 167". The render tool's one
// "frames" field and its URL (`?frames=`) both read it (app/dev/dive), so a test render of a few key frames,
// or the frames a crashed run never reached, is ONE run. Pure; `count` is the film's length.

/** The frames `text` names, each once, in ascending order ("" = the whole film). Throws, naming the
 *  piece it could not read, for anything that is not a frame or a range inside 0..count-1. */
export function parseFrames(text: string, count: number): number[] {
  const all = text.trim();
  if (all === "") return Array.from({ length: count }, (_, i) => i);
  const out = new Set<number>();
  // "3 - 5" is one range: the spaces round a dash go before the list is cut at its commas and spaces.
  for (const piece of all.replace(/\s*[-–]\s*/g, "-").split(/[\s,]+/).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(piece);
    if (!m) throw new Error(`"${piece}" is not a frame or a range (write 120-131, 150)`);
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    if (from > to || to >= count) throw new Error(`"${piece}" is outside the film: its frames run 0-${count - 1}`);
    for (let i = from; i <= to; i++) out.add(i);
  }
  return [...out].sort((a, b) => a - b);
}

/** The same list written back as short as it goes: [0, 1, 2, 7] → "0-2, 7". */
export function formatFrames(frames: readonly number[]): string {
  const sorted = [...new Set(frames)].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const i of sorted) {
    const last = runs.at(-1);
    if (last && last[1] === i - 1) last[1] = i;
    else runs.push([i, i]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(", ");
}
