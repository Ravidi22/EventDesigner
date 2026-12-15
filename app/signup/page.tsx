import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { checkRedirectUri, googleConfig } from "@/lib/google/config";
import { redirectUriBlocks } from "@/lib/google/types";
import { waitlistArmed } from "@/lib/access/rules";
import { botCheckSiteKey } from "@/lib/bot-check/config";
import { publicPage } from "@/lib/seo/site";
import { SignupScreen } from "./signup-screen";

export const metadata: Metadata = publicPage({
  path: "/signup",
  title: "Sign Up",
  description:
    "פתיחת חשבון ב־Eve: משרטטים את האולם פעם אחת, והצעת המחיר, מפת ההצבה ורשימת הציוד נגזרות ממנו.",
});

export default async function SignupPage() {
  // As on /login: offered only where Google can finish, asked of the RUNNING deployment.
  await connection();
  const config = googleConfig();
  const google = config !== null && !redirectUriBlocks(checkRedirectUri(config));
  return (
    <Suspense>
      {/* The waitlist (lib/access/) words the lede — read from the environment, like the landing page. */}
      <SignupScreen early={waitlistArmed(process.env.ACCESS_WAITLIST)} google={google} botCheckKey={botCheckSiteKey()} />
    </Suspense>
  );
}
