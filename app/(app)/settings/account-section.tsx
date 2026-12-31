"use client";

import { ThemeField } from "@/components/theme-field";
import { InstallField } from "@/components/install-eve";
import { useEffect, useRef, useState } from "react";
import { DoorClosed, Lock, ShieldCheck, Trash2 } from "lucide-react";
import { ROLE_SUMMARY, STUDIO_ROLE_LABEL, type StudioMember } from "@/lib/team/types";
import { updateMyName } from "@/lib/team/actions";
import { changePassword } from "@/lib/auth/actions";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { StatusChip } from "@/components/status-chip";
import { DeleteAccountDialog } from "@/components/delete-account-dialog";
import { useMounted } from "@/lib/use-mounted";
import { ChangeEmailFields } from "./change-email-fields";
import { accountLanding, withoutLanding, type AccountLanding } from "@/lib/auth/change-link";
import type { TwoStepFacts } from "@/lib/auth/two-factor-actions";
import { TwoStepSection } from "./two-step-section";
import { Avatar, Note, Panel, SavedFlag } from "./ui";

// The signed-in person's own row — the real one.
//
// This screen used to read a fixture called `member-daniel` out of localStorage and write back to
// it. That was harmless while nobody could sign in, and wrong the moment they could: a designer
// with a real account was editing an invented person, and nothing they typed here had anything to
// do with the row their session names. `fetchCurrentMember()` is that row.
//
// The email field stays READ-ONLY: it is the address the account signs in with, so changing it is
// an identity change that needs the new address verified before the old one stops working.
// "שינוי כתובת" under it does exactly that, while the deployment can send mail (EVE-50).
export function AccountSection({
  initialMe,
  needsPassword,
  studioName,
  onOpenClose,
  emailEnabled,
}: {
  initialMe: StudioMember | null;
  /** The account has a password to confirm a delete with (lib/auth/logins.ts). */
  needsPassword: boolean;
  studioName: string;
  /** Opens סגירת העסק — the owner's way out, named in place of the delete they do not have. */
  onOpenClose: () => void;
  /** The deployment sends mail — the change of address is offered only then (spec §3.12). */
  emailEnabled: boolean;
}) {
  // The row comes from page.tsx's server read — the same one the team and sharing sections use, so
  // opening all three costs one lookup rather than three.
  const [me, setMe] = useState<StudioMember | null>(initialMe);
  const [saved, setSaved] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      clearTimeout(saveTimer.current);
      clearTimeout(flashTimer.current);
    },
    [],
  );

  const landing = useAccountLanding();

  if (!me) return null;

  // Optimistic and debounced, like every other autosaving field in settings: typing must not wait
  // on a round trip, and a rename is one write per pause rather than one per keystroke.
  const rename = (name: string) => {
    setMe({ ...me, name });
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void updateMyName(name)
        .then(() => {
          setSaved(true);
          clearTimeout(flashTimer.current);
          flashTimer.current = setTimeout(() => setSaved(false), 1600);
        })
        // An empty name is the only rejection here, and the field still shows what they typed —
        // re-fetching to "correct" them mid-word is worse than letting the next pause save it.
        .catch(() => {});
    }, 500);
  };

  return (
    <Panel className="min-w-0 flex-1" title="פרופיל וכניסה" hint="השם שמופיע לצד פעולות שלכם ובהזמנות שאתם שולחים, וכתובת הכניסה והסיסמה." action={<SavedFlag shown={saved} />}>
      <div className="flex max-w-3xl flex-col gap-5">
        <div className="flex items-center gap-3.5 max-md:flex-wrap rounded-md border border-inset-border bg-inset px-4 py-3.5">
          <Avatar name={me.name} tone="self" className="h-14 w-14 text-[17px]" />
          <div className="min-w-0 max-md:flex-1">
            <p className="text-[15px] font-semibold text-ink">{me.name}</p>
            <p dir="ltr" className="text-end text-caption text-muted max-md:truncate">
              {me.email}
            </p>
          </div>
          {/* Beside the name, not pinned to the card's far edge — on a full-width panel ms-auto
              stranded the chip a screen away from the person it describes. */}
          <StatusChip tone="accent" icon={<ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} />} className="ms-2">
            {STUDIO_ROLE_LABEL[me.role]}
          </StatusChip>
          <p className="me-2 ms-auto max-w-xs max-md:m-0 max-md:w-full max-md:max-w-none text-caption leading-relaxed text-muted">{ROLE_SUMMARY[me.role]}</p>
        </div>

        <div className="grid grid-cols-2 items-start gap-x-4 gap-y-5">
          <TextField label="שם מלא" value={me.name} onChange={rename} />
          <div className="flex flex-col gap-1.5">
            <TextField
              label="אימייל - כתובת הכניסה"
              type="email"
              dir="ltr"
              value={me.email}
              onChange={() => {}}
              readOnly
              className="text-end"
            />
            {emailEnabled && needsPassword && <ChangeEmailFields email={me.email} landed={landing?.email ?? null} />}
          </div>
        </div>

        <div className="flex max-w-sm flex-col gap-5">
          <ThemeField />
          <InstallField />
        </div>

        <PasswordFields />

        {me.role === "owner" ? null : <DeleteEntry email={me.email} studioName={studioName} needsPassword={needsPassword} />}

        <Note icon={<Lock className="h-4 w-4" strokeWidth={1.6} />}>
          התפקיד שלכם נקבע על ידי בעלי הסטודיו, ולכן אינו נערך מכאן.
          {!emailEnabled &&
            " שינוי כתובת הכניסה ואיפוס סיסמה במייל (למי ששכח אותה) ייפתחו כשהמערכת תשלח מיילים: כתובת שמתחלפת בלי אימות היא דרך לאבד גישה לחשבון."}
        </Note>

        {me.role === "owner" && (
          <Note icon={<DoorClosed className="h-4 w-4" strokeWidth={1.6} />}>
            לבעלים אין כאן מחיקה: הדרך שלהם החוצה היא סגירת העסק, בהגדרות ›{" "}
            <button type="button" onClick={onOpenClose} className="font-semibold text-accent underline-offset-2 hover:underline">
              סגירת העסק
            </button>
            .
          </Note>
        )}
      </div>
    </Panel>
  );
}

/** Where a link landed them: the change-of-address link (?email=changed) or the dashboard's reminder
 *  (?setup=two-step). Read after mount, like the settings screen's hash, latched into state, and then
 *  taken out of the URL — once, so remounting the section, a refresh or going back does not open the
 *  setup or announce the change again (as the calendar section does with ?google=). Both account
 *  sections read it: פרופיל וכניסה the address change, אימות דו־שלבי the setup. */
function useAccountLanding(): AccountLanding | null {
  const mounted = useMounted();
  const fromUrl = mounted ? accountLanding(window.location.search) : null;
  const [latched, setLatched] = useState<AccountLanding | null>(null);
  if (fromUrl && !latched) setLatched(fromUrl);
  const landing = latched ?? fromUrl;
  useEffect(() => {
    if (!latched) return;
    const rest = withoutLanding(window.location.search);
    if (rest === window.location.search) return;
    try {
      window.history.replaceState(null, "", `${window.location.pathname}${rest}${window.location.hash}`);
    } catch {
      // non-fatal: the parameters stay, as before
    }
  }, [latched]);

  return landing;
}

/** אימות דו־שלבי as a section of its own (2026-12-03, the "Settings" board: "rows show status only
 *  when it matters — two-step off"). The setup itself is ./two-step-section.tsx, unchanged. */
export function TwoStepPanel({
  me,
  twoFactor,
  twoStepFacts,
  needsPassword,
  googleSignIn,
}: {
  me: StudioMember | null;
  twoFactor: boolean;
  twoStepFacts: TwoStepFacts;
  needsPassword: boolean;
  googleSignIn: boolean;
}) {
  const landing = useAccountLanding();
  if (!me) return null;
  return (
    <Panel className="min-w-0 flex-1" title="אימות דו־שלבי" hint={`${twoStepFacts.method === "app" || (!twoFactor && twoStepFacts.mail === "off") ? "קוד מאפליקציה בטלפון" : "קוד למייל"} בכל כניסה עם סיסמה - מסמכי החיוב ופרטי הלקוחות נפתחים מהחשבון הזה.`}>
      <div className="max-w-3xl">
        <TwoStepSection
          initialOn={twoFactor}
          initialFacts={twoStepFacts}
          owner={me.role === "owner"}
          email={me.email}
          hasPassword={needsPassword}
          googleSignIn={googleSignIn}
          startSetup={landing?.setup === true}
        />
      </div>
    </Panel>
  );
}

/** Changing your own password — the half that needs no email, and therefore no waiting.
 *
 *  The current password is required by the ACTION, not merely by this form: a session cookie is a
 *  bearer token, so a borrowed laptop must not be enough to take someone's account away from them.
 *  A successful change also ends every other session, which is what a person actually wants when
 *  they change a password they think someone else knows. */
function PasswordFields() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const filled = current && next && confirm;

  const submit = async () => {
    setError(null);
    setDone(null);
    // Checked here and nowhere else: the server never sees the confirmation, because "you typed it
    // twice" is a fact about this form, not about the account.
    if (next !== confirm) {
      setError("הסיסמאות אינן זהות");
      return;
    }
    setBusy(true);
    try {
      const result = await changePassword({ currentPassword: current, newPassword: next });
      if (result.error) {
        setError(result.error);
        return;
      }
      setCurrent("");
      setNext("");
      setConfirm("");
      setDone("הסיסמה עודכנה. אם הייתם מחוברים במכשירים אחרים - הם נותקו.");
    } catch {
      setError("לא ניתן לעדכן את הסיסמה כרגע");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t border-border-soft pt-5">
      <h3 className="text-[15px] font-semibold text-ink">שינוי סיסמה</h3>
      <p className="mt-1 text-caption text-muted">
        נדרשת הסיסמה הנוכחית. לאחר השינוי תתנתקו מכל מכשיר אחר שבו הייתם מחוברים.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5">
        <TextField
          label="הסיסמה הנוכחית"
          type="password"
          dir="ltr"
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
          className="text-end"
        />
        <span />
        <TextField
          label="סיסמה חדשה"
          type="password"
          dir="ltr"
          value={next}
          onChange={setNext}
          autoComplete="new-password"
          className="text-end"
        />
        <TextField
          label="אימות הסיסמה החדשה"
          type="password"
          dir="ltr"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          className="text-end"
        />
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Button size="sm" variant="outline" onClick={submit} disabled={!filled || busy}>
          {busy ? "מעדכן…" : "עדכון הסיסמה"}
        </Button>
        {error && <p role="alert" className="text-[13px] font-medium text-alert-ink">{error}</p>}
        {done && <p className="text-[13px] text-ink-soft">{done}</p>}
      </div>
    </div>
  );
}

/** A team member deletes their own account (EVE-22, spec §5.6). Their work stays in the studio, their
 *  name on it replaced by "חבר/ת צוות לשעבר" (lib/account/member.ts beforePersonErased). */
function DeleteEntry({ email, studioName, needsPassword }: { email: string; studioName: string; needsPassword: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-border-soft pt-5">
      <h3 className="text-[15px] font-semibold text-ink">מחיקת החשבון</h3>
      <p className="mt-1 text-caption leading-relaxed text-ink-soft">
        החשבון שלכם נמחק ואתם יוצאים מהסטודיו. העבודה שעשיתם נשארת בסטודיו, ושמכם עליה מוחלף ב״חבר/ת צוות לשעבר״.
      </p>
      <div className="mt-3.5">
        <Button size="sm" variant="danger" onClick={() => setOpen(true)} icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />}>
          מחיקת החשבון
        </Button>
      </div>
      <DeleteAccountDialog
        open={open}
        onClose={() => setOpen(false)}
        who="member"
        email={email}
        studioName={studioName}
        needsPassword={needsPassword}
      />
    </div>
  );
}
