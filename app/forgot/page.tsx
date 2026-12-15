import type { Metadata } from "next";
import { connection } from "next/server";
import { botCheckSiteKey } from "@/lib/bot-check/config";
import { ForgotScreen } from "./forgot-screen";

export const metadata: Metadata = { title: "Forgot Password" };

export default async function ForgotPage() {
  // The bot check (EVE-21) is asked of the RUNNING deployment, as /signup asks it.
  await connection();
  return <ForgotScreen botCheckKey={botCheckSiteKey()} />;
}
