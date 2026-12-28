import { lazy, Suspense, useEffect } from 'react';
import { flushPendingPersist, useGameStore } from './store/useGameStore';
import { ActiveTrainsRail } from './ui/ActiveTrainsRail';
import { AppUpdatePrompt } from './ui/AppUpdatePrompt';
import { CampaignGoalCard } from './ui/campaign/CampaignGoalCard';
import { CampaignSheets } from './ui/campaign/CampaignSheets';
import { GuideSpotlight } from './ui/campaign/GuideSpotlight';
import { BottomDock } from './ui/BottomDock';
import { MainMenuScreen } from './ui/MainMenuScreen';
import { NarrativeCommsBar } from './ui/NarrativeCommsBar';
import { BootLoadingScreen, NotificationOverlay } from './ui/NotificationOverlay';
import { OpsTickerBar } from './ui/OpsTickerBar';
import { StationTrainsBubblePopover } from './ui/StationTrainsBubblePopover';
import { TopBar } from './ui/TopBar';
import {
  initAndroidNotifications,
  syncScheduledPersuasiveNotifications,
  type NotificationDeepLink,
} from './utils/androidNotifications';
import { initNativeShell } from './utils/nativePlatform';

const loadIsoWorldCanvas = () => import('./game/IsoWorldCanvas');
const loadFleetPanel = () => import('./ui/FleetPanel');
const loadRoutePanel = () => import('./ui/RoutePanel');
const loadTimetableBoardPanel = () => import('./ui/TimetableBoardPanel');
const loadDepotFuelPanel = () => import('./ui/DepotFuelPanel');
const loadStaffFinancePanel = () => import('./ui/StaffFinancePanel');
const loadResearchPanel = () => import('./ui/ResearchPanel');
const loadMissionPsoPanel = () => import('./ui/MissionPsoPanel');
const loadReputationPanel = () => import('./ui/ReputationPanel');
const loadTrainSideDrawer = () => import('./ui/TrainSideDrawer');
const loadStationSideDrawer = () => import('./ui/StationSideDrawer');
const loadCorridorUnlockDrawer = () => import('./ui/CorridorUnlockDrawer');
const loadGovMouLetterModal = () => import('./ui/GovMouLetterModal');

const IsoWorldCanvas = lazy(() =>
  loadIsoWorldCanvas().then((m) => ({ default: m.IsoWorldCanvas }))
);
const RollingStockPreviewModal = lazy(() =>
  import('./three3d/RollingStockPreviewModal').then((m) => ({
    default: m.RollingStockPreviewModal,
  }))
);
const CommuterPanel = lazy(() =>
  import('./ui/CommuterPanel').then((m) => ({ default: m.CommuterPanel }))
);
const CheatPanel = lazy(() =>
  import('./ui/CheatPanel').then((m) => ({ default: m.CheatPanel }))
);
const CorridorUnlockDrawer = lazy(() =>
  loadCorridorUnlockDrawer().then((m) => ({ default: m.CorridorUnlockDrawer }))
);
const DepotFuelPanel = lazy(() =>
  loadDepotFuelPanel().then((m) => ({ default: m.DepotFuelPanel }))
);
const FleetPanel = lazy(() =>
  loadFleetPanel().then((m) => ({ default: m.FleetPanel }))
);
const GuidebookPanel = lazy(() =>
  import('./ui/GuidebookPanel').then((m) => ({ default: m.GuidebookPanel }))
);
const GovMouLetterModal = lazy(() =>
  loadGovMouLetterModal().then((m) => ({ default: m.GovMouLetterModal }))
);
const MissionPsoPanel = lazy(() =>
  loadMissionPsoPanel().then((m) => ({ default: m.MissionPsoPanel }))
);
const OfflineReportModal = lazy(() =>
  import('./ui/OfflineReportModal').then((m) => ({ default: m.OfflineReportModal }))
);
const OptionsModal = lazy(() =>
  import('./ui/OptionsModal').then((m) => ({ default: m.OptionsModal }))
);
const TrackEditorPanel = lazy(() =>
  import('./ui/TrackEditorPanel').then((m) => ({ default: m.TrackEditorPanel }))
);
const ReputationPanel = lazy(() =>
  loadReputationPanel().then((m) => ({ default: m.ReputationPanel }))
);
const ResearchPanel = lazy(() =>
  loadResearchPanel().then((m) => ({ default: m.ResearchPanel }))
);
const RoutePanel = lazy(() =>
  loadRoutePanel().then((m) => ({ default: m.RoutePanel }))
);
const SaveSlotsPanel = lazy(() =>
  import('./ui/SaveSlotsPanel').then((m) => ({ default: m.SaveSlotsPanel }))
);
const StaffFinancePanel = lazy(() =>
  loadStaffFinancePanel().then((m) => ({ default: m.StaffFinancePanel }))
);
const Station3DModal = lazy(() =>
  import('./ui/Station3DModal').then((m) => ({ default: m.Station3DModal }))
);
const StationSideDrawer = lazy(() =>
  loadStationSideDrawer().then((m) => ({ default: m.StationSideDrawer }))
);
const TimetableBoardPanel = lazy(() =>
  loadTimetableBoardPanel().then((m) => ({ default: m.TimetableBoardPanel }))
);
const TrainSideDrawer = lazy(() =>
  loadTrainSideDrawer().then((m) => ({ default: m.TrainSideDrawer }))
);

function PanelLoadingShell() {
  return (
    <div
      className="fullpage-workspace"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          padding: '14px 22px',
          borderRadius: 12,
          background: 'var(--surface, #ffffff)',
          color: 'var(--ink, #0f172a)',
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
          fontWeight: 700,
          fontSize: 13,
        }}
      >
        Memuat menu...
      </div>
    </div>
  );
}

export function App() {
  // Standalone local GLB 3D preview mode (`?preview=rolling-stock&id=K3_STD`) before entering game
  const previewParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  if (previewParams?.get('preview') === 'rolling-stock') {
    return (
      <Suspense fallback={<BootLoadingScreen />}>
        <RollingStockPreviewModal
          standalone
          initialVariantId={previewParams.get('id') ?? 'K3_STD'}
        />
      </Suspense>
    );
  }

  // Boolean selector prevents full-tree React re-render on simulation ticks
  const hasGame = useGameStore((s) => Boolean(s.game));
  const showMainMenu = useGameStore((s) => s.showMainMenu);
  const loading = useGameStore((s) => s.loading);
  const activePanel = useGameStore((s) => s.activePanel);
  const trackEditorActive = useGameStore((s) => s.trackEditor.active);
  const hydrate = useGameStore((s) => s.hydrate);

  useEffect(() => {
    void hydrate();

    const flushSave = () => {
      flushPendingPersist();
      const cur = useGameStore.getState().game;
      if (cur && cur.initialized) {
        void syncScheduledPersuasiveNotifications(cur);
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) flushSave();
    };
    window.addEventListener('pagehide', flushSave);
    window.addEventListener('beforeunload', flushSave);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Native Android Local Notifications (channels, permission, persuasive schedule & deep-link tap actions)
    const cleanupAndroidNotif = initAndroidNotifications(
      () => useGameStore.getState().game,
      (link: NotificationDeepLink) => {
        const st = useGameStore.getState();
        if (!st.game || st.showMainMenu) return;
        if (link.kind === 'panel') {
          st.setActivePanel(link.panel);
        } else if (link.kind === 'bank') {
          st.openFinanceBankTab();
        } else if (link.kind === 'train') {
          st.setActivePanel(null);
          st.setSelectedTrainId(link.trainId);
          st.setFollowTrainId(link.trainId);
        } else if (link.kind === 'fleet_train') {
          st.openFleetTrainDetail(link.trainId);
        } else if (link.kind === 'phone_chat') {
          st.setActivePanel(null);
          st.setPhoneApp('chat');
          st.setDialogueMinimized(false);
        }
      }
    );

    // Native Capacitor Android hardware back button & StatusBar/SplashScreen lifecycle
    const cleanupNative = initNativeShell(() => {
      const st = useGameStore.getState();
      if (st.trackEditor.active) {
        if (st.trackEditor.draftBuild) {
          st.cancelDraftTrack();
        } else {
          st.toggleTrackEditor(false);
        }
        return true;
      }
      if (st.mouLetterContractId) {
        st.closeMouLetter();
        return true;
      }
      if (st.station3DId) {
        st.closeStation3DView();
        return true;
      }
      if (st.activePanel) {
        st.setActivePanel(null);
        return true;
      }
      if (st.game && !st.showMainMenu && !st.dialogueMinimized) {
        st.setDialogueMinimized(true);
        return true;
      }
      if (st.selectedTrainId) {
        st.setSelectedTrainId(null);
        return true;
      }
      if (st.selectedStationId) {
        st.setSelectedStationId(null);
        return true;
      }
      if (st.stationBubbleStationId) {
        st.setStationBubbleStationId(null);
        return true;
      }
      if (st.selectedSegmentId) {
        st.setSelectedSegmentId(null);
        return true;
      }
      flushSave();
      return false;
    });

    return () => {
      window.removeEventListener('pagehide', flushSave);
      window.removeEventListener('beforeunload', flushSave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      cleanupAndroidNotif();
      cleanupNative();
    };
  }, [hydrate]);

  // Warm-prefetch frequent interactive panels during browser idle time after entering gameplay
  // so opening Armada, Relasi, Jadwal, Depo, Keuangan, R&D & Drawers feels instant (0ms network wait!)
  // while keeping initial boot & heavy Three.js 3D modals strictly on-demand.
  useEffect(() => {
    if (loading || showMainMenu || !hasGame) return;
    let cancelled = false;
    const scheduleIdle = (fn: () => void, delayMs: number): (() => void) => {
      const w = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof w.requestIdleCallback === 'function') {
        const id = w.requestIdleCallback(() => {
          if (!cancelled) fn();
        }, { timeout: delayMs });
        return () => w.cancelIdleCallback?.(id);
      }
      const tid = window.setTimeout(() => {
        if (!cancelled) fn();
      }, delayMs);
      return () => window.clearTimeout(tid);
    };

    let cancelWave2: (() => void) | undefined;
    const cancelWave1 = scheduleIdle(() => {
      void loadFleetPanel();
      void loadRoutePanel();
      void loadTrainSideDrawer();
      void loadStationSideDrawer();
      void loadCorridorUnlockDrawer();
      cancelWave2 = scheduleIdle(() => {
        void loadTimetableBoardPanel();
        void loadDepotFuelPanel();
        void loadStaffFinancePanel();
        void loadResearchPanel();
        void loadMissionPsoPanel();
        void loadGovMouLetterModal();
        void loadReputationPanel();
      }, 1600);
    }, 600);

    return () => {
      cancelled = true;
      cancelWave1();
      cancelWave2?.();
    };
  }, [loading, showMainMenu, hasGame]);

  return (
    <div className="mobile-portrait-stage">
      <div className="game-viewport">
        {loading ? (
          <BootLoadingScreen />
        ) : showMainMenu || !hasGame ? (
          <>
            <MainMenuScreen />
            <NotificationOverlay />
          </>
        ) : (
          <>
            <Suspense fallback={<BootLoadingScreen />}>
              <IsoWorldCanvas />
            </Suspense>

            {trackEditorActive ? (
              <Suspense fallback={null}>
                <TrackEditorPanel />
              </Suspense>
            ) : (
              <>
                <TopBar />
                <OpsTickerBar />
                <ActiveTrainsRail />
                <StationTrainsBubblePopover />
                <Suspense fallback={null}>
                  <TrainSideDrawer />
                  <StationSideDrawer />
                  <Station3DModal />
                  <CorridorUnlockDrawer />
                </Suspense>
                <NarrativeCommsBar />
                <CampaignGoalCard />
                <BottomDock />
                <CampaignSheets />
                <GuideSpotlight />

                <Suspense fallback={activePanel ? <PanelLoadingShell /> : null}>
                  {activePanel === 'commuter' && <CommuterPanel />}
                  {activePanel === 'fleet' && <FleetPanel />}
                  {activePanel === 'routes' && <RoutePanel />}
                  {activePanel === 'timetable' && <TimetableBoardPanel />}
                  {activePanel === 'depot' && <DepotFuelPanel />}
                  {activePanel === 'staff' && <StaffFinancePanel />}
                  {activePanel === 'research' && <ResearchPanel />}
                  {activePanel === 'saves' && <SaveSlotsPanel />}
                  {activePanel === 'options' && <OptionsModal />}
                  {activePanel === 'guidebook' && <GuidebookPanel />}
                  {activePanel === 'missions' && <MissionPsoPanel initialTab="career" />}
                  {activePanel === 'news' && <MissionPsoPanel initialTab="news" />}
                  {activePanel === 'reputation' && <ReputationPanel />}
                  {activePanel === 'cheat' && <CheatPanel />}

                  <OfflineReportModal />
                </Suspense>
                <Suspense fallback={null}>
                  <GovMouLetterModal />
                </Suspense>
              </>
            )}
            <NotificationOverlay />
          </>
        )}
        <AppUpdatePrompt />
      </div>
    </div>
  );
}

export default App;
