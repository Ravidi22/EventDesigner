"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, Ellipsis, LogOut, Moon, Smartphone, Sun, type LucideIcon } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { InstallSteps } from "@/components/install-eve";
import { install, useInstallWay } from "@/lib/install/use-install";
import { setThemeChoice, useTheme } from "@/lib/theme/theme";
import type { OrgKind } from "@/lib/auth/kinds";
import { useKeyboardOpen } from "@/lib/ui/use-phone";

// THE PHONE'S WAY AROUND (EVE-215; Ravid: "the drawer should become bottom tabs"): the bar at the foot
// of the screen that stands in for the side rail below 768px, and the sheet its last tab opens.
//
// IN THE PAGE'S COLUMN, NOT FIXED OVER IT: the shell is exactly the window's height, so a bar that is
// the column's last row is always at the foot and nothing is ever under it. Its corners do lie over the
// page's end, on a page that scrolls (`overlap`): PAGE_GUTTER's foot is deeper than they are.

/** Which screens are tabs, in the order of a day's use — four at most, since עוד is always the last.
 *  Everything else the business has is in the sheet, by the rail's own rules of kind and role. */
const TABS: Record<OrgKind, readonly string[]> = {
  studio: ["/dashboard", "/production", "/catalog", "/halls"],
  venue: ["/dashboard", "/bookings", "/halls", "/menus"],
  supplier: ["/orders", "/catalog"],
};
/** A fifth of a phone is about nine letters: the two long names say their first word. */
const SHORT: Record<string, string> = { "/halls": "מתחם", "/catalog": "קטלוג" };

/** The bar itself, for the app's tabs and for an event's own (components/event-surface.tsx). */
export const PHONE_BAR =
  "rail no-print relative z-10 -mx-3 -mb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0 px-2 pb-[env(safe-area-inset-bottom)] md:hidden";
export const PHONE_BAR_ROW = "flex h-16 items-stretch";

export const tabClass =
  "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md text-[11px] leading-4 text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ";
export const tabInside = (Icon: LucideIcon, label: string, active: boolean) => (
  <>
    <span className={"flex h-7 w-14 items-center justify-center rounded-pill transition-colors " + (active ? "bg-cta text-on-cta" : "")}>
      <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden />
    </span>
    <span className={"max-w-full truncate " + (active ? "font-extrabold" : "font-semibold")}>{label}</span>
  </>
);

export function PhoneTab({ href, icon, label, active }: { href: string; icon: LucideIcon; label: string; active: boolean }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={tabClass}>
      {tabInside(icon, label, active)}
    </Link>
  );
}

interface Screen {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
}

export function PhoneTabs({
  kind,
  screens,
  pathname,
  overlap,
  square = false,
  account,
  venue,
  leaving,
  onLeave,
}: {
  kind: OrgKind;
  /** The rail's rows for this person: already filtered by kind and role. */
  screens: Screen[];
  pathname: string;
  /** The page scrolls: the bar's rounded corners lie over its end. */
  overlap: boolean;
  /** Under a drawing that runs to the screen's edges: no rounded corners. */
  square?: boolean;
  account: { name: string; email: string; initial: string; active: boolean };
  /** The venue switcher, for a business that has venues. */
  venue: ReactNode;
  leaving: boolean;
  onLeave: () => void;
}) {
  const typing = useKeyboardOpen();
  // Keyed by the page it was opened on: arriving anywhere else closes it (and forgets it, or coming back
  // to that page would open it again).
  const [openOn, setOpenOn] = useState<string | null>(null);
  if (openOn !== null && openOn !== pathname) setOpenOn(null);
  const open = openOn === pathname;
  const tabs = TABS[kind].flatMap((href) => screens.filter((s) => s.href === href));
  const rest = screens.filter((s) => !tabs.includes(s));
  const elsewhere = !tabs.some((t) => t.active);

  return (
    <>
      <nav aria-label="ניווט ראשי" className={PHONE_BAR + (square ? "" : " rounded-t-lg") + (overlap ? " -mt-[34px]" : "") + (typing ? " hidden" : "")}>
        <div className={PHONE_BAR_ROW}>
          {tabs.map((t) => (
            <PhoneTab key={t.href} href={t.href} icon={t.icon} label={SHORT[t.href] ?? t.label} active={t.active} />
          ))}
          <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpenOn(pathname)} className={tabClass}>
            {tabInside(Ellipsis, "עוד", elsewhere)}
          </button>
        </div>
      </nav>
      {open && (
        <BottomSheet title="עוד" onClose={() => setOpenOn(null)}>
          {venue}
          {rest.length > 0 && (
            <ul className="border-b border-border-soft pb-2">
              {rest.map((s) => (
                <li key={s.href}>
                  <SheetLink href={s.href} active={s.active}>
                    <s.icon className={SHEET_ICON} strokeWidth={1.6} aria-hidden />
                    {s.label}
                  </SheetLink>
                </li>
              ))}
            </ul>
          )}
          <div className="pt-2">
            <SheetLink href="/settings" active={account.active}>
              <span aria-hidden className="grad-cta -ms-1.5 -me-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold text-canvas">
                {account.initial}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block">הגדרות</span>
                <span className="block truncate text-xs font-medium text-muted">
                  {account.name} · <bdi>{account.email}</bdi>
                </span>
              </span>
            </SheetLink>
            <ThemeRow />
            <InstallRow />
            <button type="button" disabled={leaving} onClick={onLeave} className={SHEET_ROW + "text-ink active:bg-tray disabled:opacity-50"}>
              <LogOut className={SHEET_ICON} strokeWidth={1.6} aria-hidden />
              יציאה מהחשבון
            </button>
          </div>
        </BottomSheet>
      )}
    </>
  );
}

export const SHEET_ROW =
  "flex min-h-[52px] w-full items-center gap-4 rounded-md px-3 text-start text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ";
export const SHEET_ICON = "h-5 w-5 shrink-0";

/** `replace`: the page takes the sheet's own place in the history (components/bottom-sheet.tsx). */
function SheetLink({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      replace
      aria-current={active ? "page" : undefined}
      onClick={(e) => {
        // Already here: there is nowhere to go, and no change of page to close the sheet.
        if (window.location.pathname !== href) return;
        e.preventDefault();
        e.currentTarget.closest("dialog")?.close();
      }}
      className={SHEET_ROW + (active ? "bg-accent-tint text-accent" : "text-ink active:bg-tray")}
    >
      {children}
      <ChevronLeft className="ms-auto h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
    </Link>
  );
}

/** Eve on the home screen (EVE-81): the browser's own question where it has one, the steps under the row on
 *  an iPhone. No row at all once installed, or where it cannot be. */
export function InstallRow() {
  const way = useInstallWay();
  const [steps, setSteps] = useState(false);
  const id = useId();
  if (!way) return null;
  const byHand = way === "apple";
  return (
    <>
      <button
        type="button"
        aria-expanded={byHand ? steps : undefined}
        aria-controls={byHand ? id : undefined}
        onClick={() => (byHand ? setSteps((s) => !s) : void install())}
        className={SHEET_ROW + "text-ink active:bg-tray"}
      >
        <Smartphone className={SHEET_ICON} strokeWidth={1.6} aria-hidden />
        הוספה למסך הבית
        {byHand && (
          <ChevronDown
            className={"ms-auto h-4 w-4 shrink-0 text-muted transition-transform " + (steps ? "rotate-180" : "")}
            strokeWidth={1.75}
            aria-hidden
          />
        )}
      </button>
      <div id={id} hidden={!steps}>
        {steps && <InstallSteps className="ps-12 pe-3 pt-1 pb-4" />}
      </div>
    </>
  );
}

export function ThemeRow() {
  const dark = useTheme() === "dark";
  const Icon = dark ? Sun : Moon;
  return (
    <button type="button" onClick={() => setThemeChoice(dark ? "light" : "dark")} className={SHEET_ROW + "text-ink active:bg-tray"}>
      <Icon className={SHEET_ICON} strokeWidth={1.6} aria-hidden />
      {dark ? "מצב בהיר" : "מצב כהה"}
    </button>
  );
}
