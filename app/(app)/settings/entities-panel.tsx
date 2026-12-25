"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Landmark, Pencil, Plus, Trash2 } from "lucide-react";
import type { LegalEntity, LegalEntityInput } from "@/lib/billing/entities";
import { deleteLegalEntity, saveLegalEntity, setVenueEntity } from "@/lib/billing/entity-actions";
import { VAT_STATUSES, VAT_STATUS_LABEL, type VatStatus } from "@/lib/billing/types";
import { useVenues } from "@/lib/venues/use-venues";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ImageField } from "@/components/image-field";
import { Menu } from "@/components/menu";
import { MODAL_CLASS, ModalFooter, ModalHeader, ModalStatus } from "@/components/modal-frame";
import { Segmented } from "@/components/segmented";
import { Select } from "@/components/select";
import { TextField } from "@/components/text-field";
import { Panel, Row } from "./ui";

// ישויות משפטיות (EVE-136) — the identities other than the business's own that it issues documents
// under, and which venue's events go under which (lib/billing/entities.ts). Two panels:
//
//   ישויות משפטיות   the list, each with its type, number and how many venues it bills; add, edit,
//                    remove (only while no document was numbered under it — the server refuses).
//   לפי מתחם         every venue on the business's list, owned or shared, with the entity its events
//                    are billed under — "פרטי העסק" by default.
//
// Owner-only to change (the server enforces it — an entity carries the bank account a payment request
// sends the client to); a designer reads both panels.
const STATUSES = VAT_STATUSES.map((s) => [s, VAT_STATUS_LABEL[s]] as const);
const OWN = "";

export function EntitiesPanels({ entities, onEntities, owner }: { entities: LegalEntity[]; onEntities: (next: LegalEntity[]) => void; owner: boolean }) {
  const { venues } = useVenues();
  const [editing, setEditing] = useState<LegalEntity | "new" | null>(null);
  const [removing, setRemoving] = useState<LegalEntity | null>(null);
  const [error, setError] = useState<string | null>(null);

  const entityOfVenue = (venueId: string) => entities.find((e) => e.venueIds.includes(venueId))?.id ?? OWN;
  const options = [{ value: OWN, label: "פרטי העסק" }, ...entities.map((e) => ({ value: e.id, label: e.name }))];

  return (
    <>
      <Panel
        title="ישויות משפטיות"
        hint="עסק שפועל גם כשותפות או כחברה נפרדת מוסיף כאן כל ישות. מסמכים של אירוע במתחם שמשויך לישות יופקו בשמה, במספר שלה ובסדרת מספור משלה."
        action={
          owner && (
            <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              הוספת ישות
            </Button>
          )
        }
      >
        <div className="max-w-3xl">
          {entities.length === 0 ? (
            <p className="text-[13px] leading-relaxed text-ink-soft">אין ישויות נוספות - כל המסמכים מופקים בפרטי העסק.</p>
          ) : (
            entities.map((e) => (
              <Row key={e.id}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{e.name}</span>
                  <span className="nums block text-xs text-muted">
                    {VAT_STATUS_LABEL[e.vatStatus]} · {e.number}
                    {e.venueIds.length > 0 && ` · ${e.venueIds.length === 1 ? "מתחם אחד" : `${e.venueIds.length} מתחמים`}`}
                  </span>
                </span>
                {owner && (
                  <Menu
                    label={`פעולות - ${e.name}`}
                    items={[
                      { label: "עריכה", icon: Pencil, onSelect: () => setEditing(e) },
                      { label: "מחיקה", icon: Trash2, danger: true, separated: true, onSelect: () => setRemoving(e) },
                    ]}
                  />
                )}
              </Row>
            ))
          )}
        </div>
      </Panel>

      {entities.length > 0 && (
        <Panel title="ישות לפי מתחם" hint="באיזה שם יופקו המסמכים של אירועים בכל מתחם. השינוי חל על מסמכים חדשים בלבד; אירוע שכבר הופקה לו הזמנה ממשיך בשם שבו הופקה.">
          <div className="max-w-3xl">
            {venues.length === 0 && <p className="text-[13px] text-ink-soft">אין עדיין מתחמים ברשימה.</p>}
            {venues.map((v) => (
              <Row key={v.id}>
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{v.name}</span>
                {owner ? (
                  <Select
                    aria-label={`הישות של ${v.name}`}
                    value={entityOfVenue(v.id)}
                    options={options}
                    className="w-56"
                    onChange={async (value) => {
                      setError(null);
                      try {
                        onEntities(await setVenueEntity(v.id, value || null));
                      } catch {
                        setError("השינוי לא נשמר. נסו שוב.");
                      }
                    }}
                  />
                ) : (
                  <span className="text-sm text-ink-soft">{options.find((o) => o.value === entityOfVenue(v.id))?.label}</span>
                )}
              </Row>
            ))}
            {error && (
              <p role="status" className="mt-3 text-xs font-medium text-alert-ink">
                {error}
              </p>
            )}
          </div>
        </Panel>
      )}

      {editing && (
        <EntityDialog
          entity={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            onEntities(next);
            setEditing(null);
          }}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        title={`למחוק את ${removing?.name ?? ""}?`}
        body="המתחמים שלה יחזרו להפיק מסמכים בפרטי העסק. ישות שכבר הופקו בשמה מסמכים נשמרת עם הספרים שלה ואי אפשר למחוק אותה."
        confirmLabel="מחיקה"
        confirmIcon={Trash2}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          const target = removing;
          setRemoving(null);
          if (!target) return;
          setError(null);
          const out = await deleteLegalEntity(target.id).catch(() => ({ error: "המחיקה לא הצליחה. נסו שוב." }));
          if ("error" in out) setError(out.error);
          else onEntities(out);
        }}
      />
      {error && !entities.length && (
        <p role="status" className="text-xs font-medium text-alert-ink">
          {error}
        </p>
      )}
    </>
  );
}

const EMPTY: LegalEntityInput = { name: "", vatStatus: "partnership", number: "", address: "", phone: "", email: "", bankDetails: "" };

function EntityDialog({ entity, onClose, onSaved }: { entity: LegalEntity | null; onClose: () => void; onSaved: (next: LegalEntity[]) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<LegalEntityInput>(() => (entity ? { ...entity } : EMPTY));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patch = (p: Partial<LegalEntityInput>) => setDraft((d) => ({ ...d, ...p }));

  useEffect(() => {
    const d = ref.current;
    if (!d || d.open) return;
    d.showModal();
    // The name first — showModal() would put focus on the ✕.
    d.querySelector<HTMLInputElement>("input")?.focus();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    const out = await saveLegalEntity(entity?.id ?? null, draft).catch(() => ({ error: "השמירה לא הצליחה. נסו שוב." }));
    setBusy(false);
    if ("error" in out) setError(out.error);
    else onSaved(out);
  };

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="entity-dialog-title"
      className={MODAL_CLASS}
    >
      <form onSubmit={submit} className="w-[min(92vw,34rem)] text-right" noValidate>
        <ModalHeader
          tile={<Landmark className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          titleId="entity-dialog-title"
          title={entity ? entity.name : "ישות משפטית חדשה"}
          facts="השם, המספר והכתובת מודפסים על כל מסמך שיופק בשמה"
          onClose={busy ? undefined : onClose}
        />
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 px-5 pb-5 pt-[18px]">
          <TextField label="שם הישות" value={draft.name} onChange={(name) => patch({ name })} placeholder="אמרה אירועים - שותפות רשומה" wrapperClassName="col-span-2" />
          <div className="col-span-2">
            <Segmented<VatStatus> label="סוג" value={draft.vatStatus} options={STATUSES} onChange={(vatStatus) => patch({ vatStatus })} />
          </div>
          <TextField label="ע.מ / ח.פ / מספר שותפות" dir="ltr" value={draft.number} onChange={(number) => patch({ number })} className="nums text-end" />
          <TextField label="כתובת" value={draft.address} onChange={(address) => patch({ address })} />
          <TextField label="טלפון" type="tel" dir="ltr" value={draft.phone} onChange={(phone) => patch({ phone })} placeholder="ריק = של העסק" className="text-end" />
          <TextField label="דוא״ל" type="email" dir="ltr" value={draft.email} onChange={(email) => patch({ email })} placeholder="ריק = של העסק" className="text-end" />
          <TextField
            label="פרטי חשבון בנק"
            multiline
            rows={2}
            value={draft.bankDetails}
            onChange={(bankDetails) => patch({ bankDetails })}
            placeholder="בנק · סניף · מספר חשבון · שם המוטב"
            wrapperClassName="col-span-2"
          />
          <ImageField label="לוגו" hint="ריק = הלוגו של העסק" value={draft.logoUrl} onChange={(logoUrl) => patch({ logoUrl })} kind="logo" className="h-20 w-40" />
          <p className="self-end text-[12px] leading-relaxed text-muted">פרטי הבנק אינם נלקחים מהעסק: דרישת תשלום של ישות מפנה רק לחשבון שלה.</p>
        </div>
        <ModalFooter>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? "שומרים…" : "שמירה"}
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose} disabled={busy}>
            ביטול
          </Button>
          {error && <ModalStatus tone="alert">{error}</ModalStatus>}
        </ModalFooter>
      </form>
    </dialog>
  );
}
