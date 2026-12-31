"use client";

// The event details form's people (lib/events/people.ts): the CLIENTS — name · phone · ת.ז · email, as many
// as the event has (the couple, the parents paying) — and the CONTACTS — name · role · phone, anyone
// else to call (אמא של הכלה, the producer). Rows, a bin on each, a quiet "+" under each list. A ת.ז
// is optional here; it is asked for when a הזמנה or a קבלה is issued (lib/billing missingFields).
import { Plus, Trash2 } from "lucide-react";
import { ROLE_SUGGESTIONS, type EventContact, type EventPerson } from "@/lib/events/people";
import { ComboField } from "./combo-field";
import { TextField } from "./text-field";

const newId = () => crypto.randomUUID();

/** A blank client row — what a new event opens with. */
export const blankClient = (): EventPerson => ({ id: newId(), name: "" });

function AddRow({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-accent transition-colors hover:text-accent-hover"
    >
      <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
      {children}
    </button>
  );
}

function RemoveRow({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="mb-1 shrink-0 self-end rounded-sm p-1.5 text-muted transition-colors hover:bg-alert-tint hover:text-alert-ink"
    >
      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
    </button>
  );
}

/** The clients: one row each — name · phone, and under them ת.ז · כתובת · מייל. The last row is never removed
 *  below one. The second line wears VISIBLE labels: a filled address looks like any other text, and a
 *  placeholder is gone the moment it is typed over (the name and phone are known by their values).
 *
 *  THE ADDRESS SITS BESIDE THE FIRST CLIENT'S ת.ז (EVE-138): the two are what a הזמנה and a קבלה ask
 *  for together (lib/billing missingFields), so they are one line. The address is the EVENT's billing
 *  address, not a person's — it is passed in, and drawn once, on the first client's row only. */
export function ClientRows({
  value,
  onChange,
  autoFocus,
  address,
}: {
  value: EventPerson[];
  onChange: (next: EventPerson[]) => void;
  autoFocus?: boolean;
  address?: { value: string; onChange: (next: string) => void };
}) {
  const set = (id: string, patch: Partial<EventPerson>) => onChange(value.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  return (
    // gap-3 between clients against gap-2 inside one: a client is two lines now, and the rows of the
    // next must not read as a continuation of the last.
    <div className="flex flex-col gap-3">
      {value.map((p, i) => (
        <div key={p.id} className="flex items-end gap-2">
          {/* One column on a phone, two from `sm` (tablet and up): name · phone, then ת.ז · כתובת. */}
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
            <TextField aria-label={`שם - לקוח/ה ${i + 1}`} value={p.name} onChange={(name) => set(p.id, { name })} placeholder={i === 0 ? "נועה" : "איתי"} autoFocus={autoFocus && i === 0} />
            <TextField aria-label={`טלפון - לקוח/ה ${i + 1}`} type="tel" dir="ltr" value={p.phone ?? ""} onChange={(phone) => set(p.id, { phone })} placeholder="052-0000000" className="text-end" />
            <TextField label="ת.ז" aria-label={`ת.ז - לקוח/ה ${i + 1}`} dir="ltr" value={p.idNumber ?? ""} onChange={(idNumber) => set(p.id, { idNumber })} placeholder="ת.ז" className="text-end" />
            {i === 0 && address && <TextField label="כתובת לחיוב" aria-label="כתובת לחיוב" value={address.value} onChange={address.onChange} placeholder="כתובת - רחוב, עיר" />}
            <TextField label="מייל" aria-label={`מייל - לקוח/ה ${i + 1}`} type="email" dir="ltr" value={p.email ?? ""} onChange={(email) => set(p.id, { email })} placeholder="name@example.com" className="text-end" wrapperClassName={i === 0 && address ? "sm:col-span-2" : ""} />
          </div>
          {value.length > 1 && <RemoveRow label={`הסרת לקוח/ה ${i + 1}`} onClick={() => onChange(value.filter((x) => x.id !== p.id))} />}
        </div>
      ))}
      <AddRow onClick={() => onChange([...value, { id: newId(), name: "" }])}>לקוח/ה נוסף/ת</AddRow>
    </div>
  );
}

/** The contacts: one row each, name · role · phone — none at all is the common case. */
export function ContactRows({ value, onChange }: { value: EventContact[]; onChange: (next: EventContact[]) => void }) {
  const set = (id: string, patch: Partial<EventContact>) => onChange(value.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const roles = ROLE_SUGGESTIONS.map((r) => ({ value: r }));
  return (
    <div className="flex flex-col gap-2">
      {value.map((c, i) => (
        <div key={c.id} className="flex items-end gap-2">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,1fr)]">
            <TextField aria-label={`שם - איש קשר ${i + 1}`} value={c.name} onChange={(name) => set(c.id, { name })} placeholder="רונית" autoFocus={i === value.length - 1 && !c.name && !c.phone} />
            <ComboField aria-label={`תפקיד - איש קשר ${i + 1}`} value={c.role ?? ""} onChange={(role) => set(c.id, { role })} options={roles} placeholder="אמא של הכלה" />
            <TextField aria-label={`טלפון - איש קשר ${i + 1}`} type="tel" dir="ltr" value={c.phone ?? ""} onChange={(phone) => set(c.id, { phone })} placeholder="052-0000000" className="text-end" />
          </div>
          <RemoveRow label={`הסרת איש קשר ${i + 1}`} onClick={() => onChange(value.filter((x) => x.id !== c.id))} />
        </div>
      ))}
      <AddRow onClick={() => onChange([...value, { id: newId(), name: "" }])}>איש קשר</AddRow>
    </div>
  );
}
