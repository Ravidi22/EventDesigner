// /dev/dive/documents — the showcase event's documents, for the landing page's pictures (dev only).
// Each sheet sits alone in an element with `data-doc` = sketch · map · packing · quote, at print size
// on white, for a headless script to photograph (./documents.tsx). Not a product screen: it does not
// exist in production.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShowcaseDocuments } from "./documents";

export const metadata: Metadata = { title: "Showcase documents (dev)", robots: { index: false, follow: false } };

export default function ShowcaseDocumentsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ShowcaseDocuments />;
}
