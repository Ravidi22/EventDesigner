"use client";

import { useEffect, useState } from "react";
import { SwitchRow } from "@/components/toggle";
import { useViewOnly } from "@/components/view-only";
import { fetchPhotoConsent, savePhotoConsent } from "@/lib/inquiries/actions";
import { Panel, ViewOnlyFlag } from "./ui";

/** A SUPPLIER's yes or no to its photographs on studios' public inquiry forms (lib/inquiries). Off until its
 *  owner says so; until then a studio's form shows those items without a photo. */
export function PhotoConsentPanel({ owner }: { owner: boolean }) {
  const viewOnly = useViewOnly();
  const [yes, setYes] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    fetchPhotoConsent()
      .then((v) => live && setYes(v))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const change = async (next: boolean) => {
    if (viewOnly.active) return viewOnly.refused();
    setYes(next);
    setFailed(false);
    try {
      await savePhotoConsent(next);
    } catch {
      setYes(!next);
      setFailed(true);
    }
  };

  return (
    <Panel title="התמונות שלכם באתרים של סטודיואים" hint="סטודיו יכול להציג באתר שלו טופס שבו זוגות מסמנים פריטים. פריטים שלכם מופיעים בו בלי תמונה, עד שתאשרו." action={owner ? undefined : <ViewOnlyFlag />}>
      <SwitchRow checked={yes === true} disabled={!owner || yes === null} onChange={(v) => void change(v)} label="מותר להציג את התמונות שלנו" hint="חל על הפריטים שפרסמתם בשוק הספקים ושסטודיו הוסיף לקטלוג שלו. אפשר לבטל בכל רגע." />
      {failed && (
        <p role="alert" className="mt-2 text-xs font-medium text-alert-ink">
          ההגדרה לא נטענה או לא נשמרה. רעננו ונסו שוב.
        </p>
      )}
    </Panel>
  );
}
