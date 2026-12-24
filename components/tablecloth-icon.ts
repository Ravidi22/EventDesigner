// The tablecloth's icon (Ravid, 2026-12-24: "the icon of מפה is a shirt? need to change it") — lucide
// has none. A round top seen a little from above, the cloth falling from it in folds to a hem. Made
// with lucide's own factory, so it takes the same props (size, strokeWidth, className) and fits
// wherever a LucideIcon goes (the inspector's groups, a picker's icon).
import { createLucideIcon } from "lucide-react";

export const Tablecloth = createLucideIcon("tablecloth", [
  ["path", { d: "M3 8c0-1.66 4.03-3 9-3s9 1.34 9 3-4.03 3-9 3-9-1.34-9-3Z", key: "top" }],
  ["path", { d: "M3 8 2 18.5c2.5 1.6 17.5 1.6 20 0L21 8", key: "fall" }],
  ["path", { d: "M8 10.7 7.5 20", key: "fold-a" }],
  ["path", { d: "M12 11v9.5", key: "fold-b" }],
  ["path", { d: "M16 10.7l.5 9.3", key: "fold-c" }],
]);
