// /dev/dive — the landing film's render tool (dev only). It builds the invented showcase hall
// (lib/showcase/event.ts), flies the dive's camera path through it (lib/showcase/dive-path.ts) with
// the app's own 3D export renderer, and posts every frame to /api/dev/dive-frame, which writes it under
// .dive-out/. Not a product screen: it does not exist in production.
//
// Automation hook (the headless check, a batch re-render): the URL may prefill the controls and start
// the run once the viewer is up —
//   /dev/dive?job=wide&quality=final&frames=120-131,150,167&auto=1
// job = wide | tall | welcome; quality = placeholder | final; frames = film frames and ranges, absent = the
// whole film (ignored for welcome; lib/showcase/frame-list.ts); auto=1 presses Render. The page's status line carries `data-status` = idle · running ·
// done · failed for a script to wait on.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DiveTool, type DiveToolInitial } from "./dive-tool";

export const metadata: Metadata = { title: "Dive render tool (dev)", robots: { index: false, follow: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function DiveToolPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  const job = one(q.job);
  const quality = one(q.quality);
  const initial: DiveToolInitial = {
    job: job === "wide" || job === "tall" || job === "welcome" ? job : undefined,
    quality: quality === "placeholder" || quality === "final" ? quality : undefined,
    frames: one(q.frames),
    auto: one(q.auto) === "1",
  };
  return <DiveTool initial={initial} />;
}
