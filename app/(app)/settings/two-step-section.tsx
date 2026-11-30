"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, KeyRound, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { Button } from "@/components/button";
import { IconButton } from "@/components/icon-button";
import { StatusChip } from "@/components/status-chip";
import { TextField } from "@/components/text-field";
import { MODAL_CLASS, ModalFooter, ModalHeader, ModalStatus } from "@/components/modal-frame";
import { confirmTwoStep, newBackupCodes, startTwoStep, stopTwoStep } from "@/lib/auth/two-factor-actions";
import { TRUST_DEVICE_DAYS } from "@/lib/auth/two-factor";
import { Note } from "./ui";

// "אימות דו־שלבי" in החשבון שלי (EVE-49, the board's TwoStepSettings / TwoStepOn / TwoStepSetup
// frames): off — what it is, the owner's line, the button; on — since when, the backup codes left,
// new codes and turning it off. The work is lib/auth/two-factor-actions.ts; every refusal arrives as
// words and is shown in the dialog's footer, where the press was.

// Only the setup dialog draws a QR code, so only it loads the library.
const TotpQr = dynamic(() => import("./totp-qr"), {
  ssr: false,
  loading: () => <span className="h-[148px] w-[148px] shrink-0 rounded-sm border border-border bg-inset" />,
});

export type TwoStepFacts = { since: string | null; codesLeft: number | null };

export function TwoStepSection({
  initialOn,
  initialFacts,
  owner,
  email,
  hasPassword,
  googleSignIn,
  startSetup,
}: {
  initialOn: boolean;
  initialFacts: TwoStepFacts;
  owner: boolean;
  email: string;
  /** The account signs in with a password — a Google-only one has nothing to add a second step to. */
  hasPassword: boolean;
  /** Google sign-in is offered on this deployment; the note says it asks for no code. */
  googleSignIn: boolean;
  /** Arrived from the dashboard's "הפעלה" (?setup=two-step): open the setup at once. */
  startSetup: boolean;
}) {
  const router = useRouter();
  const [on, setOn] = useState(initialOn);
  const [facts, setFacts] = useState<TwoStepFacts>(initialFacts);
  const [open, setOpen] = useState<"setup" | "off" | "codes" | null>(startSetup && !initialOn && hasPassword ? "setup" : null);

  const turnedOn = () => {
    setOn(true);
    setFacts({ since: new Date().toISOString(), codesLeft: 10 });
    // The shell's session — the dashboard's reminder reads it — is the server's to re-render.
    router.refresh();
  };
  const turnedOff = () => {
    setOn(false);
    setFacts({ since: null, codesLeft: null });
    setOpen(null);
    router.refresh();
  };

  return (
    <div id="two-step" className="flex flex-col gap-3 border-t border-border-soft pt-5">
      <div className="flex items-center gap-2.5">
        <h3 className="text-[15px] font-semibold text-ink">אימות דו־שלבי</h3>
        {on ? (
          <StatusChip tone="success" icon={<Check className="h-3.5 w-3.5" strokeWidth={2.2} />}>
            פעיל
          </StatusChip>
        ) : (
          <StatusChip tone="neutral">כבוי</StatusChip>
        )}
      </div>

      {on ? (
        <>
          <div className="flex max-w-xl flex-col gap-1.5 rounded-md border border-inset-border bg-inset px-4 py-3 text-[13px]">
            {facts.since && <Fact label="הופעל" value={<span className="nums">{dayOf(facts.since)}</span>} />}
            {facts.codesLeft !== null && (
              <Fact label="קודי גיבוי שנשארו" value={<span className="nums">{`${facts.codesLeft} מתוך 10`}</span>} />
            )}
            <Fact label="מכשירים שזוכרים אתכם" value={`עד ${TRUST_DEVICE_DAYS} יום מהכניסה בהם`} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {hasPassword && (
              <Button size="sm" variant="outline" onClick={() => setOpen("codes")}>
                <KeyRound className="h-4 w-4" strokeWidth={1.75} />
                קודי גיבוי חדשים
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setOpen("off")}>
              כיבוי
            </Button>
          </div>
          {hasPassword && <p className="text-[13px] leading-normal text-muted">קודים חדשים מבטלים את כל הקודים הקודמים.</p>}
        </>
      ) : (
        <>
          <p className="max-w-2xl text-[13px] leading-relaxed text-ink-soft">
            בכל כניסה עם סיסמה תתבקשו גם לקוד מאפליקציית אימות בטלפון, כמו Google Authenticator או Microsoft Authenticator. מי
            שיודע את הסיסמה שלכם עדיין לא ייכנס בלי הטלפון.
          </p>
          {owner && hasPassword && (
            <div className="flex max-w-2xl items-start gap-2.5 rounded-md bg-accent-tint px-3.5 py-3 text-[13px] leading-normal text-accent-deep">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>מומלץ לבעלי העסק: החשבון הזה פותח את מסמכי החיוב ואת פרטי הלקוחות. ההפעלה לוקחת דקה.</span>
            </div>
          )}
          {hasPassword ? (
            <div>
              <Button size="sm" onClick={() => setOpen("setup")} icon={<ShieldCheck className="h-4 w-4" strokeWidth={1.75} />}>
                הפעלת אימות דו־שלבי
              </Button>
            </div>
          ) : (
            <Note>לחשבון הזה אין סיסמה: הוא נכנס עם Google, ו־Google שומרת על הכניסה עם האימות שלה.</Note>
          )}
        </>
      )}

      {googleSignIn && hasPassword && (
        <Note icon={<Smartphone className="h-4 w-4" strokeWidth={1.6} />}>
          כניסה עם Google לא מבקשת קוד: Google כבר שומרת עליה, עם האימות שלה.
        </Note>
      )}

      {/* Mounted only while open, so every opening starts from an empty form. */}
      {open === "setup" && <SetupDialog onClose={() => setOpen(null)} onOn={turnedOn} />}
      {open === "off" && <OffDialog onClose={() => setOpen(null)} onOff={turnedOff} email={email} hasPassword={hasPassword} />}
      {open === "codes" && <NewCodesDialog onClose={() => setOpen(null)} onCodes={() => setFacts((f) => ({ ...f, codesLeft: 10 }))} />}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <span className="flex justify-between gap-3 text-ink-soft">
      <span>{label}</span>
      <span className="text-ink">{value}</span>
    </span>
  );
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString("he-IL", { day: "numeric", month: "short", year: "numeric" });

/** A <dialog> that is modal from the moment it mounts; the section unmounts it to close it. Focus
 *  goes to its first field — showModal() would put it on the ✕ — so Enter acts only on what was typed. */
function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d || d.open) return;
    d.showModal();
    d.querySelector<HTMLInputElement>("input")?.focus();
  }, []);
  return ref;
}

/** Turn it on: the password, then the app (QR, the key to type, the first code), then the ten backup
 *  codes — shown once, so the last step closes only on "שמרתי". */
function SetupDialog({ onClose, onOn }: { onClose: () => void; onOn: () => void }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<{ totpURI: string; key: string; backupCodes: string[] } | null>(null);
  /** Two-step went on but the other devices were not signed out (confirmTwoStep's follow-up failed). */
  const [othersLeft, setOthersLeft] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useModal();

  const leave = () => {
    if (busy || step === 3) return;
    onClose();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (step === 1) {
      if (!password) return setError("יש להזין את הסיסמה");
      setBusy(true);
      const result = await startTwoStep({ password }).catch(() => ({ error: "הפעולה לא הצליחה. נסו שוב." }));
      setBusy(false);
      if ("error" in result) return setError(result.error);
      setSetup(result);
      setPassword("");
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!code.trim()) return setError("יש להזין את הקוד מהאפליקציה");
      setBusy(true);
      const result = await confirmTwoStep({ code }).catch(() => ({ error: "הפעולה לא הצליחה. נסו שוב." }));
      setBusy(false);
      if ("error" in result) return setError(result.error);
      setOthersLeft(!result.othersSignedOut);
      setStep(3);
      onOn();
      return;
    }
    onClose();
  };

  const titles = { 1: "הפעלת אימות דו־שלבי", 2: "חיבור האפליקציה", 3: "קודי גיבוי" } as const;
  const facts = { 1: " · אישור שזה אתם", 2: "", 3: " · האימות הדו־שלבי פעיל" } as const;
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="two-step-setup-title"
      className={MODAL_CLASS}
    >
      <form onSubmit={submit} className="w-[min(92vw,30rem)] text-right" noValidate>
        <ModalHeader
          tile={step === 3 ? <KeyRound className="h-[18px] w-[18px]" strokeWidth={1.75} /> : <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          titleId="two-step-setup-title"
          title={titles[step]}
          facts={
            <>
              שלב <span className="nums">{step}</span> מתוך <span className="nums">3</span>
              {facts[step]}
            </>
          }
          onClose={step === 3 || busy ? undefined : onClose}
        />
        <div className="flex flex-col gap-3.5 px-5 pb-5 pt-[18px] text-sm leading-relaxed text-ink-soft">
          {step === 1 && (
            <>
              <p>
                תצטרכו את הטלפון ואפליקציית אימות (Google Authenticator, Microsoft Authenticator או כל אפליקציה אחרת). כדי להתחיל,
                הזינו את הסיסמה שלכם.
              </p>
              <TextField
                label="הסיסמה שלכם"
                type="password"
                dir="ltr"
                value={password}
                onChange={setPassword}
                autoComplete="current-password"
                className="text-end"
              />
            </>
          )}
          {step === 2 && setup && (
            <>
              <div className="flex items-center gap-4">
                <TotpQr uri={setup.totpURI} />
                <p className="text-sm leading-relaxed text-ink">פתחו את אפליקציית האימות, בחרו ״הוספת חשבון״ וסרקו את הקוד.</p>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] text-ink-soft">אין אפשרות לסרוק? הקלידו את המפתח:</span>
                <div className="flex items-center gap-2 rounded-sm border border-inset-border bg-inset py-1.5 pe-1.5 ps-3">
                  <span dir="ltr" className="nums flex-1 text-end font-mono text-sm tracking-[0.5px] text-ink">
                    {setup.key}
                  </span>
                  <CopyButton label="העתקת המפתח" text={setup.key.replace(/\s+/g, "")} />
                </div>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-ink">הקוד שמופיע באפליקציה</span>
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000 000"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="nums h-11 rounded-sm border border-border bg-surface px-3 text-center text-lg tracking-[4px] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </label>
            </>
          )}
          {step === 3 && setup && (
            <BackupCodes codes={setup.backupCodes} lede="אם הטלפון ילך לאיבוד, כל קוד כאן מכניס פעם אחת במקום הקוד מהאפליקציה. שמרו אותם במקום בטוח: הם לא יוצגו שוב." />
          )}
          {step === 3 && othersLeft && (
            <p role="alert" className="rounded-md bg-alert-tint px-3.5 py-2.5 text-[13px] font-medium leading-normal text-alert-ink">
              האימות הדו־שלבי פעיל, אבל המכשירים האחרים שבהם אתם מחוברים לא נותקו. כדי לנתק אותם, החליפו את הסיסמה.
            </p>
          )}
        </div>
        <ModalFooter>
          <Button type="submit" size="sm" disabled={busy}>
            {step === 1 ? (busy ? "בודקים…" : "המשך") : step === 2 ? (busy ? "בודקים…" : "אישור הקוד") : "שמרתי את הקודים"}
          </Button>
          {step !== 3 && (
            <Button size="sm" variant="ghost" onClick={onClose} disabled={busy}>
              ביטול
            </Button>
          )}
          {error && <ModalStatus tone="alert">{error}</ModalStatus>}
        </ModalFooter>
      </form>
    </dialog>
  );
}

/** Ten new backup codes for ten old ones: the password, then the codes, shown once. */
function NewCodesDialog({ onClose, onCodes }: { onClose: () => void; onCodes: () => void }) {
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useModal();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (codes) return onClose();
    setError(null);
    if (!password) return setError("יש להזין את הסיסמה");
    setBusy(true);
    const result = await newBackupCodes({ password }).catch(() => ({ error: "הפעולה לא הצליחה. נסו שוב." }));
    setBusy(false);
    if ("error" in result) return setError(result.error);
    setCodes(result.backupCodes);
    setPassword("");
    onCodes();
  };

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy && !codes) onClose();
      }}
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="two-step-codes-title"
      className={MODAL_CLASS}
    >
      <form onSubmit={submit} className="w-[min(92vw,30rem)] text-right" noValidate>
        <ModalHeader
          tile={<KeyRound className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          titleId="two-step-codes-title"
          title="קודי גיבוי חדשים"
          facts={codes ? "הקודים הקודמים כבר לא תקפים" : "הקודים הקודמים יפסיקו לעבוד"}
          onClose={busy || codes ? undefined : onClose}
        />
        <div className="flex flex-col gap-3.5 px-5 pb-5 pt-[18px] text-sm leading-relaxed text-ink-soft">
          {codes ? (
            <BackupCodes codes={codes} lede="כל קוד מכניס פעם אחת במקום הקוד מהאפליקציה. שמרו אותם במקום בטוח: הם לא יוצגו שוב." />
          ) : (
            <TextField
              label="הסיסמה שלכם, לאישור"
              type="password"
              dir="ltr"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              className="text-end"
            />
          )}
        </div>
        <ModalFooter>
          <Button type="submit" size="sm" disabled={busy}>
            {codes ? "שמרתי את הקודים" : busy ? "יוצרים…" : "יצירת קודים חדשים"}
          </Button>
          {!codes && (
            <Button size="sm" variant="ghost" onClick={onClose} disabled={busy}>
              ביטול
            </Button>
          )}
          {error && <ModalStatus tone="alert">{error}</ModalStatus>}
        </ModalFooter>
      </form>
    </dialog>
  );
}

/** Turning it off — a question with the password, ביטול first and filled (showModal() focuses it). */
function OffDialog({
  onClose,
  onOff,
  email,
  hasPassword,
}: {
  onClose: () => void;
  onOff: () => void;
  email: string;
  hasPassword: boolean;
}) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useModal();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (hasPassword && !password) return setError("יש להזין את הסיסמה");
    setBusy(true);
    const result = await stopTwoStep({ password }).catch(() => ({ error: "הפעולה לא הצליחה. נסו שוב." }));
    setBusy(false);
    if ("error" in result) return setError(result.error);
    onOff();
  };

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="two-step-off-title"
      className={MODAL_CLASS}
    >
      <form onSubmit={submit} className="w-[min(92vw,27.5rem)] text-right" noValidate>
        <ModalHeader
          tile={<ShieldOff className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          tileClassName="bg-alert-tint text-alert-ink"
          titleId="two-step-off-title"
          title="לכבות את האימות הדו־שלבי?"
          facts={<span dir="ltr">{email}</span>}
          onClose={busy ? undefined : onClose}
          closeTabIndex={-1}
        />
        <div className="flex flex-col gap-3.5 px-5 pb-5 pt-[18px] text-sm leading-relaxed text-ink-soft">
          <p>מהכניסה הבאה תספיק הסיסמה. קודי הגיבוי שלכם יימחקו, וגם המכשירים שזוכרים אתכם ישכחו.</p>
          {hasPassword && (
            <TextField
              label="הסיסמה שלכם, לאישור"
              type="password"
              dir="ltr"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              className="text-end"
            />
          )}
        </div>
        <ModalFooter>
          <Button size="sm" variant="primary" onClick={onClose} disabled={busy}>
            ביטול
          </Button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-pill px-4 text-[13px] font-bold text-alert-ink transition-colors hover:bg-alert-tint disabled:opacity-50"
          >
            {busy ? "מכבים…" : "כיבוי"}
          </button>
          {error && <ModalStatus tone="alert">{error}</ModalStatus>}
        </ModalFooter>
      </form>
    </dialog>
  );
}

/** The ten codes, with copy and a text file to keep. */
function BackupCodes({ codes, lede }: { codes: string[]; lede: string }) {
  const download = () => {
    const text = ["Eve — קודי גיבוי לכניסה", "כל קוד עובד פעם אחת.", "", ...codes, ""].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    // In the document while it is clicked, and the URL kept a moment after: some browsers (older
    // Safari, some Firefox setups) cancel a download whose link is detached or already revoked.
    const a = document.createElement("a");
    a.href = url;
    a.download = "eve-backup-codes.txt";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <p>{lede}</p>
      <div
        dir="ltr"
        className="nums grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-sm border border-inset-border bg-inset px-4 py-3 font-mono text-sm text-ink"
      >
        {codes.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className="flex gap-2">
        <CopyButton label="העתקה" text={codes.join("\n")} wide />
        <Button size="sm" variant="outline" onClick={download}>
          <Download className="h-4 w-4" strokeWidth={1.75} />
          הורדה כקובץ
        </Button>
      </div>
    </>
  );
}

function CopyButton({ label, text, wide = false }: { label: string; text: string; wide?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    } catch {
      // No clipboard (an insecure context, a refused permission): the text is on screen to select.
    }
  };
  const icon = done ? <Check className="h-4 w-4" strokeWidth={2} /> : <Copy className="h-4 w-4" strokeWidth={1.75} />;
  if (!wide) {
    return (
      <IconButton label={done ? "הועתק" : label} onClick={copy}>
        {icon}
      </IconButton>
    );
  }
  return (
    <Button size="sm" variant="outline" onClick={copy}>
      {icon}
      {done ? "הועתק" : label}
    </Button>
  );
}
