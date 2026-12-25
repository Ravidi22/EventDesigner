"use client";

import { createContext, useContext, type ReactNode } from "react";
import { ROLE_CAPABILITIES, type StudioCapabilities, type StudioRole } from "@/lib/team/types";

// The signed-in person's ROLE in their business (lib/team/types.ts), resolved once on the server from
// the session and handed down here by the (app) layout and by /meeting, so a component deep in the
// tree (the event drawer, the colour picker, the studio's stage templates) can leave out a control the
// role may not use without a fetch. Like OrgKindContext (./org-kind-context.tsx) it decides which
// controls EXIST, never what a query returns: that line is drawn in the actions (lib/team/
// role-guard.ts), which refuse the call whatever a screen shows (EVE-162, EVE-172).
//
// Outside a provider it answers "crew", the narrowest role: a screen that forgot its provider hides a
// control from an owner (a bug anyone sees) rather than offering crew a call that throws.
const StudioRoleContext = createContext<StudioRole>("crew");

export function StudioRoleProvider({ role, children }: { role: StudioRole; children: ReactNode }) {
  return <StudioRoleContext value={role}>{children}</StudioRoleContext>;
}

export function useStudioRole(): StudioRole {
  return useContext(StudioRoleContext);
}

type Capability = { [K in keyof StudioCapabilities]: StudioCapabilities[K] extends boolean ? K : never }[keyof StudioCapabilities];

/** Whether the signed-in person's role has this capability (ROLE_CAPABILITIES): `money` (prices,
 *  quotes, payments, costs), `studioSettings` (the settings every member works by)… */
export function useRoleCan(capability: Capability): boolean {
  return ROLE_CAPABILITIES[useContext(StudioRoleContext)][capability];
}
