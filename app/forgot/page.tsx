import type { Metadata } from "next";
import { ForgotScreen } from "./forgot-screen";

export const metadata: Metadata = { title: "Forgot Password" };

export default function ForgotPage() {
  return <ForgotScreen />;
}
