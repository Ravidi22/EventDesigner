"use client";

import { useCallback, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CalendarClock,
  Building2,
  LayoutGrid,
  Images,
  Truck,
  ReceiptText,
  Inbox,
  MailQuestion,
  CalendarHeart,
  UtensilsCrossed,
  ShieldCheck,
  LogOut,
  type LucideIcon,
} from "lucide-react";
import { billingOpen } from "@/lib/billing/billing-open";
import { signOut } from "@/lib/auth/actions";
import { mayLeave } from "@/lib/ui/leave-guard";
import { setActiveVenueId } from "@/lib/venues/storage";
import { useVenues } from "@/lib/venues/use-venues";
import { ThemeToggle } from "@/components/theme-toggle";
import { Wordmark } from "@/components/wordmark";
import { VenueSwitcher } from "@/components/venue-switcher";
import { NotificationBell } from "@/components/notification-bell";
import { Tooltip } from "@/components/tooltip";
import { HeaderSearchProvider } from "@/components/header-search-context";
import { MainScrollProvider } from "@/components/main-scroll";
import { HeaderSlotProvider, NO_SLOTS } from "@/components/header-slot";
import { requestNewEvent, useNewEventRequest } from "@/components/new-event-request";
import { SidePanel } from "@/components/side-panel";
import { PHONE_BAR, PHONE_BAR_ROW, PhoneTabs } from "@/components/phone-tabs";
import { buttonClass } from "@/components/button";
import { OrgKindProvider } from "@/components/org-kind-context";
import { useRoleCan } from "@/components/studio-role-context";
import { EventDialogLoading, EventDialogUnavailable } from "@/components/event-dialog-unavailable";
import { ORG_HOME, type OrgKind } from "@/lib/auth/kinds";
import { usePhone } from "@/lib/ui/use-phone";

// The "אירוע חדש" dialog is loaded on its own, not with the shell (EVE-54). Through its event form's
// venue zones it brings the whole venue model — structure, stages, footprints, the catalog's types —
// and the shell is on every page, so every page paid for it before anyone clicked — billing, orders,
// gallery and the rest ~90 KB gzip each, on pages that do not even show the button. It is mounted on
// the first click, and fetched as soon as the button is hovered or focused, so the click rarely waits.
//
// A chunk can fail to load — a tab left open across a deploy, a dropped connection — and an unhandled
// failure here went up past (app)/error.tsx and replaced the whole studio with the root error page
// (PR #3 review). So a failed download opens EventDialogUnavailable instead: one small dialog that
// says what happened and offers a refresh.
const loadEventDialog = () => import("@/components/event-dialog");
const EventDialog = dynamic<{ open: boolean; onClose: () => void }>(
  () =>
    loadEventDialog()
      .then((m) => m.EventDialog)
      .catch(() => EventDialogUnavailable),
  { ssr: false, loading: () => <EventDialogLoading /> },
);
const prefetchEventDialog = () => void loadEventDialog().catch(() => undefined);

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  match?: (path: string) => boolean;
  /** Which organisations get this row. Absent = a designer's studio only. */
  for?: readonly OrgKind[];
  /** A screen of money: not listed for a role without it (crew), whose page sends it to the
   *  dashboard anyway (EVE-172). */
  money?: true;
}

/** Eve's own desk (/admin, EVE-41: businesses, people, the waitlist) — only for OPERATOR_EMAILS, last
 *  in the list. */
const ADMIN_ROW: NavItem = { href: "/admin", label: "ניהול Eve", icon: ShieldCheck, match: (p) => p.startsWith("/admin") };

const GENERAL: NavItem[] = [
  { href: "/dashboard", label: "לוח בקרה", icon: LayoutDashboard, for: ["studio", "venue"] },
  // A venue's book of evenings — its bookings, not a designer's production runway.
  { href: "/bookings", label: "אירועים", icon: CalendarHeart, for: ["venue"] },
  // הפקה, not אירועים: the screen behind it is a backward-planned deadline list, not a filing
  // cabinet of events — and CalendarClock rather than CalendarHeart for the same reason. A heart on
  // a wedding app reads as "the nice part"; what this tab actually says is "how long do I have".
  { href: "/production", label: "הפקה", icon: CalendarClock },
  { href: "/halls", label: "תוכנית המתחם", icon: Building2, for: ["studio", "venue"] },
  // What a venue sells: its dishes and the packages they are sold in (lib/menus).
  { href: "/menus", label: "תפריטים", icon: UtensilsCrossed, for: ["venue"] },
  { href: "/catalog", label: "קטלוג מוצרים", icon: LayoutGrid, for: ["studio", "supplier"] },
  // A supplier's inbox: the orders studios sent them. A designer's orders live under ספקים ורכש.
  { href: "/orders", label: "הזמנות", icon: Inbox, for: ["supplier"] },
  // The marketplace is this row's third tab, גילוי ספקים (2026-12-03, the "Suppliers" board) — a
  // supplier found there becomes one of yours in the same place, so it has no row of its own.
  { href: "/suppliers", label: "ספקים ורכש", icon: Truck, match: (p) => p.startsWith("/suppliers") || p.startsWith("/marketplace"), money: true },
  // What couples sent from the studio's public form (lib/inquiries), and the form itself. Names, phones and
  // priced drafts: not crew's.
  { href: "/inquiries", label: "פניות", icon: MailQuestion, money: true },
  // The income side (lib/billing): orders, invoices, receipts — the studio's own books.
  { href: "/billing", label: "חשבונות", icon: ReceiptText, for: ["studio", "venue"], money: true },
  { href: "/gallery", label: "גלריה ומצגות", icon: Images, for: ["studio", "venue"] },
];

const TITLES: { test: (p: string) => boolean; title: string }[] = [
  { test: (p) => p.startsWith("/dashboard"), title: "לוח בקרה" },
  { test: (p) => p.startsWith("/production"), title: "הפקה" },
  { test: (p) => p.startsWith("/seating"), title: "הושבה" },
  { test: (p) => p.startsWith("/bookings"), title: "אירועים" },
  { test: (p) => p.startsWith("/menus"), title: "תפריטים" },
  { test: (p) => p.startsWith("/halls"), title: "תוכנית המתחם" },
  { test: (p) => p.startsWith("/catalog"), title: "קטלוג מוצרים" },
  { test: (p) => p.startsWith("/suppliers"), title: "ספקים ורכש" },
  { test: (p) => p.startsWith("/inquiries"), title: "פניות" },
  { test: (p) => p.startsWith("/billing"), title: "חשבונות" },
  { test: (p) => p.startsWith("/marketplace"), title: "ספקים ורכש" },
  { test: (p) => p.startsWith("/orders"), title: "הזמנות" },
  { test: (p) => p.startsWith("/gallery"), title: "גלריה ומצגות" },
  { test: (p) => p.startsWith("/settings"), title: "הגדרות" },
  { test: (p) => p.startsWith("/admin"), title: "ניהול Eve" },
];

/** The surfaces OF an event (components/event-surface.tsx): their top bar names the event, not the
 *  page, so the shell leaves its title out and lends them the bar (components/header-slot.tsx). */
const isEventSurface = (p: string) => p.startsWith("/studio") || p.startsWith("/outputs") || p.startsWith("/scene");

/** Who is signed in. Handed down from the (app) layout, which has already resolved the session
 *  server-side — the shell does not re-fetch it, and cannot be rendered without one. */
export interface ShellUser {
  name: string | null;
  email: string;
  /** A designer's studio or a supplier — which rows the sidebar has, and where the wordmark goes. */
  orgKind: OrgKind;
  /** One of OPERATOR_EMAILS (lib/access/): the sidebar gets ניהול Eve's row. */
  operator?: boolean;
}

/** `band`: the strip across the very top while an Eve operator views this business (EVE-41,
 *  components/view-as-band.tsx). Null otherwise, and the shell is exactly as it always was. */
export function AppShell({ children, user, band = null }: { children: ReactNode; user: ShellUser; band?: ReactNode }) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Keyed by the page it was typed on, so a page never reads the previous page's text.
  const [search, setSearch] = useState({ pathname: "", value: "" });
  const [creating, setCreating] = useState(false);
  // Mounted from the first opening on (it keeps its <dialog> for showModal), never before.
  const [dialogMounted, setDialogMounted] = useState(false);
  // A studio page that asks for a new event (the first steps, the studio with no event open) gets the
  // shell's own dialog. A hall's pages answer for themselves (components/new-event-request.tsx).
  useNewEventRequest(() => {
    if (user.orgKind !== "studio") return false;
    setDialogMounted(true);
    setCreating(true);
  });
  // The top bar's own node, for a page that fills it (HeaderSlot). A callback ref into state, so the
  // page renders into it on the pass after the bar mounts.
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // …and, on a phone, the bar at the foot, which an event fills with its own three screens.
  const [tabsSlot, setTabsSlot] = useState<HTMLElement | null>(null);
  // Below 768px the rail is gone and the tabs at the foot take its place (components/phone-tabs.tsx,
  // EVE-215). CSS decides which is SEEN, so the first paint is right; this only drops the other one.
  const phone = usePhone();
  // The <main> that scrolls every page, for the virtual lists that measure it (components/main-scroll).
  const [mainEl, setMainEl] = useState<HTMLElement | null>(null);
  // Venues come from the (app) layout's server-side read, through VenuesProvider — the switcher does
  // not fetch them, and neither does anything else that needs them. The selection itself still lives
  // in this browser; the provider resolves it against the list and publishes one answer.
  //
  // There is no local `selected` mirror here any more. It was a second copy of a fact the provider
  // already holds, and the two could disagree: clicking a venue set `selected`, but a venue deleted
  // in another tab left it pointing at a row no longer in the list, which the provider's own
  // fallback would have corrected. Writing through setActiveVenueId fires VENUE_CHANGED_EVENT and
  // the provider re-resolves, so the switcher stays live without holding state of its own. `remove`
  // needs no such override either — deleting a venue updates the provider's own list, and its
  // activeVenueId falls back on its own once the deleted id is no longer in it.
  const { venues, activeVenueId, add, rename, setLogo, remove, follow } = useVenues();

  // The header search means something different per page (products on /catalog, clients/events
  // elsewhere) — leaving stale text behind after navigating away would silently mis-filter
  // whatever page you land on next.
  const headerSearch = search.pathname === pathname ? search.value : "";
  const setHeaderSearch = useCallback((value: string) => setSearch({ pathname, value }), [pathname]);

  const meta = TITLES.find((t) => t.test(pathname));
  const surface = isEventSurface(pathname);
  // A canvas page sits flush under the header and never scrolls (components/page-gutter.ts CANVAS_PAGE).
  const flush = surface || pathname.startsWith("/halls") || pathname.startsWith("/seating") || /^\/bookings\/[^/]+\/(sketch|seating)/.test(pathname);
  // On a phone these four give the screen to the drawing, edge to edge (components/panel-sheet.tsx).
  const drawing = surface || pathname.startsWith("/halls");
  const settingsActive = pathname.startsWith("/settings");
  // The "new event" CTA is a dashboard/events action — everywhere else (the venue plan, the
  // catalog, the gallery, settings…) it is chrome with nothing to act on. The BELL is on every studio
  // page since it has something to say (components/notification-bell.tsx): a client's changes to a
  // sketch arrive while the designer is anywhere.
  // A hall's is its dashboard and its book of evenings, and opens the page's own booking dialog
  // (components/new-event-request.tsx); a hall gets the bell too — a designer accepting its
  // invitation lands there.
  const showHeaderActions =
    user.orgKind === "studio"
      ? // Not /production: its own bar carries "אירוע חדש" (the "Production" board, 2026-12-03).
        pathname.startsWith("/dashboard")
      : user.orgKind === "venue" && (pathname.startsWith("/dashboard") || pathname.startsWith("/bookings"));
  const money = useRoleCan("money");
  const nav = [
    ...GENERAL.filter((item) => (item.for ?? ["studio"]).includes(user.orgKind) && (money || !item.money) && (billingOpen() || item.href !== "/billing")),
    ...(user.operator ? [ADMIN_ROW] : []),
  ];

  // Someone who signed up without giving a name still needs something to see themselves as, and the
  // local part of their own email is the thing they will recognise.
  const displayName = user.name?.trim() || user.email.split("@")[0];
  // Hebrew, Latin or otherwise — the first character of whatever they are called. Not initials from
  // two words: plenty of people have one.
  const initial = displayName.slice(0, 1).toUpperCase();

  const active = (item: NavItem) => (item.match ? item.match(pathname) : pathname === item.href || pathname.startsWith(item.href + "/"));

  // A supplier has no properties — the switcher would be an empty list with an "add" button leading to a
  // wall editor they have no use for. A venue's are the ones it owns.
  const venueSwitcher = (at: { collapsed?: boolean; inline?: boolean }) =>
    user.orgKind !== "supplier" && (
      <VenueSwitcher
        venues={venues}
        activeId={activeVenueId}
        {...at}
        onSelect={(id) => setActiveVenueId(id)}
        onAdd={() => {
          if (!mayLeave()) return;
          void add().then(() => {
            // A venue with nothing drawn on it isn't a real state — send the designer straight
            // into drawing its first room. From the phone's sheet the page takes the sheet's place in
            // the history (components/bottom-sheet.tsx).
            if (at.inline) router.replace("/halls");
            else router.push("/halls");
          });
        }}
        onRename={(id, name) => rename(id, name)}
        onSetLogo={(id, url) => setLogo(id, url)}
        onDelete={(id) => remove(id)}
        onFollow={(id) => follow(id)}
      />
    );

  const leave = async () => {
    if (!mayLeave()) return;
    setLeaving(true);
    await signOut();
    // replace, not push: the studio must not be one Back button away from a signed-out browser.
    router.replace("/login");
    router.refresh();
  };

  const shell = (
    <div dir="rtl" className={`flex ${band ? "min-h-0 flex-1" : "h-dvh"} w-full gap-3 overflow-hidden page-ground pe-[max(0.75rem,env(safe-area-inset-left))] ps-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] ${band ? "pt-3" : "pt-[max(0.75rem,env(safe-area-inset-top))]"} print:block print:h-auto print:overflow-visible print:p-0`}>
      {/* The keyboard's way past the navigation: seen only while it has the focus. A button's press, not a
          jump to #main: the address must not change under a screen that reads its own. */}
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          mainEl?.focus();
        }}
        className="no-print sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-pill focus:bg-cta focus:px-5 focus:py-2.5 focus:text-sm focus:font-bold focus:text-on-cta"
      >
        דילוג לתוכן
      </a>
      {/* Sidebar — a floating card on the bg plane: subtle rounded corners, a soft lift, ink
          text, one muted accent. Internal panels (nav, profile, venue switcher) use a smaller
          radius than this outer card so the nesting reads as proportional, not arbitrary.
          The shell, its collapse puck and the width transition are SidePanel's
          (components/side-panel.tsx) — the venue plan's zone panel is built from the same one, so
          the two collapse identically instead of by two hand-rolled copies that drift apart. No
          `rail` here: these rows collapse to their own icons rather than being stood in for. */}
      {phone !== true && (
      <SidePanel
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        label="סרגל הצד"
        className="rail no-print shrink-0 py-6 max-md:hidden"
        expandedClassName="w-[258px] px-4"
        collapsedClassName="w-[96px] px-2"
      >
        <Link
          href={ORG_HOME[user.orgKind]}
          aria-label={`Eve.${collapsed ? "" : " אולפן עיצוב אירועים"} - ${user.orgKind === "supplier" ? "הזמנות" : "לוח בקרה"}`}
          className={
            "mb-[26px] flex flex-col items-center overflow-hidden " + (collapsed ? "px-1 py-3" : "px-2 py-5")
          }
        >
          <Wordmark
            tone={collapsed ? "gradient" : "solid"}
            className={"transition-[font-size] duration-200 " + (collapsed ? "text-[30px]" : "text-[28px]")}
          />
          {!collapsed && <span className="mt-1.5 text-xs text-muted">אולפן עיצוב אירועים</span>}
        </Link>

        {venueSwitcher({ collapsed })}

        <nav aria-label="ניווט ראשי" className="flex flex-col gap-[3px]">
          {nav.map((item) => (
            <NavRow key={item.href} item={item} active={active(item)} collapsed={collapsed} />
          ))}
        </nav>

        {/* The profile card. Its geometry is pinned by the design spec (14px radius, p-[11px],
            gap-[11px], border hairline on bg-inset) — what changed is that it is now a CONTAINER
            holding two controls rather than one link, because a button cannot legally nest inside
            an anchor and sign-out has to be reachable from every screen. Every pinned number is
            carried by the container, so the box is the same box. */}
        <div
          className={
            "mt-auto flex items-center rounded-md border border-border bg-inset transition-colors hover:bg-accent-tint " +
            (collapsed ? "flex-col gap-2 px-0 py-[11px]" : "gap-[11px] p-[11px]")
          }
        >
          <Tooltip label={collapsed ? `הגדרות · ${displayName}` : null} side="end">
          <Link
            href="/settings"
            aria-current={settingsActive ? "page" : undefined}
            className={
              "flex min-w-0 items-center gap-[11px] " +
              (collapsed ? "justify-center" : "flex-1") +
              " " +
              (settingsActive ? "font-bold text-accent" : "")
            }
          >
            <span className="grad-cta flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold text-canvas">
              {initial}
            </span>
            {!collapsed && (
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[14px] font-semibold leading-[1.25] text-ink">
                  {displayName}
                </span>
                {/* The email, not a role label: it is what tells you WHICH account this browser is
                    signed into, which is the question a profile card in a multi-tenant app is
                    actually being asked. */}
                <span className="block truncate text-xs text-muted" dir="ltr">
                  {user.email}
                </span>
              </span>
            )}
          </Link>
          </Tooltip>

          {/* The room's lights (lib/theme). Beside sign-out, so it is on every screen. */}
          <ThemeToggle />
          <Tooltip label="יציאה מהחשבון" side={collapsed ? "end" : "top"}>
            <button
              type="button"
              onClick={leave}
              disabled={leaving}
              aria-label="יציאה מהחשבון"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-tray hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40"
            >
              <LogOut className="h-[18px] w-[18px]" strokeWidth={1.4} />
            </button>
          </Tooltip>
        </div>
      </SidePanel>
      )}

      {/* Main. `no-print` on the sidebar and this header, and `print:` on the boxes between them
          and the screen: the shell is a viewport-fixed flex box (h-dvh + overflow-hidden, a
          scrolling <main>), and a printed page has no viewport — an overflow ancestor clips the
          document to whatever one page happened to show, so a three-sheet plan set printed one
          sheet with a sidebar down its edge. Every output already marks its own chrome no-print
          (outputs-screen, event-surface, quote-sheet); the shell around them never did. */}
      <div className="flex min-w-0 flex-1 flex-col gap-3 print:block">
        {/* No card of its own: the name of the screen sits on the page. So a list scrolled under it would
            be cut by an invisible edge — on those pages a strip of the page's own colour fades it out
            (12px, less than PAGE_GUTTER's top, so nothing at rest is under it). */}
        <header
          className={
            "no-print relative z-10 flex h-16 shrink-0 items-center gap-4 px-8 max-md:h-14 max-md:gap-2 max-md:px-1" +
            (flush ? "" : " after:pointer-events-none after:absolute after:inset-x-0 after:top-[calc(100%+0.75rem)] after:h-3 after:bg-linear-to-b after:from-bg after:to-transparent")
          }
        >
          {surface ? (
            // Filled by the event surface (EventSurface → HeaderSlot): the event's name, the way
            // between its studio and its outputs, and into the meeting.
            <div ref={setSlot} className="flex min-w-0 flex-1 items-center gap-4 max-md:gap-1" />
          ) : (
            <>
              {meta ? (
                <h1 className="shrink-0 font-display text-title font-extrabold text-ink max-md:min-w-0 max-md:shrink max-md:truncate max-md:text-h2">{meta.title}</h1>
              ) : (
                <Wordmark tone="mono" className="shrink-0 text-[22px]" />
              )}

              {/* No visible search box or icon here anymore — the catalog's own search box lives in
                  its control bar instead (app/(app)/catalog/filters.tsx), still fed by the same
                  shared value (HeaderSearchProvider) so this spacer keeps the header's own layout. */}
              <div className="flex-1" />
            </>
          )}

          {(showHeaderActions || user.orgKind !== "supplier") && (
            <div className="flex shrink-0 items-center gap-1.5">
              {/* Opens the details form in place rather than navigating to /meeting?new: answering
                  six questions is not worth losing the screen you were on. The dialog walks into
                  the meeting itself once the event exists — see components/event-dialog.tsx. */}
              {showHeaderActions && (
              <button
                type="button"
                onPointerEnter={user.orgKind === "venue" ? undefined : prefetchEventDialog}
                onFocus={user.orgKind === "venue" ? undefined : prefetchEventDialog}
                onClick={() => {
                  if (user.orgKind === "venue") return requestNewEvent();
                  setDialogMounted(true);
                  setCreating(true);
                }}
                className={buttonClass("primary", "md", "max-md:px-4")}
              >
                + יצירת אירוע חדש
              </button>
              )}
              <NotificationBell side={user.orgKind === "venue" ? "venue" : "studio"} />
            </div>
          )}
        </header>

        <main ref={setMainEl} id="main" tabIndex={-1} className={"min-h-0 flex-1 overflow-auto print:block print:overflow-visible" + (flush ? "" : " max-md:scroll-pb-8") + (drawing ? " not-print:max-md:-mx-3 not-print:max-md:-my-3" : "")}>
          <OrgKindProvider value={user.orgKind}>
            <HeaderSlotProvider value={surface ? { bar: slot, tabs: tabsSlot } : NO_SLOTS}>
              <MainScrollProvider value={mainEl}>
                <HeaderSearchProvider value={{ value: headerSearch, setValue: setHeaderSearch }}>{children}</HeaderSearchProvider>
              </MainScrollProvider>
            </HeaderSlotProvider>
          </OrgKindProvider>
        </main>

        {/* A phone's way around. Inside an event the app's tabs step aside: the bar is the event's own
            three screens, and the arrow at the top is the way out. */}
        {phone !== false &&
          (surface ? (
            <div className={PHONE_BAR}>
              <div ref={setTabsSlot} className={PHONE_BAR_ROW} />
            </div>
          ) : (
            <PhoneTabs
              kind={user.orgKind}
              screens={nav.map((item) => ({ href: item.href, label: item.label, icon: item.icon, active: active(item) }))}
              pathname={pathname}
              overlap={!flush}
              square={drawing}
              account={{ name: displayName, email: user.email, initial, active: settingsActive }}
              venue={venueSwitcher({ inline: true })}
              leaving={leaving}
              onLeave={leave}
            />
          ))}

        {/* Mounted at the shell, so "אירוע חדש" is reachable from every page without each of them
            carrying its own copy. A <dialog> renders in the top layer — where it sits in the tree
            has no bearing on where it appears. */}
        {dialogMounted && <EventDialog open={creating} onClose={() => setCreating(false)} />}
      </div>
    </div>
  );
  if (!band) return shell;
  return (
    <div dir="rtl" className="flex h-dvh w-full flex-col page-ground pt-[env(safe-area-inset-top)] print:pt-0 print:block print:h-auto">
      {band}
      {shell}
    </div>
  );
}

function NavRow({ item, active, collapsed }: { item: NavItem; active: boolean; collapsed: boolean }) {
  return (
    <Tooltip label={collapsed ? item.label : null} side="end">
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={
        "relative flex items-center gap-3 rounded-md py-[11px] text-sm transition-colors " +
        (collapsed ? "justify-center px-0" : "px-3.5") +
        " " +
        (active
          ? "bg-cta font-bold text-on-cta"
          : "font-semibold text-muted hover:bg-tray hover:text-ink")
      }
    >
      <item.icon
        className={
          "h-[18px] w-[18px] shrink-0 " +
          (active ? "text-on-cta" : "text-muted")
        }
        strokeWidth={1.4}
      />
      {!collapsed && item.label}
    </Link>
    </Tooltip>
  );
}
