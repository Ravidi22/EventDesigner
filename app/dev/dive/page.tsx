// /dev/dive — the landing film's render tool (dev only). It builds the invented showcase hall
// (lib/showcase/event.ts), flies the dive's camera path through it (lib/showcase/dive-path.ts) with
// the app's own 3D export renderer, and posts every frame to /api/dev/dive-frame, which writes it under
// .dive-out/. Not a product screen: it does not exist in production.
//
// Automation hook (the headless check, a batch re-render): the URL may prefill the controls and start
// the run once the viewer is up —
//   /dev/dive?job=wide&quality=placeholder&from=24&to=25&auto=1
// job = wide | tall | welcome; quality = placeholder | final; from/to = film frames, inclusive (ignored
// for welcome); auto=1 presses Render. The page's status line carries `data-status` = idle · running ·
// done · failed for a script to wait on.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DiveTool, type DiveToolInitial } from "./dive-tool";

export const metadata: Metadata = { title: "Dive render tool (dev)", robots: { index: false, follow: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const int = (v: string | undefined) => (v !== undefined && /^\d+$/.test(v) ? Number(v) : undefined);

export default async function DiveToolPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  const job = one(q.job);
  const quality = one(q.quality);
  const initial: DiveToolInitial = {
    job: job === "wide" || job === "tall" || job === "welcome" ? job : undefined,
    quality: quality === "placeholder" || quality === "final" ? quality : undefined,
    from: int(one(q.from)),
    to: int(one(q.to)),
    auto: one(q.auto) === "1",
  };
  return <DiveTool initial={initial} />;
}
