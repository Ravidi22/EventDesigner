"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, MailWarning } from "lucide-react";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { Skeleton } from "@/components/skeleton";
import { Switch } from "@/components/toggle";
import { useViewOnly } from "@/components/view-only";
import { fetchClientMessages, setClientMessage, type ClientMessagesView } from "@/lib/client-messages/actions";
import { CLIENT_MESSAGES, type ClientMessageKind } from "@/lib/client-messages/rules";
import { Note, Panel, SavedFlag, ViewOnlyFlag } from "./ui";

// הודעות ללקוחות (EVE-233): what Eve mails a studio's clients by itself. Every message has its own switch, all
// OFF until the OWNER turns one on, and shows the mail a client would get. A designer reads it.
export function ClientMessagesSection({ owner }: { owner: boolean }) {
  const [view, setView] = useState<ClientMessagesView | null>(null);
  const [failed, setFailed] = useState(false);
  const [refused, setRefused] = useState(false);
  const [saved, setSaved] = useState(false);
  const [shown, setShown] = useState<ClientMessageKind | null>(null);
  const viewOnly = useViewOnly();
  const flash = useRef<ReturnType<typeof setTimeout>>(undefined);
  const typing = useRef<{ timer: ReturnType<typeof setTimeout>; kind: ClientMessageKind; days: number } | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    let live = true;
    fetchClientMessages().then(
      (v) => live && setView(v),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      clearTimeout(flash.current);
      // Days still waiting out their pause are sent, not lost, when the section closes.
      if (typing.current) {
        clearTimeout(typing.current.timer);
        void setClientMessage(typing.current.kind, { days: typing.current.days }).catch(() => {});
      }
    };
  }, []);

  const change = (kind: ClientMessageKind, to: { on?: boolean; days?: number }) => {
    if (!view || !owner) return;
    if (viewOnly.active) return viewOnly.refused();
    const before = view.rules;
    setRefused(false);
    setView({ ...view, rules: { ...view.rules, [kind]: { ...view.rules[kind], ...to } } });
    const press = ++latest.current;
    const send = () => {
      setClientMessage(kind, to).then(
        (rules) => {
          // Only the answer to the latest press is shown.
          if (press !== latest.current) return;
          setView((v) => v && { ...v, rules });
          setSaved(true);
          clearTimeout(flash.current);
          flash.current = setTimeout(() => setSaved(false), 1600);
        },
        () => {
          setView((v) => v && { ...v, rules: { ...v.rules, [kind]: before[kind] } });
          setRefused(true);
        },
      );
    };
    if (to.days === undefined) return send();
    // Another message's days, typed a moment ago, go first.
    if (typing.current) {
      clearTimeout(typing.current.timer);
      if (typing.current.kind !== kind) void setClientMessage(typing.current.kind, { days: typing.current.days }).catch(() => setRefused(true));
    }
    typing.current = {
      kind,
      days: to.days,
      timer: setTimeout(() => {
        typing.current = null;
        send();
      }, 600),
    };
  };

  return (
    <Panel
      title="הודעות אוטומטיות ללקוחות"
      hint="מיילים ש־Eve שולחת ללקוחות בשם הסטודיו, בלי שתצטרכו לזכור. הכול כבוי עד שמפעילים."
      action={owner ? <SavedFlag shown={saved} /> : <ViewOnlyFlag />}
    >
      <div className="max-w-2xl space-y-3">
        {failed && <Note>לא הצלחנו לטעון את ההגדרות. נסו לרענן את הדף.</Note>}
        {refused && <Note icon={<MailWarning className="h-4 w-4" strokeWidth={1.8} />}>השינוי לא נשמר. נסו שוב.</Note>}
        {!view && !failed && CLIENT_MESSAGES.map((m) => <Skeleton key={m.kind} className="h-24 w-full" />)}
        {view && !view.sending && (
          <Note icon={<MailWarning className="h-4 w-4" strokeWidth={1.8} />}>השליחה עוד לא מופעלת ב־Eve. אפשר לבחור כבר עכשיו, ובינתיים שום מייל לא יוצא.</Note>
        )}
        {view &&
          CLIENT_MESSAGES.map((m) => {
            const rule = view.rules[m.kind];
            const open = shown === m.kind;
            return (
              <div key={m.kind} className="rounded-lg border border-border-soft">
                <div className="flex items-start gap-3 px-4 pt-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-ink">{m.label}</div>
                    <div className="mt-0.5 text-[13px] leading-snug text-muted">{m.hint}</div>
                  </div>
                  <Switch checked={rule.on} onChange={(on) => change(m.kind, { on })} label={m.label} disabled={!owner} className="mt-0.5" />
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 px-4 pb-3 pt-2.5">
                  <NumberField
                    value={rule.days}
                    onChange={(days) => change(m.kind, { days })}
                    min={m.min}
                    max={m.max}
                    decimals={0}
                    disabled={!owner}
                    aria-label={`${m.label}: ${m.unit}`}
                    wrapperClassName="w-[60px] shrink-0"
                    className="text-center"
                  />
                  <span className="text-[13px] text-ink-soft">{m.unit}</span>
                  <Button variant="ghost" size="sm" className="ms-auto" aria-expanded={open} onClick={() => setShown(open ? null : m.kind)}>
                    <Eye className="h-[15px] w-[15px]" strokeWidth={2} />
                    {open ? "הסתרת המייל" : "איך זה נראה ללקוח"}
                  </Button>
                </div>
                {open && (
                  <div className="border-t border-border-soft p-4">
                    <p className="mb-2.5 text-[13px] text-ink-soft">
                      נושא: <span className="font-semibold text-ink">{view.samples[m.kind].subject}</span>
                    </p>
                    {/* The mail itself, for looking at: no script runs in it and its button leads nowhere. */}
                    <iframe title={`${m.label} - דוגמה`} sandbox="" srcDoc={view.samples[m.kind].html} className="pointer-events-none h-[520px] w-full rounded-md border border-border-soft" />
                  </div>
                )}
              </div>
            );
          })}
        {view && (
          <Note>
            <ul className="list-disc space-y-1 ps-4">
              <li>כל הודעה נשלחת פעם אחת, בבוקר, ולא בשבת ובחג.</li>
              <li>הפעלה חלה מהיום והלאה. על הצעות ואירועים שהמועד שלהם כבר עבר לא יישלח כלום.</li>
              <li>אפשר לעצור את ההודעות לאירוע אחד בכרטיס האירוע.</li>
              {view.replyTo && (
                <li>
                  תשובה של לקוח מגיעה אל <span dir="ltr">{view.replyTo}</span>.
                </li>
              )}
            </ul>
          </Note>
        )}
      </div>
    </Panel>
  );
}
