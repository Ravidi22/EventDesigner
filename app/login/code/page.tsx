import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CodeScreen } from "./code-screen";

export const metadata: Metadata = { title: "Verification Code" };

// The second step of a sign-in with two-step on (EVE-49). The password step left a signed, short-lived
// "two_factor" cookie and no session (lib/auth/auth.ts); without that cookie — its ten minutes are
// over, or this page was opened on its own — there is nothing to finish here, so back to /login with
// one line rather than a form that can only fail (Review Focus 2). The cookie's NAME is all this
// reads: Better Auth checks its signature when the code is sent.
export default async function CodePage() {
  const pending = (await cookies()).getAll().some((c) => c.name.endsWith("eve.two_factor") && c.value);
  if (!pending) redirect("/login?error=expired");
  return (
    <Suspense>
      <CodeScreen />
    </Suspense>
  );
}
