"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Pipette, Palette, Plus, Trash2 } from "lucide-react";
import { searchColourNames, nameOfHex, type NamedColour } from "@/lib/colour/names";
import { hexToHsv, hexToRgb, hsvToHex, normaliseHex, parseColourText, rgbToHex, type Hsv } from "@/lib/colour/convert";
import { SAVED_MAX, SAVED_NAME_MAX, type SavedColour } from "@/lib/colour/saved";
import { loadRecent, pushRecent, serverRecent, subscribeRecent } from "@/lib/colour/storage";
import { addSaved, catalogNames, removeSaved, savedLoaded, savedSnapshot, serverSaved, subscribeSaved } from "@/lib/colour/saved-store";
import { Button } from "./button";
import { controlClassName } from "./control";
import { NumberField } from "./number-field";
import { Popover } from "./popover";
import { SearchInput } from "./search-input";
import { useRoleCan } from "./studio-role-context";
import { tabKeyTarget } from "./tab-keys";
import { UnderlineTabs, tabPanelProps } from "./underline-tabs";

// THE colour picker of the app (EVE-142): every colour control in the studio and the catalog opens
// this one panel, with three ways in —
//   1. BY NAME: a search over Hebrew colour words (lib/colour/names.ts), the studio's own saved names
//      and the catalog's shade names first;
//   2. SAVED (per business, studio_settings.saved_colours) and RECENT (per device, localStorage)
//      swatches;
//   3. the FULL picker: a saturation/value square, a hue bar, hex and R/G/B, and the browser's
//      eyedropper where it has one.
//
// THE HOST CONTRACT is ColorField's (components/style-fields.tsx), so a host with an undo history
// makes one drag ONE step:
//   - `onLive(hex)`   every move of a drag in the square or the hue bar (and every arrow-key step);
//   - `onCommit(hex)` once, when that drag (or key run) ends — after its last onLive;
//   - `onChange(hex)` a one-shot pick: a name, a saved or recent swatch, a typed hex or RGB, the
//     eyedropper.
// Without `onLive`, a drag's moves go to `onChange` (a host with no history: every move is a write).
// A colour enters "recent" only when a pick is COMMITTED — a one-shot pick or the end of a drag.
//
// The panel is opened through components/popover.tsx (`ColourPopover` below): every small panel of
// the app is that popover, it brings the frame, the ✕ and the padding, and its Escape is captured so
// the item editor's <dialog> round it stays open.

const DEFAULT_HEX = "#6d55bd";

/** A swatch that carries no colour: a checkerboard, so "none" never reads as white. */
const UNSET_SWATCH = {
  backgroundImage:
    "linear-gradient(45deg, var(--color-border) 25%, transparent 25%), linear-gradient(-45deg, var(--color-border) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--color-border) 75%), linear-gradient(-45deg, transparent 75%, var(--color-border) 75%)",
  backgroundSize: "6px 6px",
  backgroundPosition: "0 0, 0 3px, 3px -3px, -3px 0",
};

export interface ColourExtraTab {
  /** The second tab's name, beside "צבע" — e.g. "תמונה" for a texture (EVE-133). */
  label: string;
  content: ReactNode;
}

export interface ColourPickerProps {
  /** The colour shown, any hex spelling; undefined = none set (the square opens on the app's violet
   *  and nothing is written until a pick). */
  value: string | undefined;
  /** What the controls are named after in their aria labels — the host field's label. */
  label: string;
  onChange: (hex: string) => void;
  onLive?: (hex: string) => void;
  onCommit?: (hex: string) => void;
  /** Given, the panel opens with two tabs — "צבע" and this one. */
  extraTab?: ColourExtraTab;
}

const noopSubscribe = () => () => {};
const hasEyeDropper = () => typeof window !== "undefined" && "EyeDropper" in window;

/** The business's saved colours, shared by every picker on the page (lib/colour/saved-store.ts), and
 *  whether they have been read — nothing is added or removed before then. */
export function useSavedColours(): [SavedColour[], boolean] {
  const list = useSyncExternalStore(subscribeSaved, savedSnapshot, serverSaved);
  const loaded = useSyncExternalStore(subscribeSaved, savedLoaded, () => false);
  return [list, loaded];
}

/** This device's recent colours, most recent first (lib/colour/storage.ts). */
export function useRecentColours(): string[] {
  return useSyncExternalStore(subscribeRecent, loadRecent, serverRecent);
}

/** The panel's body: the tabs (with `extraTab`), then search · saved · recent · the full picker. */
export function ColourPicker({ value, label, onChange, onLive, onCommit, extraTab }: ColourPickerProps) {
  const idBase = useId();
  const [tab, setTab] = useState<"colour" | "extra">("colour");
  const body = <ColourBody value={value} label={label} onChange={onChange} onLive={onLive} onCommit={onCommit} />;
  if (!extraTab) return body;
  return (
    <div className="flex flex-col gap-3">
      <UnderlineTabs
        label={`${label} - סוג`}
        idBase={idBase}
        value={tab}
        options={[
          { id: "colour", label: "צבע" },
          { id: "extra", label: extraTab.label },
        ]}
        onChange={setTab}
        className="-mt-1"
      />
      <div {...tabPanelProps(idBase, tab)}>{tab === "colour" ? body : extraTab.content}</div>
    </div>
  );
}

function ColourBody({ value, label, onChange, onLive, onCommit }: Omit<ColourPickerProps, "extraTab">) {
  const shown = normaliseHex(value);
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(shown ?? DEFAULT_HEX)!);
  // The host's value moved under the panel (a pick elsewhere, an undo): follow it — unless it IS the
  // colour this panel already shows, which keeps the hue of a grey (s = 0) where the person left it.
  const [seen, setSeen] = useState(shown);
  if (shown !== seen) {
    setSeen(shown);
    if (shown && shown !== hsvToHex(hsv)) setHsv(hexToHsv(shown)!);
  }
  const hex = hsvToHex(hsv);
  const current = shown ?? hex;

  const pick = (next: string) => {
    const h = normaliseHex(next);
    if (!h) return;
    setHsv(hexToHsv(h)!);
    onChange(h);
    pushRecent(h);
  };
  const live = (next: Hsv) => {
    setHsv(next);
    (onLive ?? onChange)(hsvToHex(next));
  };
  const settle = (next: Hsv) => {
    const h = hsvToHex(next);
    onCommit?.(h);
    pushRecent(h);
  };

  return (
    <div className="flex flex-col gap-3">
      <NameSearch label={label} onPick={pick} />
      <SavedRow current={shown} onPick={pick} />
      <RecentRow current={shown} onPick={pick} />
      <div className="flex flex-col gap-2.5 border-t border-border-soft pt-3">
        <SvSquare hsv={hsv} label={label} onLive={live} onSettle={settle} />
        <HueBar hsv={hsv} label={label} onLive={live} onSettle={settle} />
        <ExactFields hex={current} committed={shown} label={label} onPick={pick} />
      </div>
    </div>
  );
}

// ── 1. By name ──────────────────────────────────────────────────────────────────────────────────

function NameSearch({ label, onPick }: { label: string; onPick: (hex: string) => void }) {
  const [query, setQuery] = useState("");
  const [catalog, setCatalog] = useState<NamedColour[]>([]);
  const [saved] = useSavedColours();
  const listId = useId();
  const list = useRef<HTMLDivElement>(null);
  const extra: NamedColour[] = [...saved.flatMap((s) => (s.name ? [{ name: s.name, hex: s.hex }] : [])), ...catalog];
  // A code typed into the NAME box: "#abc", "#a1b2c3", "a1b2c3" or "120, 80, 200". A bare run of a–f
  // letters is a word, not a colour — "bad", "fed", "facade" (PR #79 review) — so without "#" a hex
  // counts only when it has a digit in it.
  const bare = query.trim();
  const typed = /^[0-9a-f]+$/i.test(bare) && !/\d/.test(bare) ? null : parseColourText(query);
  const hits: NamedColour[] = [...(typed ? [{ name: typed, hex: typed }] : []), ...searchColourNames(query, extra)];
  const rows = () => Array.from(list.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
  const choose = (c: NamedColour) => {
    onPick(c.hex);
    setQuery("");
  };

  return (
    <div>
      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder="חיפוש לפי שם - שמנת, זהב…"
        aria-label={`${label} - חיפוש צבע לפי שם`}
        inputProps={{ "aria-controls": hits.length ? listId : undefined, "aria-autocomplete": "list" }}
        // The catalog's shade names are read the first time the search is used, not on every open.
        onFocus={() => void catalogNames().then(setCatalog)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && hits.length) {
            e.preventDefault();
            rows()[0]?.focus();
          } else if (e.key === "Enter" && hits.length) {
            e.preventDefault(); // never the enclosing form's submit
            choose(hits[0]);
          }
        }}
      />
      {query.trim() !== "" && (
        <div
          ref={list}
          id={listId}
          role="group"
          aria-label="צבעים שנמצאו"
          className="mt-1.5 flex flex-col"
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const all = rows();
            const at = all.indexOf(document.activeElement as HTMLButtonElement);
            const next = e.key === "ArrowDown" ? Math.min(all.length - 1, at + 1) : at - 1;
            if (next < 0) (e.currentTarget.parentElement?.querySelector("input") as HTMLInputElement | null)?.focus();
            else all[next]?.focus();
          }}
        >
          {hits.length === 0 ? (
            <p className="px-1 py-1.5 text-xs text-muted">אין צבע בשם הזה. אפשר להקליד קוד (#c9a227) או לבחור למטה.</p>
          ) : (
            hits.map((c) => (
              <button
                key={c.name + c.hex}
                type="button"
                onClick={() => choose(c)}
                className="flex items-center gap-2 rounded-sm px-1.5 py-1 text-start text-sm text-ink transition-colors hover:bg-accent-tint focus-visible:bg-accent-tint focus-visible:outline-none"
              >
                <SwatchDot hex={c.hex} />
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <span dir="ltr" className="nums text-xs text-quiet">
                  {c.hex}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ── 2. Saved and recent ─────────────────────────────────────────────────────────────────────────

function SavedRow({ current, onPick }: { current: string | null; onPick: (hex: string) => void }) {
  const [saved, loaded] = useSavedColours();
  // The saved row is the studio's settings: crew picks from it and never adds or removes a swatch
  // (addSavedColour / removeSavedColour refuse, EVE-172), so for crew the slot after it is empty.
  const canChange = useRoleCan("studioSettings");
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const isSaved = !!current && saved.some((s) => s.hex === current);
  const full = saved.length >= SAVED_MAX;

  const save = () => {
    if (!current || isSaved) return;
    const n = name.trim().slice(0, SAVED_NAME_MAX);
    addSaved(n ? { hex: current, name: n } : { hex: current });
    setNaming(false);
    setName("");
  };

  return (
    <section aria-label="צבעים שמורים">
      <h3 className="mb-1.5 text-xs font-semibold text-muted">שמורים</h3>
      <SwatchRow label="צבעים שמורים">
        {saved.map((s) => (
          <SwatchButton key={s.hex} hex={s.hex} name={s.name} selected={s.hex === current} onClick={() => onPick(s.hex)} />
        ))}
        {/* One slot after the swatches: the colour shown is saved → a bin takes it off the row;
            it is not → a + saves it (asking for an optional name first). */}
        {!canChange ? null : isSaved ? (
          <button
            type="button"
            disabled={!loaded}
            onClick={() => removeSaved(current)}
            aria-label={`הסרת ${saved.find((s) => s.hex === current)?.name ?? current} מהשמורים`}
            title="הסרה מהשמורים"
            className="flex h-6 w-6 items-center justify-center rounded-sm text-muted transition-colors hover:bg-alert-tint hover:text-alert-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        ) : (
          current &&
          !naming && (
            <button
              type="button"
              disabled={full || !loaded}
              onClick={() => setNaming(true)}
              aria-label={`שמירת הצבע ${current} בשמורים`}
              title={full ? `אפשר לשמור עד ${SAVED_MAX} צבעים` : "שמירת הצבע הנוכחי"}
              className="flex h-6 w-6 items-center justify-center rounded-sm border border-dashed border-accent-line text-accent transition-colors hover:bg-accent-tint disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          )
        )}
      </SwatchRow>
      {saved.length === 0 && !naming && (
        <p className="mt-1 text-xs text-muted">{!canChange ? "אין עדיין צבעים שמורים בסטודיו." : current ? "שמרו כאן את הגוונים של הסטודיו." : "בחרו צבע כדי לשמור אותו."}</p>
      )}
      {naming && current && (
        <div className="mt-2 flex items-center gap-1.5">
          <SwatchDot hex={current} />
          <input
            autoFocus // the + was pressed to name a colour: the caret belongs here
            value={name}
            maxLength={SAVED_NAME_MAX}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              }
            }}
            placeholder="שם (לא חובה)"
            aria-label={`שם לצבע ${current}`}
            className={`${controlClassName} h-8 w-0 min-w-0 flex-1 px-2 text-xs`}
          />
          <Button size="sm" variant="primary" onClick={save} className="h-8">
            שמירה
          </Button>
          <Button size="sm" variant="outline" onClick={() => setNaming(false)} className="h-8 px-3">
            ביטול
          </Button>
        </div>
      )}
    </section>
  );
}

function RecentRow({ current, onPick }: { current: string | null; onPick: (hex: string) => void }) {
  const recent = useRecentColours();
  if (!recent.length) return null;
  return (
    <section aria-label="צבעים אחרונים">
      <h3 className="mb-1.5 text-xs font-semibold text-muted">אחרונים</h3>
      <SwatchRow label="צבעים אחרונים">
        {recent.map((hex) => (
          <SwatchButton key={hex} hex={hex} selected={hex === current} onClick={() => onPick(hex)} />
        ))}
      </SwatchRow>
    </section>
  );
}

/** A row of swatch buttons. The arrow keys walk it in reading order — right to left, so → is the
 *  previous swatch (components/tab-keys.ts). */
function SwatchRow({ label, children }: { label: string; children: ReactNode }) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const to = tabKeyTarget(e.key, at, all.length);
    if (to === null) return;
    e.preventDefault();
    all[to]?.focus();
  };
  return (
    <div role="group" aria-label={label} onKeyDown={onKeyDown} className="flex flex-wrap items-center gap-1.5">
      {children}
    </div>
  );
}

function SwatchButton({ hex, name, selected, onClick }: { hex: string; name?: string; selected: boolean; onClick: () => void }) {
  const called = name ?? nameOfHex(hex) ?? hex;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={called}
      title={name ? `${name} · ${hex}` : called}
      className={"rounded-sm p-0.5 transition-colors " + (selected ? "ring-2 ring-accent" : "ring-1 ring-border hover:ring-accent-line")}
    >
      <span aria-hidden className="block h-5 w-5 rounded-[3px] border border-inset-border" style={{ background: hex }} />
    </button>
  );
}

function SwatchDot({ hex }: { hex: string }) {
  return <span aria-hidden className="block h-4 w-4 shrink-0 rounded-[3px] border border-inset-border" style={{ background: hex }} />;
}

// ── 3. The full picker ──────────────────────────────────────────────────────────────────────────
//
// The square and the bar are COLOUR SPACE, not reading order: saturation grows to the physical
// right and hue runs red → red left to right in every language, like every picker people know. So
// their geometry is physical (`left`, `to right`) and → raises the value under the thumb — the one
// place in the app where → means "more" rather than "previous".

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** A press-drag over an element, captured: `at(x, y)` with x, y as 0–1 fractions of its box (physical,
 *  left/top origin) on the press and every move; `end()` once when it lets go. */
/** Calls the newest `end` when the slider unmounts mid-gesture (Escape closes the popover while a
 *  pointer or a key is still down): the live colour is committed, so the next gesture is its own undo step. */
function useEndOnUnmount(active: { current: boolean }, end: () => void) {
  const endRef = useRef(end);
  useEffect(() => {
    endRef.current = end;
  });
  useEffect(
    () => () => {
      if (!active.current) return;
      active.current = false;
      endRef.current();
    },
    [active],
  );
}

function useDrag(at: (x: number, y: number) => void, end: () => void) {
  const dragging = useRef(false);
  useEndOnUnmount(dragging, end);
  const read = (e: ReactPointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    at(clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height));
  };
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.focus();
      dragging.current = true;
      read(e);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (dragging.current) read(e);
    },
    onPointerUp: () => {
      if (!dragging.current) return;
      dragging.current = false;
      end();
    },
    onPointerCancel: () => {
      if (!dragging.current) return;
      dragging.current = false;
      end();
    },
    onLostPointerCapture: () => {
      if (!dragging.current) return;
      dragging.current = false;
      end();
    },
  };
}

/** Arrow keys step a slider live; letting go of the key commits the run — one undo step per run. */
function useKeySteps(step: (key: string, big: boolean) => boolean, end: () => void) {
  const stepping = useRef(false);
  useEndOnUnmount(stepping, end);
  return {
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (!step(e.key, e.shiftKey)) return;
      e.preventDefault();
      stepping.current = true;
    },
    onKeyUp: () => {
      if (!stepping.current) return;
      stepping.current = false;
      end();
    },
    onBlur: () => {
      if (!stepping.current) return;
      stepping.current = false;
      end();
    },
  };
}

type SliderProps = { hsv: Hsv; label: string; onLive: (hsv: Hsv) => void; onSettle: (hsv: Hsv) => void };

function SvSquare({ hsv, label, onLive, onSettle }: SliderProps) {
  // The latest colour, for the end of a gesture (the props of the render the gesture began in are stale).
  const last = useRef(hsv);
  const move = (next: Hsv) => {
    last.current = next;
    onLive(next);
  };
  const drag = useDrag(
    (x, y) => move({ h: hsv.h, s: x, v: 1 - y }),
    () => onSettle(last.current),
  );
  const keys = useKeySteps(
    (key, big) => {
      const d = big ? 0.1 : 0.01;
      const at = hsv;
      if (key === "ArrowRight") move({ ...at, s: clamp01(at.s + d) });
      else if (key === "ArrowLeft") move({ ...at, s: clamp01(at.s - d) });
      else if (key === "ArrowUp") move({ ...at, v: clamp01(at.v + d) });
      else if (key === "ArrowDown") move({ ...at, v: clamp01(at.v - d) });
      else return false;
      return true;
    },
    () => onSettle(last.current),
  );
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`${label} - רוויה ובהירות`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(hsv.s * 100)}
      aria-valuetext={`רוויה ${Math.round(hsv.s * 100)}%, בהירות ${Math.round(hsv.v * 100)}%`}
      {...drag}
      {...keys}
      className="relative h-32 w-full cursor-crosshair touch-none rounded-sm border border-inset-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      style={{
        backgroundColor: hsvToHex({ h: hsv.h, s: 1, v: 1 }),
        backgroundImage: "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
      }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas shadow-[0_0_0_1px_rgb(0_0_0/0.35)]"
        style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hsvToHex(hsv) }}
      />
    </div>
  );
}

function HueBar({ hsv, label, onLive, onSettle }: SliderProps) {
  const last = useRef(hsv);
  const move = (next: Hsv) => {
    last.current = next;
    onLive(next);
  };
  const drag = useDrag(
    (x) => move({ ...hsv, h: Math.min(359.9, x * 360) }),
    () => onSettle(last.current),
  );
  const keys = useKeySteps(
    (key, big) => {
      const d = big ? 15 : 1;
      const h = hsv.h;
      if (key === "ArrowRight" || key === "ArrowUp") move({ ...hsv, h: Math.min(359.9, h + d) });
      else if (key === "ArrowLeft" || key === "ArrowDown") move({ ...hsv, h: Math.max(0, h - d) });
      else return false;
      return true;
    },
    () => onSettle(last.current),
  );
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`${label} - גוון`}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(hsv.h)}
      {...drag}
      {...keys}
      className="relative h-3 w-full cursor-pointer touch-none rounded-pill border border-inset-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      style={{ backgroundImage: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas shadow-[0_0_0_1px_rgb(0_0_0/0.35)]"
        style={{ left: `${(hsv.h / 360) * 100}%`, background: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }}
      />
    </div>
  );
}

/** The exact colour: the hex (also takes "rgb(…)" or "1,2,3" pasted in), R/G/B, and the eyedropper. */
/** `hex` is what the fields show; `committed` the host's own value (undefined while nothing is set, when
 *  `hex` is only the placeholder colour) — typing the placeholder itself must still pick it. */
function ExactFields({
  hex,
  committed,
  label,
  onPick,
}: {
  hex: string;
  committed: string | null | undefined;
  label: string;
  onPick: (hex: string) => void;
}) {
  const [text, setText] = useState<string | null>(null); // null = not being typed in: show `hex`
  const rgb = hexToRgb(hex)!;
  const canDrop = useSyncExternalStore(noopSubscribe, hasEyeDropper, () => false);
  const take = () => {
    if (text === null) return;
    const parsed = parseColourText(text);
    setText(null);
    if (parsed && parsed !== committed) onPick(parsed);
  };
  const channel = (k: "r" | "g" | "b", name: string) => (
    <NumberField
      label={k.toUpperCase()}
      aria-label={`${label} - ${name}`}
      size="sm"
      decimals={0}
      min={0}
      max={255}
      commitOnBlur
      value={rgb[k]}
      onChange={(n) => onPick(rgbToHex({ ...rgb, [k]: n }))}
      className="w-11"
    />
  );
  const drop = async () => {
    try {
      const picker = new (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper();
      const { sRGBHex } = await picker.open();
      const parsed = parseColourText(sRGBHex);
      if (parsed) onPick(parsed);
    } catch {
      // Escape in the eyedropper is a cancel, not an error
    }
  };
  return (
    <div className="flex items-end gap-1.5">
      <label className="min-w-0 flex-1">
        <span className="mb-1 block text-xs font-medium text-ink-soft">קוד</span>
        <input
          type="text"
          dir="ltr"
          value={text ?? hex.toUpperCase()}
          onFocus={(e) => {
            setText(hex.toUpperCase());
            e.currentTarget.select();
          }}
          onChange={(e) => setText(e.target.value)}
          onBlur={take}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              take();
            }
          }}
          aria-label={`${label} - קוד hex`}
          className={`${controlClassName} h-7 w-full px-2 text-start text-xs nums`}
        />
      </label>
      {/* R G B read left to right like the code beside them. */}
      <div dir="ltr" className="flex gap-1">
        {channel("r", "אדום (R)")}
        {channel("g", "ירוק (G)")}
        {channel("b", "כחול (B)")}
      </div>
      {canDrop && (
        <button
          type="button"
          onClick={() => void drop()}
          aria-label="דגימת צבע מהמסך"
          title="דגימת צבע מהמסך"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-muted transition-colors hover:bg-accent-tint hover:text-accent-hover"
        >
          <Pipette className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      )}
    </div>
  );
}

// ── The popover: a swatch that opens the panel ──────────────────────────────────────────────────

/** A colour control's trigger + panel. By default the trigger is a small swatch square of `value`
 *  (a checkerboard when unset); `children` draws another (the strand card's "אחר…" pill), with
 *  `triggerClassName` as the button's whole class. */
export function ColourPopover({
  label,
  value,
  onChange,
  onLive,
  onCommit,
  extraTab,
  children,
  triggerClassName,
  triggerLabel,
  disabled,
  swatchClassName = "h-6 w-6",
}: ColourPickerProps & {
  /** Custom trigger content; absent = the swatch square. */
  children?: ReactNode;
  triggerClassName?: string;
  /** The trigger's accessible name when it is not the panel's title. */
  triggerLabel?: string;
  disabled?: boolean;
  /** The default swatch's size. */
  swatchClassName?: string;
}) {
  const shown = normaliseHex(value);
  return (
    <Popover
      label={label}
      icon={Palette}
      trigger="custom"
      side="auto"
      disabled={disabled}
      triggerLabel={triggerLabel}
      panelClassName="w-[296px]"
      pillClassName={
        triggerClassName ??
        "shrink-0 rounded-sm transition-shadow hover:ring-2 hover:ring-accent-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40 aria-expanded:ring-2 aria-expanded:ring-accent"
      }
      leading={children ?? <span aria-hidden className={`block rounded-sm border border-border ${swatchClassName}`} style={shown ? { background: shown } : UNSET_SWATCH} />}
    >
      <ColourPicker value={value} label={label} onChange={onChange} onLive={onLive} onCommit={onCommit} extraTab={extraTab} />
    </Popover>
  );
}
