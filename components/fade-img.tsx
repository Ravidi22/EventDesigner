"use client";

import { useCallback, useState, type ImgHTMLAttributes, type ReactNode } from "react";

// A photograph that loads when it comes near the screen and fades in once it has (spec 2026-11-29
// §4.5). Until then the box behind it — every caller gives it `bg-inset` — is the placeholder.
//
// A photo already in the browser's cache can finish loading before React has attached `onLoad`
// (the server's HTML, then hydration), and would then wait at opacity 0 forever. The ref callback
// checks `complete` when the element arrives, which covers that case. `loadedSrc`, not a boolean,
// so a card that is handed another photo fades the new one in rather than showing it at once.
//
// A photo that FAILS (its object gone from the bucket, a stale URL) is never left at opacity 0 — an
// empty tile with no name (PR #7 review). It gives way to the caller's `fallback`, the picture the
// caller draws when there is no photo at all; without one, the <img> is shown so its alt text is.
// The same `complete` check catches a failure that happened before hydration: a finished request
// with no width is a broken one.
//
// ⚠ A plain <img>, for the reasons components/photo.tsx gives.

export function FadeImg({
  src,
  alt,
  className = "",
  onLoad,
  onError,
  fallback,
  ...rest
}: ImgHTMLAttributes<HTMLImageElement> & { src: string; alt: string; fallback?: ReactNode }) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const seen = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img?.complete) return;
      if (img.naturalWidth > 0) setLoadedSrc(src);
      else setFailedSrc(src);
    },
    [src],
  );
  const failed = failedSrc === src;
  if (failed && fallback !== undefined) return <>{fallback}</>;
  const shown = loadedSrc === src || failed;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- deliberate; see components/photo.tsx
    <img
      ref={seen}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      {...rest}
      onLoad={(e) => {
        setLoadedSrc(src);
        onLoad?.(e);
      }}
      onError={(e) => {
        setFailedSrc(src);
        onError?.(e);
      }}
      className={`${className} ease-fluid motion-safe:transition-opacity motion-safe:duration-150 ${shown ? "opacity-100" : "opacity-0"}`}
    />
  );
}
