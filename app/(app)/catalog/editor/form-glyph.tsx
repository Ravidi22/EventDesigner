// A PART'S KIND OF SHAPE as a 16 px glyph (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md
// §2, the boards' four: מסובב · מסלול · חיתוך · מעטפת) — at the end of a tree row, and on the part
// mode's chip. The glyph is decoration: its kind's name goes on the row's `title`.
import type { FormKind } from "@/lib/catalog/part-registry";

/** Each kind's name, as the spec and the boards word it. */
export const FORM_NAME: Record<FormKind, string> = { turned: "מסובב", rod: "מסלול", cut: "חיתוך", shell: "מעטפת" };

const PATH: Record<FormKind, string> = {
  turned: "M9 3h6M10 3c0 5-4 6-4 10s3 6 4 8h4c1-2 4-4 4-8s-4-5-4-10",
  rod: "M3 19c4 0 5-6 9-8s6-6 9-6",
  cut: "M12 2l8 7-3 12H7L4 9zM4 9h16",
  shell: "M8 4h8l4 13H4zM4 17c3 3 13 3 16 0",
};

export function FormGlyph({ form, size = 16, className }: { form: FormKind; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d={PATH[form]} />
    </svg>
  );
}
