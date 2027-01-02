---
paths:
  - "lib/suppliers/**"
  - "lib/orders/**"
  - "lib/marketplace/**"
  - "app/*/suppliers/**"
  - "app/*/marketplace/**"
  - "app/*/orders/**"
  - "components/control-bar.tsx"
---

# Suppliers, orders, procurement and the marketplace

Procurement is derived from the drawings, never typed. The marketplace is the one cross-tenant read. This is the short form: each rule's reasoning, history and "how it breaks" list is in `docs/decisions/suppliers-procurement.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **A supplier is an organisation, and the marketplace is the one cross-tenant read (2026-10-14).**
  - `organizations.kind` is `studio | supplier` (`OrgKind`). `requireDesigner()` (lib/auth/guard.ts) guards every events/venues/gallery/studio/outputs/meeting/present page: a supplier is sent to `/orders` (`ORG_HOME`), never shown an empty studio.
  - `useIsSupplier` is for wording only; which rows a query returns is decided server-side.
  - A supplier's catalog is the same `products` table; "published" IS `visibility: "public"`.
  - `lib/marketplace/actions.ts` is the only module that reads another organisation's rows: `published()` = supplier org + public + not archived, joined to the supplier's public profile (name, phone, logo, Instagram, address) and nothing else (`check:marketplace`). A studio's own public rows never cross; the kind filter keeps them home.
  - Adding is copying (`addToCatalog`): the supplier's price becomes `costPrice`, with no `unitPrice`, and the photo is copied under the studio's own key prefix (`lib/files/copy.ts`). Nothing ever writes into the copy from the source; `acceptSourcePrice` takes a new price only when pressed.

- **Orders are a procurement group, sent, and the supplier's answer is typed by the supplier (`lib/orders/`).**
  - `supplier_org_id` is the one column that names another tenant on purpose (`fetchIncomingOrders`).
  - `status` may be typed because it is the OTHER party's answer (`answerOrder`; `setOrderStatus` for an unlinked supplier).
  - Order lines carry the studio's unit cost, so `lib/orders/` is on the cost side: `check:costs` forbids importing it from a client-facing surface.

- **A product's procurement facts are three words and nothing required (2026-10-30, the user: the suppliers screen "does nothing… the product card is not easy to use"; spec docs/superpowers/specs/2026-10-30-product-procurement-simplification-design.md, migration 0024 `products.spare_rate` — applied to `develop` only).**
  - `STOCK_KIND_LABEL` holds the three words; nothing in the drawer's רכש ועלות is required.
  - `Product.spareRate` (whole %) multiplies the ORDER line in `orderQuantity` (procurement.ts; readiness.ts reads the same) — consumables only, never rentals, never a usage log.

- **Procurement is derived, never typed.** `lib/suppliers/procurement.ts` reduces the drawings in a date window; there is no "how much did I use" input anywhere and there must not be.
  - `Product.stockKind` picks the reduction: `consumable` summed, `owned` peaked against `stockQty` in its busiest morning or evening, `rented` listed per event.
  - Only events with an `issued_quotes` row feed the order; undrawn, unmeasured and unquoted events are counted and stated on screen, never absorbed.

- **ספקים ורכש is two tabs and the marketplace (2026-12-03, the user's claude.ai/design board "Suppliers" 2a/2b, design project 191cd470… — Production/Suppliers/Marketplace/Billing.dc.html are its REDESIGN 1–4 of 4; all four built on the same branch (PR #14); branch feat/2026-12-03-suppliers-redesign).**
  - The tabs are להזמין (`to-order-tab.tsx`) and הספקים שלי (`my-suppliers-tab.tsx`); old `?tab=` names land through `tabOf`.
  - Which lines a sent order holds is DERIVED (lib/suppliers/to-order.ts, `check:to-order`): an event's share of an item when the order is to that supplier, not declined, carries the variant, and its window covers the event's day — readiness's rule.
  - An order is sent over its card's first–last event day, not the screen's window.
  - `suppliers-rail.tsx` is kept free of the tabs' code. The sidebar has NO שוק הספקים row: ספקים ורכש matches /marketplace.
  - Every list bar is `components/control-bar.tsx`.

- **גילוי ספקים** (/marketplace) has a shop | product toggle; the by-product comparison is `lib/marketplace/compare.ts` (`check:market-compare`).

- **Owned stock is counted per morning and per evening, and the sketch warns while it is drawn (2026-12-31).** `EventDemand.part`; the peak is per `date|part`. `fetchStockElsewhere` + `shortStock` (lib/production/short-stock.ts) in the studio's `mode="full"` alone, never in the meeting: the line names another client.
