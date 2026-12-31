// The simpler forms of what stands many times (./scene-forms.ts), made off the page's thread: the picture is
// never held up for them, and a camera on the move does not hold them up. Numbers alone, no three. One form at
// a time, and between two of them the letterbox is looked into: a shape let go of is not worked on.
import { cornersOf, simplify } from "@/lib/scene/simplify";
import type { FormAnswer, FormAsk } from "./scene-forms";

type Asked = Exclude<FormAsk, { forget: string }>;

/** Which form first, of every shape in the room, the heaviest shape first: the third is what most of a hall is
 *  drawn in from its door, so the picture is light after a quarter of the work. */
const ORDER = [3, 4, 2, 1];

const waiting: { ask: Asked; n: number }[] = [];
let busy = false;

function next(): void {
  const job = waiting.shift();
  busy = !!job;
  if (!job) return;
  const { key, shape, stretch, limits } = job.ask;
  const keep = simplify(cornersOf(shape, stretch), limits[job.n - 1]);
  self.postMessage({ key, n: job.n, keep } satisfies FormAnswer, { transfer: keep ? [keep.buffer] : [] });
  setTimeout(next);
}

self.onmessage = ({ data }: MessageEvent<FormAsk>) => {
  if ("forget" in data) {
    for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].ask.key === data.forget) waiting.splice(i, 1);
    return;
  }
  for (const n of ORDER) waiting.push({ ask: data, n });
  waiting.sort((a, b) => ORDER.indexOf(a.n) - ORDER.indexOf(b.n) || b.ask.weight - a.ask.weight);
  if (busy) return;
  busy = true;
  setTimeout(next);
};
