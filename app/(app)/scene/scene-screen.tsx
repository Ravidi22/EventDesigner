"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Camera, Clapperboard, Download, Lamp, Lightbulb, Link2, Route, Utensils } from "lucide-react";
import type { Product } from "@/lib/catalog/types";
import { loadProducts } from "@/lib/catalog/storage";
import { useCatalog } from "@/lib/catalog/use-catalog";
import { useEventWorkspace } from "@/lib/events/use-workspace";
import { EMPTY_PLAN, eventPlan, type EventPlan } from "@/lib/events/plan";
import { emptyDocument, type DesignDocumentContent } from "@/lib/design-document/types";
import { arrangedStructure } from "@/lib/design-document/features";
import { loadScratch } from "@/lib/studio/storage";
import { buildScene } from "@/lib/scene/build";
import { defaultViewpoints, sightOf, tourOf, viewpointsOf } from "@/lib/scene/viewpoints";
import { DEFAULT_EXPORT, type ExportSetup } from "@/lib/scene/export-setup";
import type { ShotContext } from "@/lib/scene/shots";
import { formatEventDate, zonesLabelOf } from "@/lib/events/types";
import { builtSettings, MAX_VIEWPOINTS, MOODS, MOOD_LABEL, type Mood, type Scene, type Viewpoint } from "@/lib/scene/types";
import { LazySceneViewer } from "@/components/scene/lazy";
import { SceneBar } from "@/components/scene/scene-bar";
import { MOVED, OPENING, chosenView, standingViewpoint, type CameraPose, type ViewChoice } from "@/components/scene/camera-rules";
import type { ViewerHandle } from "@/components/scene/viewer-handle";
import { Button } from "@/components/button";
import { detectDevice, isModest } from "@/components/scene/device";
import { previewScene } from "@/components/scene/preview-scene";
import { Segmented } from "@/components/segmented";
import { SwitchRow } from "@/components/toggle";
import { WorkspaceFailed } from "@/components/workspace-failed";
import { EndPanel, PanelGroups, PanelGroupsHeader, openEndPanel, panelGroup as G } from "@/components/end-panel";
import { groupMemory } from "@/lib/studio/panel-groups";
import { SheetDock } from "@/components/panel-sheet";
import { ClientChip, CollapsedAction, DockAction, FloatStrip, PanelFoot, PanelSkeleton, StripDivider, type FootAction } from "@/components/doc-shell";
import { fetchStageRules } from "@/lib/settings/actions";
import { useSceneSettings, type SceneSaveStatus } from "./use-scene-settings";
import { TourEditor, ViewpointsList, cameraWork, tourSummary } from "./viewpoints-panel";
import { ShareLink, linkStatus, useSceneLink } from "./share-panel";
import { CameraLabel, MOOD_ICON, MoodColumn, SCENE_SHEETS, ViewerPlane } from "./scene-pending";
import { TAB_LABEL, exportSummary } from "./export-words";

// The export dialog (./export-dialog.tsx) is its own chunk, fetched when it first opens; it loads the
// export renderer and the video encoder by `import()` in turn — none of it is in /scene's first load.
const ExportDialog = dynamic(() => import("./export-dialog").then((m) => m.ExportDialog), { ssr: false });

// The 3D view of an event: the same document /studio edits and /outputs prints, built into a scene
// (lib/scene/build.ts) and drawn by the one viewer (components/scene/). Nothing here writes the
// document. What this screen owns is the CAMERA WORK — the viewpoints a client is shown, the guided
// tour, the mood — read and saved per event (./use-scene-settings.ts, lib/scene/actions.ts).
//
// THE SHELL (the "Outputs and 3D Drawers" board, 2026-11-11): the floating side card is gone — the
// screen wears the studio's END PANEL, its groups (תאורה · נקודות מבט · סיור מודרך · כלי שולחן ·
// קישור ללקוח) each reading its value back, and the client link pinned at its foot. Over the viewer,
// a strip: which camera, and "תצוגת לקוח". Under it, the bar: the designer's (viewpoints, ▶, "שמירת
// נקודת מבט" — saving moved out of the drawer, "the drawer only configures") or, in the client
// view, the client's own (viewpoints, ▶, moods, fullscreen) with the panel put away. Put away, the
// panel's 48px column keeps the three moods and the link.
//
// The meeting IS the client view — the client sits beside the designer there: no "תצוגת לקוח" to turn
// off, no end panel, no "שמירת נקודת מבט" (EVE-176 follow-up; docs/decisions/events-dashboard-settings.md,
// "The quote stage carries the room, one tab away"). Curating is the studio's, here on /scene. And no
// link: it is sent from the studio, not with the client watching.
//
// The loading rule is /outputs' (outputs-screen.tsx): the scene is built only once BOTH the
// workspace and the catalog have landed, because an empty document read before its data is exactly
// the empty room this screen must never show as "the design".
const MOOD_OPTIONS = MOODS.map((m) => [m, MOOD_LABEL[m], MOOD_ICON[m]] as const);
const KIND = "scene";
const DEFAULT_OPEN = ["views"] as const;
const EXPORT_TABS = (["picture", "video"] as const).map((t) => [t, TAB_LABEL[t]] as const);

export function SceneScreen({
  frame = "studio",
  initialProducts,
  crew = false,
  hidden = false,
}: {
  frame?: "studio" | "meeting";
  initialProducts?: Product[];
  /** The member is crew: they may look at the 3D but not curate it — and an export's choices are
   *  scene settings, which crew cannot save (lib/scene/actions.ts). No export doors. */
  crew?: boolean;
  /** The host keeps this screen mounted but out of sight — the meeting's quote stage on its quote
   *  pages (EVE-176): the viewer is HELD, as behind the export dialog (its frame loop at "never", its
   *  programs kept compiled on this GL context, the walk keys left to the page), and a playing tour
   *  stops. Shown again, the room is where it was: nothing is rebuilt. */
  hidden?: boolean;
}) {
  const { workspace, ready, failed: workspaceFailed, retry: retryWorkspace } = useEventWorkspace();
  const [warm] = useState(() => (typeof window !== "undefined" && loadProducts().length > 0 ? loadProducts() : undefined));
  const catalog = useCatalog(initialProducts ?? warm);
  // The studio's railing rule (settings → במות), as /outputs reads it: off if the read fails — a
  // stage then simply wears no railing, which is what an unset rule means. The scene waits for the
  // answer (`undefined` = not read yet): built before it, a studio WITH a rule had every open built
  // twice — railings off, then on — and the build is the page's longest task (plan A: ~340 ms).
  // (In dev the build still shows twice: Strict Mode runs every useMemo calculation twice.)
  const [railingAboveMm, setRailingAboveMm] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    fetchStageRules()
      .then((r) => live && setRailingAboveMm(r.railingAboveMm))
      .catch(() => live && setRailingAboveMm(null));
    return () => {
      live = false;
    };
  }, []);
  const loading = !ready || !catalog.ready || railingAboveMm === undefined;
  const event = workspace?.event ?? null;
  const meeting = frame === "meeting";

  const store = useSceneSettings(event?.id ?? null);
  const { settings, setSettings } = store;
  const [device] = useState(() => (typeof window !== "undefined" ? detectDevice() : { shadows: true, maxDpr: 1.5, touch: false }));

  const doc: DesignDocumentContent = useMemo(() => {
    if (!ready) return emptyDocument();
    return (event ? workspace?.document?.content : loadScratch()) ?? emptyDocument();
  }, [ready, event, workspace]);
  const plan: EventPlan = useMemo(() => (workspace ? eventPlan(event, workspace.geometry) : EMPTY_PLAN), [workspace, event]);
  const structure = useMemo(() => arrangedStructure(plan.structure, doc), [plan, doc]);

  // THE CLIENT VIEW — the client's camera and bar, the panel put away. Since 2026-12-24 (EVE-47) the
  // client's camera is the FREE one (components/scene/client-scene-view.tsx), so this one is too. It also builds the
  // scene without the designer's marks (labels, missing stage pieces): it is meant to show exactly
  // what the client sees.
  // In the meeting it is the only view, whatever `client` holds (nothing there can turn it off).
  const [client, setClient] = useState(meeting);
  const curated = client || meeting;

  const empty = doc.tables.length === 0 && doc.placements.length === 0 && plan.structure.walls.length === 0;
  const scene: Scene | null = useMemo(() => {
    if (loading) return null;
    if (empty) return previewScene();
    // The catalog is primed (useCatalog primes it in its state initialiser), so the builder's
    // synchronous resolves see this studio's rows — catalog.products is the dependency that
    // rebuilds the scene when a row changes under the plan.
    // Only the place-settings switch reaches the builder; the mood and the camera work are the viewer's.
    return buildScene({ doc, plan, structure, settings: builtSettings(settings), author: !curated, railingAboveMm, phone: isModest(device) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, empty, doc, plan, structure, railingAboveMm, curated, catalog.products, settings.tableware, settings.darkHall, settings.upLights, device]);

  // The viewpoints a client is shown when the designer has saved none — generated from the plan
  // (the example room frames its own bounds). Built only once the data is here, like the scene.
  const defaultsBounds = empty && scene ? scene.bounds : plan.bounds;
  const defaults: Viewpoint[] = useMemo(
    () => (loading ? [] : defaultViewpoints({ doc, structure, zones: plan.zones, bounds: defaultsBounds })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loading, doc, structure, plan, defaultsBounds, catalog.products],
  );
  const viewpoints = useMemo(() => viewpointsOf(settings, defaults), [settings, defaults]);
  const tour = useMemo(() => tourOf(settings, viewpoints), [settings, viewpoints]);

  // --- the camera's choices: which viewpoint, whether the tour plays ------------------------------
  const [choice, setChoice] = useState<ViewChoice>(OPENING);
  const [recentre, setRecentre] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Where the camera stands, which is also the lit chip (camera-rules.ts standingViewpoint): the client
  // view opens on the first viewpoint, the designer's on the overview; a camera moved by hand stands at
  // none in both (EVE-170), so its chip goes dark and nothing flies it back. The choice outlives the
  // "תצוגת לקוח" switch: turned on after the designer moved the camera — off a viewpoint or from the
  // overview, which is why this hears `onHandMove`, not `onLeave` — the view stays where it is.
  const activeId = standingViewpoint(choice, viewpoints, curated);

  const choose = useCallback(
    (id: string) => {
      setPlaying(false);
      if (id === activeId) setRecentre((n) => n + 1);
      else setChoice(chosenView(id));
    },
    [activeId],
  );
  const togglePlay = useCallback(() => setPlaying((p) => !p && tour.stops.length > 0), [tour.stops.length]);
  // Put out of sight by the host, a playing tour stops (as the export does when it opens): its camera
  // would go on moving under the held view. Adjusted while rendering, not in an effect, so the frame
  // that hides the viewer is the frame the tour stops in.
  const [wasHidden, setWasHidden] = useState(hidden);
  if (hidden !== wasHidden) {
    setWasHidden(hidden);
    if (hidden) setPlaying(false);
  }
  const onTourStep = useCallback((_index: number, viewpointId: string) => setChoice(chosenView(viewpointId)), []);
  const onTourEnd = useCallback(() => setPlaying(false), []);
  const onHandMove = useCallback(() => setChoice(MOVED), []);
  // The camera's pose, as the viewer reports it — a ref, never state: it changes every frame the
  // camera moves, and only "save the current view" ever reads it.
  const pose = useRef<CameraPose | null>(null);
  const onCamera = useCallback((p: CameraPose) => {
    pose.current = p;
  }, []);
  const currentPose = useCallback(() => pose.current, []);
  const setMood = useCallback((mood: Mood) => setSettings((s) => (s.mood === mood ? s : { ...s, mood })), [setSettings]);
  const setClientView = useCallback((on: boolean) => {
    setPlaying(false);
    setClient(on);
  }, []);
  const leaveClient = useMemo(() => ({ onOpen: () => setClientView(false) }), [setClientView]);

  // --- the export: the designer's alone — never in the client view, never in the meeting, never crew -
  const canExport = !curated && !meeting && !crew;
  // The viewer's renderer, scene and camera, which the export draws the same room with.
  const [handle, setHandle] = useState<ViewerHandle | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const exportSetup = settings.exportSetup ?? DEFAULT_EXPORT;
  const setExportSetup = useCallback((next: ExportSetup) => setSettings((s) => ({ ...s, exportSetup: next })), [setSettings]);
  // While the dialog is open the live viewer is HELD (`hidden` → its frame loop at "never"): the export
  // draws the same scene on its own renderer, and nothing behind the modal can be looked at anyway.
  // A playing tour stops first — its camera would go on moving under the held view.
  const openExport = useCallback(() => {
    setPlaying(false);
    setExportOpen(true);
  }, []);
  const closeExport = useCallback(() => setExportOpen(false), []);
  // What a shot is laid out against — built only while the dialog is open (the walls' sight lines
  // are a walk over the plan).
  const shotCtx: ShotContext | null = useMemo(
    () => (exportOpen && scene ? { viewpoints, tour, zones: plan.all, bounds: scene.bounds, sight: sightOf(structure, plan.all, doc) } : null),
    [exportOpen, scene, viewpoints, tour, plan, structure, doc],
  );
  const exportFacts = event ? [event.clientName, zonesLabelOf(event), formatEventDate(event.date)].filter(Boolean).join(" · ") : undefined;

  const status: SceneSaveStatus = ready ? store.status : "loading";
  const editable = status !== "loading" && status !== "load-error";
  // eslint-disable-next-line react-hooks/refs -- `currentPose` is read by the save and reshoot handlers, on a press
  const work = cameraWork({ settings, defaults, onChange: setSettings, currentPose, onActive: choose });

  // --- the client link: its group, and the foot's CTA ------------------------------------------
  const link = useSceneLink(meeting ? null : (event?.id ?? null));
  const openShare = () => {
    setClientView(false);
    openEndPanel(KIND);
    groupMemory.open(KIND, "share");
  };
  const shareAction: FootAction | undefined =
    meeting || !event
      ? undefined
      : link.current || link.fresh
        ? { label: "שיתוף עם הלקוח", icon: Link2, onClick: openShare, disabled: !link.ready }
        : {
            label: "יצירת קישור ללקוח",
            icon: Link2,
            onClick: () => {
              openShare();
              void link.mint();
            },
            disabled: !link.ready || link.busy,
          };

  const box = useRef<HTMLDivElement>(null);
  const saveLine =
    status === "saving" ? "שומר…" : status === "saved" ? "נשמר ✓" : status === "error" ? "השמירה נכשלה" : status === "load-error" ? "הטעינה נכשלה" : status === "local" ? "לא נשמר" : "";

  const groups = [
    G(
      "light",
      Lamp,
      "תאורה",
      (() => {
        const Icon = MOOD_ICON[settings.mood];
        return (
          <>
            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
            {MOOD_LABEL[settings.mood]}
          </>
        );
      })(),
      <Segmented label="תאורה" hideLabel value={settings.mood} options={MOOD_OPTIONS} onChange={setMood} />,
    ),
    G(
      "views",
      Camera,
      "נקודות מבט",
      <span className="nums">{`${work.viewpoints.length}${work.usingDefaults ? " · ברירת מחדל" : ""}`}</span>,
      <ViewpointsList work={work} activeId={activeId} onActive={choose} editable={editable} />,
    ),
    G("tour", Route, "סיור מודרך", <span className="nums">{tourSummary(tour)}</span>, <TourEditor work={work} playing={playing} activeId={activeId} editable={editable} />),
    ...(canExport
      ? [
          G(
            "export",
            Clapperboard,
            "ייצוא",
            <span className="nums">{exportSummary(exportSetup)}</span>,
            <div className="flex flex-col gap-2.5">
              <Segmented label="מה מייצאים" hideLabel value={exportSetup.tab} options={EXPORT_TABS} onChange={(tab) => setExportSetup({ ...exportSetup, tab })} />
              <span className="text-xs leading-4 text-muted">
                {exportSetup.tab === "video" ? "בגודל, בתנועה ובמשך שבחרתם בפעם האחרונה." : "בגודל ובקובץ שבחרתם בפעם האחרונה."}
              </span>
              <Button size="sm" variant="outline" className="w-full" disabled={!scene} onClick={openExport}>
                פתיחת הייצוא…
              </Button>
            </div>,
          ),
        ]
      : []),
    G(
      "hall",
      Lightbulb,
      "האולם",
      [settings.darkHall ? "כהה" : "בהיר", settings.upLights ? "עם תאורת בד" : null].filter(Boolean).join(" · "),
      <div className="flex flex-col gap-3">
        <SwitchRow
          checked={!!settings.darkHall}
          onChange={(on) => setSettings((s) => ({ ...s, darkHall: on ? true : undefined }))}
          label="קירות ותקרה כהים"
          hint="האולם בתלת־ממד נצבע כהה, והבד והתאורה בולטים. התוכנית לא משתנה."
        />
        <SwitchRow
          checked={!!settings.upLights}
          onChange={(on) => setSettings((s) => ({ ...s, upLights: on ? true : undefined }))}
          label="תאורה על הווילונות"
          hint="אור חם מהרצפה על הבד, בערב ובלילה. להמחשה בלבד, לא נספר ולא נכנס להצעה."
        />
      </div>,
    ),
    G(
      "table",
      Utensils,
      "כלי שולחן",
      settings.tableware !== false ? "מוצגים להמחשה" : "מוסתרים",
      <SwitchRow
        checked={settings.tableware !== false}
        onChange={(on) => setSettings((s) => ({ ...s, tableware: on ? undefined : false }))}
        label="כלי שולחן להמחשה"
        hint="צלחות, כוסות וסכו״ם בכל מקום ישיבה - להמחשה בלבד, לא נספרים ולא נכנסים להצעה."
      />,
    ),
    ...(event && !meeting
      ? [G("share", Link2, "קישור ללקוח", <span className="nums">{linkStatus(link).replace("קישור פעיל · ", "פעיל · ")}</span>, <ShareLink link={link} clientName={event.clientName} phone={event.phone} />)]
      : []),
  ];

  const saveView = (
    <button
      type="button"
      onClick={work.saveCurrent}
      disabled={!editable || work.full}
      title={work.full ? `אפשר לשמור עד ${MAX_VIEWPOINTS} נקודות מבט` : "שומר את מה שהמצלמה רואה עכשיו"}
      className="phone-icon-only inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill px-3 py-1.5 text-[13px] font-bold text-accent transition-colors hover:bg-accent-tint disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Camera className="h-3.5 w-3.5" strokeWidth={1.75} />
      <span>שמירת נקודת מבט</span>
    </button>
  );

  const exportPill = (
    <button
      type="button"
      onClick={openExport}
      disabled={!scene}
      title="תמונות ווידאו מהתלת־ממד, נוצרים כאן במחשב"
      className="phone-hide inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill bg-accent-tint px-3 py-1.5 text-[13px] font-bold text-accent transition-colors hover:bg-accent-wash focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-accent-tint"
    >
      <Download className="h-3.5 w-3.5" strokeWidth={2} />
      ייצוא
    </button>
  );

  return (
    <div className="phone-canvas flex h-full min-h-0">
      <div ref={box} className="relative min-w-0 flex-1 bg-surface">
        {scene ? (
          <LazySceneViewer
            scene={scene}
            settings={settings}
            mode="author"
            author={!curated}
            device={device}
            viewpoints={viewpoints}
            zones={plan.all}
            activeId={activeId}
            recentre={recentre}
            tour={tour}
            playing={playing}
            onTourStep={onTourStep}
            onTourEnd={onTourEnd}
            // Both views: moved by hand, from a viewpoint or from the overview, the camera stands at no
            // viewpoint and its chip goes dark, as on the client's own link; tapping a chip flies there.
            onHandMove={onHandMove}
            // The client view lands stepped back on an upright canvas, as the client's does.
            stepBackUpright={curated}
            onCamera={onCamera}
            onHandle={meeting || crew ? undefined : setHandle}
            hidden={exportOpen || hidden}
            // The controls are told by the strip's "מצלמה חופשית" (its title) — the viewer's own pill
            // sat under the designer's bar once the bar was there for both cameras.
            compact
            className="h-full w-full"
          />
        ) : workspaceFailed ? (
          // The event could not be read (SK-2): no room is built from a drawing that never arrived.
          <WorkspaceFailed onRetry={retryWorkspace} body="לא ניתן לטעון את האירוע, ולכן אי אפשר להציג את החלל." />
        ) : (
          <ViewerPlane />
        )}
        <FloatStrip
          under={
            scene && empty ? <span className="rounded-pill bg-surface/90 px-3 py-1 text-xs text-muted shadow-lifted">אין עדיין סקיצה לאירוע - זו דוגמה</span> : undefined
          }
        >
          <CameraLabel client={curated} />
          {!meeting && (
            <>
              <StripDivider />
              <ClientChip on={client} onChange={setClientView} />
            </>
          )}
        </FloatStrip>
        {scene && (
          <SceneBar
            viewpoints={viewpoints}
            activeId={activeId}
            onActive={choose}
            playing={playing}
            onPlay={togglePlay}
            canPlay={tour.stops.length > 0}
            mood={settings.mood}
            onMood={setMood}
            fullscreenTarget={box}
            author={!curated}
            trailing={
              curated ? undefined : canExport ? (
                <>
                  {saveView}
                  {exportPill}
                </>
              ) : (
                saveView
              )
            }
          />
        )}
      </div>

      {!meeting && <SheetDock tabs={client ? [] : SCENE_SHEETS} trailing={shareAction && <DockAction action={shareAction} wide={client} />} />}
      {!meeting && (
        <EndPanel
          screen="scene"
          collapsible
          forcedClosed={client ? leaveClient : undefined}
          collapsedTools={<MoodColumn mood={settings.mood} onMood={setMood} />}
          collapsedFoot={shareAction ? <CollapsedAction action={shareAction} /> : undefined}
          foot={
            <PanelFoot
              // Never "אין אירוע פתוח" while the read is out or after it failed — neither is that answer.
              info={workspaceFailed ? "האירוע לא נטען" : !ready ? "טוען…" : !event ? "אין אירוע פתוח" : link.error ?? linkStatus(link)}
              warn={!!link.error}
              side={saveLine}
              action={shareAction}
              // What the renderer is carrying: a developer's line, never a studio's.
              below={process.env.NODE_ENV === "development" && scene && !client ? <span dir="ltr">{`${scene.stats.bodies} bodies · ${scene.stats.instances} instances · ${scene.stats.emitters} emitters`}</span> : undefined}
            />
          }
        >
          {loading ? (
            <>
              <PanelGroupsHeader title="תצוגת תלת-ממד" sub="מה שהלקוח יראה" />
              <PanelSkeleton />
            </>
          ) : (
            <PanelGroups kind={KIND} title="תצוגת תלת-ממד" sub="מה שהלקוח יראה" groups={groups} defaultOpen={DEFAULT_OPEN} first />
          )}
          {status === "load-error" || status === "error" ? (
            <p role="status" className="border-t border-border-soft px-4 py-3 text-xs text-alert-ink">
              {status === "load-error" ? "טעינת נקודות המבט נכשלה." : "השמירה נכשלה."}
              <button type="button" onClick={store.retry} className="ms-1 font-semibold text-accent hover:text-accent-hover">
                ניסיון חוזר
              </button>
            </p>
          ) : null}
        </EndPanel>
      )}

      {exportOpen && shotCtx && (
        <ExportDialog
          open
          onClose={closeExport}
          handle={handle}
          ctx={shotCtx}
          setup={exportSetup}
          onSetup={setExportSetup}
          mood={settings.mood}
          onMood={setMood}
          currentPose={currentPose}
          facts={exportFacts}
        />
      )}
    </div>
  );
}
