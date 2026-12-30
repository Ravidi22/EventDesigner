"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/button";
import { decideConnection } from "@/lib/ai-connections/actions";

// The approval page's card (EVE-117, spec §3). One filled button (אישור) and a plain ביטול; a person
// who may not connect sees the reason and only ביטול, which still answers the AI app properly
// (access_denied) instead of leaving its window hanging.

type Props =
  | { kind: "expired" }
  | {
      kind: "ask";
      oauthQuery: string;
      appName: string;
      returnTo: { text: string; unusual: boolean } | null;
      business: string;
      email: string;
      lines: string[];
      /** Those of them this person has not approved for this app before; none on a first approval. */
      newLines: string[];
      /** What it can never do — longer once the studio's events are in the ask (rules.ts neverLineFor). */
      never: string;
      /** The ask includes the studio's events, so it is not "only the catalog" (round 2, D1). */
      withEvents: boolean;
      refusal: string | null;
    };

export function ConsentScreen(props: Props) {
  const [busy, setBusy] = useState<"accept" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (props.kind === "expired") {
    return (
      <AuthShell
        tagline={false}
        title="הבקשה פגה"
        lede="קישור החיבור כבר לא בתוקף. חזרו לאפליקציית ה־AI והתחילו את החיבור מחדש."
        footer={<span>אפשר לסגור את החלון הזה.</span>}
      >
        <span />
      </AuthShell>
    );
  }

  const { oauthQuery, appName, returnTo, business, email, lines, newLines, never, withEvents, refusal } = props;
  const where = withEvents ? "בקטלוג ובאירועים של הסטודיו" : "בקטלוג";

  const decide = async (accept: boolean) => {
    setBusy(accept ? "accept" : "deny");
    setError(null);
    try {
      const result = await decideConnection({ oauthQuery, accept });
      if ("login" in result) {
        window.location.assign(result.login);
        return;
      }
      if ("error" in result) {
        setError(result.error);
        setBusy(null);
        return;
      }
      window.location.assign(result.url);
    } catch {
      setError("לא ניתן להשלים את החיבור כרגע");
      setBusy(null);
    }
  };

  return (
    <AuthShell
      tagline={false}
      title={withEvents ? `${appName} רוצה להתחבר ל־Eve` : `${appName} רוצה להתחבר לקטלוג`}
      lede={business ? `של ${business}. החיבור פועל בשמך (${email}) ורק ${where}.` : `החיבור פועל בשמך (${email}) ורק ${where}.`}
      footer={
        <span>
          {refusal ? "אם צריך חיבור כזה, בעלי העסק יכולים לחבר מהחשבון שלהם." : "אפשר לנתק בכל רגע בהגדרות › חיבורי AI."}
        </span>
      }
    >
      {refusal ? (
        <p role="alert" className="mt-6 rounded-md border border-inset-border bg-inset px-4 py-3 text-[13px] leading-relaxed text-alert-ink">
          {refusal}
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-2 rounded-md border border-inset-border bg-inset px-4 py-3 text-[13px] leading-relaxed">
          {lines.map((line) => (
            <li key={line} className="flex items-start gap-2 text-ink">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={2} aria-hidden />
              <span>
                {line}
                {newLines.includes(line) && <span className="ms-1.5 inline-block rounded-pill bg-accent-wash px-2 text-xs font-bold text-accent-hover">חדש</span>}
              </span>
            </li>
          ))}
          <li className="flex items-start gap-2 text-ink-soft">
            <X className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
            {never}
          </li>
        </ul>
      )}

      {returnTo && !refusal && (
        <p className={`mt-3 text-xs ${returnTo.unusual ? "text-warn-ink" : "text-ink-soft"}`}>
          אחרי האישור חוזרים אל <bdi dir="ltr" className="break-all font-semibold text-ink">{returnTo.text}</bdi>
          {returnTo.unusual && <span className="block">זו לא כתובת של אתר. כדאי לאשר רק אם החיבור התחיל מאפליקציה במחשב הזה.</span>}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2.5">
        {!refusal && (
          <Button size="md" className="w-full justify-center" onClick={() => decide(true)} disabled={busy !== null}>
            {busy === "accept" ? "מחברים…" : "אישור"}
          </Button>
        )}
        <Button size="md" variant="outline" className="w-full justify-center" onClick={() => decide(false)} disabled={busy !== null}>
          {busy === "deny" ? "מבטלים…" : "ביטול"}
        </Button>
        {error && (
          <p role="alert" className="text-center text-[13px] font-medium text-alert-ink">
            {error}
          </p>
        )}
      </div>
    </AuthShell>
  );
}
