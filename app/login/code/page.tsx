import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { pendingSignIn, waitsOf } from "@/lib/auth/send-code";
import { safeNext } from "@/lib/auth/next-path";
import { expiredPath, maskEmail, unsentLine, type Unsent } from "@/lib/auth/two-factor";
import { CodeScreen } from "./code-screen";

export const metadata: Metadata = { title: "Verification Code" };

const UNSENT: readonly string[] = ["wait", "limit", "failed"] satisfies Unsent[];

// The second step of a sign-in with two-step on (EVE-49). The password step left a signed, short-lived
// "two_factor" cookie and no session (lib/auth/auth.ts); without that cookie, or once its ten minutes are
// over, there is nothing to finish here, so back to /login with one line rather than a form that can only
// fail (Review Focus 2). Better Auth checks the cookie's signature when the code is sent.
//
// Where the code comes from is the ACCOUNT's (EVE-218): opening or reloading this page never mails one.
export default async function CodePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const one = (name: string) => (typeof params[name] === "string" ? (params[name] as string) : null);
  const held = (await cookies()).getAll().some((c) => c.name.endsWith("eve.two_factor") && c.value);
  const pending = held ? await pendingSignIn() : null;
  if (!pending) redirect(expiredPath(safeNext(one("next"))));
  let mail: { to: string; wait: number; unsent: string | null } | null = null;
  if (pending.method === "email") {
    const why = one("unsent");
    const { again, hour } = await waitsOf(pending);
    // "limit" with the hour not spent is the per-IP rule, which is a minute's.
    const wait = why === "limit" ? hour || 60 : again;
    mail = { to: maskEmail(pending.email), wait: again, unsent: why && UNSENT.includes(why) ? unsentLine(why as Unsent, wait || undefined, true) : null };
  }
  return (
    <Suspense>
      <CodeScreen mail={mail} />
    </Suspense>
  );
}
