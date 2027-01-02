"use client";
// An event's own rows in the client's shell, one list for its three pages: the event itself, whose screens
// switch in place, and the 3D and the help, each a page of its own.
import type { ReactNode } from "react";
import { Armchair, Box, Home, LifeBuoy, PenTool, ReceiptText } from "lucide-react";
import type { ClientStatus } from "@/lib/client-portal/types";
import { ClientShell, type ClientPerson, type ClientScreen, type ShellEvent } from "../../client-shell";

export type Tab = "home" | "sketch" | "seating" | "quote";

export const TITLE: Record<Tab | "scene" | "help", string> = { home: "האירוע שלכם", sketch: "סקיצה", scene: "תלת-ממד", seating: "הושבה", quote: "הצעת מחיר", help: "עזרה" };

export const hrefOf = (eventId: string, tab: Tab) => `/client/events/${eventId}${tab === "home" ? "" : `?tab=${tab}`}`;

/** The screen an address names. A quote the studio does not show is not a screen. */
export const tabOf = (value: string | null | undefined, prices: ClientStatus["prices"]): Tab =>
  value === "sketch" || value === "seating" || (value === "quote" && prices !== "off") ? value : "home";

export function EventShell({
  person,
  event,
  status,
  here,
  onOpen,
  children,
}: {
  person: ClientPerson;
  event: ShellEvent;
  status: ClientStatus;
  here: Tab | "scene" | "help";
  /** The event's page switches in place. */
  onOpen?: (tab: Tab) => void;
  children: ReactNode;
}) {
  const screen = (id: Tab, icon: ClientScreen["icon"], more: Partial<ClientScreen> = {}): ClientScreen => ({
    id,
    label: id === "home" ? "סקירה" : TITLE[id],
    icon,
    href: hrefOf(event.id, id),
    active: here === id,
    onOpen: onOpen && (() => onOpen(id)),
    ...more,
  });
  return (
    <ClientShell
      person={person}
      event={event}
      title={TITLE[here]}
      flush={here !== "home" && here !== "help"}
      drawing={here === "sketch" || here === "quote" || here === "scene"}
      screens={[
        screen("home", Home),
        screen("sketch", PenTool),
        { id: "scene", label: TITLE.scene, icon: Box, href: `/client/events/${event.id}/scene`, active: here === "scene", second: true },
        screen("seating", Armchair),
        ...(status.prices !== "off" ? [screen("quote", ReceiptText, { waits: status.quote?.answer.state === "open" ? "מחכה לאישור שלכם" : undefined })] : []),
        { id: "help", label: TITLE.help, icon: LifeBuoy, href: `/client/help?event=${event.id}`, active: here === "help" },
      ]}
    >
      {children}
    </ClientShell>
  );
}
