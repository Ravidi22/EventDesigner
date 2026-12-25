// The keyboard, screen by screen (EVE-38). PURE data. Every key was read out of the code that handles it,
// and `npm run check:help` holds each row to the line that does (lib/help/help.check.ts HANDLED_BY).
//
// `keys` are caps to press together; a row with two ways of doing it lists both. The arrows are drawn as
// arrows, never named "right" or "left": this page is RTL and the plan is not.

export interface Shortcut {
  id: string;
  keys: readonly (readonly string[])[];
  does: string;
}

export interface ShortcutGroup {
  id: "plan" | "studio" | "halls" | "scene" | "present";
  title: string;
  rows: readonly Shortcut[];
}

export const SHORTCUTS: readonly ShortcutGroup[] = [
  {
    id: "plan",
    title: "בכל תוכנית",
    rows: [
      { id: "pan", keys: [["רווח"]], does: "החזקה וגרירה מזיזות את התוכנית" },
      { id: "zoom", keys: [["+"], ["-"]], does: "התקרבות והתרחקות" },
      { id: "tape", keys: [["M"]], does: "סרט מדידה" },
      { id: "escape", keys: [["Esc"]], does: "צעד אחד אחורה: מהכלי, ואז מהבחירה" },
      { id: "undo", keys: [["Ctrl", "Z"]], does: "ביטול" },
      { id: "redo", keys: [["Ctrl", "Y"], ["Ctrl", "Shift", "Z"]], does: "ביצוע מחדש" },
    ],
  },
  {
    id: "studio",
    title: "בסטודיו",
    rows: [
      { id: "copy", keys: [["Ctrl", "C"], ["Ctrl", "X"], ["Ctrl", "V"]], does: "העתקה, גזירה והדבקה" },
      { id: "duplicate", keys: [["Ctrl", "D"]], does: "שכפול" },
      { id: "all", keys: [["Ctrl", "A"]], does: "בחירת הכול" },
      { id: "group", keys: [["Ctrl", "G"]], does: "חיבור שולחנות לשולחן אחד" },
      { id: "ungroup", keys: [["Ctrl", "Shift", "G"]], does: "פירוק החיבור" },
      { id: "lock", keys: [["Ctrl", "Shift", "L"]], does: "נעילה ושחרור" },
      { id: "order", keys: [["Ctrl", "]"], ["Ctrl", "["]], does: "הבאה לחזית, שליחה לרקע" },
      { id: "nudge", keys: [["↑ ↓ ← →"]], does: "הזזה. עם Shift צעד גדול, עם Alt צעד עדין" },
      { id: "delete", keys: [["Delete"]], does: "מחיקה" },
    ],
  },
  {
    id: "halls",
    title: "בתוכנית המתחם",
    rows: [
      { id: "walls", keys: [["W"]], does: "שרטוט קירות" },
      { id: "hand", keys: [["H"]], does: "יד: גרירת התוכנית" },
      { id: "finish", keys: [["Enter"]], does: "סיום הקו או סגירת השטח" },
      { id: "length", keys: [["0-9"], ["Tab"]], does: "הקלדת אורך מדויק בזמן שרטוט" },
      { id: "nudge", keys: [["↑ ↓ ← →"]], does: "הזזה ב־10 ס״מ, ועם Shift ב־50" },
      { id: "order", keys: [["Ctrl", "]"], ["Ctrl", "["]], does: "קדימה ואחורה, ועם Shift לחזית ולרקע" },
    ],
  },
  {
    id: "scene",
    title: "בתלת־ממד",
    rows: [
      { id: "walk", keys: [["W", "A", "S", "D"], ["↑ ↓ ← →"]], does: "הליכה בחדר. עם Shift מהר יותר" },
      { id: "height", keys: [["E"], ["Q"]], does: "עלייה וירידה" },
    ],
  },
  {
    id: "present",
    title: "במצגת ללקוח",
    rows: [
      { id: "turn", keys: [["←"], ["→"]], does: "לתמונה הבאה ולקודמת" },
      { id: "like", keys: [["Enter"], ["L"]], does: "סימון תמונה שאהבו" },
      { id: "close", keys: [["Esc"]], does: "סגירה" },
    ],
  },
];

/** Who sees which: a supplier's plan is an item's own, and the client's keys are none. */
export const SHORTCUTS_FOR = { studio: ["plan", "studio", "halls", "scene", "present"], venue: ["plan", "halls", "scene", "present"], supplier: ["plan"] } as const;
