"use client";

import { create } from "qrcode";

// The authenticator app's QR code (EVE-49): the otpauth:// URI as a QR matrix, drawn as SVG by React.
// Only the matrix comes from `qrcode` (no canvas, no data URL — nothing a CSP must allow), and this
// file is loaded with next/dynamic from the setup dialog alone, so the library reaches no other page.
//
// Dark on white whatever the theme around it: an app's camera reads a QR code that way. A row's dark
// modules are drawn as runs, one rect each, so a 41-module code is a few hundred rects, not a thousand.
export default function TotpQr({ uri }: { uri: string }) {
  const { size, get } = matrixOf(uri);
  const runs: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < size; y++) {
    let start = -1;
    for (let x = 0; x <= size; x++) {
      const dark = x < size && get(y, x) === 1;
      if (dark && start < 0) start = x;
      if (!dark && start >= 0) {
        runs.push({ x: start, y, w: x - start });
        start = -1;
      }
    }
  }
  return (
    <svg
      width={148}
      height={148}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="קוד QR להוספת Eve לאפליקציית האימות"
      shapeRendering="crispEdges"
      className="shrink-0 rounded-sm border border-border bg-white p-1.5 text-black"
    >
      {runs.map((r) => (
        <rect key={`${r.y}:${r.x}`} x={r.x} y={r.y} width={r.w} height={1} fill="currentColor" />
      ))}
    </svg>
  );
}

function matrixOf(uri: string) {
  const { modules } = create(uri, { errorCorrectionLevel: "M" });
  return { size: modules.size, get: (row: number, col: number) => modules.get(row, col) };
}
