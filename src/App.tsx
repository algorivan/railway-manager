import { lazy, Suspense, useEffect } from 'react';
import { flushPendingPersist, useGameStore } from './store/useGameStore';
import { ActiveTrainsRail } from './ui/ActiveTrainsRail';
import { AppUpdatePrompt } from './ui/AppUpdatePrompt';
import { BottomDock } from './ui/BottomDock';
import { MainMenuScreen } from './ui/MainMenuScreen';
import { NarrativeCommsBar } from './ui/NarrativeCommsBar';
import { BootLoadingScreen, NotificationOverlay } from './ui/NotificationOverlay';
import { OpsTickerBar } from './ui/OpsTickerBar';
import { TopBar } from './ui/TopBar';
import {
  initAndroidNotifications,
  syncScheduledPersuasiveNotifications,
  type NotificationDeepLink,
} from './utils/androidNotifications';
import { initNativeShell } from './utils/nativePlatform';

const IsoWorldCanvas = lazy(() =>
  import('./game/IsoWorldCanvas').then((m) => ({ default: m.IsoWorldCanvas }))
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
  import('./ui/CorridorUnlockDrawer').then((m) => ({ default: m.CorridorUnlockDrawer }))
);
const DepotFuelPanel = lazy(() =>
  import('./ui/DepotFuelPanel').then((m) => ({ default: m.DepotFuelPanel }))
);
const FleetPanel = lazy(() =>
  import('./ui/FleetPanel').then((m) => ({ default: m.FleetPanel }))
);
const GuidebookPanel = lazy(() =>
  import('./ui/GuidebookPanel').then((m) => ({ default: m.GuidebookPanel }))
);
const MissionPsoPanel = lazy(() =>
  import('./ui/MissionPsoPanel').then((m) => ({ default: m.MissionPsoPanel }))
);
const OfflineReportModal = lazy(() =>
  import('./ui/OfflineReportModal').then((m) => ({ default: m.OfflineReportModal }))
);
const ReputationPanel = lazy(() =>
  import('./ui/ReputationPanel').then((m) => ({ default: m.ReputationPanel }))
);
const ResearchPanel = lazy(() =>
  import('./ui/ResearchPanel').then((m) => ({ default: m.ResearchPanel }))
);
const RoutePanel = lazy(() =>
  import('./ui/RoutePanel').then((m) => ({ default: m.RoutePanel }))
);
const SaveSlotsPanel = lazy(() =>
  import('./ui/SaveSlotsPanel').then((m) => ({ default: m.SaveSlotsPanel }))
);
const StaffFinancePanel = lazy(() =>
  import('./ui/StaffFinancePanel').then((m) => ({ default: m.StaffFinancePanel }))
);
const Station3DModal = lazy(() =>
  import('./ui/Station3DModal').then((m) => ({ default: m.Station3DModal }))
);
const StationSideDrawer = lazy(() =>
  import('./ui/StationSideDrawer').then((m) => ({ default: m.StationSideDrawer }))
);
const TimetableBoardPanel = lazy(() =>
  import('./ui/TimetableBoardPanel').then((m) => ({ default: m.TimetableBoardPanel }))
);
const TrainSideDrawer = lazy(() =>
  import('./ui/TrainSideDrawer').then((m) => ({ default: m.TrainSideDrawer }))
);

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

            <TopBar />
            <OpsTickerBar />
            <ActiveTrainsRail />
            <Suspense fallback={null}>
              <TrainSideDrawer />
              <StationSideDrawer />
              <Station3DModal />
              <CorridorUnlockDrawer />
            </Suspense>
            <NarrativeCommsBar />
            <BottomDock />

            <Suspense fallback={null}>
              {activePanel === 'commuter' && <CommuterPanel />}
              {activePanel === 'fleet' && <FleetPanel />}
              {activePanel === 'routes' && <RoutePanel />}
              {activePanel === 'timetable' && <TimetableBoardPanel />}
              {activePanel === 'depot' && <DepotFuelPanel />}
              {activePanel === 'staff' && <StaffFinancePanel />}
              {activePanel === 'research' && <ResearchPanel />}
              {activePanel === 'saves' && <SaveSlotsPanel />}
              {activePanel === 'guidebook' && <GuidebookPanel />}
              {activePanel === 'missions' && <MissionPsoPanel initialTab="career" />}
              {activePanel === 'news' && <MissionPsoPanel initialTab="news" />}
              {activePanel === 'reputation' && <ReputationPanel />}
              {activePanel === 'cheat' && <CheatPanel />}

              <OfflineReportModal />
            </Suspense>
            <NotificationOverlay />
          </>
        )}
        <AppUpdatePrompt />
      </div>
    </div>
  );
}

export default App;
