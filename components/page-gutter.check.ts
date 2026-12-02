// npm run check:page-gutter — a page and its loading skeleton wear the SAME frame constant from
// ./page-gutter.ts, so neither can drift back to a literal of its own.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const PAIRS = [
  { files: ["app/(app)/halls/halls-screen.tsx", "app/(app)/halls/halls-pending.tsx"], constant: "CANVAS_PAGE" },
  { files: ["app/(app)/billing/[id]/document-view.tsx", "app/(app)/billing/[id]/document-pending.tsx"], constant: "PAGE_GUTTER" },
  { files: ["app/(app)/bookings/[id]/sketch/page.tsx", "app/(app)/bookings/[id]/sketch/loading.tsx"], constant: "CANVAS_PAGE" },
] as const;

// What the frames were written as before the constants existed.
const RETIRED = ["flex h-full flex-col p-4", "px-8 pb-10 pt-6", "gap-3 px-3 pb-3"];

const fail = (what: string): never => {
  console.error(`FAIL: ${what}`);
  process.exit(1);
};

const root = process.cwd();
for (const { files, constant } of PAIRS) {
  for (const file of files) {
    const text = readFileSync(join(root, file), "utf8");
    const imports = [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*"@\/components\/page-gutter"/g)];
    if (!imports.some((m) => m[1].split(",").map((s) => s.trim()).includes(constant))) fail(`${file} does not import ${constant}`);
    for (const literal of RETIRED) if (text.includes(literal)) fail(`${file} still has the literal "${literal}"`);
    console.log(`  ok   ${file} wears ${constant}`);
  }
}
console.log("check:page-gutter passed");
