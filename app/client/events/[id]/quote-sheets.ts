import { ReceiptText } from "lucide-react";
import type { SheetTab } from "@/components/panel-sheet";

/** The quote's one sheet on a phone, in a file of its own: its pages (./client-quote.tsx) load later. */
export const QUOTE_SHEETS: SheetTab[] = [{ id: "quote", label: "פרטי ההצעה", icon: ReceiptText }];
