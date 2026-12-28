// The letterhead's pictures against a real Postgres, on this machine (EVE-173):
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve npm run db:verify:settings
//
// /settings used to save the logo of "מיתוג מסמכים" as that section's whole copy of the settings row,
// so a business detail typed in "פרטי העסק" the same visit went back to its old value; and since the
// screen's own copy never heard of the new logo, the next business detail typed autosaved the OLD
// logo back and deleted the new one's file as "replaced". The fix gives the pictures one writer of
// their own (saveLetterheadImage) and takes them out of the row's save. This walks that visit through
// the REAL actions, as a real owner: the business details changed, then the logo, then another detail
// saved from a copy that still holds the old logo, and both changes must stand, with the right files
// on disk. Then the same for the signature, two logo changes at once, who may change a picture, and
// the URLs a picture may name.
//
// ⚠ IN A THROWAWAY ORGANISATION, created and deleted here (its files too), whatever happens.
//
// Local databases only (lib/db/isolation/env.ts, imported FIRST: no mail, no bucket, no calendar, so
// files go to the local driver's `.uploads/` folder): the database is the one DATABASE_URL names, and
// a host that is not this machine is refused. CI's isolation job runs it against its own Postgres.
import { refusal } from "@/lib/db/isolation/env";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { eq } from "drizzle-orm";
import { actAsOrgForScript } from "@/lib/db/org";
import { db } from "@/lib/db";
import { actAsUserForScript } from "@/lib/auth/session";
import { auditLog, organizations, studioSettings, users } from "@/lib/db/schema";
import { fetchSettings, saveLetterheadImage, saveSettings } from "./actions";
import type { BusinessSettings } from "./types";

const ORG = randomUUID();

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ok   ${label}`);
  else {
    failures++;
    console.error(`  FAIL ${label}${detail ? ` - ${detail}` : ""}`);
  }
}

/** A picture this studio uploaded: its URL, and the file the local driver keeps it in. */
function upload(kind: "logo" | "signature", org = ORG): { url: string; path: string } {
  const key = `${org}/${kind}/${randomUUID()}.png`;
  const path = resolve(process.cwd(), ".uploads", key);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  return { url: `/api/files/${key}`, path };
}

/** Refused by the owner-only guard's OWN throw: a bad id or a broken query throws too, and must not
 *  keep a check green (the billing verify's rule, PR #110 review). */
const OWNER_ONLY = "only the owner changes the business settings";

async function main() {
  const why = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (why) {
    console.error(why);
    process.exit(2);
  }
  const database = db();
  const ownerId = randomUUID();
  const designerId = randomUUID();
  const crewId = randomUUID();
  // The logo and the signature the studio has when the visit starts, each with its file.
  const logo0 = upload("logo");
  const signature0 = upload("signature");
  await database.insert(organizations).values({ id: ORG, name: "בדיקת הגדרות (זמני)" });
  await database.insert(studioSettings).values({
    organizationId: ORG,
    businessName: "סטודיו בדיקה",
    phone: "03-0000000",
    address: "רחוב הבדיקה 1",
    vatRate: "0.18",
    pricesIncludeVat: true,
    logoUrl: logo0.url,
    signatureUrl: signature0.url,
  });
  for (const [id, role] of [
    [ownerId, "owner"],
    [designerId, "designer"],
    [crewId, "crew"],
  ] as const) {
    await database.insert(users).values({ id, email: `settings-verify-${id}@example.test`, name: "בדיקת הגדרות", kind: "studio", organizationId: ORG, role, state: "active", emailVerified: true });
  }
  console.log(`org ${ORG} created`);

  /** The call as this person: its answer, or the Error it threw. */
  const as = async <T>(userId: string, work: () => Promise<T>): Promise<T | Error> => {
    actAsUserForScript(userId);
    try {
      return await work();
    } catch (e) {
      return e instanceof Error ? e : new Error(String(e));
    } finally {
      actAsUserForScript(null);
    }
  };
  const owner = <T>(work: () => Promise<T>) => as(ownerId, work);
  const row = async (): Promise<BusinessSettings> => {
    const s = await owner(() => fetchSettings());
    if (s instanceof Error) throw s;
    return s;
  };
  /** A private file's link that expires (EVE-55), to the file the row names. */
  const isLinkTo = (link: unknown, stored: string) => typeof link === "string" && /\?e=\d+&s=.{43}$/.test(link) && link.startsWith(`${stored}?`);
  const said = (out: unknown) => (out instanceof Error ? `threw: ${out.message}` : JSON.stringify(out));

  // People from here, never the script's business: it would answer as an owner for everyone.
  actAsOrgForScript("");
  try {
    console.log("\n- the visit: the business details, then the logo -");
    // What every copy of the row on the screen was taken from: the screen's draft, and (before the
    // fix) the branding section's own.
    const opened = await row();
    check("the visit opens on the old logo and the old name", opened.logoUrl === logo0.url && opened.businessName === "סטודיו בדיקה", said(opened));

    // פרטי העסק: the screen's draft autosaves the whole row.
    const details = await owner(() => saveSettings({ ...opened, businessName: "סטודיו חדש", phone: "03-7654321" }));
    check("the business details are saved", !(details instanceof Error) && details.businessName === "סטודיו חדש", said(details));

    // מיתוג מסמכים: a new logo, saved alone.
    const logo1 = upload("logo");
    const stored = await owner(() => saveLetterheadImage("logo", logo1.url));
    check("the new logo is saved", stored === logo1.url, said(stored));
    let now = await row();
    check("…and the business details typed before it are still there", now.businessName === "סטודיו חדש" && now.phone === "03-7654321", said(now));
    check("…the old logo's file is deleted, the new one's kept", !existsSync(logo0.path) && existsSync(logo1.path));

    // The next detail typed, from a copy that still holds the old logo: the screen's draft before
    // the fix (the branding section never handed its logo back), the quote's own studio details, a
    // second tab. The row's save never writes the pictures, so it cannot put the old one back.
    const fromOld = await owner(() => saveSettings({ ...opened, businessName: "סטודיו חדש", phone: "03-7654321", address: "רחוב חדש 2" }));
    check("a row saved from a copy older than the logo is saved", !(fromOld instanceof Error) && fromOld.address === "רחוב חדש 2", said(fromOld));
    now = await row();
    check("…and the new logo is still the logo", now.logoUrl === logo1.url, now.logoUrl);
    check("…its file is not deleted as replaced", existsSync(logo1.path));
    check("…and every business detail of the visit stands", now.businessName === "סטודיו חדש" && now.phone === "03-7654321" && now.address === "רחוב חדש 2", said(now));
    // A row naming another picture altogether (a hand-made POST) writes no picture either.
    const stray = upload("logo");
    await owner(() => saveSettings({ ...now, logoUrl: stray.url, signatureUrl: stray.url }));
    now = await row();
    check("a picture handed to the row's save is ignored", now.logoUrl === logo1.url && isLinkTo(now.signatureUrl, signature0.url), said(now));
    rmSync(stray.path, { force: true });

    console.log("\n- the signature, the same way -");
    const signature1 = upload("signature");
    const signed = await owner(() => saveLetterheadImage("signature", signature1.url));
    check("the new signature is saved, and answered as a link that expires", isLinkTo(signed, signature1.url), said(signed));
    const [kept0] = await database.select({ url: studioSettings.signatureUrl }).from(studioSettings).where(eq(studioSettings.organizationId, ORG));
    check("…the row holds the address without it", kept0?.url === signature1.url, kept0?.url ?? undefined);
    const again = await owner(() => saveLetterheadImage("signature", typeof signed === "string" ? signed : null));
    const [kept1] = await database.select({ url: studioSettings.signatureUrl }).from(studioSettings).where(eq(studioSettings.organizationId, ORG));
    check("…and saving the link itself stores that address, and keeps the file", isLinkTo(again, signature1.url) && kept1?.url === signature1.url && existsSync(signature1.path), kept1?.url ?? undefined);
    await owner(() => saveSettings({ ...opened, ownerName: "שם לחתימה" }));
    now = await row();
    check("…a row saved from the old copy keeps it, and its file", isLinkTo(now.signatureUrl, signature1.url) && existsSync(signature1.path), now.signatureUrl);
    check("…the old signature's file is deleted", !existsSync(signature0.path));
    check("…and the logo is untouched by the signature", now.logoUrl === logo1.url, now.logoUrl);

    console.log("\n- two logo changes at once -");
    const logo2 = upload("logo");
    const logo3 = upload("logo");
    // Two connections in the pool first. Every call so far ran one at a time, so the pool holds ONE,
    // and the race's second save would wait to open another until the first had committed: the two
    // never overlap, and the test passes with the row lock taken out (PR #128 review). Warmed, both
    // saves start at once and read the row together, and only the lock keeps them apart.
    await Promise.all([owner(() => fetchSettings()), owner(() => fetchSettings())]);
    const both = await Promise.all([owner(() => saveLetterheadImage("logo", logo2.url)), owner(() => saveLetterheadImage("logo", logo3.url))]);
    check("both are saved", both.every((r) => typeof r === "string"), said(both));
    now = await row();
    const kept = now.logoUrl === logo2.url ? logo2 : now.logoUrl === logo3.url ? logo3 : null;
    const other = kept === logo2 ? logo3 : logo2;
    check("one of them is the logo", !!kept, now.logoUrl);
    check("…its file is kept", !!kept && existsSync(kept.path));
    check("…the other's file and the one before them are deleted, nothing left behind", !existsSync(other.path) && !existsSync(logo1.path));

    console.log("\n- who may change a picture -");
    const before = JSON.stringify(await row());
    const intruder = upload("logo");
    for (const [who, id] of [
      ["a designer", designerId],
      ["crew", crewId],
    ] as const) {
      const out = await as(id, () => saveLetterheadImage("logo", intruder.url));
      check(`${who} is refused, by a throw`, out instanceof Error && out.message === OWNER_ONLY, said(out));
      const cleared = await as(id, () => saveLetterheadImage("signature", null));
      check(`${who} is refused clearing the signature, by a throw`, cleared instanceof Error && cleared.message === OWNER_ONLY, said(cleared));
    }
    check("…and the refused calls moved nothing", JSON.stringify(await row()) === before);
    check("…nor deleted the kept files", !!kept && existsSync(kept.path) && existsSync(signature1.path));
    rmSync(intruder.path, { force: true });

    console.log("\n- what a picture may name -");
    const foreign = upload("logo", randomUUID());
    for (const [label, url] of [
      ["an address on the internet", "https://example.com/logo.png"],
      ["another studio's file", foreign.url],
      ["a path that is not an upload", "/api/files/../../etc/passwd"],
    ] as const) {
      const out = await owner(() => saveLetterheadImage("logo", url));
      check(`${label} is refused, by a throw`, out instanceof Error, said(out));
    }
    const badKind = await owner(() => saveLetterheadImage("bank" as never, null));
    check("a picture that is not the logo or the signature is refused", badKind instanceof Error, said(badKind));
    const badUrl = await owner(() => saveLetterheadImage("logo", 7 as never));
    check("a URL that is not a string is refused", badUrl instanceof Error, said(badUrl));
    check("…and none of them moved the row or a file", JSON.stringify(await row()) === before && !!kept && existsSync(kept.path) && existsSync(foreign.path));
    rmSync(dirname(dirname(foreign.path)), { recursive: true, force: true });

    console.log("\n- clearing -");
    const clearedSignature = await owner(() => saveLetterheadImage("signature", null));
    now = await row();
    check("null clears the signature", clearedSignature === null && now.signatureUrl === undefined, said(now.signatureUrl));
    check("…and deletes its file", !existsSync(signature1.path));
    check("…leaving the logo", !!kept && now.logoUrl === kept.url, now.logoUrl);
  } finally {
    actAsUserForScript(null);
    await database.delete(users).where(eq(users.organizationId, ORG));
    await database.delete(studioSettings).where(eq(studioSettings.organizationId, ORG));
    await database.delete(auditLog).where(eq(auditLog.organizationId, ORG));
    await database.delete(organizations).where(eq(organizations.id, ORG));
    rmSync(resolve(process.cwd(), ".uploads", ORG), { recursive: true, force: true });
    console.log("org removed");
  }

  if (failures) {
    console.error(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("\nsettings verify passed");
  process.exit(0);
}

main().catch((err) => {
  console.error("settings verify failed:", err);
  process.exit(1);
});
