"use client";

import { useCallback, useState, type ImgHTMLAttributes } from "react";

// A photograph that loads when it comes near the screen and fades in once it has (spec 2026-11-29
// §4.5). Until then the box behind it — every caller gives it `bg-inset` — is the placeholder.
//
// A photo already in the browser's cache can finish loading before React has attached `onLoad`
// (the server's HTML, then hydration), and would then wait at opacity 0 forever. The ref callback
// checks `complete` when the element arrives, which covers that case. `loadedSrc`, not a boolean,
// so a card that is handed another photo fades the new one in rather than showing it at once.
//
// ⚠ A plain <img>, for the reasons components/photo.tsx gives.

export function FadeImg({ src, alt, className = "", onLoad, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { src: string; alt: string }) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const seen = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth > 0) setLoadedSrc(src);
    },
    [src],
  );
  const loaded = loadedSrc === src;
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
      className={`${className} ease-fluid motion-safe:transition-opacity motion-safe:duration-150 ${loaded ? "opacity-100" : "opacity-0"}`}
    />
  );
}
