"use client";
// "שמירה בספרייה" (part shapes Plan 8): an outline button on a card that opens a small panel — a name,
// prefilled and selected, then "שמירה" and "ביטול". Enter saves; Escape closes the panel (Popover
// takes it in the capture phase and preventDefaults it, so the editor around it stays open — the
// editor's Escape rule). On success the panel closes and a polite live line says "נשמר בספרייה"; a
// refusal stays in the panel, under the field, in the server's own words.
//
// ⚠ The editor sits inside the product drawer's <form>: Enter in the field is preventDefaulted, or the
// browser's implicit submission would send the drawer's form. No <form> here for the same reason.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { BookmarkPlus } from "lucide-react";
import { Button } from "@/components/button";
import { Popover } from "@/components/popover";
import { TextField } from "@/components/text-field";
import { Tooltip } from "@/components/tooltip";

// Button's `outline` at `sm` (components/button.tsx), worn by Popover's pill trigger — the panel is
// Popover's, so the button that opens it has to be too.
const OUTLINE_SM =
  "inline-flex h-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-pill border-[1.5px] border-accent-line px-4 text-[13px] font-bold text-accent transition-all hover:bg-accent-tint";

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

  return (
    <div>
      {disabled ? (
        // A disabled button takes no pointer events of its own: the span takes the hover (IconButton's way).
        <Tooltip label={disabled}>
          <span className="inline-flex cursor-not-allowed [&>button]:pointer-events-none">
            <Button variant="outline" size="sm" disabled>
              {text}
            </Button>
          </span>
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
            />
          )}
        </Popover>
      )}
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </div>
  );
}

function SaveForm({ defaultName, onSave, onCancel, onSaved }: { defaultName: string; onSave: (name: string) => Promise<true | string>; onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState(defaultName);
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Two Enters in one tick both read `busy` as false: the ref is what makes it one call.
  const pending = useRef(false);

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
