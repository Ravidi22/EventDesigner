"use client";

// The bot-check widget on sign-up and forgot-password (EVE-21; the why is in lib/bot-check/rules.ts).
//
// Cloudflare Turnstile in MANAGED mode with `appearance: "interaction-only"`: most people see
// nothing at all — the browser is checked quietly and the form gets its token. Only a visitor
// Cloudflare is unsure of gets the checkbox, which then appears here, above the submit button.
//
// The form owns the token (`onToken`) and sends it with its action. A token is good for ONE server
// check, so after any answer that was not a success the form calls `reset()` through the ref and a
// fresh one is minted. Rendered only when the page was given a site key (lib/bot-check/config.ts) —
// with the check off, the forms do not render this at all.
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { FormError } from "@/components/auth-shell";
import { BOT_CHECK_BLOCKED, TURNSTILE_ORIGIN, type BotCheckAction } from "@/lib/bot-check/rules";

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string | undefined;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// `render=explicit`: the script waits for render() instead of scanning the page for a class name.
const SCRIPT_SRC = `${TURNSTILE_ORIGIN}/turnstile/v0/api.js?render=explicit`;

// One script for the whole tab, however many times a form mounts.
let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile missing")));
    script.onerror = () => {
      // Forget the failed attempt, so the next mount (after a blocker is turned off) tries again.
      loading = null;
      script.remove();
      reject(new Error("turnstile script failed to load"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export interface BotCheckHandle {
  /** Spend nothing more on the current token: clear it and have Cloudflare mint a new one. */
  reset(): void;
}

export function BotCheck({
  siteKey,
  action,
  onToken,
  ref,
}: {
  siteKey: string;
  action: BotCheckAction;
  /** The token once Cloudflare is satisfied; null while there is none (expired, reset, failed). */
  onToken: (token: string | null) => void;
  ref?: Ref<BotCheckHandle>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  // The latest callback, read by Cloudflare's callbacks — which are registered once, at render().
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useImperativeHandle(
    ref,
    () => ({
      reset() {
        onTokenRef.current(null);
        if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
      },
    }),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !box.current) return;
        widgetId.current =
          turnstile.render(box.current, {
            sitekey: siteKey,
            action,
            language: "he",
            theme: "light",
            size: "flexible",
            appearance: "interaction-only",
            callback: (token: string) => onTokenRef.current(token),
            // Turnstile refreshes an expired token on its own; until it does, there is none.
            "expired-callback": () => onTokenRef.current(null),
            "error-callback": () => onTokenRef.current(null),
          }) ?? null;
      })
      .catch(() => {
        if (!cancelled) setBlocked(true);
      });
    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [siteKey, action]);

  // The box is 0px tall while Cloudflare checks quietly, but as an item of the form's column it
  // would still cost one gap. So it stays OUT of the flow until it has height — the moment the
  // checkbox appears (65px), it takes its place above the submit button.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setShown(el.offsetHeight > 0));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // `contents`: the box and the message are items of the form's own column.
  return (
    <div className="contents">
      <div ref={box} className={shown ? undefined : "pointer-events-none absolute"} />
      <FormError message={blocked ? BOT_CHECK_BLOCKED : null} />
    </div>
  );
}
