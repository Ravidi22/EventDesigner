"use client";
// The event drawer's automatic messages (EVE-233): what will be mailed to this client and when, what was, and
// the switch that stops them for this event. Not drawn where there is nothing to say (none is on).
import { useEffect, useState } from "react";
import { MailCheck } from "lucide-react";
import { FoldRow } from "@/components/fold-row";
import { SwitchRow } from "@/components/toggle";
import { useViewOnly } from "@/components/view-only";
import { fetchEventMessages, setEventMessagesStopped, type EventMessages } from "@/lib/client-messages/actions";
import { CLIENT_MESSAGES, type ClientMessageKind } from "@/lib/client-messages/rules";
import { shortDay } from "@/lib/notifications/types";

const LABEL = Object.fromEntries(CLIENT_MESSAGES.map((m) => [m.kind, m.label])) as Record<ClientMessageKind, string>;

export function ClientMessagesRow({ eventId, stamp, open, onToggle }: { eventId: string; /** Changes with the facts the plan reads. */ stamp: string; open: boolean; onToggle: () => void }) {
  const [messages, setMessages] = useState<EventMessages | null>(null);
  const [failed, setFailed] = useState(false);
  const viewOnly = useViewOnly();
  useEffect(() => {
    let live = true;
    fetchEventMessages(eventId).then(
      (m) => live && setMessages(m),
      () => live && setMessages(null),
    );
    return () => {
      live = false;
    };
  }, [eventId, stamp]);

  if (!messages) return null;
  const { stopped, next, sent, to } = messages;
  const flip = (on: boolean) => {
    if (viewOnly.active) return viewOnly.refused();
    setFailed(false);
    setMessages({ ...messages, stopped: !on });
    setEventMessagesStopped(eventId, !on).then(
      (m) => m && setMessages(m),
      () => {
        setMessages(messages);
        setFailed(true);
      },
    );
  };
  const summary = stopped ? "נעצרו" : next.length === 0 ? "נשלחו" : to.length === 0 ? "אין כתובת מייל" : `הבאה ב־${shortDay(next[0].on)}`;
  return (
    <FoldRow icon={MailCheck} title="הודעות אוטומטיות ללקוח" tone={!stopped && next.length > 0 && to.length === 0 ? "warn" : "default"} summary={<span className="nums">{summary}</span>} open={open} onToggle={onToggle}>
      <div className="space-y-3 text-[13px]">
        <ul className="space-y-1.5">
          {sent.map((m) => (
            <li key={`${m.kind}:${m.on}:${m.email}`} className="flex gap-2 text-muted">
              <span className="flex-1">{LABEL[m.kind]}</span>
              <span className="nums">נשלחה ב־{shortDay(m.on)}</span>
            </li>
          ))}
          {next.map((m) => (
            <li key={`${m.kind}:${m.on}`} className={`flex gap-2 ${stopped ? "text-faint line-through" : "text-ink"}`}>
              <span className="flex-1">{LABEL[m.kind]}</span>
              <span className="nums">{shortDay(m.on)}</span>
            </li>
          ))}
        </ul>
        {next.length > 0 && !stopped && (
          <p className="break-words text-muted">
            {to.length > 0 ? (
              <>
                אל <span dir="ltr">{to.join(", ")}</span>
              </>
            ) : (
              "אין לאן לשלוח. שתפו את האירוע עם הלקוח לפי כתובת מייל, או שלחו את ההצעה במייל."
            )}
          </p>
        )}
        <SwitchRow checked={!stopped} onChange={flip} label="לשלוח לאירוע הזה" hint="כיבוי עוצר את כל ההודעות האוטומטיות ללקוח הזה." />
        {failed && <p className="text-alert-ink">השינוי לא נשמר. נסו שוב.</p>}
      </div>
    </FoldRow>
  );
}
