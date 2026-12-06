import { useEffect } from 'react';
import { IsoWorldCanvas } from './game/IsoWorldCanvas';
import { saveGameState } from './sim/storage';
import { useGameStore } from './store/useGameStore';
import { ActiveTrainsRail } from './ui/ActiveTrainsRail';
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
import { StationSideDrawer } from './ui/StationSideDrawer';
import { TimetableBoardPanel } from './ui/TimetableBoardPanel';
import { TopBar } from './ui/TopBar';
import { TrainSideDrawer } from './ui/TrainSideDrawer';

export function App() {
  // Boolean selector prevents full-tree React re-render on simulation ticks
  const hasGame = useGameStore((s) => Boolean(s.game));
  const showMainMenu = useGameStore((s) => s.showMainMenu);
  const loading = useGameStore((s) => s.loading);
  const activePanel = useGameStore((s) => s.activePanel);
  const hydrate = useGameStore((s) => s.hydrate);

  useEffect(() => {
    void hydrate();

    const flushSave = () => {
      const cur = useGameStore.getState().game;
      if (cur && cur.initialized) {
        void saveGameState(cur, true);
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) flushSave();
    };
    window.addEventListener('pagehide', flushSave);
    window.addEventListener('beforeunload', flushSave);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushSave);
      window.removeEventListener('beforeunload', flushSave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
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
            <CorridorUnlockDrawer />
            <NarrativeCommsBar />
            <BottomDock />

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
      </div>
    </div>
  );
}

export default App;
