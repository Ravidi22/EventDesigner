"use client";
// The disable question (EVE-41, the DisableConfirm board): one person, or every person of a business
// (disabling a business is disabling each of its people, DECIDE 4a). ביטול is the filled answer and
// "השבתה" alert-ink text (ConfirmDialog's destructive layout). The reason is the operator's own note:
// it is written only to users.disabled_reason, read only here in /admin, never sent.
import { useState } from "react";
import { Ban } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { TextField } from "@/components/text-field";
import { disablePerson } from "@/lib/admin/actions";
import type { PersonRow } from "@/lib/admin/types";

export type DisableTarget = { kind: "person"; person: PersonRow } | { kind: "business"; name: string; people: PersonRow[] };

/** Disables each person in turn; `onDone` hears how many went through and the first refusal, if any. */
export function DisableDialog({ target, onClose, onDone }: { target: DisableTarget | null; onClose: () => void; onDone: (outcome: { done: number; error: string | null }) => void }) {
  const [reason, setReason] = useState("");
  const people = !target ? [] : target.kind === "person" ? [target.person] : target.people;
  const one = target?.kind === "person" ? target.person : null;
  const business = one?.business?.name ?? (target?.kind === "business" ? target.name : null);
  // Said for one person only: disabling a whole business stops it whoever its owners are.
  const onlyOwner = !!one?.onlyOwner;

  const confirm = async () => {
    const note = reason;
    setReason("");
    onClose();
    let done = 0;
    let error: string | null = null;
    for (const p of people) {
      try {
        const r = await disablePerson({ userId: p.id, reason: note });
        if ("error" in r) error ??= r.error;
        else done++;
      } catch {
        error ??= "לא ניתן להשבית כרגע. נסו שוב.";
      }
    }
    onDone({ done, error });
  };

  return (
    <ConfirmDialog
      open={!!target}
      icon={Ban}
      title={one ? `להשבית את החשבון של ${one.name || one.email}?` : `להשבית את כל ${people.length} האנשים ב${business ?? "עסק"}?`}
      body={
        <>
          <p>
            {one ? "החשבון יתנותק מכל מכשיר" : "כל אחד מהם יתנותק מכל מכשיר"}, וכניסה חדשה תיענה ב&quot;החשבון הושבת. לפרטים פנו לתמיכה&quot;. גם חיבורי ה־AI
            {one ? " של החשבון" : " שלהם"} ינותקו.
          </p>
          <div className="flex flex-col gap-1 rounded-md border border-inset-border bg-inset px-3.5 py-3">
            <b className="font-semibold text-ink">שום דבר לא נמחק</b>
            <span>
              {business ? `העסק "${business}", האירועים והקטלוג נשארים כמו שהם.` : "האירועים שלהם והקטלוג נשארים כמו שהם."} אפשר להחזיר בכל עת.
            </span>
          </div>
          {onlyOwner && <p className="text-[13px]">לעסק אין בעלים נוסף, ולכן העסק כולו ייעצר עד שהחשבון יוחזר.</p>}
          <p className="text-[13px]">נרשם ביומן הפעולות של העסק, בשם צוות Eve.</p>
          <TextField label="סיבה (נראית רק כאן, לא נשלחת)" value={reason} onChange={setReason} placeholder="למשל: הרשמה כפולה" />
        </>
      }
      confirmLabel={one ? "השבתת החשבון" : "השבתת כולם"}
      onConfirm={confirm}
      onClose={() => {
        setReason("");
        onClose();
      }}
    />
  );
}
