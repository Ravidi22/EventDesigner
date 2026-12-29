// How the packing list and the load-in sheet print a row's ties (PackRow.ties, spec 2026-12-25
// DECIDE 10b): "+1 קשירה", "+3 קשירות".
export function tiesLabel(n: number): string {
  return n === 1 ? "+1 קשירה" : `+${n} קשירות`;
}
