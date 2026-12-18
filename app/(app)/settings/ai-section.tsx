"use client";

import { useEffect, useState, useTransition } from "react";
import { Bot, Check, Copy } from "lucide-react";
import { disconnectAi, fetchAiConnections, type AiConnection, type AiConnectionsView } from "@/lib/ai-connections/actions";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FieldGroup, Note, Panel, Row } from "./ui";

// חיבורי AI (EVE-117 step 6) — the AI apps connected to the business's catalog: who connected which,
// when, when it last worked, and נתק. The owner sees and ends everyone's; anyone else their own. The
// address to paste and a short how-to for the three everyday apps are always on the page — the list
// is empty until someone has used them.
//
// Shown to a person who may connect, and — off the beta — to whoever still has a connection to end
// (lib/ai-connections/section.ts; page.tsx decides). Then `view.open` is false and the banner says so.

const TZ = "Asia/Jerusalem";
const when = (iso: string) =>
  new Date(iso).toLocaleString("he-IL", { day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: TZ });

/** Where each app adds a connector, as of 2026-12 (spec §3; the vendors move these — the caveat under
 *  the list says so). The menu path is the apps' own English words, shown as ONE left-to-right
 *  breadcrumb: mixed into the Hebrew sentence, its parts would read in the wrong order. */
const HOW_TO: readonly { app: string; path: string; then: string; plans: string; who: string }[] = [
  { app: "Claude", path: "Settings › Connectors › Add custom connector", then: "מדביקים את הכתובת ולוחצים Connect.", plans: "Pro · Max · Team · Enterprise", who: "במנויים" },
  { app: "ChatGPT", path: "Settings › Apps & Connectors › Create", then: "מדביקים את הכתובת, בוחרים OAuth ושומרים.", plans: "Business · Enterprise · Developer mode", who: "במנויים העסקיים, ובחלק מהאישיים דרך" },
  { app: "Gemini", path: "Settings › Connected Apps › Add a custom app", then: "מדביקים את הכתובת.", plans: "", who: "כרגע בחשבונות אישיים בארה״ב, בממשק באנגלית" },
];

export function AiSection() {
  const [view, setView] = useState<AiConnectionsView | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState<AiConnection | null>(null);
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let live = true;
    fetchAiConnections()
      .then((v) => live && setView(v))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const end = (c: AiConnection) =>
    startTransition(async () => {
      setAsking(null);
      setProblem("");
      try {
        const answer = await disconnectAi({ clientId: c.clientId, userId: c.person.id });
        if ("error" in answer) {
          setProblem(answer.error);
          // Gone already (ended elsewhere, or the person left): take the row off here, then refresh
          // the list — a refresh that fails must not turn "already ended" into "failed" (PR #57 review).
          setView((v) => v && { ...v, connections: v.connections.filter((x) => !(x.clientId === c.clientId && x.person.id === c.person.id)) });
          fetchAiConnections().then(setView, () => {});
        } else setView(answer);
      } catch {
        setProblem("הניתוק נכשל. נסו שוב.");
      }
    });

  return (
    <Panel
      title="חיבורי AI"
      hint={
        <>
          {/* Each name isolated: "Claude, ChatGPT" would otherwise be ONE left-to-right run, read backwards in the sentence. */}
          <bdi>Claude</bdi>, <bdi>ChatGPT</bdi> או <bdi>Gemini</bdi> יכולים ליצור ולערוך מוצרים בקטלוג של העסק בשם מי שחיבר אותם — שמות, מידות, מחירים, גוונים ותמונות. הם לא
          יכולים למחוק, ולא רואים אירועים, לקוחות או הצעות מחיר.
          {view?.everyone && " כבעלים, מוצגים כאן החיבורים של כל הצוות."}
        </>
      }
      action={<span className="rounded-pill bg-accent-wash px-2.5 py-0.5 text-xs font-bold text-accent-deep">בטא</span>}
    >
      {failed ? (
        <p role="alert" className="text-sm text-alert-ink">
          לא ניתן לטעון את החיבורים. רעננו את הדף ונסו שוב.
        </p>
      ) : !view ? (
        <p className="text-sm text-muted" aria-busy="true">
          טוען…
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          <FieldGroup title="הכתובת לחיבור">
            <Endpoint url={view.endpoint} />
            {!view.open && (
              <p className="mt-2 text-[13px] text-warn-ink">הבטא עוד לא פתוחה לעסק הזה — אפשר לנתק חיבורים קיימים, אבל לא לחבר חדשים.</p>
            )}
          </FieldGroup>

          <FieldGroup title={view.everyone ? "מחוברים לעסק" : "החיבורים שלך"}>
            {problem && (
              <p role="alert" className="mb-2 text-[13px] text-alert-ink">
                {problem}
              </p>
            )}
            {view.connections.length === 0 ? (
              <Note>עוד לא חובר אף AI. מדביקים את הכתובת שלמעלה באחת האפליקציות, נכנסים עם החשבון של Eve ומאשרים.</Note>
            ) : (
              <div>
                {view.connections.map((c) => (
                  <ConnectionRow key={`${c.clientId}:${c.person.id}`} c={c} mine={c.person.id === view.me} showPerson={view.everyone} busy={pending} onEnd={() => setAsking(c)} />
                ))}
              </div>
            )}
          </FieldGroup>

          <FieldGroup title="איך מחברים">
            <ol className="flex flex-col gap-3">
              {HOW_TO.map((h) => (
                <li key={h.app} className="text-[13px] leading-relaxed text-ink-soft">
                  <bdi className="font-bold text-ink">{h.app}</bdi> ·{" "}
                  <bdi dir="ltr" className="font-mono text-xs text-ink">
                    {h.path}
                  </bdi>{" "}
                  — {h.then}
                  <span className="block text-xs text-muted">
                    {h.who}
                    {h.plans && (
                      <>
                        {" "}
                        <bdi dir="ltr">{h.plans}</bdi>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              שמות התפריטים משתנים מדי פעם אצל כל אחת מהחברות. החיבור נעשה מהאתר שלהן במחשב; באפליקציה בטלפון הוא זמין אחרי שחובר. אחרי החיבור
              אפשר לבקש, למשל: ״הוסיפו לקטלוג של Eve את המוצרים מהמחירון הזה, עם המחירים והמידות״.
            </p>
          </FieldGroup>
        </div>
      )}

      <ConfirmDialog
        open={asking !== null}
        title={`לנתק את ${asking?.app ?? ""}?`}
        facts={asking && (asking.person.id === view?.me ? "החיבור שלך" : `החיבור של ${asking.person.name}`)}
        body="הוא לא יוכל יותר לקרוא או לשנות את הקטלוג, מהרגע הזה. מה שכבר נוצר בקטלוג נשאר. אפשר לחבר אותו מחדש מתוך האפליקציה."
        confirmLabel="נתק"
        onConfirm={() => asking && end(asking)}
        onClose={() => setAsking(null)}
      />
    </Panel>
  );
}

function Endpoint({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  // "הועתק" goes back after a moment — and not into a component that has gone (PR #57 review).
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard access can be refused; the field is selectable text for exactly that case.
    }
  };
  return (
    <div className="flex items-center gap-2">
      <input
        readOnly
        dir="ltr"
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        aria-label="הכתובת לחיבור AI"
        className="min-w-0 flex-1 rounded-md border border-border bg-inset px-3 py-2 text-start font-mono text-xs text-ink"
      />
      <Button size="sm" variant="outline" onClick={() => void copy()}>
        {copied ? <Check className="h-4 w-4 text-success" strokeWidth={2.5} /> : <Copy className="h-4 w-4" strokeWidth={1.8} />}
        {copied ? "הועתק" : "העתקה"}
      </Button>
    </div>
  );
}

function ConnectionRow({ c, mine, showPerson, busy, onEnd }: { c: AiConnection; mine: boolean; showPerson: boolean; busy: boolean; onEnd: () => void }) {
  return (
    <Row className="items-start">
      <span aria-hidden className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-deep">
        <Bot className="h-[18px] w-[18px]" strokeWidth={1.6} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span dir="auto" className="text-sm font-semibold text-ink">
            {c.app}
          </span>
          {c.returnsTo && (
            <span className={`text-xs ${c.returnsTo.unusual ? "text-warn-ink" : "text-muted"}`}>
              חוזר אל{" "}
              <span dir="ltr" className="font-mono">
                {c.returnsTo.text}
              </span>
            </span>
          )}
        </div>
        <p className="mt-0.5 text-[13px] text-muted">
          {showPerson && <>{mine ? "החיבור שלך" : c.person.name} · </>}
          חובר ב־<span className="nums">{when(c.connectedAt)}</span>
          {" · "}
          {c.lastUsedAt ? (
            <>
              פעילות אחרונה <span className="nums">{when(c.lastUsedAt)}</span>
            </>
          ) : (
            "עוד לא היה בשימוש"
          )}
        </p>
        {c.may.length > 0 && <p className="mt-1 text-xs text-ink-soft">{c.may.join(" · ")}</p>}
      </div>
      <Button size="sm" variant="outline" onClick={onEnd} disabled={busy} className="shrink-0">
        נתק
      </Button>
    </Row>
  );
}
