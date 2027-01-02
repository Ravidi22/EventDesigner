"use client";

import { useState } from "react";
import {
  BellRing,
  Bot,
  CalendarClock,
  CalendarSync,
  ChevronDown,
  DoorClosed,
  Download,
  FileText,
  Grid2x2,
  KeyRound,
  LifeBuoy,
  ListChecks,
  MailCheck,
  MailQuestion,
  Palette,
  ReceiptText,
  ScrollText,
  Share2,
  ShieldCheck,
  Store,
  Truck,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useIsSupplier, useIsVenue } from "@/components/org-kind-context";
import { useRoleCan } from "@/components/studio-role-context";
import { fieldLabelClassName } from "@/components/control";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { SearchInput } from "@/components/search-input";
import { Select } from "@/components/select";
import { Skeleton, SkeletonText } from "@/components/skeleton";

// /settings' nav and its pending panel (spec 2026-11-29 §6; regrouped 2026-12-03 on the user's
// claude.ai/design board "Settings", 5: "13 flat items → 4 groups + owner tools"). The nav is real at
// once — it is drawn from SECTIONS and the business's kind, which the shell already knows; the owner's
// fold joins when the person's own row says they are the owner (§3.3), at the end, so nothing moves.
//
// Grouped by what a setting is ABOUT:
//
//   העסק           who we are (the letterhead), who works here, who may open our venues.
//   מסמכים וכסף    VAT and numbering, the quote's terms, how the documents look.
//   תהליך העבודה   the meeting, the production clock, the setup day, stages, the calendar.
//   החשבון שלי     the person: profile and sign-in, two-step.
//   עזרה           the articles, the shortcuts and a line to Eve (EVE-38), here and not in the sidebar
//                  (Ravid, 2026-12-25).
//   ניהול העסק     the owner's: the whole business in a zip, who did what, and the way out
//                  (lib/account/, lib/audit/; EVE-22/51/52) — one fold, closed unless one is open.
//
// The two people sections stay apart on purpose: a studio member and a venue guest are not two
// weights of the same thing. One is inside the business; the other is another designer standing in
// a hall you drew, and sees the property alone.

type GroupId = "business" | "docs" | "work" | "me" | "help" | "owner";

export const GROUPS: readonly { id: GroupId; title: string }[] = [
  { id: "business", title: "העסק" },
  { id: "docs", title: "מסמכים וכסף" },
  { id: "work", title: "תהליך העבודה" },
  { id: "me", title: "החשבון שלי" },
  { id: "help", title: "עזרה" },
];

interface SectionDef {
  id: string;
  label: string;
  icon: LucideIcon;
  group: GroupId;
  /** Words the search also finds the section by — the fields inside it. */
  words: string;
}

export const SECTIONS = [
  { id: "business", label: "פרטי העסק", icon: Store, group: "business", words: "שם העסק בעלים טלפון דוא״ל מייל כתובת אינסטגרם ע.מ ח.פ לוגו חתימה" },
  { id: "team", label: "צוות והרשאות", icon: Users, group: "business", words: "חבר צוות הזמנה תפקיד מעצב צוות הקמה בעלים" },
  { id: "sharing", label: "מתחמים ושיתוף", icon: Share2, group: "business", words: "מתחם אולם גישה שיתוף אורח" },
  { id: "billing", label: "חיוב ומספור", icon: ReceiptText, group: "docs", words: "מע״מ מעמד עוסק פטור מורשה חברה שותפות ישות משפטית ח.פ מתחם בנק חשבון מספור סדרה חשבונית קבלה מטבע" },
  { id: "quote", label: "הצעת מחיר", icon: FileText, group: "docs", words: "תנאים תוקף בס״ד כולל מע״מ סעיפים ביטול סט כלי שולחן" },
  { id: "branding", label: "מיתוג מסמכים", icon: Palette, group: "docs", words: "עיצוב גופן צבע כריכה מסמך" },
  { id: "meeting", label: "מצב פגישה", icon: ListChecks, group: "work", words: "שלבים פגישה לקוח" },
  { id: "checkpoints", label: "לוח זמנים להפקה", icon: CalendarClock, group: "work", words: "נקודות בקרה ימים התראות יעדים" },
  { id: "setup", label: "יום ההקמה", icon: Truck, group: "work", words: "העמסה הגעה פירוק משאית הובלה למי לחזור תזכורת" },
  { id: "messages", label: "הודעות ללקוחות", icon: MailCheck, group: "work", words: "אוטומטי תזכורת מייל לקוח הצעת מחיר מספר אורחים סקיצה מעקב" },
  { id: "inquiries", label: "טופס פניות לאתר", icon: MailQuestion, group: "work", words: "זוגות אתר קישור הטמעה פריטים מחירים ליד" },
  { id: "stages", label: "במות", icon: Grid2x2, group: "work", words: "מעקה מדרגות במה" },
  { id: "calendar", label: "יומן Google", icon: CalendarSync, group: "work", words: "גוגל סנכרון יומן" },
  { id: "account", label: "פרופיל וכניסה", icon: UserRound, group: "me", words: "שם סיסמה מייל כתובת מחיקה החשבון שלי מסך הבית אפליקציה התקנה מצב כהה" },
  { id: "twostep", label: "אימות דו־שלבי", icon: ShieldCheck, group: "me", words: "קוד מייל אפליקציה אבטחה גיבוי" },
  { id: "notifications", label: "התראות במייל", icon: BellRing, group: "me", words: "מייל אימייל התראה פעמון הודעה" },
  // EVE-117 step 6. Last in its group, so a row that joins once the reads land moves nothing below it.
  { id: "ai", label: "חיבורי AI", icon: Bot, group: "me", words: "בינה מלאכותית Claude ChatGPT Gemini צ׳אט חיבור קטלוג MCP" },
  { id: "help", label: "מדריכים ופנייה אלינו", icon: LifeBuoy, group: "help", words: "עזרה תמיכה איך עושים מדריך קיצורי מקלדת מייל הודעה תקלה צעדים ראשונים אירוע לדוגמה" },
  { id: "export", label: "ייצוא נתונים", icon: Download, group: "owner", words: "הורדה זיפ גיבוי" },
  { id: "audit", label: "יומן פעולות", icon: ScrollText, group: "owner", words: "היסטוריה מי עשה" },
  { id: "close", label: "סגירת העסק", icon: DoorClosed, group: "owner", words: "מחיקה סגירה" },
] as const satisfies readonly SectionDef[];

export type Section = (typeof SECTIONS)[number];
export type SectionId = Section["id"];

/** A row's status, shown only when it matters (the board: "calendar connected, two-step off"). */
export type NavMeta = Partial<Record<SectionId, { text: string; tone?: "ok" | "warn" }>>;

/** A designer's own machinery — the meeting flow, the production clock, the setup day, the stage
 *  rules, the documents' look. A venue runs none of them, so its settings leave them out. */
const DESIGNER_ONLY: ReadonlySet<SectionId> = new Set<SectionId>(["meeting", "checkpoints", "setup", "messages", "inquiries", "stages", "branding"]);

/** The sections this person sees: by the business's kind, and the owner's three once it is known
 *  they are the owner (absent while the person's row is still being read). חיבורי AI only for a
 *  person who may connect one (lib/ai-connections/rules.ts connectRefusal — the beta list included). */
export function useSettingsSections(owner: boolean, ai = false) {
  const venue = useIsVenue();
  // A supplier issues no quote and prints no crew sheet — its documents have nothing to brand.
  const supplier = useIsSupplier();
  // Names, phones and prices: not crew's (moneyActor refuses them too).
  const money = useRoleCan("money");
  return SECTIONS.filter(
    // A hall's התראות במייל holds one switch, its clients' late payments (lib/notifications/email-groups.ts).
    (s) => (!venue || !DESIGNER_ONLY.has(s.id)) && (!supplier || (s.id !== "branding" && s.id !== "messages" && s.id !== "inquiries")) && (money || s.id !== "inquiries") && (owner || s.group !== "owner") && (ai || s.id !== "ai"),
  );
}

const matches = (s: Section, q: string) => {
  const needle = q.trim();
  return !needle || s.label.includes(needle) || s.words.includes(needle);
};

export function SettingsNav({
  sections,
  section,
  onGo,
  meta = {},
}: {
  sections: readonly Section[];
  section: SectionId;
  onGo: (id: SectionId) => void;
  meta?: NavMeta;
}) {
  const [query, setQuery] = useState("");
  const [ownerOpen, setOwnerOpen] = useState(false);
  const found = sections.filter((s) => matches(s, query));
  const owner = found.filter((s) => s.group === "owner");
  // Open when asked, when one of its rows is the section shown, or when the search found one there.
  const ownerShown = ownerOpen || owner.some((s) => s.id === section) || (query.trim() !== "" && owner.length > 0);

  return (
    <>
    {/* On a phone the 248px list left the section 96px (EVE-215): there the sections are one picker over
        the panel, the owner's at its end. The search and the rows' statuses are the list's. */}
    <Select
      value={section}
      onChange={(id) => onGo(id as SectionId)}
      options={sections.map((s) => ({ value: s.id, label: s.label }))}
      aria-label="הגדרות"
      className="w-full md:hidden"
    />
    <nav aria-label="הגדרות" className="sticky top-0 flex w-[248px] shrink-0 flex-col rounded-lg card p-2 max-md:hidden">
      <form
        role="search"
        className="mb-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (found[0]) onGo(found[0].id);
        }}
      >
        <SearchInput value={query} onChange={setQuery} placeholder="חיפוש בהגדרות…" aria-label="חיפוש בהגדרות" />
      </form>

      {GROUPS.map((g) => {
        const rows = found.filter((s) => s.group === g.id);
        if (rows.length === 0) return null;
        return (
          <div key={g.id} className="flex flex-col gap-0.5 pt-1.5">
            <span className="px-3.5 pb-1 pt-1.5 text-xs font-bold text-muted">{g.title}</span>
            {rows.map((s) => (
              <NavRow key={s.id} s={s} active={s.id === section} meta={meta[s.id]} onGo={onGo} />
            ))}
          </div>
        );
      })}

      {owner.length > 0 && (
        <div className="mt-2 border-t border-border-soft pt-2">
          <button
            type="button"
            onClick={() => setOwnerOpen((v) => !v)}
            aria-expanded={ownerShown}
            className="flex w-full items-center gap-3 rounded-md px-3.5 py-2 text-sm font-semibold text-muted transition-colors hover:bg-accent-tint hover:text-accent"
          >
            <KeyRound className="h-[18px] w-[18px] shrink-0" strokeWidth={1.4} />
            <span className="flex-1 text-start">ניהול העסק</span>
            <span className="rounded-pill bg-accent-wash px-2 text-[11px] font-bold text-accent-deep">בעלים</span>
            <ChevronDown className={"h-[15px] w-[15px] shrink-0 transition-transform " + (ownerShown ? "rotate-180" : "")} strokeWidth={2} />
          </button>
          {ownerShown && (
            <div className="mt-0.5 flex flex-col gap-0.5">
              {owner.map((s) => (
                <NavRow key={s.id} s={s} active={s.id === section} meta={meta[s.id]} onGo={onGo} />
              ))}
            </div>
          )}
        </div>
      )}

      {found.length === 0 && <p className="px-3.5 py-3 text-[13px] text-muted">אין הגדרה בשם הזה</p>}
    </nav>
    </>
  );
}

function NavRow({ s, active, meta, onGo }: { s: Section; active: boolean; meta?: { text: string; tone?: "ok" | "warn" }; onGo: (id: SectionId) => void }) {
  const Icon = s.icon;
  return (
    <button
      type="button"
      onClick={() => onGo(s.id)}
      aria-current={active ? "page" : undefined}
      className={
        "flex items-center gap-3 rounded-md px-3.5 py-2 text-sm transition-colors " +
        (active ? "bg-accent-tint font-bold text-accent" : "font-semibold text-muted hover:bg-accent-tint hover:text-accent")
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.4} />
      <span className="flex-1 whitespace-nowrap text-start">{s.label}</span>
      {meta && (
        <span
          className={
            "nums whitespace-nowrap text-xs font-semibold " +
            (meta.tone === "ok" ? "text-success-ink" : meta.tone === "warn" ? "text-warn-ink" : active ? "text-accent" : "text-muted")
          }
        >
          {meta.text}
        </span>
      )}
    </button>
  );
}

/** The business section's frame before the reads land: the header's title and hint as bars, the
 *  three short groups of fields — in the panel's own classes (./ui.tsx Panel), so it is the frame
 *  that stays. */
export function SettingsPanelSkeleton() {
  return (
    <section className="min-w-0 flex-1 rounded-lg card" aria-hidden data-panel-skeleton>
      <header className="flex items-start justify-between gap-4 border-b border-border-soft px-6 py-5">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-h2">
            <SkeletonText width="8rem" />
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed">
            <SkeletonText width="70%" />
          </p>
        </div>
      </header>
      <div className="px-6 py-5">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className={i === 0 ? "col-span-2" : ""}>
              <span className={fieldLabelClassName}>
                <SkeletonText width="5rem" />
              </span>
              <Skeleton className="h-10 w-full rounded-sm" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const noop = () => {};

/** /settings' `loading.tsx` (spec DECIDE 1): the nav real, the business panel's frame. */
export function SettingsPending() {
  const sections = useSettingsSections(false);
  return (
    <div className={`flex items-start gap-3 max-md:flex-col max-md:items-stretch ${PAGE_GUTTER}`} inert aria-busy="true">
      <SettingsNav sections={sections} section="business" onGo={noop} />
      <SettingsPanelSkeleton />
      <span className="sr-only">טוען את ההגדרות…</span>
    </div>
  );
}
