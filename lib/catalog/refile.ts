// Which rows filed under "כוסות" (`tableware`) are really plates — read off the NAME's first word,
// the way a studio names a row ("צלחת ראשית", "תחתית זהב", "קערת מרק"). A glass that only mentions a
// base further on ("כוס עם תחתית") is still a glass. Used once, by scripts/refile-setting-rows.ts
// (EVE-132), when `plates` split off from `tableware`.
const PLATE_WORDS = ["צלחת", "צלחות", "תחתית", "תחתיות", "קערה", "קערת", "קערות"];

export function isPlateName(name: string): boolean {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return PLATE_WORDS.includes(first);
}
