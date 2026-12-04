"use client";

import { useEffect, useState } from "react";
import { Building2, Check, Copy, Link2, Mail, MessageCircle, UserPlus, X } from "lucide-react";
import {
  ROLE_CAPABILITIES,
  ROLE_SUMMARY,
  STUDIO_ROLE_LABEL,
  canManagePeople,
  type MemberLoad,
  type StudioMember,
  type StudioRole,
} from "@/lib/team/types";
import {
  emailInvite,
  fetchTeamLoad,
  inviteMember,
  regenerateInvite,
  removeMember,
  setMemberRole,
} from "@/lib/team/actions";
import { Button } from "@/components/button";
import { IconButton } from "@/components/icon-button";
import { Select } from "@/components/select";
import { StatusChip } from "@/components/status-chip";
import { TextField } from "@/components/text-field";
import { Avatar, EMAIL_RE, Panel, RemoveButton, Row } from "./ui";

const ROLES: StudioRole[] = ["owner", "designer", "crew"];
// What may be HANDED OUT. Ownership is not on this list: transferring a studio has consequences an
// invite form cannot carry (billing, and the rule that the owner's row is not removable), and a
// studio with two owners is two people who can remove each other. The legend below still explains
// all three, because the owner is a real rung people need to read about.
const ASSIGNABLE: StudioRole[] = ["designer", "crew"];
const ROLE_OPTIONS = ASSIGNABLE.map((r) => ({ value: r, label: STUDIO_ROLE_LABEL[r] }));

// Membership of the studio — the people who work for this business. Access to a specific property
// is the other section (מתחמים ושיתוף); a designer can be on the team and still reach only the
// two venues they were granted.
export function TeamSection({
  initialMembers,
  initialMe,
  emailEnabled,
  onMembers,
  onSharing,
}: {
  initialMembers: StudioMember[];
  initialMe: StudioMember | null;
  emailEnabled: boolean;
  /** Hands the list back to the screen (the nav counts it; coming back shows it). */
  onMembers: (list: StudioMember[]) => void;
  /** Opens מתחמים ושיתוף — where a person's venues are granted. */
  onSharing: () => void;
}) {
  // Both from page.tsx. The Promise.all that used to be here looked like one round trip and was in
  // fact two: on the client, Next dispatches server actions one at a time.
  const [members, setMembersState] = useState<StudioMember[]>(initialMembers);
  const setMembers = (list: StudioMember[]) => {
    setMembersState(list);
    onMembers(list);
  };
  const me = initialMe;
  const [inviting, setInviting] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StudioRole>("designer");
  const [error, setError] = useState("");
  // The link is returned once, by the call that minted it — the row stores only a hash, so there is
  // no "show it again". Holding it in state keeps it on screen until it was actually sent.
  const [invite, setInvite] = useState<Invite | null>(null);
  // Each person's venues and load (the board's 5c) — read beside the list, never blocking it.
  const [load, setLoad] = useState<Record<string, MemberLoad> | null>(null);
  useEffect(() => {
    let live = true;
    void fetchTeamLoad()
      .then((l) => live && setLoad(l))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // Only the owner may change the studio's people. The server enforces this on every call; hiding
  // the controls here is so a designer is not shown buttons that answer them with an error.
  const canManage = me ? canManagePeople(me.role) : false;

  const submit = async () => {
    const address = email.trim().toLowerCase();
    if (!EMAIL_RE.test(address)) return setError("כתובת אימייל לא תקינה");

    const result = await inviteMember(name, address, role);
    setMembers(result.members);
    if (result.error) return setError(result.error);

    show(result.members.find((m) => m.email === address)?.id, address, result.link);
    setName("");
    setEmail("");
    setRole("designer");
    setError("");
    setInviting(false);
  };

  // The link is put in the designer's hands to send the way they already talk to their people. An
  // invitation nobody delivers is a row that blocks its own address from signing up, so the panel
  // stays until it is dismissed.
  const show = (id: string | undefined, email: string, link?: string) => {
    if (link && id) setInvite({ id, email, url: `${window.location.origin}${link}` });
  };

  const newLink = async (member: StudioMember) => {
    const result = await regenerateInvite(member.id);
    setMembers(result.members);
    if (result.error) return setError(result.error);
    show(member.id, member.email, result.link);
  };

  // Their venue grants go with them — the foreign key on venue_grants cascades.
  const remove = async (member: StudioMember) => setMembers(await removeMember(member.id));

  const changeRole = async (id: string, next: StudioRole) => setMembers(await setMemberRole(id, next));

  return (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <Panel
        className="min-w-0 flex-1"
        title="צוות הסטודיו"
        hint="מה כל אחד רואה נקבע לפי התפקיד ולפי המתחמים שקיבל."
        action={
          canManage &&
          !inviting && (
            <Button size="sm" icon={<UserPlus className="h-3.5 w-3.5" strokeWidth={2.25} />} onClick={() => setInviting(true)}>
              הזמנת חבר צוות
            </Button>
          )
        }
      >
        {inviting && (
          <div className="mb-5 rounded-md border border-inset-border bg-inset p-4">
            <div className="grid grid-cols-[1fr_1fr_150px_auto] items-end gap-3">
              <TextField label="שם" value={name} onChange={setName} placeholder="שם מלא" />
              <TextField
                label="אימייל"
                type="email"
                dir="ltr"
                value={email}
                onChange={(v) => {
                  setEmail(v);
                  setError("");
                }}
                placeholder="name@studio.co.il"
                className="text-end"
                error={Boolean(error)}
              />
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-soft">תפקיד</span>
                <Select value={role} onChange={(v) => setRole(v as StudioRole)} options={ROLE_OPTIONS} aria-label="תפקיד" />
              </label>
              <div className="flex items-center gap-1 pb-0.5">
                <Button size="sm" onClick={() => void submit()}>
                  <Mail className="h-4 w-4" strokeWidth={1.8} />
                  שליחה
                </Button>
                <IconButton
                  label="ביטול"
                  onClick={() => {
                    setInviting(false);
                    setError("");
                  }}
                >
                  <X className="h-4 w-4" strokeWidth={2} />
                </IconButton>
              </div>
            </div>
            {error && <p className="mt-2 text-xs text-alert-ink">{error}</p>}
            <p className="mt-3 text-xs leading-relaxed text-muted">{ROLE_SUMMARY[role]}</p>
          </div>
        )}

        {invite && <InviteLink invite={invite} emailEnabled={emailEnabled} onDone={() => setInvite(null)} />}

        <div className="-mt-1">
          {members.map((m) => {
            const isMe = m.id === me?.id;
            const invited = m.status === "invited";
            // The owner's own row keeps its label rather than a select: their role is not on the
            // assignable list, so a dropdown would offer to demote the studio's owner and be refused.
            const editable = canManage && !isMe && m.role !== "owner";
            const l = load?.[m.id];
            const sub = invited ? (m.inviteExpired ? "הקישור פג" : m.invitedAt ? sentWords(m.invitedAt) : "") : loadWords(m.role, l);
            return (
              <Row key={m.id}>
                <Avatar name={m.name} tone={isMe ? "self" : invited ? "guest" : "member"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {m.name}
                    {isMe && <span className="ms-1.5 text-xs font-medium text-quiet">(אני)</span>}
                  </p>
                  {/* The address cut at ITS end, not the line's: an RTL ellipsis would eat its start. */}
                  <p className="flex min-w-0 gap-1 text-[13px] text-muted">
                    <bdi dir="ltr" className="min-w-0 truncate">
                      {m.email}
                    </bdi>
                    {sub && <span className="min-w-0 shrink-[3] truncate">· {sub}</span>}
                  </p>
                </div>

                {invited ? (
                  <>
                    <StatusChip tone="warn" icon={<Mail className="h-3 w-3" strokeWidth={2} />}>
                      הזמנה נשלחה
                    </StatusChip>
                    {canManage && (
                      <IconButton label="קישור הזמנה חדש" onClick={() => void newLink(m)} className="text-accent">
                        <Link2 className="h-4 w-4" strokeWidth={1.8} />
                      </IconButton>
                    )}
                  </>
                ) : ROLE_CAPABILITIES[m.role].venues === "all" ? (
                  <span className="whitespace-nowrap text-[13px] text-muted">כל המתחמים</span>
                ) : (
                  load && (
                    <button
                      type="button"
                      onClick={onSharing}
                      className={
                        "inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold transition-colors hover:text-accent-hover " +
                        ((l?.venues ?? 0) > 0 ? "text-accent" : "text-muted")
                      }
                    >
                      <Building2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                      {venuesWords(l?.venues ?? 0)}
                    </button>
                  )
                )}

                {editable ? (
                  <Select
                    value={m.role}
                    onChange={(v) => void changeRole(m.id, v as StudioRole)}
                    options={ROLE_OPTIONS}
                    aria-label={`תפקיד — ${m.name}`}
                    className="w-[128px] shrink-0"
                  />
                ) : (
                  <span className="w-[128px] shrink-0 pe-3 text-end text-sm font-semibold text-muted">{STUDIO_ROLE_LABEL[m.role]}</span>
                )}

                {canManage && (
                  <RemoveButton label={isMe ? "אי אפשר להסיר את עצמכם" : `הסרה — ${m.name}`} disabled={!editable} onClick={() => void remove(m)} />
                )}
              </Row>
            );
          })}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-muted">
          הסרה של חבר צוות מבטלת גם את הגישה שלו לכל המתחמים ששיתפתם איתו.
          {!canManage && " רק בעלי הסטודיו מזמינים אנשים ומשנים תפקידים."}
        </p>
      </Panel>

      <aside className="hidden w-[290px] shrink-0 rounded-md border border-border bg-surface xl:block" aria-label="מה כל תפקיד רואה">
        <div className="border-b border-border-soft px-[18px] pb-2.5 pt-4">
          <h3 className="text-[15px] font-bold text-ink">מה כל תפקיד רואה</h3>
          <p className="mt-0.5 text-xs text-muted">המתחמים עצמם נקבעים לכל אדם בנפרד</p>
        </div>
        {ROLES.map((r) => {
          const caps = ROLE_CAPABILITIES[r];
          return (
            <div key={r} className="border-b border-border-soft px-[18px] py-3 last:border-0">
              <div className="text-sm font-bold text-ink">{STUDIO_ROLE_LABEL[r]}</div>
              <p className="mt-0.5 text-xs leading-normal text-ink-soft">{ROLE_SUMMARY[r]}</p>
              {/* Glyph, not colour alone — it has to survive a black-and-white print. */}
              <div className="mt-2 flex flex-wrap gap-1 text-xs font-semibold">
                <Cap on={caps.events}>אירועים</Cap>
                <Cap on={caps.money}>מחירים</Cap>
                <Cap on={caps.catalog}>קטלוג</Cap>
                <Cap on={caps.people}>אנשים</Cap>
              </div>
            </div>
          );
        })}
      </aside>
    </div>
  );
}

function Cap({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <span className={"inline-flex items-center gap-[3px] rounded-[6px] px-[7px] py-0.5 " + (on ? "bg-success-tint text-success-ink" : "bg-bg text-muted")}>
      {on ? <Check className="h-[11px] w-[11px]" strokeWidth={2.5} aria-label="כן" /> : <X className="h-[11px] w-[11px]" strokeWidth={2.25} aria-label="לא" />}
      {children}
    </span>
  );
}

/** "2 מתחמים" — how many of the studio's venues the person was granted. */
function venuesWords(n: number): string {
  return n === 0 ? "ללא מתחמים" : n === 1 ? "מתחם אחד" : `${n} מתחמים`;
}

/** The person's load: setups this week for the crew, events this month for everyone else. */
function loadWords(role: StudioRole, l: MemberLoad | undefined): string {
  if (!l) return "";
  if (role === "crew") return l.setupsThisWeek === 0 ? "" : l.setupsThisWeek === 1 ? "הקמה אחת השבוע" : `${l.setupsThisWeek} הקמות השבוע`;
  return l.eventsThisMonth === 0 ? "" : l.eventsThisMonth === 1 ? "אירוע אחד החודש" : `${l.eventsThisMonth} אירועים החודש`;
}

/** When the invitation went, beside the "הזמנה נשלחה" chip — a person invited a while ago may need a new link. */
function sentWords(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (!Number.isFinite(days)) return "";
  return days <= 0 ? "היום" : days === 1 ? "אתמול" : days === 2 ? "לפני יומיים" : `לפני ${days} ימים`;
}

/** A just-minted invitation: whose row, their address, and the one copy of the link. */
interface Invite {
  id: string;
  email: string;
  url: string;
}

/**
 * The invitation link, and the ways it actually gets sent.
 *
 * This panel is the delivery mechanism: copy, WhatsApp, and email when the deployment can send it. It
 * stays until dismissed rather than flashing, because the one thing that must not happen is the
 * designer navigating away with the link unsent: the row is already written, the address is already
 * blocked from signing up on its own, and the token cannot be shown again (only replaced).
 */
function InviteLink({ invite, emailEnabled, onDone }: { invite: Invite; emailEnabled: boolean; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const [mail, setMail] = useState<{ state: "idle" | "sending" | "sent" } | { state: "failed"; error: string }>({ state: "idle" });

  const sendByEmail = async () => {
    setMail({ state: "sending" });
    // The token is the last path segment of the link this screen was handed; the server checks it
    // against the hash it stored before it mails anything.
    const token = new URL(invite.url).pathname.split("/").pop() ?? "";
    const result = await emailInvite(invite.id, token);
    setMail("error" in result ? { state: "failed", error: result.error } : { state: "sent" });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be refused (an insecure origin, a locked-down browser). The field
      // below is selectable text for exactly this case, so there is nothing to recover from.
    }
  };

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`הוזמנתם להצטרף לסטודיו ב-Eve. הקישור להצטרפות: ${invite.url}`)}`;

  return (
    <div className="mb-5 rounded-md border border-accent-line bg-accent-tint/50 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">ההזמנה מוכנה — שלחו את הקישור</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">
            שלחו אותו ל־<span dir="ltr" className="font-semibold">{invite.email}</span>. הקישור תקף
            שבועיים, ומוצג פעם אחת בלבד — אם יאבד, אפשר להנפיק חדש מהשורה שלהם ברשימה.
          </p>
        </div>
        <IconButton label="סגירה" onClick={onDone}>
          <X className="h-4 w-4" strokeWidth={2} />
        </IconButton>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <input
          readOnly
          dir="ltr"
          value={invite.url}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="קישור ההזמנה"
          className="min-w-0 flex-1 rounded-md border border-border bg-surface px-3 py-2 text-start text-xs text-ink-soft"
        />
        <Button size="sm" variant="outline" onClick={() => void copy()}>
          {copied ? <Check className="h-4 w-4 text-success" strokeWidth={2.5} /> : <Copy className="h-4 w-4" strokeWidth={1.8} />}
          {copied ? "הועתק" : "העתקה"}
        </Button>
        <a
          href={whatsapp}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-pill bg-accent px-4 py-2 text-sm font-bold text-canvas transition-colors hover:bg-accent-hover"
        >
          <MessageCircle className="h-4 w-4" strokeWidth={1.8} />
          וואטסאפ
        </a>
        {emailEnabled && (
          <Button
            size="sm"
            variant="outline"
            disabled={mail.state === "sending" || mail.state === "sent"}
            onClick={() => void sendByEmail()}
            className={mail.state === "sent" ? "bg-accent-tint" : ""}
          >
            {mail.state === "sent" ? <Check className="h-4 w-4 text-success" strokeWidth={2.5} /> : <Mail className="h-4 w-4" strokeWidth={1.8} />}
            {mail.state === "sent" ? "נשלח במייל" : mail.state === "sending" ? "שולח…" : "שליחה במייל"}
          </Button>
        )}
      </div>
      {mail.state === "failed" && <p className="mt-2 text-xs font-medium text-alert-ink">{mail.error}</p>}
    </div>
  );
}
