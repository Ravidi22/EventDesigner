"use client";

import { useEffect, useRef, useState } from "react";
import { MailWarning } from "lucide-react";
import { SwitchRow } from "@/components/toggle";
import { Skeleton } from "@/components/skeleton";
import { EMAIL_GROUPS, type EmailGroup } from "@/lib/notifications/email-groups";
import { fetchEmailSettings, setEmailGroup, type EmailSettings } from "@/lib/notifications/settings-actions";
import { Note, Panel, SavedFlag } from "./ui";

// התראות במייל (EVE-36): which of the bell's news also arrives by email, per PERSON — two designers
// of one studio choose for themselves. Every switch starts on; the bell rings either way.
// Each press is its own write (no debounce): a switch is one click, never a stream of keystrokes.
export function NotificationsSection() {
  const [settings, setSettings] = useState<EmailSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let live = true;
    fetchEmailSettings()
      .then((s) => live && setSettings(s))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      clearTimeout(flashTimer.current);
    };
  }, []);

  // Only the answer to the LATEST press is shown: an earlier one arriving after it would put back
  // a switch the person has since moved (PR #51 review). A failure puts back only its own switch.
  const latest = useRef(0);
  const flip = (group: EmailGroup, on: boolean) => {
    if (!settings) return;
    const press = ++latest.current;
    const turn = (s: EmailSettings, to: boolean): EmailSettings => ({ ...s, off: to ? s.off.filter((g) => g !== group) : [...new Set([...s.off, group])] });
    setSettings(turn(settings, on));
    setEmailGroup(group, on)
      .then((s) => {
        if (press !== latest.current) return;
        setSettings(s);
        setSaved(true);
        clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(() => setSaved(false), 1600);
      })
      .catch(() => setSettings((s) => (s ? turn(s, !on) : s)));
  };

  const shown = EMAIL_GROUPS.filter((g) => settings?.groups.includes(g.id));
  return (
    <Panel
      title="התראות במייל"
      hint="מה מהפעמון מגיע גם למייל שלך. ההגדרה אישית, ולא משנה את מה שאחרים בצוות מקבלים."
      action={<SavedFlag shown={saved} />}
    >
      <div className="max-w-xl space-y-3">
        {failed && <Note>לא הצלחנו לטעון את ההגדרות. נסו לרענן את הדף.</Note>}
        {!settings && !failed && (
          <>
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </>
        )}
        {settings && !settings.mailOn && (
          <Note icon={<MailWarning className="h-4 w-4" strokeWidth={1.8} />}>שליחת מיילים עדיין לא מופעלת בחשבון הזה. ההתראות מופיעות בפעמון בינתיים.</Note>
        )}
        {settings && shown.length === 0 && <Note>אין כרגע התראות שנשלחות במייל לסוג העסק הזה.</Note>}
        {shown.map((g) => (
          <SwitchRow key={g.id} checked={!settings!.off.includes(g.id)} onChange={(on) => flip(g.id, on)} label={g.label} hint={g.hint} />
        ))}
      </div>
    </Panel>
  );
}
