import type { Metadata } from "next";
import { requireHost } from "@/lib/auth/guard";
import { fetchImages, fetchPresentations } from "@/lib/gallery/actions";
import { GalleryScreen, type GalleryData } from "./gallery-screen";

export const metadata: Metadata = { title: "גלריה ומצגות" };

// Studio gallery: named presentations + the builder (F-2.1). Both lists are read here, on the
// server, in one request — the screen used to ask for them from a mount effect, which meant two
// serialized POSTs after the empty gallery had already been painted — and NOT waited for (spec
// 2026-11-29 §3.6): the title is drawn at once and the cards when the lists land.
export default async function GalleryPage() {
  // The layout's guard races this file rather than gating it — see lib/auth/guard.ts.
  await requireHost();
  const data: Promise<GalleryData> = Promise.all([fetchImages(), fetchPresentations()]).then(([images, presentations]) => ({
    images,
    presentations,
  }));
  return <GalleryScreen data={data} />;
}
