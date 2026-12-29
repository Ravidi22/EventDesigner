// What this browser is, for the two things that depend on it: how Eve gets onto a home screen
// (./use-install.ts) and how a file leaves an installed Eve (lib/ui/save-file.ts). In the browser only.

/** Opened from its icon: a window of its own, with no address bar and no Back button. */
export function isInstalled(): boolean {
  // navigator.standalone is Safari's own word for it, older than the media query there.
  if ((navigator as Navigator & { standalone?: boolean }).standalone) return true;
  return window.matchMedia("(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)").matches;
}

/** An iPhone or an iPad. An iPad says it is a Mac; no Mac has a touch screen. */
export function isAppleTouch(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

export const isAndroid = (): boolean => /Android/.test(navigator.userAgent);
