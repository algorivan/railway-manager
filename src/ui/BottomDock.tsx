import { Award, CalendarClock, FlaskConical, Fuel, Map, TrainFront, Wallet } from 'lucide-react';
import { CAREER_MILESTONES } from '../sim/javaData';
import { RESEARCH_TREE_NODES, canUnlockResearchNode } from '../sim/researchTree';
import { useGameStore, type ActivePanel } from '../store/useGameStore';

export function BottomDock() {
  const game = useGameStore((s) => s.game);
  const activePanel = useGameStore((s) => s.activePanel);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  if (!game) return null;

  const toggle = (panel: ActivePanel) => {
    setActivePanel(activePanel === panel ? null : panel);
  };

  const brokenOrFuelAlert = Object.values(game.trainsets).filter(
    (t) => t.status === 'breakdown' || t.status === 'waiting_fuel'
  ).length;
  const lowFuel = game.fuel.currentLiters / Math.max(1, game.fuel.maxCapacityLiters) < 0.2;
  const claimableMilestones = CAREER_MILESTONES.filter(
    (m) => !game.claimedMilestones[m.id] && m.isComplete(game)
  ).length;
  const readyResearchCount = RESEARCH_TREE_NODES.filter(
    (n) => canUnlockResearchNode(game, n.id).ok
  ).length;
  const tut = game.tutorialStep;

  return (
    <nav className="hud-bottom-dock" aria-label="Menu Utama Permainan">
      <button
        type="button"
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
        className={`dock-btn ${activePanel === 'timetable' ? 'active' : ''}`}
        onClick={() => toggle('timetable')}
      >
        <CalendarClock size={18} />
        <span>Jadwal</span>
      </button>

      <button
        type="button"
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
        className={`dock-btn ${activePanel === 'staff' ? 'active' : ''}`}
        onClick={() => toggle('staff')}
      >
        <Wallet size={18} />
        <span>Keuangan</span>
      </button>

      <button
        type="button"
        className={`dock-btn ${activePanel === 'research' ? 'active' : ''}`}
        onClick={() => toggle('research')}
      >
        <FlaskConical size={18} />
        <span>R&amp;D</span>
        {readyResearchCount > 0 && (
          <span className="dock-badge" style={{ background: '#7c3aed' }}>
            {readyResearchCount}
          </span>
        )}
      </button>

      <button
        type="button"
        className={`dock-btn ${activePanel === 'missions' ? 'active' : ''} ${
          tut === 8 && activePanel !== 'missions' ? 'tutorial-highlight' : ''
        }`}
        onClick={() => toggle('missions')}
      >
        <Award size={18} />
        <span>Misi</span>
        {(claimableMilestones > 0 || tut === 8) && (
          <span className="dock-badge" style={{ background: 'var(--emerald)' }}>
            {tut === 8 ? '!' : claimableMilestones}
          </span>
        )}
      </button>
    </nav>
  );
}
