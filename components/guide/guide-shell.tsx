"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRoleCan, useStudioRole } from "@/components/studio-role-context";
import { useViewOnly } from "@/components/view-only";
import { guideOpen } from "@/lib/guide/guide";
import { onApproved, onTourRequest } from "@/lib/guide/bus";
import type { OrgKind } from "@/lib/auth/kinds";
import { GuideOffline } from "./guide-offline";

// The guide's own things that belong to no page: the tour, the no-connection card and the card for an approved
// event. Mounted once, in the shell, so the tour goes on from screen to screen. The tour and the card are
// fetched when they are first asked for.
const GuideTour = dynamic(() => import("./guide-tour").then((m) => m.GuideTour), { ssr: false, loading: () => null });
const GuideApproved = dynamic(() => import("./guide-approved").then((m) => m.GuideApproved), { ssr: false, loading: () => null });

export function GuideShell({ kind }: { kind: OrgKind }) {
  return guideOpen() ? <Guide kind={kind} /> : null;
}

function Guide({ kind }: { kind: OrgKind }) {
  const money = useRoleCan("money");
  const crew = useStudioRole() === "crew";
  const { active: viewing } = useViewOnly();
  const [tour, setTour] = useState(false);
  const [approved, setApproved] = useState(false);
  // The sample is a studio designer's (lib/onboarding/actions.ts), and the tour walks the sample. An operator's
  // view writes nothing, so it makes none.
  const walks = kind === "studio" && !crew && !viewing;
  useEffect(() => (walks ? onTourRequest(() => setTour(true)) : undefined), [walks]);
  useEffect(() => onApproved(() => setApproved(true)), []);
  return (
    <>
      <GuideOffline />
      {approved && !tour && <GuideApproved onClose={() => setApproved(false)} />}
      {tour && <GuideTour money={money} onClose={() => setTour(false)} />}
    </>
  );
}
