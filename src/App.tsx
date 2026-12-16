import { RollingStockPreviewModal } from './three3d/RollingStockPreviewModal';
import { CommuterPanel } from './ui/CommuterPanel';
import { useEffect } from 'react';
import { IsoWorldCanvas } from './game/IsoWorldCanvas';
import { flushPendingPersist, useGameStore } from './store/useGameStore';
import { ActiveTrainsRail } from './ui/ActiveTrainsRail';
import { AppUpdatePrompt } from './ui/AppUpdatePrompt';
import { BottomDock } from './ui/BottomDock';
import { CheatPanel } from './ui/CheatPanel';
import { CorridorUnlockDrawer } from './ui/CorridorUnlockDrawer';
import { DepotFuelPanel } from './ui/DepotFuelPanel';
import { FleetPanel } from './ui/FleetPanel';
import { GuidebookPanel } from './ui/GuidebookPanel';
import { MainMenuScreen } from './ui/MainMenuScreen';
import { MissionPsoPanel } from './ui/MissionPsoPanel';
import { NarrativeCommsBar } from './ui/NarrativeCommsBar';
import { BootLoadingScreen, NotificationOverlay } from './ui/NotificationOverlay';
import { OfflineReportModal } from './ui/OfflineReportModal';
import { OpsTickerBar } from './ui/OpsTickerBar';
import { ReputationPanel } from './ui/ReputationPanel';
import { ResearchPanel } from './ui/ResearchPanel';
import { RoutePanel } from './ui/RoutePanel';
import { SaveSlotsPanel } from './ui/SaveSlotsPanel';
import { StaffFinancePanel } from './ui/StaffFinancePanel';
import { Station3DModal } from './ui/Station3DModal';
import { StationSideDrawer } from './ui/StationSideDrawer';
import { TimetableBoardPanel } from './ui/TimetableBoardPanel';
import { TopBar } from './ui/TopBar';
import { TrainSideDrawer } from './ui/TrainSideDrawer';
import {
  initAndroidNotifications,
  syncScheduledPersuasiveNotifications,
  type NotificationDeepLink,
} from './utils/androidNotifications';
import { initNativeShell } from './utils/nativePlatform';

export function App() {
  // Standalone local GLB 3D preview mode (`?preview=rolling-stock&id=K3_STD`) before entering game
  const previewParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  if (previewParams?.get('preview') === 'rolling-stock') {
    return (
      <RollingStockPreviewModal
        standalone
        initialVariantId={previewParams.get('id') ?? 'K3_STD'}
      />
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
            <IsoWorldCanvas />

            <TopBar />
            <OpsTickerBar />
            <ActiveTrainsRail />
            <TrainSideDrawer />
            <StationSideDrawer />
            <Station3DModal />
            <CorridorUnlockDrawer />
            <NarrativeCommsBar />
            <BottomDock />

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
            <NotificationOverlay />
          </>
        )}
        <AppUpdatePrompt />
      </div>
    </div>
  );
}

export default App;
