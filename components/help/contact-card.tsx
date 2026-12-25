"use client";

import { useState } from "react";
import { Check, Mail, MessageCircle } from "lucide-react";
import { Button, buttonClassName } from "@/components/button";
import { TextField } from "@/components/text-field";
import { sendHelpMessage } from "@/lib/help/actions";
import { MESSAGE_MAX, reachable, type Support } from "@/lib/help/support";

// The way to the people behind Eve (EVE-38), first on every help page: WhatsApp and mail in one click when
// the deployment has them (lib/help/support.ts), and a form that reaches the operators when it has those.
// What is not set up is not offered. The card is the client's page; a business meets the same insides in a
// panel of /settings (app/(app)/settings/help-section.tsx).
export function ContactCard(props: { support: Support; email: string }) {
  return (
    <section aria-labelledby="help-contact" className="rounded-md bg-surface p-5 shadow-floating">
      <h2 id="help-contact" className="mb-1 text-base font-bold text-ink">
        כתבו לנו
      </h2>
      <Contact {...props} />
    </section>
  );
}

export function Contact({ support, email }: { support: Support; email: string }) {
  if (!reachable(support)) return <p className="text-sm leading-relaxed text-ink-soft">אין כרגע דרך לפנות אלינו מכאן. המדריכים שבעמוד הזה פתוחים תמיד.</p>;
  return (
    <>
      <p className="text-sm leading-relaxed text-ink-soft">משהו לא עובד, או שחסר לכם משהו? כתבו לנו מה ניסיתם לעשות ובאיזה מסך.</p>
      {(support.whatsapp || support.email) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {support.whatsapp && (
            <a href={support.whatsapp} target="_blank" rel="noreferrer" className={buttonClassName(support.form ? "outline" : "primary", "md")}>
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              וואטסאפ
            </a>
          )}
          {support.email && (
            <a href={`mailto:${support.email}`} className={buttonClassName("outline", "md")}>
              <Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              <span dir="ltr">{support.email}</span>
            </a>
          )}
        </div>
      )}
      {support.form && <MessageForm email={email} />}
    </>
  );
}

function MessageForm({ email }: { email: string }) {
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setState("sending");
    setError(null);
    try {
      const result = await sendHelpMessage(text);
      if ("error" in result) {
        setError(result.error);
        setState("idle");
        return;
      }
      setText("");
      setState("sent");
    } catch {
      setError("ההודעה לא נשלחה. בדקו את החיבור ונסו שוב.");
      setState("idle");
    }
  };

  if (state === "sent")
    return (
      <div role="status" className="mt-4 rounded-md bg-success-tint px-4 py-3 text-sm text-ink">
        <p className="flex items-center gap-2 font-semibold">
          <Check className="h-4 w-4 shrink-0 text-success-ink" strokeWidth={2.5} aria-hidden />
          ההודעה נשלחה
        </p>
        <p className="mt-1 text-ink-soft">
          התשובה תגיע אל <span dir="ltr">{email}</span>.
        </p>
        <button type="button" onClick={() => setState("idle")} className="mt-1.5 font-semibold text-accent hover:text-accent-hover">
          הודעה נוספת
        </button>
      </div>
    );
  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <TextField label="ההודעה" multiline rows={4} value={text} onChange={(v) => setText(v.slice(0, MESSAGE_MAX))} />
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-alert-ink">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={state === "sending" || !text.trim()}>
          {state === "sending" ? "שולח…" : "שליחה"}
        </Button>
        <p className="text-[13px] text-muted">
          התשובה תגיע אל <span dir="ltr">{email}</span>
        </p>
      </div>
    </form>
  );
}
