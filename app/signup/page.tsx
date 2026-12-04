import type { Metadata } from "next";
import { Suspense } from "react";
import { publicPage } from "@/lib/seo/site";
import { SignupScreen } from "./signup-screen";

export const metadata: Metadata = publicPage({
  path: "/signup",
  title: "יצירת חשבון",
  description:
    "פתיחת חשבון ב־Eve: משרטטים את האולם פעם אחת, והצעת המחיר, מפת ההצבה ורשימת הציוד נגזרות ממנו.",
});

export default function SignupPage() {
  return (
    <Suspense>
      <SignupScreen />
    </Suspense>
  );
}
