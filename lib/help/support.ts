// How a person reaches the people behind Eve (EVE-38), read from the environment. PURE: the values are
// handed in. Each is optional, and what is missing is not offered; `reachable` false means none is set.
import { cleanEnv } from "@/lib/env/clean";
import { operatorEmails } from "@/lib/access/rules";

export interface Support {
  email: string | null;
  /** The form: a message reaches OPERATOR_EMAILS (their mail and their bell). */
  form: boolean;
}

const ADDRESS = /^[^\s@<>"?&]+@[^\s@<>"?&]+\.[^\s@<>"?&]+$/;

export function supportFrom(env: Record<string, string | undefined>): Support {
  const email = cleanEnv(env.SUPPORT_EMAIL);
  return {
    email: email && ADDRESS.test(email) ? email : null,
    form: operatorEmails(env.OPERATOR_EMAILS).size > 0,
  };
}

export const reachable = (s: Support): boolean => s.form || !!s.email;

export const MESSAGE_MIN = 5;
export const MESSAGE_MAX = 4000;
export const MESSAGES_PER_HOUR = 5;

/** The message as it is sent: trimmed and cut to size, or null when there is nothing in it. */
export function cleanMessage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // Control characters but the line breaks: a pasted log keeps its lines and nothing else.
  const text = value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim();
  return text.length < MESSAGE_MIN ? null : text.slice(0, MESSAGE_MAX);
}
