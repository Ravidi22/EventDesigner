"use client";

import { useSyncExternalStore } from "react";
import { isAndroid, isAppleTouch, isInstalled } from "./device";
import { INSTALL_EVENT, INSTALL_KEY } from "./script";

/** Chromium's offer to install (not in TypeScript's DOM yet). It can be used once. */
interface InstallOffer extends Event {
  prompt(): Promise<unknown>;
}
type Holder = { [INSTALL_KEY]?: InstallOffer | null };

/** How Eve can be put on this device: the browser asks for us on an Android phone or on a computer, the
 *  person does it by hand on an iPhone or iPad. `null` = nothing to offer: already opened from its icon, or
 *  a browser that cannot. */
export type InstallWay = "android" | "computer" | "apple" | null;

function read(): InstallWay {
  if (isInstalled()) return null;
  if (isAppleTouch()) return "apple";
  if (!(window as Holder)[INSTALL_KEY]) return null;
  return isAndroid() ? "android" : "computer";
}

const subscribe = (onChange: () => void) => {
  window.addEventListener(INSTALL_EVENT, onChange);
  return () => window.removeEventListener(INSTALL_EVENT, onChange);
};

export function useInstallWay(): InstallWay {
  return useSyncExternalStore(subscribe, read, () => null);
}

/** Opens the browser's own question. Used up either way, so the button leaves with it; a browser that is
 *  willing to ask again sends a new offer. */
export async function install(): Promise<void> {
  const holder = window as Holder;
  const offer = holder[INSTALL_KEY];
  if (!offer) return;
  try {
    await offer.prompt();
  } finally {
    if (holder[INSTALL_KEY] === offer) holder[INSTALL_KEY] = null;
    window.dispatchEvent(new Event(INSTALL_EVENT));
  }
}
