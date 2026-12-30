import { useCallback, useMemo, useState } from "react";
import { clickTimes } from "@/render/clickSounds";
import { croppedSize } from "@/render/geometry";
import { TimeMap } from "@/render/timeMap";
import type { ProjectMedia } from "@/render/projectMedia";
import { CUSTOM_WALLPAPER, CUSTOM_WALLPAPER_ASSET_KEY } from "@/render/wallpapers";
import { buyLabel } from "@/shared/access";
import { putAsset } from "@/shared/db";
import type { TranscriptWord } from "@/shared/captions";
import type { ZoomClip } from "@/shared/settings";
import type { ProjectId, ProjectShare } from "@/shared/types";
import { ExportDialog } from "../components/ExportDialog";
import { ManageShareDialog } from "../components/ManageShareDialog";
import { ShareDialog } from "../components/ShareDialog";
import { PreviewPane } from "../components/preview/PreviewPane";
import { AudioPanel } from "../components/sidebar/AudioPanel";
import { BackgroundPanel } from "../components/sidebar/BackgroundPanel";
import { CaptionsPanel } from "../components/sidebar/CaptionsPanel";
import { BrowserPanel } from "../components/sidebar/BrowserPanel";
import { CameraPanel } from "../components/sidebar/CameraPanel";
import { CursorPanel } from "../components/sidebar/CursorPanel";
import { ZoomPanel } from "../components/sidebar/ZoomPanel";
import { Sidebar, type SidebarTab } from "../components/sidebar/Sidebar";
import { RatioMenu } from "../components/timeline/RatioMenu";
import { Timeline } from "../components/timeline/Timeline";
import { TopBar } from "../components/TopBar";
import { useCaptionGenerator } from "../hooks/useCaptionGenerator";
import { useEditorSettings } from "../hooks/useEditorSettings";
import { useEditorShortcuts } from "../hooks/useEditorShortcuts";
import { useCameraImport } from "../hooks/useCameraImport";
import { isFullCrop } from "../lib/cropRect";
import { addZoomClip, autoZoomClips, zoomClipAt } from "../lib/zoomClips";
import { openLicenseDialog, openLicensePricing, useAccess } from "../hooks/useLicense";
import { useProjectMedia } from "../hooks/useProjectMedia";
import { useSceneInputs } from "../hooks/useSceneInputs";
import { useTheme } from "../hooks/useTheme";
import { useAudioPlayback, usePlaybackClock } from "../playback/usePlayback";

export function CenteredMessage({ children }: { children: string }) {
  return <div className="grid h-full place-items-center text-[13px] text-muted-foreground">{children}</div>;
}

export function EditorPage({ projectId, onHome }: { projectId: ProjectId; onHome: () => void }) {
  const state = useProjectMedia(projectId);
  if (state.status === "loading") return <CenteredMessage>Loading recording…</CenteredMessage>;
  if (state.status === "error") return <CenteredMessage>{state.message}</CenteredMessage>;
  return <Editor media={state.media} onHome={onHome} />;
}

function Editor({ media, onHome }: { media: ProjectMedia; onHome: () => void }) {
  const [project, setProject] = useState(media.project);
  const createAutoZoom = useCallback(
    () => autoZoomClips(media.pointer, media.project.duration, () => crypto.randomUUID()),
    [media.pointer, media.project.duration],
  );
  const { settings, update, undo, redo, canUndo, canRedo } = useEditorSettings(project, createAutoZoom);
  const { inputs, captions, reloadWallpaper } = useSceneInputs(media, settings);
  const { theme, toggleTheme } = useTheme();
  const access = useAccess();
  const licensed = access === null || access.kind === "licensed";
  const { trim, speed, cuts } = settings;
  const timeMap = useMemo(() => TimeMap.from(trim, speed, cuts, project.duration), [trim, speed, cuts, project.duration]);
  const clock = usePlaybackClock(timeMap);
  const changeSpeed = useCallback((next: typeof speed, coalesceKey?: string) => update({ speed: next }, coalesceKey), [update]);
  const changeCuts = useCallback((next: typeof cuts, coalesceKey?: string) => update({ cuts: next }, coalesceKey), [update]);
  const changeZoom = useCallback((next: ZoomClip[], coalesceKey?: string) => update({ zoom: next }, coalesceKey), [update]);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("zoom");
  const [selectedZoomId, setSelectedZoomId] = useState<string | null>(null);
  const [cropping, setCropping] = useState(false);
  const stopCropping = useCallback(() => setCropping(false), []);

  const toggleCropping = () => {
    clock.pause();
    setCropping((current) => !current);
  };
  const clicks = useMemo(() => clickTimes(media.pointer), [media.pointer]);
  const hasClicks = clicks.length > 0;

  const selectZoom = useCallback((id: string | null) => {
    setSelectedZoomId(id);
    if (id) setSidebarTab("zoom");
  }, []);

  const addZoom = () => {
    const existing = zoomClipAt(settings.zoom, clock.time);
    if (existing) {
      selectZoom(existing.id);
      return;
    }
    const id = crypto.randomUUID();
    const next = addZoomClip(settings.zoom, clock.time, { start: timeMap.sourceStart, end: timeMap.sourceEnd }, id);
    if (!next) return;
    changeZoom(next);
    selectZoom(id);
  };

  const autoZoom = () => {
    changeZoom(createAutoZoom());
    selectZoom(null);
  };
  useAudioPlayback(clock, media.audio, settings.audio, clicks);
  const showCaptions = useCallback((transcript: TranscriptWord[]) => update({ transcript, captions: { enabled: true } }), [update]);
  const captionGenerator = useCaptionGenerator(media.audio, showCaptions);
  const [exportOpen, setExportOpen] = useState(false);
  const [shareDialog, setShareDialog] = useState<{ mode: "share" } | { mode: "manage"; share: ProjectShare } | null>(null);
  useEditorShortcuts(clock, undo, redo);
  const cameraImport = useCameraImport(project, settings);
  const setShare = useCallback((share: ProjectShare | null) => setProject((current) => ({ ...current, share })), []);

  const uploadWallpaper = useCallback(async (file: File) => {
    await putAsset({ projectId: project.id, key: CUSTOM_WALLPAPER_ASSET_KEY, blob: file });
    update({ background: { kind: "image", wallpaper: CUSTOM_WALLPAPER } });
    reloadWallpaper();
  }, [project.id, update, reloadWallpaper]);

  const renderPanel = (tab: SidebarTab) => {
    switch (tab) {
      case "cursor":
        return <CursorPanel cursor={settings.cursor} onChange={update} />;
      case "zoom":
        return (
          <ZoomPanel
            clips={settings.zoom}
            selectedId={selectedZoomId}
            source={media.source}
            crop={settings.crop}
            thumbnail={project.thumbnail}
            canAutoZoom={hasClicks}
            background={settings.background}
            onAdd={addZoom}
            onAutoZoom={autoZoom}
            onSelect={selectZoom}
            onChange={changeZoom}
            onSettingsChange={update}
          />
        );
      case "camera":
        return (
          <CameraPanel
            hasCamera={media.camera !== null}
            camera={settings.camera}
            importState={cameraImport.state}
            onImportVideo={(file) => void cameraImport.importVideo(file)}
            onChange={update}
          />
        );
      case "audio":
        return <AudioPanel tracks={media.audio} audio={settings.audio} hasClicks={hasClicks} onChange={update} />;
      case "captions":
        return (
          <CaptionsPanel
            generator={captionGenerator}
            captions={settings.captions}
            words={settings.transcript}
            lines={captions?.lines ?? []}
            clock={clock}
            onChange={update}
          />
        );
      case "background":
        return <BackgroundPanel background={settings.background} onChange={update} onUploadWallpaper={(file) => void uploadWallpaper(file)} />;
      case "browser":
        return (
          <BrowserPanel
            background={settings.background}
            visits={project.pages ?? []}
            urls={settings.pageUrls}
            onChange={update}
            onSeek={(time) => clock.seek(time)}
          />
        );
    }
  };

  return (
    <div className="screenix-editor flex h-full flex-col overflow-hidden bg-background">
      <TopBar
        projectName={project.name}
        onRename={(name) => setProject((current) => ({ ...current, name }))}
        onHome={onHome}
        onUndo={undo}
        onRedo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        theme={theme}
        onToggleTheme={toggleTheme}
        licensed={licensed}
        buyLabel={access ? buyLabel(access) : "Get a license"}
        onRemoveWatermark={openLicensePricing}
        onEnterLicenseKey={openLicenseDialog}
        shared={Boolean(project.share)}
        onShare={() => setShareDialog(project.share ? { mode: "manage", share: project.share } : { mode: "share" })}
        onExport={() => setExportOpen(true)}
      />
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] bg-[var(--editor-workspace-background)]">
        <div className="flex min-h-0">
          <section className="order-1 flex min-w-0 flex-1 flex-col px-3 pb-2 pt-3">
            {inputs ? <PreviewPane media={media} inputs={inputs} clock={clock} cropping={cropping} onCropDone={stopCropping} onChange={update} /> : <CenteredMessage>Preparing preview…</CenteredMessage>}
          </section>
          <Sidebar activeTab={sidebarTab} onTabChange={setSidebarTab} renderPanel={renderPanel} />
        </div>
        <Timeline
          clock={clock}
          duration={project.duration}
          map={timeMap}
          speed={speed}
          cuts={cuts}
          zoomClips={settings.zoom}
          selectedZoomId={selectedZoomId}
          onTrimChange={(next) => update({ trim: next }, "trim")}
          onSpeedChange={changeSpeed}
          onCutsChange={changeCuts}
          onZoomChange={changeZoom}
          onSelectZoom={selectZoom}
          onAddZoom={addZoom}
          cropping={cropping}
          cropped={!isFullCrop(settings.crop)}
          onCrop={toggleCropping}
          ratioMenu={
            <RatioMenu
              aspectRatio={settings.aspectRatio}
              source={croppedSize(media.source, settings.crop)}
              backgroundEnabled={settings.background.enabled}
              onChange={update}
            />
          }
        />
      </div>
      {shareDialog?.mode === "manage" && (
        <ManageShareDialog share={shareDialog.share} onDeleted={() => setShare(null)} onClose={() => setShareDialog(null)} />
      )}
      {shareDialog?.mode === "share" && inputs && (
        <ShareDialog media={{ ...media, project }} inputs={inputs} onShared={setShare} onClose={() => setShareDialog(null)} />
      )}
      {inputs && <ExportDialog open={exportOpen} onOpenChange={setExportOpen} media={{ ...media, project }} inputs={inputs} access={access} onShared={setShare} />}
    </div>
  );
}
