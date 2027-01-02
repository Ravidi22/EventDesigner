"use client";
// A list from a file or a paste (EVE-213, spec §3.1; 2027-01-02): then what was understood of it, every cell open to
// correction, and nothing written until "ייבוא". What was worked out is marked "חושב", a family with no
// number asks "כמה?", and a name already on the list is left alone unless the person says otherwise.
import { memo, useCallback, useMemo, useState } from "react";
import { ArrowRight, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/button";
import { boxedControlClassName, controlClassName } from "@/components/control";
import { ModalStatus } from "@/components/modal-frame";
import { Select } from "@/components/select";
import { importRows, previewRows, rowCount, type DraftRow, type PreviewRow } from "@/lib/seating/import-plan";
import { CONTACTS_LOST, parseGuestList, type ParseResult } from "@/lib/seating/parse";
import { asksHowMany } from "@/lib/seating/sort";
import { MAX_COUNT, MAX_GROUP_NAME, MAX_NAME, MAX_NOTE, sideName, type Guest, type GuestGroup } from "@/lib/seating/types";
import { BAD_PHONE, phoneTyped, type ImportRow } from "@/lib/seating/input";
import type { GuestSheet } from "@/lib/seating/workbook";
import { guestsText, Hint, MealSelect, partiesText, Tick } from "./fields";
import { FileDrop, TemplateLink } from "./file-drop";
import { SeatingDialog } from "./seating-dialog";

const cell = `${controlClassName} w-full px-2.5 placeholder:text-quiet`;
const SHARED = "";

interface Read {
  result: ParseResult;
  rows: DraftRow[];
}

/** Each line gets the id it will be stored under HERE, so a press that is repeated adds nothing twice. */
function readPaste(text: string): Read {
  const result = parseGuestList(text);
  return { result, rows: result.rows.map((r) => ({ ...r, id: crypto.randomUUID() })) };
}

export function ImportDialog({
  initial,
  guests,
  groups,
  sideLabels,
  onImport,
  onClose,
}: {
  /** A file chosen already, on the empty screen: the window opens on what was understood of it. */
  initial?: GuestSheet[];
  guests: readonly Guest[];
  groups: readonly GuestGroup[];
  sideLabels: readonly string[];
  /** Resolves to what went wrong, or null when the list is in. */
  onImport: (rows: ImportRow[]) => Promise<string | null>;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  // A workbook's sheets, and the one that is being looked at. A paste has none.
  const [sheets, setSheets] = useState<GuestSheet[]>(initial ?? []);
  const [sheet, setSheet] = useState(0);
  const [read, setRead] = useState<Read | null>(() => (initial?.[0] ? readPaste(initial[0].text) : null));
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = useCallback((at: number, change: Partial<DraftRow>) => setRead((r) => (r ? { ...r, rows: r.rows.map((row, i) => (i === at ? { ...row, ...change } : row)) } : r)), []);
  const drafts = read?.rows;
  const rows = useMemo(() => (drafts ? previewRows(drafts, guests) : []), [drafts, guests]);
  const taken = useMemo(() => rows.filter((r) => r.act !== "skip"), [rows]);
  const total = taken.reduce((n, r) => n + rowCount(r), 0);
  const nameless = taken.some((r) => !r.name.trim());
  const badPhone = taken.some((r) => r.phone.trim() && !phoneTyped(r.phone));
  const openSheets = (next: GuestSheet[]) => {
    setSheets(next);
    setSheet(0);
    setRead(readPaste(next[0].text));
  };
  const openSheet = (at: number) => {
    setSheet(at);
    setRead(readPaste(sheets[at].text));
  };
  // Several lists in one workbook ("צד כלה", "צד חתן"): one at a time, and the rest wait here.
  const sheetPicker = sheets.length > 1 && (
    <label className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
      גיליון בקובץ
      <Select aria-label="גיליון בקובץ" className="w-56" value={String(sheet)} onChange={(v) => openSheet(Number(v))} options={sheets.map((s, i) => ({ value: String(i), label: s.name || `גיליון ${i + 1}` }))} />
      <span className="text-[13px] font-normal text-muted">מייבאים גיליון אחד בכל פעם</span>
    </label>
  );
  // The sides on offer: the event's own two, and any the paste names.
  const sides = useMemo(() => {
    const names = [sideName(sideLabels, 1), sideName(sideLabels, 2), ...(read?.result.rows.map((r) => r.side ?? "") ?? [])].filter(Boolean);
    return [...new Set(names)].map((s) => ({ value: s, label: s })).concat({ value: SHARED, label: "ללא צד" });
  }, [read, sideLabels]);
  const categories = useMemo(() => [...new Set([...groups.map((g) => g.name), ...(read?.result.rows.map((r) => r.group ?? "") ?? [])])].filter(Boolean), [groups, read]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const failed = await onImport(importRows(taken));
    if (failed) {
      setError(failed);
      setBusy(false);
    } else onClose();
  };

  if (!read || read.result.refused || read.rows.length === 0) {
    const why = problem ?? read?.result.refused ?? (read ? (sheets.length ? "לא נמצאו שמות בגיליון הזה" : "לא נמצאו שמות בטקסט הזה") : null);
    return (
      <SeatingDialog
        icon={FileSpreadsheet}
        title="ייבוא רשימת אורחים"
        width="40rem"
        onClose={onClose}
        footer={
          <>
            {why && <ModalStatus tone="alert">{why}</ModalStatus>}
            <Button size="sm" variant="ghost" onClick={onClose}>
              ביטול
            </Button>
            <Button
              size="sm"
              disabled={!text.trim()}
              onClick={() => {
                setProblem(null);
                setSheets([]);
                setRead(readPaste(text));
              }}
            >
              לבדיקת הרשימה
            </Button>
          </>
        }
      >
        <FileDrop onSheets={openSheets} onProblem={setProblem} />
        {sheetPicker}
        <PasteBox value={text} onChange={setText} />
        <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
          אין עדיין רשימה? <TemplateLink />
        </p>
      </SeatingDialog>
    );
  }

  const { result } = read;
  return (
    <SeatingDialog
      icon={FileSpreadsheet}
      title="בדיקת הרשימה לפני ייבוא"
      facts={`זוהו ${partiesText(rows.length)}${result.skipped.length ? ` · ${result.skipped.length === 1 ? "שורה אחת לא נקראה" : `${result.skipped.length} שורות לא נקראו`}` : ""}`}
      width="78rem"
      onClose={onClose}
      footer={
        <>
          {(error || nameless || badPhone) && <ModalStatus tone="alert">{error ?? (nameless ? "לרשומה אחת לפחות חסר שם" : BAD_PHONE)}</ModalStatus>}
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => {
            setRead(null);
            setSheets([]);
            setProblem(null);
          }} icon={<ArrowRight className="h-4 w-4" strokeWidth={1.75} />}>
            חזרה
          </Button>
          <Button size="sm" disabled={busy || taken.length === 0 || nameless || badPhone} onClick={() => void submit()}>
            {busy ? "מייבאים…" : `ייבוא ${partiesText(taken.length)} (${guestsText(total)})`}
          </Button>
        </>
      }
    >
      {sheetPicker}
      {result.contactsLost && <p className="text-[13px] text-ink-soft">{CONTACTS_LOST}.</p>}
      <datalist id="seating-categories">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      {/* A list of rows of fields, each field named by itself: the heads are for the eye alone. */}
      <div className="flex flex-col">
        <div aria-hidden className="hidden grid-cols-[2.25rem_minmax(0,1.5fr)_4rem_8.5rem_minmax(0,1.1fr)_8rem_8rem_minmax(0,1fr)] gap-2 border-b border-border pb-2 text-xs font-semibold text-muted lg:grid">
          {["", "שם", "כמות", "טלפון", "קבוצה", "צד", "מנה", "הערה"].map((h, i) => (
            <span key={i}>{h}</span>
          ))}
        </div>
        <ul aria-label="הרשומות שזוהו" className="flex flex-col">
        {rows.map((row, i) => (
          <Row key={row.id ?? i} at={i} row={row} sides={sides} onChange={patch} />
        ))}
        </ul>
      </div>
      {result.skipped.length > 0 && (
        <section className="rounded-md bg-inset p-3 text-[13px]">
          <h3 className="font-semibold text-ink">שורות שלא נקראו</h3>
          <ul className="mt-1.5 flex flex-col gap-1 text-ink-soft">
            {result.skipped.slice(0, 50).map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="nums shrink-0 text-muted">שורה {s.line}</span>
                <bdi className="min-w-0 truncate">{s.text || "(ריקה)"}</bdi>
                <span className="shrink-0">- {s.why}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </SeatingDialog>
  );
}

const Row = memo(function Row({ at, row, sides, onChange }: { at: number; row: PreviewRow; sides: { value: string; label: string }[]; onChange: (at: number, change: Partial<DraftRow>) => void }) {
  const off = row.act === "skip";
  const set = (change: Partial<DraftRow>) => onChange(at, change);
  // An update takes a category from its own line alone, so a heading's is not shown as if it did.
  const stays = row.act === "update" && !row.placed;
  const place = (change: Pick<DraftRow, "group"> | Pick<DraftRow, "side">) => set({ ...(stays ? { group: null, side: null } : {}), ...change, placed: true });
  // Not dimmed while a menu is open in it: a dimmed row is a layer of its own, and the menu went under the next one.
  return (
    <li
      className={`grid grid-cols-[2.25rem_minmax(0,1fr)_4.5rem] items-center gap-2 border-b border-border py-2 [contain-intrinsic-size:auto_56px] [content-visibility:auto] has-[[aria-expanded=true]]:[content-visibility:visible] hover:[content-visibility:visible] focus-within:[content-visibility:visible] lg:grid-cols-[2.25rem_minmax(0,1.5fr)_4rem_8.5rem_minmax(0,1.1fr)_8rem_8rem_minmax(0,1fr)] ${off ? "opacity-60 has-[[aria-expanded=true]]:opacity-100" : ""}`}
    >
      <Tick on={!off} label={`לייבא את ${row.name}`} onToggle={() => set({ choice: !off ? "off" : row.existing ? "update" : undefined })} />
      <div className="flex min-w-0 flex-col gap-1">
        <input className={cell} dir="auto" aria-label="שם" maxLength={MAX_NAME} value={row.name} onChange={(e) => set({ name: e.target.value })} />
        {((row.inferred && row.act !== "update") || row.existing || row.twice || asksHowMany(row)) && (
          <span className="flex flex-wrap items-center gap-1.5">
            {row.inferred && row.act !== "update" && <Hint tone="plain">{`חושב: ${row.count}`}</Hint>}
            {asksHowMany(row) && row.act !== "update" && <Hint>כמה?</Hint>}
            {row.twice && <Hint>כפול?</Hint>}
            {row.existing && (
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-soft">
                כבר ברשימה:
                <Select
                  aria-label={`מה לעשות עם ${row.name}`}
                  className="w-36"
                  value={row.act}
                  onChange={(v) => set({ choice: v === "update" ? "update" : v === "add" ? "again" : "off" })}
                  options={[
                    { value: "skip", label: "להשאיר" },
                    { value: "update", label: "עדכון" },
                    { value: "add", label: "רשומה נוספת" },
                  ]}
                />
              </span>
            )}
          </span>
        )}
      </div>
      <input
        className={`${cell} nums text-center`}
        aria-label="כמות"
        inputMode="numeric"
        value={rowCount(row) || ""}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/\D/g, ""));
          set({ count: Math.min(MAX_COUNT, n), inferred: undefined, counted: true });
        }}
        onBlur={() => row.count < 1 && set({ count: 1 })}
      />
      {/* On a phone the rest is a second block under the name, and a row that is not coming in has none. */}
      <div className={`gap-2 max-lg:col-span-2 max-lg:col-start-2 max-lg:grid-cols-2 lg:contents ${off ? "max-lg:hidden" : "max-lg:grid"}`}>
        <input
          className={`${cell} nums aria-invalid:border-alert`}
          type="tel"
          dir={row.phone ? "ltr" : "rtl"}
          aria-label="טלפון"
          aria-invalid={!off && !!row.phone.trim() && !phoneTyped(row.phone)}
          placeholder="טלפון"
          maxLength={40}
          value={row.phone}
          onChange={(e) => set({ phone: e.target.value })}
          onBlur={() => set({ phone: phoneTyped(row.phone) ?? row.phone })}
        />
        <input className={cell} dir={row.group ? "auto" : "rtl"} aria-label="קבוצה" placeholder={stays ? "בלי שינוי" : "ללא קבוצה"} list="seating-categories" maxLength={MAX_GROUP_NAME} value={stays ? "" : (row.group ?? "")} onChange={(e) => place({ group: e.target.value })} />
        <Select aria-label="צד" className="w-full" value={stays ? SHARED : (row.side ?? SHARED)} onChange={(v) => place({ side: v || null })} options={sides} />
        <MealSelect value={row.meal} onChange={(meal) => set({ meal })} />
        <input className={`${cell} max-lg:col-span-2`} dir={row.note ? "auto" : "rtl"} aria-label="הערה" placeholder="הערה" maxLength={MAX_NOTE} value={row.note} onChange={(e) => set({ note: e.target.value })} />
      </div>
    </li>
  );
});

/** Where a list is pasted: from a spreadsheet, a chat or a note. */
export function PasteBox({ value, onChange, autoFocus = false }: { value: string; onChange: (text: string) => void; autoFocus?: boolean }) {
  return (
    <label className="flex flex-col gap-2 text-start">
      <span className="text-sm font-semibold text-ink">או להדביק כאן: מאקסל, מגוגל שיטס או מוואטסאפ</span>
      <textarea
        autoFocus={autoFocus}
        // Empty, "auto" reads as left to right and would turn the Hebrew example around.
        dir={value ? "auto" : "rtl"}
        rows={6}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={"משפחת כהן 5, 050-1234567\nדני ורותי לוי\nחברים מהעבודה:\nDavid Cohen x2"}
        className={`${boxedControlClassName} min-h-36 w-full resize-y px-3 py-2.5 leading-relaxed placeholder:text-quiet`}
      />
      <span className="text-[13px] text-muted">שורה לכל רשומה. מספר ליד השם הוא כמות האנשים, ושורה שמסתיימת בנקודתיים היא שם של קבוצה.</span>
    </label>
  );
}
