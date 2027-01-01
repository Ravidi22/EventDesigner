"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ImageOff, RotateCcw, Trash2 } from "lucide-react";
import { Button, buttonClass } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Drawer } from "@/components/drawer";
import { FadeImg } from "@/components/fade-img";
import { NumberField } from "@/components/number-field";
import { useViewOnly } from "@/components/view-only";
import { formatPrice } from "@/lib/catalog/format";
import { setActiveEventId } from "@/lib/events/storage";
import { closeInquiry, deleteInquiry, openInquiry } from "@/lib/inquiries/actions";
import { MAX_QUANTITY, UNIT_LABEL, lineTotal, type Inquiry } from "@/lib/inquiries/rules";
import { factsOf } from "./inquiries-screen";

// One inquiry, as the draft it will become: who, what they marked, a quantity Eve suggests from the guest
// count (the designer's to correct) and today's price. One press opens the event with that as its draft quote.
export function InquiryDrawer({ inquiry, onClose, onChange, onDeleted }: { inquiry: Inquiry; onClose: () => void; onChange: (i: Inquiry) => void; onDeleted: () => void }) {
  const router = useRouter();
  const viewOnly = useViewOnly();
  const [quantities, setQuantities] = useState<Record<string, number>>(() => Object.fromEntries(inquiry.lines.map((l) => [l.productId, l.quantity])));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const lines = inquiry.lines.map((l) => ({ ...l, quantity: quantities[l.productId] ?? l.quantity }));
  const total = lines.reduce((n, l) => n + lineTotal(l), 0);
  const unpriced = lines.filter((l) => l.price === null).length;

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    if (viewOnly.active) return viewOnly.refused();
    setBusy(true);
    setFailed(null);
    try {
      await work();
    } catch {
      setFailed("הפעולה לא הצליחה. נסו שוב.");
    }
    setBusy(false);
  };
  const open = () =>
    run(async () => {
      const { eventId } = await openInquiry(inquiry.id, quantities);
      onChange({ ...inquiry, eventId, closed: false });
      setActiveEventId(eventId);
      router.push("/outputs?view=quote");
    });
  const setClosed = (closed: boolean) =>
    run(async () => {
      await closeInquiry(inquiry.id, closed);
      onChange({ ...inquiry, closed });
      onClose();
    });

  return (
    <Drawer title={inquiry.name} subtitle={factsOf(inquiry) || undefined} onClose={onClose}>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        <section aria-label="יצירת קשר" className="flex flex-wrap gap-2 rounded-lg card p-4">
          <a href={`tel:${inquiry.phone.replace(/[^\d+]/g, "")}`} className={buttonClass("outline", "sm")}>
            <span dir="ltr" className="nums">{inquiry.phone}</span>
          </a>
          {inquiry.email && (
            <a href={`mailto:${inquiry.email}`} className={`${buttonClass("outline", "sm")} min-w-0 max-w-full`}>
              <span dir="ltr" className="truncate">{inquiry.email}</span>
            </a>
          )}
        </section>

        {inquiry.message && (
          <section aria-labelledby="inquiry-message" className="rounded-lg card p-4">
            <h3 id="inquiry-message" className="text-sm font-bold text-ink">במילים שלהם</h3>
            <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-ink-soft">{inquiry.message}</p>
          </section>
        )}

        <section aria-labelledby="inquiry-items" className="rounded-lg card p-4">
          <h3 id="inquiry-items" className="text-sm font-bold text-ink">מה סומן</h3>
          {lines.length === 0 ? (
            <p className="mt-1.5 text-sm text-ink-soft">לא סומנו פריטים.</p>
          ) : (
            <>
              {!inquiry.eventId && <p className="mt-1 text-[13px] leading-relaxed text-muted">הכמויות הן הצעה של Eve{inquiry.guests ? " לפי מספר האורחים" : ""}. תקנו לפני שפותחים.</p>}
              <ul className="mt-2">
                {lines.map((l) => (
                  <li key={l.productId} className="flex items-center gap-3 border-b border-border-soft py-2.5 last:border-0">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-inset text-faint">
                      {l.image ? <FadeImg src={l.image} alt="" className="h-full w-full object-contain" fallback={<ImageOff aria-hidden className="h-4 w-4" />} /> : <ImageOff aria-hidden className="h-4 w-4" strokeWidth={1.5} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug text-ink">{l.name}</span>
                      <span className="nums block text-[13px] text-muted">{l.price === null ? "ללא מחיר" : `${formatPrice(l.price)} ${UNIT_LABEL[l.unit]}`}</span>
                    </span>
                    {inquiry.eventId ? null : (
                      <NumberField aria-label={`כמות: ${l.name}`} value={l.quantity} onChange={(n) => setQuantities((q) => ({ ...q, [l.productId]: n }))} min={0} max={MAX_QUANTITY} decimals={0} className="w-[72px]" />
                    )}
                    <span className="nums w-[72px] shrink-0 text-end text-sm font-semibold text-ink">{l.price === null ? "" : formatPrice(lineTotal(l))}</span>
                  </li>
                ))}
              </ul>
              <p className="nums mt-2 flex justify-between text-sm font-bold text-ink">
                <span>סך הכול{unpriced ? `, בלי ${unpriced === 1 ? "פריט אחד שאין לו מחיר" : `${unpriced} פריטים שאין להם מחיר`}` : ""}</span>
                <span>{formatPrice(total)}</span>
              </p>
            </>
          )}
        </section>

        <div className="flex flex-wrap gap-2">
          {!inquiry.eventId && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void setClosed(!inquiry.closed)} icon={inquiry.closed ? <RotateCcw className="h-4 w-4" strokeWidth={1.8} /> : <Archive className="h-4 w-4" strokeWidth={1.8} />}>
              {inquiry.closed ? "החזרה לרשימה" : "לא רלוונטי"}
            </Button>
          )}
          <Button variant="outline" size="sm" disabled={busy} onClick={() => setDeleting(true)} icon={<Trash2 className="h-4 w-4" strokeWidth={1.8} />}>
            מחיקה
          </Button>
        </div>
      </div>

      <footer className="flex shrink-0 flex-col gap-2 border-t border-border bg-surface px-5 py-3.5">
        {failed && (
          <p role="alert" className="text-[13px] font-medium text-alert-ink">
            {failed}
          </p>
        )}
        <div className="flex justify-end">
          {inquiry.eventId ? (
            <Link href={`/dashboard?event=${inquiry.eventId}`} className={buttonClass("primary", "md")}>
              לאירוע שנפתח
            </Link>
          ) : (
            <Button disabled={busy} onClick={() => void open()}>
              {busy ? "פותח…" : lines.length ? "פתיחת אירוע עם הצעת מחיר" : "פתיחת אירוע"}
            </Button>
          )}
        </div>
      </footer>

      <ConfirmDialog
        open={deleting}
        title={`למחוק את הפנייה של ${inquiry.name}?`}
        body={inquiry.eventId ? "הפנייה תימחק לצמיתות. האירוע שנפתח ממנה נשאר." : "השם, הטלפון והפריטים שסומנו יימחקו לצמיתות."}
        confirmLabel="מחיקה"
        confirmIcon={Trash2}
        onConfirm={() => {
          setDeleting(false);
          void run(async () => {
            await deleteInquiry(inquiry.id);
            onDeleted();
          });
        }}
        onClose={() => setDeleting(false)}
      />
    </Drawer>
  );
}
