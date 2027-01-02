// The client side's shapes — hand-built, never the studio's types with fields stripped. A narrower
// type cannot leak a field nobody remembered to remove (see the note at the top of ./actions.ts).
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { Conflict } from "@/lib/design-document/delta";
import type { Product } from "@/lib/catalog/types";
import type { VenueGeometry } from "@/lib/venues/types";
import type { QuoteFigures, QuoteLayout, ResolvedSection } from "@/lib/quotes/layout";
import type { BusinessSettings } from "@/lib/settings/types";
import type { ClientPrices, ClientStart } from "./access";
import type { QuoteAnswer } from "./quote-answer";
import type { SavedTables } from "./layouts";
import type { ClientPrice, PriceEstimate } from "./prices";

/** One event, as its client sees it. */
export interface ClientEvent {
  id: string;
  /** "" until the designer sets one — the client's own event may genuinely have no date yet. */
  date: string;
  time?: string;
  /** The zones, already joined into a label by the studio. */
  where: string;
  guests: number;
  venueName?: string;
  /** Which studio is designing it. A client can, in principle, have events with two. */
  studioName: string;
  /** The studio closed its business (EVE-22): the event stays on the list, saying so, and opens no
   *  sketch or 3D any more. */
  studioClosed?: boolean;
}

/** event_clients.role: an editor proposes changes to the sketch, a viewer only looks. */
export type ClientRole = "viewer" | "editor";

/** How the client reaches the studio — the letterhead the quote already prints. */
export interface StudioContact {
  name: string;
  phone: string;
  email: string;
  instagram: string;
}

export interface ClientEventDetail extends ClientEvent {
  role: ClientRole;
  studio: StudioContact;
}

/** The open proposal, as its client edits it. */
export interface ProposalView {
  id: string;
  status: "draft" | "submitted";
  /** The designer's drawing as it stood when this draft was forked (or last rebased). */
  base: DesignDocumentContent;
  content: DesignDocumentContent;
  /** Bumped by every save; a save that names an older one is refused (two phones, one couple). */
  revision: number;
  note: string;
  submittedAt: string | null;
  /** Set on the one read that carried the draft onto a newer drawing: the client's changes the
   *  designer had since overridden, which were dropped. Empty otherwise. */
  dropped: Conflict[];
}

/** The designer's last answer, for the line on the client's page. */
export interface ProposalOutcome {
  id: string;
  resolvedAt: string;
  accepted: number;
  total: number;
  reply: string;
}

/** Everything the client's sketch page needs, in one read. */
export interface ClientSketch {
  event: ClientEventDetail;
  /** The event's venue — what eventPlan draws on. Null before the designer picked one. */
  venueId: string | null;
  geometry: VenueGeometry;
  /** The event's zones, in the designer's order — what the canvas frames. */
  zoneIds: string[];
  /** The designer's current drawing — what the client looks at, and what a new draft forks from. */
  designer: { content: DesignDocumentContent; version: number };
  /** Client-safe rows (./safe-product.ts): what the plans use, the studio's table types, its chairs
   *  and the pieces a stage is laid from. Never the catalog, never a price. */
  products: Product[];
  /** Ids of the products the studio opened to this client: theirs to add, swap, move and take away. */
  open: string[];
  /** What the studio shows of money (./access.ts). "off": the two below are empty and null. */
  prices: ClientPrices;
  /** The open items' list prices, by the id each is placed under. */
  itemPrices: Record<string, ClientPrice>;
  /** What the open proposal would change at list price. */
  estimate: PriceEstimate | null;
  /** What a proposal may start from besides the studio's sketch, null = nothing else. */
  start: StartOffer | null;
  proposal: ProposalView | null;
  outcome: ProposalOutcome | null;
}

/** The studio's offer (./access.ts ClientStart), with what its layouts are worked out of. */
export interface StartOffer extends ClientStart {
  guests: number | null;
  /** The offered saved sketches: their tables, and nothing else of them. */
  saved: SavedTables[];
}

/** What an open event page asks again while it stands open: the studio may show the quote, or send a new
 *  one, at any minute. No price is in it. */
export interface ClientStatus {
  prices: ClientPrices;
  /** The issued quote's stamp and where it stands. Null: none was sent, or the studio shows none. */
  quote: { issuedAt: number; answer: QuoteAnswer } | null;
  /** Who to call, for a page that reads nothing else of the event (the help). */
  studio: StudioContact;
}

export interface ClientQuotePhoto {
  id: string;
  src: string;
  name: string;
}

/** The issued quote as its client reads it: the pages that were sent, with only the prices they print
 *  (./prices.ts quoteAsSent). */
export interface ClientQuote {
  /** Of the PDF, as the studio's own is titled. */
  title: string;
  issuedAt: number;
  reference: string;
  /** Whether it was approved, and whether this person may (./quote-answer.ts). */
  answer: QuoteAnswer;
  /** The studio's drawing moved on after it was issued. */
  moved: boolean;
  clientName: string;
  eventType?: string;
  settings: BusinessSettings;
  layout: QuoteLayout;
  sections: ResolvedSection[];
  figures: QuoteFigures;
  /** By section key, and by the page keys (COVER_PHOTO…). */
  photos: Record<string, ClientQuotePhoto[]>;
  palette: { shades: { name: string; swatch?: string }[]; cloths: string[] };
  /** The sealed drawing it was made from, and the client-safe rows it draws with. */
  content: DesignDocumentContent;
  products: Product[];
}

/** A user-correctable failure, worded for the client (Next redacts thrown messages in production). */
export interface ClientError {
  error: string;
  /** The row moved on under this device — reload rather than retry. */
  stale?: boolean;
  /** …because the server took something out of the draft before sending it, not another device. */
  trimmed?: boolean;
}
