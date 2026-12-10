"use client";
// THE EXPORT DIALOG (spec 2026-12-02 §7, Ravid's approved artboards "Main" and "ExportStates",
// 2026-12-03): pictures and video of the 3D, made in this browser and kept on this computer.
//
// One window in the app's frame (components/modal-frame.tsx): a Clapperboard tile, "ייצוא
// מהתלת־ממד" and the event's facts, the ✕. The setup column (420 px, the start side) under
// תמונה | וידאו; the preview at the end side (./export-camera.tsx); the footer's primary says what it
// will make. Running, done, refused: the same frame with other contents (the "ExportStates" board),
// the ✕ in every one — closing at any point stops the run and lets go of the renderer
// (./use-export.ts, Review Focus 1).
//
// THE SETUP IS A DRAFT while the dialog is open: every change lands here at once (a slider tick
// re-renders this window, not /scene and its viewer) and reaches `onSetup` — the event's scene
// settings, saved by useSceneSettings — 300 ms after the last, and on close.
//
// Lazy: /scene loads this file through `next/dynamic` when the dialog first opens, and this file
// loads components/scene/export (three's second renderer, fflate, mp4-muxer) only by `import()`.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Clapperboard, Download, Info, Play, Share2 } from "lucide-react";
import { MODAL_CLASS, ModalFooter, ModalHeader, ModalStatus } from "@/components/modal-frame";
import { UnderlineTabs, tabPanelProps } from "@/components/underline-tabs";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/button";
import { SwitchRow } from "@/components/toggle";
import { Select } from "@/components/select";
import { NumberField } from "@/components/number-field";
import { fieldLabelClassName } from "@/components/control";
import type { ViewerHandle } from "@/components/scene/viewer-handle";
import type { CameraPose } from "@/components/scene/camera-rules";
import { fetchSettings } from "@/lib/settings/actions";
import { MOODS, MOOD_LABEL, type Mood } from "@/lib/scene/types";
import {
  MAX_STILL_PX,
  MAX_VIDEO_LONG_PX,
  MIN_SIDE_PX,
  PRESETS,
  WHATSAPP_MAX_BYTES,
  estimateVideoBytes,
  exportSize,
  type ExportPreset,
  type ExportSetup,
} from "@/lib/scene/export-setup";
import { shotDurationMs, shotPoseAt, type ShotContext, type ShotPose } from "@/lib/scene/shots";
import { chosenViewpointId, livePose, picturePoses, tooLong, withLiveStart } from "@/lib/scene/export-run";
import { MOOD_ICON } from "./scene-pending";
import { Choice, ExportCamera, ExportPreview, MountedCanvas } from "./export-camera";
import { PRESET_LABEL, SHOT_LABEL, ltr, seconds, secondsFact } from "./export-words";
import { liveAspectOf, useExportRenderer, useExportRun, type ExportRun } from "./use-export";

export interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  /** The live viewer's renderer, scene and camera (null until the viewer is up). */
  handle: ViewerHandle | null;
  ctx: ShotContext;
  setup: ExportSetup;
  onSetup: (next: ExportSetup) => void;
  /** The scene's own mood — the dialog's "תאורה" is the end panel's, not a second one. */
  mood: Mood;
  onMood: (mood: Mood) => void;
  /** The live camera now (the screen's `onCamera` ref) — "המבט הנוכחי". */
  currentPose: () => CameraPose | null;
  /** client · place · date, under the title. */
  facts?: string;
}

const TABS = [
  { id: "picture", label: "תמונה" },
  { id: "video", label: "וידאו" },
] as const;
const PRESET_IDS: readonly ExportPreset[] = ["story", "square", "tall", "wide", "custom"];
const MOOD_OPTIONS = MOODS.map((m) => [m, MOOD_LABEL[m], MOOD_ICON[m]] as const);
/** A video's quality: "סופית" draws every frame several times (smooth edges, motion blur) and takes
 *  that many times as long; a picture is always at photo quality (components/scene/export/samples.ts). */
const QUALITY_OPTIONS = [
  ["standard", "רגילה"],
  ["final", "סופית"],
] as const;

/** The setup reaches the scene settings this long after its last change (they debounce their own save). */
const PUSH_MS = 300;
/** The preview's box: the export's aspect inside it (the artboard's frames stand ≤ 480 tall in a ~556 px column). */
const PREVIEW_BOX = { w: 540, h: 480 };
/** The running and done thumbnails' box. */
const THUMB_BOX = { w: 120, h: 160 };
/** A PNG of the room weighs about this per pixel (the spike: 2.3 MB at 1080 × 1920). */
const PNG_BYTES_PER_PX = 1.1;
const NO_TOUR = "אין סיור שמור — בונים אותו ב״סיור מודרך״";
const STATUS = "הקובץ נוצר כאן במחשב ונשמר אצלכם — לא נשלח לשום מקום";
const TOO_LONG = "הסיור ארוך מ־30 שנ׳ — קצרו אותו ב״סיור מודרך״ או בחרו תנועה";

const fit = (aspect: number, box: { w: number; h: number }) =>
  aspect >= box.w / box.h ? { w: box.w, h: Math.round(box.w / aspect) } : { w: Math.round(box.h * aspect), h: box.h };
/** "2.5 MB" as one left-to-right run inside a Hebrew line. */
const mb = (bytes: number) => ltr(`${(bytes / 1e6).toFixed(1)} MB`);
const sizeText = (s: { w: number; h: number }) => ltr(`${s.w}×${s.h}`);

export function ExportDialog({ open, onClose, handle, ctx: ctxAtOpen, setup, onSetup, mood, onMood, currentPose, facts }: ExportDialogProps) {
  // The room as it stood when the dialog opened. Nothing behind a modal can change its viewpoints,
  // tour or walls — but the screen rebuilds the context whenever the scene settings change, which
  // this dialog's own setup pushes do, and a new context would rewind a preview mid-play.
  const [ctx] = useState(ctxAtOpen);
  // The live camera when the dialog opened: the page behind a modal cannot move it (the viewer is
  // held while the dialog is open), and the preview and the export must photograph the same view.
  const [live] = useState<ShotPose>(() => livePose(currentPose(), ctx, liveAspectOf(handle)));
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const tabsId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // --- the draft, pushed to the scene settings -----------------------------------------------
  // A move or orbit saved as starting from "המצלמה הנוכחית" starts from the camera as it stands now.
  const [draft, setDraft] = useState(() => withLiveStart(setup, live));
  const push = useRef(onSetup);
  const pending = useRef<ExportSetup | null>(null);
  useLayoutEffect(() => {
    push.current = onSetup;
  });
  useEffect(() => {
    if (draft === setup && !pending.current) return;
    pending.current = draft;
    const t = window.setTimeout(() => {
      pending.current = null;
      push.current(draft);
    }, PUSH_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of the draft is pushed; `setup` is the value it opened on
  }, [draft]);
  useEffect(
    () => () => {
      // Closed within the debounce: the last change still reaches the settings.
      if (pending.current) push.current(pending.current);
      pending.current = null;
    },
    [],
  );
  const patch = (p: Partial<ExportSetup>) => setDraft((d) => ({ ...d, ...p }));
  const video = draft.tab === "video";

  // --- sizes ---------------------------------------------------------------------------------
  const size = exportSize(draft);
  const box = fit(size.w / size.h, PREVIEW_BOX);
  const [dpr] = useState(() => Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1));
  const px = { w: Math.round(box.w * dpr), h: Math.round(box.h * dpr) };

  // --- the renderer and the run ----------------------------------------------------------------
  const { renderer, failed: rendererFailed } = useExportRenderer(handle, px);
  const current = useCallback(() => live, [live]);

  // The studio's logo, asked for once the watermark is wanted (and again by the run if not here yet).
  const [logo, setLogo] = useState<{ url: string | null } | undefined>(undefined);
  useEffect(() => {
    if (!draft.watermark || logo !== undefined) return;
    let alive = true;
    fetchSettings()
      .then((s) => alive && setLogo({ url: s.logoUrl ?? null }))
      .catch(() => alive && setLogo({ url: null }));
    return () => {
      alive = false;
    };
  }, [draft.watermark, logo]);
  const logoUrl = useCallback(async () => (logo ? logo.url : ((await fetchSettings()).logoUrl ?? null)), [logo]);

  const { run, start, cancel, reset, busy } = useExportRun({ renderer, ctx, currentPose: current, logoUrl, thumbBox: THUMB_BOX });

  // --- what the preview shows --------------------------------------------------------------------
  const durationMs = video ? shotDurationMs(draft.shot, ctx) : 0;
  const poseAt = useCallback((t: number) => shotPoseAt(draft.shot, ctx, t), [draft.shot, ctx]);
  const pictures = useMemo(() => picturePoses(draft, ctx, live), [draft, ctx, live]);
  const previewStart = video ? poseAt(0) : pictures[0];
  const shot = draft.shot;
  const move = video && shot.kind === "move" ? { offsets: shot.offsets, onOffsets: (offsets: typeof shot.offsets) => patch({ shot: { ...shot, offsets } }) } : undefined;

  // --- the primary and its words ---------------------------------------------------------------
  const count = video ? 1 : pictures.length;
  const ext = draft.format === "jpg" ? "JPG" : "PNG";
  const cta = video ? `ייצוא וידאו · ${seconds(durationMs)} · ${sizeText(size)}` : count > 1 ? `ייצוא ${count} תמונות (${ltr("ZIP")})` : `ייצוא תמונה · ${sizeText(size)}`;
  const overCap = tooLong(draft, ctx);
  const blocked = !renderer || (video && durationMs <= 0) || overCap;
  const videoBytes = estimateVideoBytes(durationMs);
  const capped = video && draft.preset === "custom" && Math.max(draft.custom.w, draft.custom.h) > MAX_VIDEO_LONG_PX;
  // Every Latin or numeric fact is its own left-to-right isolate (`ltr`) — between "·"s in a Hebrew
  // line the bidi algorithm would otherwise join "MB · 5" into one run and shuffle the line.
  const factsLine = video
    ? `${sizeText(size)} · ${secondsFact(durationMs)} · ${ltr(String(draft.fps))} תמונות לשנייה${draft.quality === "final" ? " · איכות סופית: קצוות חלקים ותנועה רכה, הייצוא איטי יותר" : ""} · כ־${mb(videoBytes)} · ${videoBytes > WHATSAPP_MAX_BYTES ? "גדול מדי לוואטסאפ" : `${ltr("MP4")} שנפתח בוואטסאפ ובאינסטגרם`}${capped ? ` · וידאו עד ${ltr(String(MAX_VIDEO_LONG_PX))} בצד הארוך` : ""}`
    : `${sizeText(size)} · ${ltr(ext)}${draft.format === "png" ? ` · כ־${mb(size.w * size.h * PNG_BYTES_PER_PX)} לתמונה` : ""}${count > 1 ? ` · ${ltr(String(count))} תמונות בקובץ ${ltr("ZIP")}` : ""}`;

  const header: HeaderFn = (title, headFacts, tile, tileClassName) => (
    <ModalHeader
      tile={tile ?? <Clapperboard className="h-[18px] w-[18px]" strokeWidth={1.75} />}
      tileClassName={tileClassName}
      title={title}
      titleId={titleId}
      facts={headFacts}
      onClose={onClose}
    />
  );

  let body: ReactNode;
  if (run.kind === "running") {
    body = <Running run={run} video={video} draft={draft} size={size} durationMs={durationMs} count={count} header={header} onCancel={cancel} />;
  } else if (run.kind === "done") {
    body = <Done run={run} video={video} header={header} onAgain={reset} />;
  } else if (run.kind === "refused") {
    body = (
      <>
        {header("ייצוא מהתלת־ממד", "וידאו")}
        <div className="px-5 pb-5 pt-4">
          <div className="flex items-start gap-2.5 rounded-md border border-inset-border bg-inset px-3.5 py-3 text-[13px] leading-5 text-ink-soft">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
            <span>הדפדפן הזה לא יודע לייצא וידאו. אפשר לייצא בכרום או ב־Edge במחשב. תמונות אפשר לייצא גם מכאן.</span>
          </div>
        </div>
        <ModalFooter actions="end">
          <Button size="sm" variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              patch({ tab: "picture" });
              reset();
            }}
          >
            מעבר לתמונה
          </Button>
        </ModalFooter>
      </>
    );
  } else {
    body = (
      <>
        {header("ייצוא מהתלת־ממד", facts)}
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 pb-5 pt-1 lg:flex-row">
          {/* the setup — the start side */}
          <div className="flex w-full shrink-0 flex-col gap-4 lg:w-[420px]">
            <UnderlineTabs label="מה מייצאים" idBase={tabsId} value={draft.tab} options={TABS} onChange={(tab) => patch({ tab })} />
            <div {...tabPanelProps(tabsId, draft.tab)} className="flex flex-col gap-4">
              {video ? <ExportCamera setup={draft} onSetup={setDraft} ctx={ctx} current={live} /> : <PictureFields setup={draft} ctx={ctx} onPatch={patch} />}
              <SizeTiles setup={draft} onPatch={patch} />
              {video && <Segmented label="איכות" value={draft.quality} options={QUALITY_OPTIONS} onChange={(quality) => patch({ quality })} />}
              <div className="grid grid-cols-2 items-end gap-3">
                <Segmented label="תאורה" value={mood} options={MOOD_OPTIONS} onChange={onMood} />
                <SwitchRow
                  checked={draft.watermark}
                  onChange={(watermark) => patch({ watermark })}
                  label="לוגו הסטודיו בפינה"
                  hint={draft.watermark && logo && !logo.url ? "אין לוגו בהגדרות העסק — הקובץ ייצא בלעדיו." : undefined}
                />
              </div>
            </div>
          </div>

          {/* the preview — the end side */}
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            <ExportPreview
              renderer={renderer}
              failed={rendererFailed}
              box={box}
              px={px}
              start={previewStart}
              poseAt={video ? poseAt : undefined}
              durationMs={durationMs}
              move={move}
              redraw={mood}
              busy={busy}
            />
            <p className="nums text-xs leading-4 text-muted">{factsLine}</p>
          </div>
        </div>
        <ModalFooter actions="end">
          {overCap ? (
            <ModalStatus at="start" tone="alert">{TOO_LONG}</ModalStatus>
          ) : run.kind === "failed" ? (
            <ModalStatus at="start" tone="alert">{run.message}</ModalStatus>
          ) : rendererFailed ? (
            <ModalStatus at="start" tone="alert">לא ניתן להכין את התלת־ממד לייצוא בדפדפן הזה</ModalStatus>
          ) : (
            <ModalStatus at="start">{STATUS}</ModalStatus>
          )}
          <Button size="sm" variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button size="sm" variant="primary" disabled={blocked} onClick={() => void start(draft)} title={overCap ? TOO_LONG : video && durationMs <= 0 ? NO_TOUR : undefined}>
            <Download className="h-4 w-4" strokeWidth={2} aria-hidden />
            <span className="nums">{cta}</span>
          </Button>
        </ModalFooter>
      </>
    );
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={onClose}
      aria-labelledby={titleId}
      // ⚠ NEVER PUT A `display` UTILITY ON THE <dialog> ITSELF (components/modal-frame.tsx). The
      // height cap and the column live on the div inside.
      className={`${MODAL_CLASS} w-[min(96vw,65rem)]`}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col text-start">{body}</div>
    </dialog>
  );
}

// --- the picture tab ------------------------------------------------------------------------------

function PictureFields({ setup, ctx, onPatch }: { setup: ExportSetup; ctx: ShotContext; onPatch: (p: Partial<ExportSetup>) => void }) {
  const n = ctx.viewpoints.length;
  const none = n === 0 ? "אין נקודות מבט שמורות" : undefined;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Choice
          label="מה מצלמים"
          value={setup.what}
          options={[
            { value: "current", label: "המבט הנוכחי" },
            { value: "all", label: `כל נקודות המבט · ${n}`, disabled: n === 0, title: none },
            { value: "one", label: "נקודה אחת", disabled: n === 0, title: none },
          ]}
          onChange={(what) => onPatch({ what })}
        />
        {setup.what === "one" && n > 0 && (
          <Select
            aria-label="איזו נקודת מבט"
            className="w-full"
            value={chosenViewpointId(setup, ctx) ?? ""}
            options={ctx.viewpoints.map((v) => ({ value: v.id, label: v.name }))}
            onChange={(viewpointId) => onPatch({ viewpointId })}
          />
        )}
      </div>
      <Choice
        label="קובץ"
        value={setup.format}
        options={[
          { value: "png", label: "PNG" },
          { value: "jpg", label: "JPG" },
        ]}
        onChange={(format) => onPatch({ format })}
      />
    </div>
  );
}

// --- both tabs: the size ----------------------------------------------------------------------------

function SizeTiles({ setup, onPatch }: { setup: ExportSetup; onPatch: (p: Partial<ExportSetup>) => void }) {
  const want = (p: ExportPreset) => (p === "custom" ? setup.custom : PRESETS[p]);
  // The tile's glyph: the preset's own rectangle, 22 px on its long side.
  const glyph = (p: ExportPreset) => {
    const { w, h } = want(p);
    const k = 22 / Math.max(w, h);
    return { width: Math.max(6, Math.round(w * k)), height: Math.max(6, Math.round(h * k)) };
  };
  return (
    <div>
      <span className={fieldLabelClassName}>גודל</span>
      <div role="group" aria-label="גודל" className="grid grid-cols-5 gap-1.5">
        {PRESET_IDS.map((p) => {
          const on = setup.preset === p;
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              title={p === "custom" ? "גודל משלכם" : `${PRESETS[p].w}×${PRESETS[p].h}`}
              onClick={() => onPatch({ preset: p })}
              className={
                "flex flex-col items-center gap-1.5 rounded-sm border px-1.5 py-2.5 text-xs leading-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
                (on ? "border-accent-line bg-accent-wash font-bold text-accent-deep" : "border-border bg-canvas text-ink-soft hover:border-accent-line")
              }
            >
              <span aria-hidden className="block rounded-[3px] border-[1.5px] border-current" style={glyph(p)} />
              <span>{PRESET_LABEL[p]}</span>
            </button>
          );
        })}
      </div>
      {setup.preset === "custom" && (
        <div className="mt-2.5 grid grid-cols-2 gap-3">
          <NumberField
            label="רוחב (פיקסלים)"
            value={setup.custom.w}
            min={MIN_SIDE_PX}
            max={MAX_STILL_PX}
            commitOnBlur
            onChange={(w) => onPatch({ custom: { ...setup.custom, w: Math.round(w) } })}
          />
          <NumberField
            label="גובה (פיקסלים)"
            value={setup.custom.h}
            min={MIN_SIDE_PX}
            max={MAX_STILL_PX}
            commitOnBlur
            onChange={(h) => onPatch({ custom: { ...setup.custom, h: Math.round(h) } })}
          />
        </div>
      )}
    </div>
  );
}

// --- running and done ---------------------------------------------------------------------------------

type HeaderFn = (title: string, facts: string | undefined, tile?: ReactNode, tileClassName?: string) => ReactNode;

/** The run's small 2D picture at thumbnail size, in the export's aspect — never the renderer's own
 *  1080×1920 canvas, which stays out of the page while a run draws on it. */
function Thumb({ canvas, children }: { canvas: HTMLCanvasElement; children?: ReactNode }) {
  const t = fit(canvas.width / canvas.height, THUMB_BOX);
  return (
    <div className="relative shrink-0 overflow-hidden rounded-sm bg-inset-border shadow-floating" style={{ width: t.w, height: t.h }}>
      <MountedCanvas canvas={canvas} className="absolute inset-0" />
      {children}
    </div>
  );
}

function Running({
  run,
  video,
  draft,
  size,
  durationMs,
  count,
  header,
  onCancel,
}: {
  run: Extract<ExportRun, { kind: "running" }>;
  video: boolean;
  draft: ExportSetup;
  size: { w: number; h: number };
  durationMs: number;
  count: number;
  header: HeaderFn;
  onCancel: () => void;
}) {
  const share = run.total > 0 ? Math.min(1, (run.done + (run.part ?? 0)) / run.total) : 0;
  // Every frame or picture is drawn: the encoder flushing and the file put together (or the ZIP made).
  const finishing = run.total > 0 && run.done >= run.total;
  const title = video ? "מייצאים וידאו" : count > 1 ? "מייצאים תמונות" : "מייצאים תמונה";
  const headFacts = video
    ? `${PRESET_LABEL[draft.preset]} ${sizeText(size)} · ${SHOT_LABEL[draft.shot.kind]} · ${secondsFact(durationMs)}`
    : `${PRESET_LABEL[draft.preset]} ${sizeText(size)}${count > 1 ? ` · ${ltr(String(count))} תמונות` : ""}`;
  return (
    <>
      {header(title, headFacts)}
      <div className="flex items-center gap-4 px-5 pb-5 pt-4">
        <Thumb canvas={run.thumb} />
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div className="flex justify-between gap-3 text-[13px]">
            <span className="font-semibold text-ink">{finishing ? "מסיימים את הקובץ…" : "מרנדרים את התמונות"}</span>
            <span className="nums text-muted" role="status">{`${ltr(String(run.done))} מתוך ${ltr(String(run.total))}`}</span>
          </div>
          <div
            dir="ltr"
            role="progressbar"
            aria-label="התקדמות הייצוא"
            aria-valuemin={0}
            aria-valuemax={run.total}
            aria-valuenow={run.done}
            className="h-2 overflow-hidden rounded-pill bg-accent-tint"
          >
            <div className="h-full rounded-pill bg-accent transition-[width] duration-150" style={{ width: `${share * 100}%` }} />
          </div>
          <span className="text-xs text-muted">אפשר לבטל בכל רגע — שום דבר לא נשמר עד הסוף.</span>
        </div>
      </div>
      <ModalFooter actions="end">
        <ModalStatus at="start">התלת־ממד בחדר ממשיך לעבוד כרגיל</ModalStatus>
        <Button size="sm" variant="outline" onClick={onCancel}>
          ביטול הייצוא
        </Button>
      </ModalFooter>
    </>
  );
}

function Done({ run, video, header, onAgain }: { run: Extract<ExportRun, { kind: "done" }>; video: boolean; header: HeaderFn; onAgain: () => void }) {
  const title = video ? "הסרטון מוכן" : run.count > 1 ? "התמונות מוכנות" : "התמונה מוכנה";
  // The file's name, its size and the seconds each their own isolate (see the facts line).
  const headFacts = [ltr(run.name), mb(run.blob.size), video ? secondsFact(run.durationMs) : run.count > 1 ? `${ltr(String(run.count))} תמונות` : null].filter(Boolean).join(" · ");
  const tooBig = video && run.blob.size > WHATSAPP_MAX_BYTES;
  const what = video
    ? tooBig
      ? "גדול ממה שוואטסאפ מקבל (16 MB). אפשר לקצר את הסרטון ולייצא שוב."
      : "בגודל שוואטסאפ מקבל."
    : run.count > 1
      ? "כל התמונות בקובץ ZIP אחד."
      : "מוכנה להורדה.";
  const note = run.share ? `${what} לשיתוף עם הלקוחות — ״שיתוף״ פותח את חלון השיתוף של המחשב.` : what;

  const shareFile = async () => {
    if (!run.share) return;
    try {
      // `title` only: a `text` arrives in WhatsApp as a second message (the quote's PDF share).
      await navigator.share({ files: [run.share], title: run.name });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) console.error("[export] share failed", e);
    }
  };

  return (
    <>
      {header(title, headFacts, <Check className="h-[18px] w-[18px]" strokeWidth={1.75} />, "bg-success-tint text-success-ink")}
      <div className="flex items-center gap-4 px-5 pb-5 pt-4">
        <Thumb canvas={run.thumb}>
          {video && (
            <span aria-hidden className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-surface/90 text-accent">
                <Play className="h-3.5 w-3.5" fill="currentColor" strokeWidth={0} />
              </span>
            </span>
          )}
        </Thumb>
        <p className={"min-w-0 flex-1 text-[13px] leading-5 " + (tooBig ? "text-warn-ink" : "text-ink-soft")}>{note}</p>
      </div>
      <ModalFooter actions="end">
        <Button size="sm" variant="ghost" onClick={onAgain}>
          ייצוא נוסף
        </Button>
        {run.share && (
          <Button size="sm" variant="outline" onClick={() => void shareFile()}>
            <Share2 className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            שיתוף
          </Button>
        )}
        <a
          href={run.url}
          download={run.name}
          className="inline-flex h-9 items-center gap-2 rounded-pill px-4 text-[13px] font-bold text-canvas shadow-cta transition-all grad-cta hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Download className="h-4 w-4" strokeWidth={2} aria-hidden />
          הורדה
        </a>
      </ModalFooter>
    </>
  );
}
