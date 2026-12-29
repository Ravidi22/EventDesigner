"use client";
// THE MANUFACTURING DRAWING, in a dialog (2026-12-05; the user: "it need to be exported for an נגר / רתך /
// מפעל… everything they need to create it… like an architect will produce"). Opened from a catalog card's
// "…" — the sheets as they will print, and beside them what only the designer knows: each part's stock,
// thickness, finish code, joint and note. A part that says nothing is built from its material's default
// stock and the sheet says so (lib/build-sheet/stock.ts).
//
// The PDF is built in the browser from the very boxes shown (the quote's pipeline, quote-pdf.ts), at true
// A3 size. Lazy: html-to-image and pdf-lib load on the press.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Download, Plus, Ruler, Save, Share2, Trash2 } from "lucide-react";
import type { Product } from "@/lib/catalog/types";
import { buildSheetOf } from "@/lib/build-sheet/derive";
import { cardWords } from "@/lib/build-sheet/derive";
import { DEFAULT_TOLERANCE, buildSpecOf, withBuildSpec, withPartBuild, type BuildSpec, type Hardware, type PartBuild } from "@/lib/build-sheet/spec";
import { fetchSettings } from "@/lib/settings/actions";
import { MODAL_CLASS, ModalFooter, ModalHeader, ModalStatus } from "@/components/modal-frame";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { saveFile } from "@/lib/ui/save-file";
import { buildQuotePdf, quoteFileName, shareFile } from "../../outputs/quote-pdf";
import { DesignShotPane } from "./design-shot";
import { BuildSheetPages, SHEET_H_MM, SHEET_W_MM, sheetCount } from "./sheets";

const MM_PX = 96 / 25.4;

const todayText = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
};

export function BuildSheetDialog({
  product,
  open,
  onClose,
  onSave,
}: {
  product: Product | null;
  open: boolean;
  onClose: () => void;
  /** Writes the row with its build spec. Absent = nothing to save to (a draft). */
  onSave?: (p: Product) => Promise<void> | void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const [spec, setSpec] = useState<BuildSpec>({});
  const [shadeId, setShadeId] = useState<string | undefined>();
  const [forId, setForId] = useState<string | null>(null);
  const [picture, setPicture] = useState<string | null>(null);
  // State derived from a prop, adjusted in the render that sees the change (never in an effect).
  if (product && forId !== product.id + ":" + String(open) && open) {
    setForId(product.id + ":" + String(open));
    setSpec(buildSpecOf(product.appearance));
    setShadeId(undefined);
    setPicture(null);
  }

  const [studio, setStudio] = useState("");
  useEffect(() => {
    if (!open) return;
    let alive = true;
    fetchSettings()
      .then((s) => alive && setStudio(s.businessName ?? ""))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open]);

  const sheet = useMemo(() => (product && open ? buildSheetOf(product, { shadeId, spec }) : null), [product, open, shadeId, spec]);
  const shades = product?.variants.filter((v) => !v.archived) ?? [];
  const date = useMemo(() => todayText(), [open]); // eslint-disable-line react-hooks/exhaustive-deps -- a new opening, a new day's date

  // The preview is the real boxes at true size, scaled by a transform on their parent: the PDF
  // photographs the boxes themselves, never the scaled copy (the same rule as the quote's stage).
  const pagesRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [hostW, setHostW] = useState(700);
  useEffect(() => {
    const el = hostRef.current;
    if (!el || !open) return;
    const ro = new ResizeObserver(() => setHostW(el.clientWidth));
    ro.observe(el);
    setHostW(el.clientWidth);
    return () => ro.disconnect();
  }, [open, product?.id]);
  const pageW = SHEET_W_MM * MM_PX;
  const pageH = SHEET_H_MM * MM_PX;
  const k = Math.min(1, Math.max(0.2, (hostW - 8) / pageW));
  const pageCount = sheet ? sheetCount(sheet) : 0;

  const [busy, setBusy] = useState<"pdf" | "share" | "save" | null>(null);
  const [note, setNote] = useState<{ text: string; alert?: boolean } | null>(null);

  const makeFile = async () => {
    const pages = Array.from(pagesRef.current?.querySelectorAll<HTMLElement>("[data-build-page]") ?? []);
    if (!pages.length || !product) throw new Error("no pages");
    return buildQuotePdf(pages, quoteFileName(product.name, undefined, "מפרט ייצור"), { title: `מפרט ייצור: ${product.name}`, author: studio || undefined, trueSize: true });
  };
  const run = async (kind: "pdf" | "share") => {
    setBusy(kind);
    setNote(null);
    try {
      const file = await makeFile();
      if (kind === "pdf") {
        const out = await saveFile(file);
        setNote(out === "blocked" ? { text: "הדפדפן ביקש לחיצה נוספת. לחצו שוב על הורדה.", alert: true } : out === "cancelled" ? null : { text: "הקובץ ירד." });
      } else {
        const out = await shareFile(file, `מפרט ייצור: ${product?.name ?? ""}`);
        setNote(out === "blocked" ? { text: "הדפדפן ביקש לחיצה נוספת. לחצו שוב על שיתוף.", alert: true } : out === "cancelled" ? null : { text: out === "shared" ? "נשלח." : "הקובץ ירד." });
      }
    } catch {
      setNote({ text: "לא הצלחנו להפיק את הקובץ. נסו שוב.", alert: true });
    } finally {
      setBusy(null);
    }
  };
  const save = async () => {
    if (!product?.appearance || !onSave) return;
    setBusy("save");
    setNote(null);
    try {
      await onSave({ ...product, appearance: withBuildSpec(product.appearance, spec) });
      setNote({ text: "הפרטים נשמרו בפריט." });
    } catch {
      setNote({ text: "השמירה נכשלה.", alert: true });
    } finally {
      setBusy(null);
    }
  };

  const dirty = product ? JSON.stringify(buildSpecOf(product.appearance)) !== JSON.stringify(buildSpecOf(withBuildSpec(product.appearance ?? { shape: "rect", content: "none" }, spec))) : false;
  const part = (id: string, patch: Partial<PartBuild>) => setSpec((s) => withPartBuild(s, id, patch));
  const hardware = (i: number, patch: Partial<Hardware>) => setSpec((s) => ({ ...s, hardware: (s.hardware ?? []).map((h, j) => (j === i ? { ...h, ...patch } : h)) }));

  return (
    <dialog
      ref={ref}
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby={titleId}
      className={`${MODAL_CLASS} w-[min(98vw,1280px)]`}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col text-start">
        <ModalHeader
          tile={<Ruler className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          title={`מפרט ייצור · ${product?.name ?? ""}`}
          titleId={titleId}
          facts={sheet ? `${sheet.parts.filter((p) => p.kind !== "mass").length} חלקים · ${Math.round(sheet.overall.widthMm)} × ${Math.round(sheet.overall.depthMm)} × ${Math.round(sheet.overall.heightMm)} מ״מ` : undefined}
          onClose={onClose}
        />
        {open && sheet && product && (
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_340px] overflow-hidden max-md:grid-cols-1">
            <div ref={hostRef} className="min-h-0 overflow-y-auto bg-inset p-3" aria-label="תצוגה מקדימה של השרטוטים">
              <div dir="ltr" style={{ width: pageW * k, height: (pageH * pageCount + 24 * Math.max(0, pageCount - 1)) * k }}>
                <div ref={pagesRef} style={{ width: pageW, transform: `scale(${k})`, transformOrigin: "top left", display: "flex", flexDirection: "column", gap: 24 }}>
                  <BuildSheetPages sheet={sheet} ctx={{ studio, date, picture: picture ?? undefined }} />
                </div>
              </div>
              <style>{`[data-build-page]{box-shadow:0 1px 6px rgba(40,30,80,.18)}`}</style>
            </div>
            <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto border-s border-border p-4">
              <DesignShotPane product={product} shade={shadeId ?? shades[0]?.id} onShot={setPicture} />
              {shades.length >= 2 && (
                <div role="group" aria-label="גוון" className="flex flex-wrap gap-1.5">
                  {shades.map((v) => {
                    const on = (shadeId ?? shades[0].id) === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setShadeId(v.id)}
                        className={"inline-flex h-[30px] items-center gap-1.5 rounded-pill border ps-1.5 pe-2.5 text-xs " + (on ? "border-accent-line bg-accent-wash font-bold text-accent-deep" : "border-border bg-canvas text-ink-soft hover:border-accent-line")}
                      >
                        <span aria-hidden className="block h-[18px] w-[18px] rounded-full border border-ink/15" style={v.swatch ? { background: v.swatch } : undefined} />
                        {v.name}
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="text-xs text-muted">
                החלקים, המידות והזוויות נקראים מהדגם בתלת־ממד, כפי שהלקוח רואה אותו. מה שהסדנה צריכה ואינו בדגם נכתב כאן: חומר גלם, גימור, חיבור ופרזול. חלק בלי הגדרה מקבל חומר גלם לפי החומר והמידה, והדף מסמן אותו ״לאישור״.
              </p>
              <section className="grid gap-2">
                <h3 className="text-sm font-bold text-ink">הדף</h3>
                <TextField label="מק״ט" value={spec.code ?? ""} onChange={(v) => setSpec((s) => ({ ...s, code: v || undefined }))} placeholder={sheet.code} dir="ltr" />
                <div className="grid grid-cols-2 gap-2">
                  <TextField label="גרסה" value={spec.revision ?? ""} onChange={(v) => setSpec((s) => ({ ...s, revision: v || undefined }))} placeholder="A" dir="ltr" />
                  <TextField label="סבילות" value={spec.tolerance ?? ""} onChange={(v) => setSpec((s) => ({ ...s, tolerance: v || undefined }))} placeholder={DEFAULT_TOLERANCE} />
                </div>
                <TextField label="הערות כלליות לסדנה" value={spec.notes ?? ""} onChange={(v) => setSpec((s) => ({ ...s, notes: v || undefined }))} multiline rows={3} />
              </section>
              <section className="grid gap-3">
                <h3 className="text-sm font-bold text-ink">חלקים</h3>
                {sheet.parts.map((p) => {
                  const typed = spec.parts?.[p.key] ?? {};
                  return (
                    <div key={p.key} className="grid gap-2 rounded-md border border-border bg-canvas p-3">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-ink/40 text-xs font-bold" dir="ltr">{p.letter}</span>
                        <b className="text-ink">{p.name}</b>
                        <span className="text-xs text-muted">
                          {p.materialWord}
                          {p.qty > 1 ? ` · ×${p.qty}` : ""}
                        </span>
                      </div>
                      {p.kind !== "mass" ? (
                        <>
                          <p className="text-xs text-muted">{cardWords(p.card)} מ״מ</p>
                          <TextField label="חומר גלם" value={typed.stock ?? ""} onChange={(v) => part(p.key, { stock: v })} placeholder={p.stock || "לדוגמה: לוח אורן 18 מ״מ"} />
                          <TextField label="גימור (קוד)" value={typed.finishCode ?? ""} onChange={(v) => part(p.key, { finishCode: v })} placeholder="RAL 9005 מט" />
                          <TextField label="חיבור" value={typed.joint ?? ""} onChange={(v) => part(p.key, { joint: v })} placeholder="ברגים נסתרים / ריתוך רציף" />
                          <TextField label="הערה" value={typed.note ?? ""} onChange={(v) => part(p.key, { note: v })} />
                        </>
                      ) : (
                        <p className="text-xs text-muted">נספר ברשימת החיתוך, בלי כרטיס.</p>
                      )}
                    </div>
                  );
                })}
              </section>
              <section className="grid gap-2">
                <h3 className="text-sm font-bold text-ink">פרזול</h3>
                <p className="text-xs text-muted">ברגים, ברגי חיבור, צירים, רגליות: מה שהסדנה צריכה לקנות ואינו בדגם.</p>
                {(spec.hardware ?? []).map((h, i) => (
                  <div key={i} className="grid grid-cols-[minmax(0,1fr)_88px_64px_auto] items-end gap-2">
                    <TextField label="פריט" value={h.name} onChange={(v) => hardware(i, { name: v })} placeholder="בורג עץ" />
                    <TextField label="מידה" value={h.size ?? ""} onChange={(v) => hardware(i, { size: v || undefined })} placeholder="4×30" dir="ltr" />
                    <TextField label="כמות" value={String(h.qty)} onChange={(v) => hardware(i, { qty: Number(v) || 0 })} dir="ltr" />
                    <Button variant="danger" size="sm" aria-label="הסרת שורה" icon={<Trash2 className="h-4 w-4" />} onClick={() => setSpec((s) => ({ ...s, hardware: (s.hardware ?? []).filter((_, j) => j !== i) }))} />
                  </div>
                ))}
                <Button variant="outline" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setSpec((s) => ({ ...s, hardware: [...(s.hardware ?? []), { name: "", qty: 1 }] }))}>
                  שורת פרזול
                </Button>
              </section>
            </aside>
          </div>
        )}
        <ModalFooter actions="end">
          <ModalStatus at="start" tone={note?.alert ? "alert" : "default"}>{note?.text ?? "מידות במ״מ, כמויות ליחידה אחת. בלי מחירים."}</ModalStatus>
          {onSave && product?.appearance && (
            <Button variant="outline" icon={<Save className="h-4 w-4" />} disabled={!dirty || busy !== null} onClick={save}>
              שמירה בפריט
            </Button>
          )}
          <Button variant="outline" icon={<Share2 className="h-4 w-4" />} disabled={!sheet || busy !== null} onClick={() => run("share")}>
            {busy === "share" ? "מפיק…" : "שיתוף"}
          </Button>
          <Button icon={<Download className="h-4 w-4" />} disabled={!sheet || busy !== null} onClick={() => run("pdf")}>
            {busy === "pdf" ? "מפיק…" : "הורדת PDF"}
          </Button>
        </ModalFooter>
      </div>
    </dialog>
  );
}

