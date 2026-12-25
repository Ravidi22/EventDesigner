"use client";
// "שמירה בספרייה" (part shapes Plan 8): an outline button on a card that opens a small panel — a name,
// prefilled and selected, then "שמירה" and "ביטול". Enter saves; Escape closes the panel (Popover
// takes it in the capture phase and preventDefaults it, so the editor around it stays open — the
// editor's Escape rule). On success the panel closes and a polite live line says "נשמר בספרייה"; a
// refusal stays in the panel, under the field, in the server's own words.
//
// ⚠ The editor sits inside the product drawer's <form>: Enter in the field is preventDefaulted, or the
// browser's implicit submission would send the drawer's form. No <form> here for the same reason.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { BookmarkPlus } from "lucide-react";
import { Button, buttonClassName } from "@/components/button";
import { Popover } from "@/components/popover";
import { TextField } from "@/components/text-field";
import { Tooltip } from "@/components/tooltip";

// Button's `outline` at `sm` (components/button.tsx), worn by Popover's pill trigger — the panel is
// Popover's, so the button that opens it has to be too.
const OUTLINE_SM = `${buttonClassName("outline", "sm")} shrink-0 whitespace-nowrap`;

const SAVED = "נשמר בספרייה";

export function SaveToLibrary({
  label,
  defaultName,
  disabled,
  onSave,
}: {
  /** The button's words — "שמירת הגימור"; "שמירה בספרייה" by default. */
  label?: string;
  /** The name offered, selected so typing replaces it. */
  defaultName: string;
  /** Why it cannot be saved now — disables the button, and is its tooltip. */
  disabled?: string;
  onSave: (name: string) => Promise<true | string>;
}) {
  const text = label ?? "שמירה בספרייה";
  // The live line's words. Cleared when the panel opens again, so a second save is announced again.
  const [said, setSaid] = useState("");
  const whyId = useId();

  return (
    <div>
      {disabled ? (
        // NOT `disabled`: a disabled button leaves the tab order, and the reason would reach only a mouse.
        // `aria-disabled` keeps it focusable (the tooltip opens on keyboard focus) with no action, and
        // the reason is its permanent description (`describe={false}`: the tooltip would say it twice).
        <Tooltip label={disabled} describe={false}>
          <Button variant="outline" size="sm" aria-disabled="true" aria-describedby={whyId} className="cursor-not-allowed opacity-50 aria-disabled:hover:bg-transparent">
            {text}
          </Button>
        </Tooltip>
      ) : (
        <Popover
          label={text}
          icon={BookmarkPlus}
          trigger="pill"
          triggerIcon={false}
          pillClassName={OUTLINE_SM}
          side="beside"
          onOpenChange={(open) => {
            if (open) setSaid("");
          }}
        >
          {(close) => (
            <SaveForm
              defaultName={defaultName}
              onSave={onSave}
              onCancel={close}
              onSaved={() => {
                close();
                setSaid(SAVED);
              }}
              onLate={(answer) => setSaid(answer === true ? SAVED : `לא נשמר בספרייה: ${answer}`)}
            />
          )}
        </Popover>
      )}
      {disabled && (
        <span id={whyId} className="sr-only">
          {disabled}
        </span>
      )}
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </div>
  );
}

function SaveForm({
  defaultName,
  onSave,
  onCancel,
  onSaved,
  onLate,
}: {
  defaultName: string;
  onSave: (name: string) => Promise<true | string>;
  onCancel: () => void;
  onSaved: () => void;
  /** The answer to a save that came back after the panel was dismissed (a press outside, Escape): no
   *  panel to close or to show it in, and the focus is wherever the person went — only the live line. */
  onLate: (answer: true | string) => void;
}) {
  const [name, setName] = useState(defaultName);
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Two Enters in one tick both read `busy` as false: the ref is what makes it one call.
  const pending = useRef(false);
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  // The field takes the focus with its name selected. A frame later: Popover focuses its own panel in
  // an effect that runs AFTER this one (a parent's effects follow its children's).
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const input = box.current?.querySelector("input");
      input?.focus();
      input?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const submit = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setWhy(null);
    const answer = await onSave(name);
    pending.current = false;
    if (!shown.current) return onLate(answer);
    setBusy(false);
    if (answer === true) onSaved();
    else setWhy(answer);
  };

  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault(); // see the note at the top: the drawer's <form> is around this
    void submit();
  };

  return (
    <div className="flex flex-col gap-3">
      <div ref={box} onKeyDown={onKeys}>
        <TextField label="שם" value={name} onChange={setName} error={!!why} />
        {why && (
          <p role="alert" className="mt-1.5 text-[13px] font-medium text-alert-ink">
            {why}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="primary" className="flex-1" disabled={busy} onClick={() => void submit()}>
          שמירה
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>
          ביטול
        </Button>
      </div>
    </div>
  );
}
