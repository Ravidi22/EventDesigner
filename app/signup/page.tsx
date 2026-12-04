import type { Metadata } from "next";
import { Suspense } from "react";
import { waitlistArmed } from "@/lib/access/rules";
import { publicPage } from "@/lib/seo/site";
import { SignupScreen } from "./signup-screen";

export const metadata: Metadata = publicPage({
  path: "/signup",
  title: "Sign Up",
  description:
    "פתיחת חשבון ב־Eve: משרטטים את האולם פעם אחת, והצעת המחיר, מפת ההצבה ורשימת הציוד נגזרות ממנו.",
});

export default function SignupPage() {
  return (
    <Suspense>
      {/* The waitlist (lib/access/) words the lede — read from the environment, like the landing page. */}
      <SignupScreen early={waitlistArmed(process.env.ACCESS_WAITLIST)} />
    </Suspense>
  );
}
