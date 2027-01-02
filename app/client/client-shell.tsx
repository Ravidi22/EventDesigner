"use client";
// The client's shell: the studio's own frame (components/app-shell.tsx) with a client's rows in it. The
// blue rail holds their event and its screens, a phone has the same screens as tabs at its foot, and the
// top bar says where they are. Every page under /client stands in it.
//
// A row is a real link. On the event's own page the screens switch in place (`onOpen`), so the sketch keeps
// what was just drawn. Between that page and the 3D the link is a plain <a>: the router keeps a page for 30
// seconds (next.config.ts staleTimes), and a sketch brought back from there would be older than what was
// saved, so its next save would be refused.
import { useState, type MouseEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CalendarHeart, CalendarRange, ChevronLeft, Ellipsis, LifeBuoy, LogOut, Phone, Trash2, type LucideIcon } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { DeleteAccountDialog } from "@/components/delete-account-dialog";
import { Menu } from "@/components/menu";
import { NotificationBell } from "@/components/notification-bell";
import { InstallRow, PHONE_BAR, PHONE_BAR_ROW, SHEET_ICON, SHEET_ROW, tabClass, tabInside, ThemeRow } from "@/components/phone-tabs";
import { SidePanel } from "@/components/side-panel";
import { ThemeToggle } from "@/components/theme-toggle";
import { Tooltip } from "@/components/tooltip";
import { Wordmark } from "@/components/wordmark";
import { signOut } from "@/lib/auth/actions";
import { formatEventDate } from "@/lib/events/types";
import { useKeyboardOpen, usePhone, useTight } from "@/lib/ui/use-phone";

export interface ClientPerson {
  name: string | null;
  email: string;
  /** The login has a password: deleting it asks for it (lib/auth/logins.ts). */
  needsPassword: boolean;
}

export interface ClientScreen {
  id: string;
  label: string;
  icon: LucideIcon;
  href: string;
  active: boolean;
  /** Something there waits for them: the words, for a screen reader, behind the dot. */
  waits?: string;
  /** Goes to עוד first when a phone's bar is short of room. */
  second?: boolean;
  /** Switches in place. Absent: the link is followed. */
  onOpen?: () => void;
}

export interface ShellEvent {
  id: string;
  venueName?: string;
  date: string;
  studio: { name: string; phone: string };
  /** They have other events too: the way back to the list. */
  others: boolean;
}

/** On a phone the bar has room for four, and עוד. */
const PHONE_TABS = 4;

/** A new tab, or a press with a key held, is the browser's. */
const plainPress = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
const follow = (screen: ClientScreen) => (e: MouseEvent) => {
  if (!screen.onOpen || !plainPress(e)) return;
  e.preventDefault();
  screen.onOpen();
};

export function ClientShell({
  person,
  event,
  screens,
  title,
  flush = false,
  drawing = false,
  children,
}: {
  person: ClientPerson;
  event?: ShellEvent;
  screens: ClientScreen[];
  title: string;
  /** A screen that fills the room under the top bar and scrolls inside itself. */
  flush?: boolean;
  /** A drawing, a document or the room: on a phone it takes the screen edge to edge, as in the studio
   *  (components/app-shell.tsx, EVE-217). */
  drawing?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const phone = usePhone();
  const typing = useKeyboardOpen();
  // A tablet's side menu starts as icons beside a drawing, until they open it.
  const tight = useTight();
  const [folded, setFolded] = useState<boolean | null>(null);
  const collapsed = folded ?? (drawing && tight);
  const [more, setMore] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [mainEl, setMainEl] = useState<HTMLElement | null>(null);

  const displayName = person.name?.trim() || person.email.split("@")[0];
  const initial = displayName.slice(0, 1).toUpperCase();
  const leave = async () => {
    setLeaving(true);
    await signOut();
    router.replace("/login");
    router.refresh();
  };

  const help = screens.find((s) => s.id === "help");
  const main = screens.filter((s) => s !== help);
  const tabs = main.length > PHONE_TABS ? main.filter((s) => !s.second).slice(0, PHONE_TABS) : main;
  const rest = main.filter((s) => !tabs.includes(s));

  return (
    <div
      dir="rtl"
      className="flex h-dvh w-full gap-3 overflow-hidden page-ground ps-[max(0.75rem,env(safe-area-inset-right))] pe-[max(0.75rem,env(safe-area-inset-left))] pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] print:block print:h-auto print:overflow-visible print:p-0"
    >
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

      {phone !== true && (
        <SidePanel
          collapsed={collapsed}
          onToggle={() => setFolded(!collapsed)}
          label="סרגל הצד"
          className="rail no-print shrink-0 py-6 max-md:hidden"
          expandedClassName="w-[258px] px-4"
          collapsedClassName="w-[96px] px-2"
        >
          <a href="/client" aria-label="Eve. - האירוע שלכם" className={"mb-[26px] flex flex-col items-center overflow-hidden " + (collapsed ? "px-1 py-3" : "px-2 py-5")}>
            <Wordmark tone={collapsed ? "gradient" : "solid"} className={"transition-[font-size] duration-200 " + (collapsed ? "text-[30px]" : "text-[28px]")} />
            {!collapsed && <span className="mt-1.5 text-xs text-muted">האזור האישי שלכם</span>}
          </a>

          {event && <EventCard event={event} collapsed={collapsed} />}

          <nav aria-label="ניווט ראשי" className="flex flex-col gap-[3px]">
            {screens.map((s) => (
              <RailRow key={s.id} screen={s} collapsed={collapsed} />
            ))}
          </nav>

          <div className="mt-auto flex flex-col gap-3 pt-4">
            {event && <StudioLine studio={event.studio} collapsed={collapsed} />}
            <div className={"flex items-center rounded-md border border-border bg-inset " + (collapsed ? "flex-col gap-2 px-0 py-[11px]" : "gap-[11px] p-[11px]")}>
              <Avatar initial={initial} />
              {!collapsed && (
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[14px] font-semibold leading-[1.25] text-ink">{displayName}</span>
                  <span className="block truncate text-xs text-muted" dir="ltr">
                    {person.email}
                  </span>
                </span>
              )}
              <ThemeToggle />
              <Menu
                label="החשבון שלי"
                side="top"
                fixed
                heading={person.email}
                panelClassName="w-[232px]"
                items={[
                  { label: "יציאה מהחשבון", icon: LogOut, onSelect: () => void leave() },
                  { label: "מחיקת הכניסה שלי", icon: Trash2, danger: true, separated: true, onSelect: () => setDeleting(true) },
                ]}
              />
            </div>
          </div>
        </SidePanel>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-3 print:block">
        <header className="no-print relative z-10 flex h-16 shrink-0 items-center gap-4 px-8 max-md:h-14 max-md:gap-2 max-md:px-1">
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-title font-extrabold text-ink max-md:text-h2 max-md:leading-tight">{title}</h1>
            {/* On a phone there is no rail to say which event this is. */}
            {event && (
              <p className="truncate text-[13px] leading-tight text-muted md:hidden">
                {event.venueName && <bdi>{event.venueName}</bdi>}
                {event.venueName && event.date && " · "}
                {event.date && <bdi className="nums">{formatEventDate(event.date)}</bdi>}
              </p>
            )}
          </div>
          <NotificationBell side="client" />
        </header>

        <main ref={setMainEl} id="main" tabIndex={-1} className={"min-h-0 flex-1 overflow-auto print:block print:overflow-visible" + (flush ? "" : " max-md:scroll-pb-8") + (drawing ? " not-print:max-md:-mx-3 not-print:max-md:-my-3" : "")}>
          {children}
        </main>

        {phone !== false && (
          <nav aria-label="ניווט ראשי" className={PHONE_BAR + (drawing ? "" : " rounded-t-lg") + (flush ? "" : " -mt-[34px]") + (typing ? " hidden" : "")}>
            <div className={PHONE_BAR_ROW}>
              {tabs.map((s) => (
                <a key={s.id} href={s.href} onClick={follow(s)} aria-current={s.active ? "page" : undefined} className={tabClass + "relative"}>
                  {tabInside(s.icon, s.label, s.active)}
                  {s.waits && <Dot words={s.waits} className="absolute top-2 start-[calc(50%+14px)]" />}
                </a>
              ))}
              <button type="button" aria-haspopup="dialog" aria-expanded={more} onClick={() => setMore(true)} className={tabClass}>
                {tabInside(Ellipsis, "עוד", !tabs.some((t) => t.active))}
              </button>
            </div>
          </nav>
        )}
      </div>

      {more && (
        <BottomSheet title="עוד" onClose={() => setMore(false)}>
          <ul className="border-b border-border-soft pb-2">
            {[...rest, ...(help ? [help] : [])].map((s) => (
              <li key={s.id}>
                <SheetAnchor href={s.href} icon={s.icon} active={s.active}>
                  {s.label}
                </SheetAnchor>
              </li>
            ))}
            {event?.others && (
              <li>
                <SheetAnchor href="/client" icon={CalendarRange}>
                  כל האירועים שלי
                </SheetAnchor>
              </li>
            )}
            {event?.studio.phone && (
              <li>
                <a href={`tel:${event.studio.phone}`} className={SHEET_ROW + "text-ink active:bg-tray"}>
                  <Phone className={SHEET_ICON} strokeWidth={1.6} aria-hidden />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate">{event.studio.name || "הסטודיו"}</span>
                    <bdi dir="ltr" className="nums block text-xs font-medium text-muted">
                      {event.studio.phone}
                    </bdi>
                  </span>
                </a>
              </li>
            )}
          </ul>
          <div className="pt-2">
            <p className="flex min-h-[52px] items-center gap-3 px-3">
              <Avatar initial={initial} />
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[15px] font-semibold text-ink">{displayName}</span>
                <bdi className="block truncate text-xs text-muted">{person.email}</bdi>
              </span>
            </p>
            <ThemeRow />
            <InstallRow />
            <button type="button" disabled={leaving} onClick={() => void leave()} className={SHEET_ROW + "text-ink active:bg-tray disabled:opacity-50"}>
              <LogOut className={SHEET_ICON} strokeWidth={1.6} aria-hidden />
              יציאה מהחשבון
            </button>
            <button
              type="button"
              onClick={() => {
                setMore(false);
                setDeleting(true);
              }}
              className={SHEET_ROW + "text-alert-ink active:bg-tray"}
            >
              <Trash2 className={SHEET_ICON} strokeWidth={1.6} aria-hidden />
              מחיקת הכניסה שלי
            </button>
          </div>
        </BottomSheet>
      )}
      <DeleteAccountDialog open={deleting} onClose={() => setDeleting(false)} who="client" email={person.email} needsPassword={person.needsPassword} />
    </div>
  );
}

const Avatar = ({ initial }: { initial: string }) => (
  <span aria-hidden className="grad-cta flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold text-canvas">
    {initial}
  </span>
);

const Dot = ({ words, className = "" }: { words: string; className?: string }) => (
  <span className={"h-2 w-2 shrink-0 rounded-full bg-alert ring-2 ring-surface " + className}>
    <span className="sr-only"> · {words}</span>
  </span>
);

/** Their event, in the card where the studio's rail has its venue (components/venue-switcher.tsx). With other
 *  events it is the way back to the list of them. */
function EventCard({ event, collapsed }: { event: ShellEvent; collapsed: boolean }) {
  const name = event.venueName ?? "האירוע שלכם";
  const when = event.date ? formatEventDate(event.date) : "התאריך טרם נקבע";
  const className = "flex w-full items-center gap-2.5 rounded-md border border-border bg-canvas text-start " + (collapsed ? "justify-center py-1.5" : "px-2.5 py-1.5");
  const body = (
    <>
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent">
        <CalendarHeart className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </span>
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 leading-tight"}>
        <span className="block truncate text-sm font-medium text-ink">{name}</span>
        <span className="nums mt-0.5 block truncate text-xs text-muted">{when}</span>
      </span>
    </>
  );
  return (
    <div className="mb-6">
      <Tooltip label={collapsed ? `${name} · ${when}` : event.others ? "כל האירועים שלי" : null} side="end">
        {event.others ? (
          <a href="/client" className={className + " transition-colors hover:border-accent-line"}>
            {body}
            <span className="sr-only"> · כל האירועים שלי</span>
            {!collapsed && <CalendarRange className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />}
          </a>
        ) : (
          <div className={className}>{body}</div>
        )}
      </Tooltip>
    </div>
  );
}

function RailRow({ screen: s, collapsed }: { screen: ClientScreen; collapsed: boolean }) {
  return (
    <Tooltip label={collapsed ? s.label : null} side="end">
      <a
        href={s.href}
        onClick={follow(s)}
        aria-current={s.active ? "page" : undefined}
        className={
          "relative flex items-center gap-3 rounded-md py-[11px] text-sm transition-colors " +
          (collapsed ? "justify-center px-0 " : "px-3.5 ") +
          (s.active ? "bg-cta font-bold text-on-cta" : "font-semibold text-muted hover:bg-tray hover:text-ink")
        }
      >
        <s.icon className={"h-[18px] w-[18px] shrink-0 " + (s.active ? "text-on-cta" : "text-muted")} strokeWidth={1.4} aria-hidden />
        <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{s.label}</span>
        {s.waits && <Dot words={s.waits} className={collapsed ? "absolute top-2 end-5" : ""} />}
      </a>
    </Tooltip>
  );
}

function StudioLine({ studio, collapsed }: { studio: ShellEvent["studio"]; collapsed: boolean }) {
  if (!studio.phone) return !collapsed && studio.name ? <p className="truncate px-3.5 text-xs text-muted">העיצוב של {studio.name}</p> : null;
  return (
    <Tooltip label={collapsed ? `${studio.name} · ${studio.phone}` : null} side="end">
      <a href={`tel:${studio.phone}`} className={"flex items-center gap-3 rounded-md py-2 text-ink transition-colors hover:bg-tray " + (collapsed ? "justify-center" : "px-3.5")}>
        <Phone className="h-[18px] w-[18px] shrink-0 text-muted" strokeWidth={1.4} aria-hidden />
        <span className={collapsed ? "sr-only" : "min-w-0 flex-1 leading-tight"}>
          <span className="block truncate text-[13px] font-semibold">{studio.name || "הסטודיו"}</span>
          <bdi dir="ltr" className="nums block text-xs text-muted">
            {studio.phone}
          </bdi>
        </span>
      </a>
    </Tooltip>
  );
}

/** In the sheet: the page takes the sheet's own place in the history (components/bottom-sheet.tsx). */
function SheetAnchor({ href, icon: Icon, active = false, children }: { href: string; icon: LucideIcon; active?: boolean; children: ReactNode }) {
  return (
    <a
      href={href}
      aria-current={active ? "page" : undefined}
      onClick={(e) => {
        if (!plainPress(e)) return;
        e.preventDefault();
        if (active) e.currentTarget.closest("dialog")?.close();
        else window.location.replace(href);
      }}
      className={SHEET_ROW + (active ? "bg-accent-tint text-accent" : "text-ink active:bg-tray")}
    >
      <Icon className={SHEET_ICON} strokeWidth={1.6} aria-hidden />
      {children}
      <ChevronLeft className="ms-auto h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
    </a>
  );
}

/** The shell outside an event: their list of events, and help. */
export function ClientHomeShell({ here, ...shell }: { here: "events" | "help"; person: ClientPerson; title: string; children: ReactNode }) {
  return (
    <ClientShell
      {...shell}
      screens={[
        { id: "events", label: "האירוע שלי", icon: CalendarHeart, href: "/client", active: here === "events" },
        { id: "help", label: "עזרה", icon: LifeBuoy, href: "/client/help", active: here === "help" },
      ]}
    />
  );
}
