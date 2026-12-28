import { Award, CalendarClock, FlaskConical, Fuel, Lock, Map, TrainFront, Wallet } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { isCampaignFeatureOpen } from '../sim/campaign';
import { isDepotFuelLow } from '../sim/fuelAlert';
import { getOpenGovMouLetters } from '../sim/govMou';
import { RESEARCH_TREE_NODES, canUnlockResearchNode } from '../sim/researchTree';
import { useGameStore, type ActivePanel } from '../store/useGameStore';

export function BottomDock() {
  const badges = useGameStore(
    useShallow((s) => {
      const game = s.game;
      if (!game) {
        return {
          hasGame: false,
          brokenOrFuelAlert: 0,
          lowFuel: false,
          openMouLetters: 0,
          readyResearchCount: 0,
          researchLocked: false,
          tut: 'done' as const,
        };
      }
      let brokenOrFuelAlert = 0;
      for (const t of Object.values(game.trainsets)) {
        if (t.status === 'breakdown' || t.status === 'waiting_fuel') brokenOrFuelAlert++;
      }
      let readyResearchCount = 0;
      for (const n of RESEARCH_TREE_NODES) {
        if (canUnlockResearchNode(game, n.id).ok) readyResearchCount++;
      }
      return {
        hasGame: true,
        brokenOrFuelAlert,
        lowFuel: isDepotFuelLow(game),
        researchLocked: !isCampaignFeatureOpen(game, 'research'),
        openMouLetters: getOpenGovMouLetters(game).length,
        readyResearchCount,
        tut: game.tutorialStep,
      };
    })
  );
  const activePanel = useGameStore((s) => s.activePanel);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  if (!badges.hasGame) return null;

  const { brokenOrFuelAlert, lowFuel, readyResearchCount, tut } = badges;
  const missionBadgeCount = badges.openMouLetters;

  const toggle = (panel: ActivePanel) => {
    setActivePanel(activePanel === panel ? null : panel);
  };

  return (
    <nav className="hud-bottom-dock" aria-label="Menu Utama Permainan">
      <button
        type="button"
        data-guide="dock-fleet"
        className={`dock-btn ${activePanel === 'fleet' ? 'active' : ''} ${
          (tut === 2 || tut === 6 || tut === 9 || tut === 10) && activePanel !== 'fleet'
            ? 'tutorial-highlight'
            : ''
        }`}
        onClick={() => toggle('fleet')}
      >
        <TrainFront size={18} />
        <span>Armada</span>
        {brokenOrFuelAlert > 0 && <span className="dock-badge">{brokenOrFuelAlert}</span>}
      </button>

      <button
        type="button"
        data-guide="dock-routes"
        className={`dock-btn ${activePanel === 'routes' ? 'active' : ''} ${
          (tut === 3 || tut === 4) && activePanel !== 'routes' ? 'tutorial-highlight' : ''
        }`}
        onClick={() => toggle('routes')}
      >
        <Map size={18} />
        <span>Rute</span>
      </button>

      <button
        type="button"
        data-guide="dock-timetable"
        className={`dock-btn ${activePanel === 'timetable' ? 'active' : ''}`}
        onClick={() => toggle('timetable')}
      >
        <CalendarClock size={18} />
        <span>Jadwal</span>
      </button>

      <button
        type="button"
        data-guide="dock-depot"
        className={`dock-btn ${activePanel === 'depot' ? 'active' : ''} ${
          tut === 5 && activePanel !== 'depot' ? 'tutorial-highlight' : ''
        }`}
        onClick={() => toggle('depot')}
      >
        <Fuel size={18} />
        <span>Depo</span>
        {lowFuel && <span className="dock-badge">!</span>}
      </button>

      <button
        type="button"
        data-guide="dock-staff"
        className={`dock-btn ${activePanel === 'staff' ? 'active' : ''}`}
        onClick={() => toggle('staff')}
      >
        <Wallet size={18} />
        <span>Keuangan</span>
      </button>

      <button
        type="button"
        data-guide="dock-research"
        className={`dock-btn ${activePanel === 'research' ? 'active' : ''}`}
        onClick={() => toggle('research')}
      >
        {badges.researchLocked ? <Lock size={18} aria-label="Terkunci" /> : <FlaskConical size={18} />}
        <span>R&amp;D</span>
        {readyResearchCount > 0 && (
          <span className="dock-badge" style={{ background: '#7c3aed' }}>
            {readyResearchCount}
          </span>
        )}
      </button>

      <button
        type="button"
        data-guide="dock-missions"
        className={`dock-btn ${activePanel === 'missions' ? 'active' : ''} ${
          tut === 8 && activePanel !== 'missions' ? 'tutorial-highlight' : ''
        }`}
        onClick={() => toggle('missions')}
      >
        <Award size={18} />
        <span>Misi</span>
        {(missionBadgeCount > 0 || tut === 8) && (
          <span className="dock-badge" style={{ background: 'var(--emerald)' }}>
            {tut === 8 ? '!' : missionBadgeCount}
          </span>
        )}
      </button>
    </nav>
  );
}
