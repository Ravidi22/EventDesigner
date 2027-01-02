"use client";
// WHICH SHADE IS LOOKED AT — one pill, whatever the row has: the shade's colour and name, an arrow at each
// end to flip through the shades with the eye on the model, and the whole list under the name. Shared by the
// product's 3D dialog and the item editor's header.
//
// It replaces a chip per shade (Alik, 2027-01-02: "can we do somthing better on the shades toggles?"): ten
// shades of a chair took three rows over the picture, and in the editor the names were cut short and the
// rest waited behind "עוד N". Names and not colours alone: a frame-and-velvet row has several shades of one
// colour.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Palette } from "lucide-react";

export interface ShadeOption {
  /** null = every shade at once (the editor's "כל הגוונים"). */
  id: string | null;
  name: string;
  swatch?: string;
  /** What is special about it: a dot at its end, read out by a screen reader. */
  note?: string;
}

const STEP =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-tray hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent";

function Dot({ option }: { option: ShadeOption }) {
  if (option.id === null) return <Palette className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />;
  return (
    <span
      aria-hidden
      className={"block h-4 w-4 shrink-0 rounded-full border " + (option.swatch ? "border-ink/15" : "border-dashed border-faint")}
      style={option.swatch ? { background: option.swatch } : undefined}
    />
  );
}

export function ShadePicker({
  label,
  options,
  value,
  onChange,
  floating = false,
  className = "",
}: {
  label: string;
  options: readonly ShadeOption[];
  value: string | null;
  onChange: (id: string | null) => void;
  /** Over the 3D: it casts a shadow. */
  floating?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const at = Math.max(0, options.findIndex((o) => o.id === value));
  const shown = options[at];

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const show = () => {
    setActive(at);
    setOpen(true);
  };
  const pick = (i: number) => {
    onChange(options[i].id);
    setOpen(false);
  };
  // Round the ends: past the last shade is the first again.
  const step = (by: number) => {
    setOpen(false);
    onChange(options[(at + by + options.length) % options.length].id);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const last = options.length - 1;
    const keys: Record<string, () => void> = {
      ArrowDown: () => (open ? setActive((i) => Math.min(last, i + 1)) : show()),
      ArrowUp: () => (open ? setActive((i) => Math.max(0, i - 1)) : show()),
      Home: () => open && setActive(0),
      End: () => open && setActive(last),
      Enter: () => (open ? pick(active) : show()),
      " ": () => (open ? pick(active) : show()),
    };
    if (e.key === "Tab") return setOpen(false);
    // Escape folds the list alone: not the dialog round it, nor a selection behind it.
    if (e.key === "Escape" && open) keys.Escape = () => setOpen(false);
    const act = keys[e.key];
    if (!act) return;
    e.preventDefault();
    e.stopPropagation();
    act();
  };

  return (
    <div ref={root} className={`relative min-w-0 ${className}`}>
      <div className={"flex min-w-0 items-center rounded-full border border-border bg-surface " + (floating ? "p-1 shadow-floating" : "p-0.5")}>
        <button type="button" aria-label="הגוון הקודם" onClick={() => step(-1)} className={STEP}>
          <ChevronRight className="h-4 w-4" strokeWidth={2} aria-hidden />
        </button>
        <button
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open ? `${listId}-${active}` : undefined}
          aria-label={label}
          onClick={() => (open ? setOpen(false) : show())}
          onKeyDown={onKeyDown}
          className="flex h-8 min-w-0 items-center gap-2 rounded-full px-2 text-[13px] font-bold text-ink transition-colors hover:bg-tray focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
        >
          <Dot option={shown} />
          {/* As wide as the longest name, whichever is shown: an arrow never moves from under the pointer. */}
          <span className="grid min-w-0 max-w-[240px] text-start">
            {options.map((o) => (
              <span key={o.id ?? "all"} aria-hidden={o !== shown} className={"col-start-1 row-start-1 truncate " + (o === shown ? "" : "invisible")}>
                {o.name}
              </span>
            ))}
          </span>
          {options.some((o) => o.note) && <span aria-hidden className={"h-1.5 w-1.5 shrink-0 rounded-full bg-accent " + (shown.note ? "" : "invisible")} />}
          <ChevronDown className={"h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-150 " + (open ? "rotate-180" : "")} strokeWidth={2} aria-hidden />
        </button>
        <button type="button" aria-label="הגוון הבא" onClick={() => step(1)} className={STEP}>
          <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden />
        </button>
      </div>
      {open && (
        <div
          ref={list}
          id={listId}
          role="listbox"
          aria-label={label}
          className="scroll-slim absolute start-0 top-[calc(100%+6px)] z-40 max-h-[300px] w-max min-w-full max-w-[min(320px,80vw)] overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-lifted"
        >
          {options.map((o, i) => (
            <div
              key={o.id ?? "all"}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === at}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(i)}
              className={
                "flex cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-[13px] leading-snug " +
                (i === at ? "bg-accent-wash font-bold text-accent-deep" : i === active ? "bg-accent-tint text-ink" : "text-ink-soft")
              }
            >
              <Dot option={o} />
              <span className="min-w-0 flex-1">{o.name}</span>
              {o.note && (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent">
                  <span className="sr-only">{o.note}</span>
                </span>
              )}
              {i === at && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
