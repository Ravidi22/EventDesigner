import type { Metadata } from "next";
import { Suspense } from "react";
import { waitlistArmed } from "@/lib/access/rules";
import { SignupScreen } from "./signup-screen";

export const metadata: Metadata = { title: "יצירת חשבון · Eve" };

export default function SignupPage() {
  return (
    <Suspense>
      {/* The waitlist (lib/access/) words the lede — read from the environment, like the landing page. */}
      <SignupScreen early={waitlistArmed(process.env.ACCESS_WAITLIST)} />
    </Suspense>
  );
}
