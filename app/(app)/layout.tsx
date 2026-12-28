import { headers } from "next/headers";
import { AppShell } from "@/components/app-shell";
import { ViewAsBand } from "@/components/view-as-band";
import { ViewOnlyProvider } from "@/components/view-only";
import { requireStudio } from "@/lib/auth/guard";
import { operatorOf } from "@/lib/access/gate";
import { fetchMeetingFlow } from "@/lib/settings/actions";
import { MeetingFlowProvider } from "@/lib/meeting/use-flow";
import { fetchVenues } from "@/lib/venues/actions";
import { VenuesProvider } from "@/lib/venues/use-venues";
import { StudioRoleProvider } from "@/components/studio-role-context";

// Every route under (app) renders inside the persistent shell (the rail + topbar).
// The marketing home (/) and the account screens sit outside the group and have no shell.
//
// THIS is the authorization check, not proxy.ts. The guard out there sees only whether a cookie is
// present; this reads the session row it names, so a cookie that was forged, revoked, or expired
// gets no further than here. Server-side, before any of the shell renders — a signed-out visitor
// never receives the studio's markup at all, which is the difference between a redirect and a
// flicker of someone else's app.
//
// requireStudio, not requireSession: this is a whole business's clients, catalog and prices, and a
// signed-in CLIENT has no more right to it than a stranger.
//
// The person's ROLE goes down the tree from here too (components/studio-role-context.tsx), so a screen
// leaves out what the role may not use (EVE-172) — the actions refuse it whatever the screen shows.
//
// The meeting flow is read here, once, for the five components below that measure an event's
// progress against it — see lib/meeting/use-flow. Resolving it server-side also means the first
// paint already uses the studio's own flow rather than the default it would then correct.
//
// The venue list is read here for the same reason and now on the same terms: the sidebar's switcher
// and the dashboard both need it, and asking for it from the client meant two serialized POSTs for
// one list. See lib/venues/use-venues.tsx.
//
// Both reads go out TOGETHER. Promise.all is real parallelism here in a way it is not on the client:
// this is one request on the server, not two dispatches through a client-side queue that runs them
// one at a time. The pair costs one round trip instead of two.
//
// requireStudio() stays sequential ahead of them on purpose — it decides whether this person may
// see any of it, and starting the reads before that answer is in would be issuing a studio's
// queries on behalf of someone who may turn out to be a client.
//
// An Eve operator's view of this business (EVE-41): `session.viewing` is set, the session is the
// owner's and the request is already read-only (lib/auth/session.ts). The band says so, and
// ViewOnlyProvider tells the screens that save by themselves not to try.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStudio();
  const [flow, venues] = await Promise.all([fetchMeetingFlow(), fetchVenues()]);
  const viewing = session.viewing ?? null;
  // A phone's browser says "Mobi" in its user agent (a tablet's does not). Only the first paint's guess
  // at the rail — the shell trusts the window's own width once it runs (components/app-shell.tsx).
  const phoneGuess = /Mobi/i.test((await headers()).get("user-agent") ?? "");
  return (
    <ViewOnlyProvider viewing={!!viewing}>
      <MeetingFlowProvider flow={flow}>
        <VenuesProvider initialVenues={venues}>
          <StudioRoleProvider role={session.role}>
            <AppShell
              user={{ name: session.name, email: session.email, orgKind: session.organizationKind ?? "studio", operator: operatorOf(session) }}
              band={viewing ? <ViewAsBand orgName={viewing.orgName} endsAt={viewing.endsAt} /> : null}
              phoneGuess={phoneGuess}
            >
              {children}
            </AppShell>
          </StudioRoleProvider>
        </VenuesProvider>
      </MeetingFlowProvider>
    </ViewOnlyProvider>
  );
}
