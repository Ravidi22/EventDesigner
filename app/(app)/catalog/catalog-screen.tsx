"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { PackagePlus } from "lucide-react";
import type { Product } from "@/lib/catalog/types";
import { productCopy } from "@/lib/catalog/product-copy";
import { CATEGORIES } from "@/lib/catalog/categories";
import { useCatalog } from "@/lib/catalog/use-catalog";
import { saveFile } from "@/lib/ui/save-file";
import {
  CSV_BOM,
  IMPORT_MAX_BYTES,
  inventoryFileName,
  productsToCsv,
  readCsvFile,
  refusedNote,
  type CsvSupplier,
} from "@/lib/catalog/csv";
import { TEMPLATE_FILE_NAME, csvTemplate } from "@/lib/catalog/csv-template";
import { fetchSuppliers } from "@/lib/suppliers/actions";
import { useHeaderSearch } from "@/components/header-search-context";
import { Button } from "@/components/button";
import { EmptyState, NoResults } from "@/components/empty-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { ProductCard, hasDetailLine, shownPrice } from "./product-card";
import { useProductViewer } from "./use-product-viewer";
import { LazyBuildSheetDialog } from "./build-sheet/build-sheet-lazy";
import { VirtualGrid } from "@/components/virtual-grid";
import { FirstCatalog } from "./first-catalog";
import { Filters, EMPTY_FILTERS, hasActiveFilters, matchesFilters, type FilterState, type SourcingFilter } from "./filters";
import { BulkSourcingBar } from "./bulk-sourcing-bar";
import { ProductDrawer, blankProduct } from "./product-drawer";
import { blankComposite } from "./composite-drawer";
import { COMPOSITE_CATEGORY, settingRow } from "@/lib/catalog/composition";
import { laidPreset } from "@/lib/studio/setting-edit";
import { defaultVariantId } from "@/lib/studio/catalog-resolver";
import { knownFlowersOf, type KnownFlower } from "@/lib/catalog/flowers";
import { useIsSupplier } from "@/components/org-kind-context";
import { useRoleCan } from "@/components/studio-role-context";
import { StockDialog } from "./stock-dialog";
import { usePref } from "@/components/use-pref";
import { useResolved } from "@/components/use-resolved";
import { CatalogSkeletonRegion } from "./catalog-pending";
import { CATALOG_SORT_IDS, shownSort, sortProducts } from "@/lib/catalog/order";
import { catalogBody, offersReadRetry } from "@/lib/catalog/read-error";

/** Until the marketplace answers, the drawer offers its own vocabulary — one stable empty list. */
const NO_FLOWERS: KnownFlower[] = [];

/** "סט כלי שולחן חדש" (EVE-147, board 2): a new set opens laid "קלאסי" with this catalog's rows, unnamed. */
function newSet(products: readonly Product[]): Product {
  return settingRow("", "", laidPreset("classic", products, () => crypto.randomUUID(), defaultVariantId));
}

export function CatalogScreen({
  products: productsRead,
  marketFlowers: flowersRead,
  initialSourcing = null,
}: {
  /** The read page.tsx started and did not wait for — the bar is drawn before it lands. */
  products: Promise<Product[]>;
  marketFlowers: Promise<KnownFlower[]>;
  /** From `?sourcing=` — the procurement tab's "שייכו ספק" lands here with the lens set. */
  initialSourcing?: SourcingFilter | null;
}) {
  // The catalog comes from page.tsx's server-side read; the hook primes the studio's synchronous
  // cache with it and hands back the list plus the three write paths.
  const { products, ready, error, save, saveExplained, saveStock, remove, importMany, reload } = useCatalog(productsRead);
  // A role that does not edit the catalog (crew, EVE-182) browses it: no add, import, export, copy,
  // delete or bulk bar, and a card opens the stock count (./stock-dialog.tsx) instead of the drawer.
  // Its rows come priceless from the server (fetchProducts), so no price is shown either.
  const canEdit = useRoleCan("catalog");
  const priced = useRoleCan("money");
  const [counting, setCounting] = useState<Product | null>(null);
  const marketFlowers = useResolved(flowersRead).value ?? NO_FLOWERS;
  // A supplier sells LED strips and stage skirts; a studio has one built-in of each (lib/catalog/built-in.ts).
  const supplierOrg = useIsSupplier();
  const [filters, setFilters] = useState<FilterState>(() => ({ ...EMPTY_FILTERS, sourcing: initialSourcing }));
  // How this device likes the list shown and ordered (spec 2026-11-29 §4.3).
  const [viewMode, setViewMode] = usePref("catalog.view", "grid", ["grid", "list"] as const);
  const [remembered, setSort] = usePref("catalog.sort", "newest", CATALOG_SORT_IDS);
  // A device a designer also uses may remember a price sort, which priceless rows (crew) are not
  // offered: shown and sorted as newest, ONE answer for the bar's Select and the list (EVE-192).
  const sort = shownSort(remembered, priced);
  const [editing, setEditing] = useState<Product | null>(null);
  // The product the "…" menu has asked to delete. ONE dialog for the whole screen rather than one
  // per card, and it is here because this is where the delete itself already lives.
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** A file is being read and stored: one at a time. */
  const [importing, setImporting] = useState(false);
  // The "3D" chip on a card opens ONE product dialog for the screen (./use-product-viewer.tsx); its
  // verb is the drawer. The callback is stable — ProductCard is memo.
  const { open3d, viewer } = useProductViewer();
  const onView3D = useCallback(
    (p: Product) => open3d(p, canEdit ? { label: "עריכת הפריט", onClick: () => setEditing(p) } : { label: "ספירת מלאי", onClick: () => setCounting(p) }),
    [open3d, canEdit],
  );
  // The drawer's preview pill opens the SAME dialog — one viewer on the screen — with no verb: the
  // drawer it is opened from is the edit.
  const onDraft3D = useCallback((p: Product) => open3d(p), [open3d]);
  // The manufacturing drawing: ONE dialog, mounted on its first opening and then only hidden.
  const [building, setBuilding] = useState<{ product: Product; open: boolean } | null>(null);
  const onBuildSheet = useCallback((p: Product) => setBuilding({ product: p, open: true }), []);
  const fileRef = useRef<HTMLInputElement>(null);
  // The visible search box lives in the top header now (AppShell) — its value flows down
  // through context rather than a second, redundant input inside this page.
  const { value: search, setValue: setSearch } = useHeaderSearch();

  // F-4.5: archived products are hidden from the catalog (placements still resolve them).
  const visible = useMemo(() => products.filter((p) => !p.archived), [products]);
  // The flowers the drawer's spec rows offer: the vocabulary, the names this studio already uses
  // (archived arrangements included — a name is a name whether or not the row is still on sale)
  // and the stems the marketplace sells, with their colours.
  const knownFlowers = useMemo(() => knownFlowersOf(products, marketFlowers), [products, marketFlowers]);
  // `search` is held in the header-search context rather than in `filters`, so it's spliced in
  // here — the predicate itself is the same one the studio's catalog rail runs.
  const filtered = useMemo(
    () => sortProducts(visible.filter((p) => matchesFilters(p, { ...filters, search })), sort, shownPrice),
    [visible, filters, search, sort],
  );
  // One card with flowers, parts or tags gives every card that line's room: the grid stays one height.
  const detailRow = useMemo(() => filtered.some(hasDetailLine), [filtered]);

  const deleteProduct = async (id: string) => {
    const { archived } = await remove(id);
    setNotice(archived ? "המוצר משובץ באירועים או בפריט מורכב ולכן הועבר לארכיון - ההצבות נשמרו." : null);
  };
  const confirmDelete = () => {
    // Closed first, and the delete is not awaited: the row is gone from the list the moment the
    // hook's optimistic state updates, and a dialog still sitting over it while that happens reads
    // as a question that was not answered. The drawer it was asked from (still open behind the
    // question) goes with it — the row it shows is the one being deleted.
    const target = deleting;
    setDeleting(null);
    if (!target) return;
    if (editing?.id === target.id) setEditing(null);
    void deleteProduct(target.id);
  };
  // A copy is a NEW row of the studio's own, saved at once: fresh ids, its shades' looks re-keyed, and
  // not public, not a marketplace copy, not counted on the shelf. lib/catalog/product-copy.ts builds
  // it, for the studio's rail too (EVE-196). Built from the list this tab read: a photo another tab
  // replaced (and deleted) since is left out by the save, which says so on the notice line (EVE-198).
  const duplicateProduct = (p: Product) => {
    void save(productCopy(p, crypto.randomUUID(), () => crypto.randomUUID()), undefined, setNotice);
  };

  const importCsv = async (file: File | undefined) => {
    if (!file || importing) return;
    setImporting(true);
    setNotice(null);
    try {
      // A composite is made of other rows (lib/catalog/composition.ts) and a spreadsheet line cannot say
      // which: its category is not one a row can be imported into.
      // A studio's built-in-only categories and the suppliers' own (lib/catalog/built-in.ts) take no row
      // by hand: those lines are left out and named, one sentence each. A supplier sells those things
      // and imports them.
      const { products: added, refused, problem } = readCsvFile(
        // Past the size it takes, only enough of the file to be refused by it.
        await file.slice(0, IMPORT_MAX_BYTES + 1).arrayBuffer(),
        CATEGORIES.filter((c) => c.id !== COMPOSITE_CATEGORY),
        () => crypto.randomUUID(),
        { isSupplier: supplierOrg },
      );
      if (problem) return setNotice(problem);
      if (added.length === 0) return setNotice(`לא יובאו שורות מהקובץ. ${refusedNote(refused)}`);
      // A failed write is the error line's to say; nothing was added.
      if (!(await importMany(added))) return;
      const next = supplierOrg ? `${added.length === 1 ? "הוא טיוטה" : "הם טיוטות"} עד הפרסום בשוק הספקים.` : "וריאנטים ושדות מיוחדים מוזנים ידנית.";
      setNotice(`${added.length === 1 ? "נוסף מוצר אחד" : `נוספו ${added.length.toLocaleString("he-IL")} מוצרים`} מהקובץ. ${next} ${refusedNote(refused)}`.trim());
    } catch {
      setNotice("הקובץ לא נקרא. נסו שוב.");
    } finally {
      setImporting(false);
    }
  };

  const downloadCsv = (name: string, text: string) => saveFile(new File([text], name, { type: "text/csv;charset=utf-8" }));
  const downloadTemplate = () => downloadCsv(TEMPLATE_FILE_NAME, csvTemplate(CATEGORIES, { isSupplier: supplierOrg }));

  // The stock sheet: what the studio owns, how much of it, what it costs and who it comes from.
  //
  // It exports `filtered` — the rows on screen, in screen order — because the button sits in the
  // same bar as the "N מוצרים" count, and a file that quietly held 300 rows next to a count saying
  // 12 would make the count the lie. The notice says so when a filter was in fact narrowing it.
  const exportInventory = async () => {
    // A named supplier is a nicety on this sheet, not the point of it, so a supplier list that
    // will not load leaves that one column empty instead of failing the whole export.
    let suppliers: CsvSupplier[] = [];
    try {
      suppliers = await fetchSuppliers();
    } catch {
      // Empty ספק column; the stock counts are what the designer came for.
    }
    // Stock is what the sheet is for, and a composite is no stock of its own — its parts are rows of
    // their own on the same sheet.
    const stock = filtered.filter((p) => !p.composition);
    const outcome = await downloadCsv(inventoryFileName(), CSV_BOM + productsToCsv(stock, CATEGORIES, suppliers));
    if (outcome === "cancelled") return;
    if (outcome === "blocked") return setNotice("הקובץ מוכן - לחצו שוב על הייצוא.");
    const scope = hasActiveFilters({ ...filters, search }) ? " (לפי הסינון הפעיל)" : "";
    setNotice(`יוצאו ${stock.length} מוצרים לקובץ${scope}. הקובץ כולל עלויות - פנימי בלבד.`);
  };

  // "No products yet" and "not loaded yet" look identical in the data and mean opposite things —
  // showing the first-run screen to a designer with 300 products, for the length of one fetch, is
  // the kind of flicker that reads as data loss. `ready` is what separates them: until then the bar
  // is drawn for real over card skeletons (catalog-pending.tsx), and the first-run screen only once
  // the read has said there is nothing (spec DECIDE 5). A failed save or import on an empty catalog
  // keeps that screen under its error line; only a failed READ leaves the body empty (catalogBody).
  const body = catalogBody({ ready, error, visible: visible.length, filtered: filtered.length });
  const firstRun = body === "first-run";

  return (
    <div className={PAGE_GUTTER} aria-busy={!ready}>
      {error && (
        <p className="mb-4 flex items-center gap-3 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink" role="alert">
          {error}
          {/* Only a failed read is answered by reading again — under a failed save this button
              would read as "save it again" and only reload the list (lib/catalog/read-error.ts). */}
          {offersReadRetry(error) && (
            <Button variant="outline" size="sm" className="ms-auto" onClick={() => void reload()}>
              נסו שוב
            </Button>
          )}
        </p>
      )}
      {/* The file picker and its answer stand in every state: an empty catalog imports too (EVE-44). */}
      {canEdit && (
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            void importCsv(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      )}

      {notice && (
        <p className="mb-4 rounded-lg card px-4 py-2.5 text-sm text-ink-soft" role="status">
          {notice}
        </p>
      )}

      {firstRun ? (
        // First run (F-2.3): an empty catalog is the adoption blocker, so this teaches what the
        // catalog is for and makes adding the first product the obvious next move.
        canEdit ? (
          <FirstCatalog
            supplier={supplierOrg}
            importing={importing}
            onAdd={() => setEditing(blankProduct())}
            onImport={() => fileRef.current?.click()}
            onTemplate={downloadTemplate}
          />
        ) : (
          <EmptyState icon={PackagePlus} title="הקטלוג עדיין ריק" body="הפריטים שבעלי העסק והמעצבים מוסיפים לקטלוג יופיעו כאן, עם ספירת המלאי שלהם." />
        )
      ) : (
        <>
          <Filters
            value={filters}
            onChange={setFilters}
            products={visible}
            resultCount={filtered.length}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onAddProduct={canEdit ? () => setEditing(blankProduct()) : undefined}
            onAddComposite={canEdit ? () => setEditing(blankComposite()) : undefined}
            // A set is laid with the studio's own plates and glasses — a supplier has no set to make.
            onAddSet={supplierOrg || !canEdit ? undefined : () => setEditing(newSet(products))}
            onImportCsv={canEdit ? () => fileRef.current?.click() : undefined}
            onCsvTemplate={canEdit ? downloadTemplate : undefined}
            // The stock sheet carries the costs: not crew's.
            onExportCsv={priced ? () => void exportInventory() : undefined}
            priced={priced}
            searchValue={search}
            onSearchChange={setSearch}
            sort={sort}
            onSortChange={setSort}
            pending={!ready}
          />

          {/* Bulk procurement facts for the filtered set — only while something IS filtered, so
              the bar never offers to re-source the whole catalog by accident. */}
          {canEdit && ready && hasActiveFilters({ ...filters, search }) && <BulkSourcingBar products={filtered} onDone={reload} />}

          {body === "pending" ? (
            <CatalogSkeletonRegion layout={viewMode} />
          ) : body === "read-failed" ? null : body === "no-results" ? (
            <NoResults
              title="לא נמצאו מוצרים"
              body="נסה לשנות את החיפוש או להסיר חלק מהסינון."
              onClear={() => {
                setFilters(EMPTY_FILTERS);
                setSearch("");
              }}
            />
          ) : (
            // Only the rows on screen are drawn (spec 2026-11-29 §4.4) — the template the plain grid
            // had (minmax(190px, 1fr), gap 16) or the list's one column (gap 8).
            <VirtualGrid
              className="mt-6"
              items={filtered}
              getKey={(p) => p.id}
              layout={viewMode}
              minCellPx={190}
              gapPx={viewMode === "list" ? 8 : 16}
              estimateRowPx={viewMode === "list" ? 74 : 355}
              resetKey={JSON.stringify({ ...filters, search, sort, viewMode })}
              renderItem={(p) => (
                <ProductCard
                  product={p}
                  layout={viewMode}
                  onEdit={canEdit ? setEditing : setCounting}
                  editLabel={canEdit ? undefined : "ספירת מלאי"}
                  onDuplicate={canEdit ? duplicateProduct : undefined}
                  onDelete={canEdit ? setDeleting : undefined}
                  onView3D={onView3D}
                  onBuildSheet={onBuildSheet}
                  priced={priced}
                  detailRow={detailRow}
                />
              )}
            />
          )}
        </>
      )}

      {canEdit && (
        <ProductDrawer
          product={editing}
          // The drawer waits for this answer and closes only on true — a refusal keeps the draft open
          // with the server's reason under it (QA PR-2). A photo the save left out (deleted meanwhile,
          // EVE-198) is said on the notice line once the drawer has closed.
          onSave={(p, options) => saveExplained(p, options, setNotice)}
          knownFlowers={knownFlowers}
          // The drawer's מחיקה asks the same question the menu's does — it is the same destructive
          // act, and it was the one path that used to delete with no question at all. The drawer stays
          // open behind the question (QA PR-10 — it used to close first, so ביטול lost every edit);
          // confirmDelete closes it once the row is gone.
          onDelete={(id) => setDeleting(products.find((p) => p.id === id) ?? null)}
          // The category picker's "פריט מורכב" — the same blank composite the catalog bar's button opens.
          onComposite={() => setEditing(blankComposite())}
          onClose={() => setEditing(null)}
          // A set's piece, opened from the set ("עיצוב החלק") — the drawer offers it only when nothing is unsaved.
          // A piece gone meanwhile (archived elsewhere) leaves the set open rather than closing it (#86).
          onOpenProduct={(id) => setEditing((cur) => products.find((p) => p.id === id) ?? cur)}
          onView3D={onDraft3D}
          onBuildSheet={onBuildSheet}
        />
      )}

      {!canEdit && <StockDialog product={counting} supplierOrg={supplierOrg} onSave={saveStock} onClose={() => setCounting(null)} />}

      {viewer}

      {building && (
        <LazyBuildSheetDialog
          product={building.product}
          open={building.open}
          onClose={() => setBuilding((b) => (b ? { ...b, open: false } : b))}
          // Crew reads the drawing and prints it; its typed specs are a catalog write.
          onSave={
            canEdit
              ? async (p) => {
                  if (await save(p)) setBuilding((b) => (b ? { product: p, open: b.open } : b));
                  else throw new Error("save refused");
                }
              : undefined
          }
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        title={`למחוק את ${deleting?.name ?? ""}?`}
        body="הפריט יוסר מהקטלוג. אם הוא כבר משובץ באירועים הוא יועבר לארכיון במקום להימחק, וההצבות יישמרו."
        confirmLabel="מחיקה"
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
