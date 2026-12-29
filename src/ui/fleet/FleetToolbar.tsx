import type { SetStateAction, Dispatch } from 'react';
import { Palette, Plus, Search, X } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { isElectricEmuTrain } from '../../sim/economy';
import { evaluateTrainMaintenance, getTrainAssignedRouteIds } from '../../sim/engine';
import { useGameStore } from '../../store/useGameStore';
import type { GameState, RescueUnit, Trainset } from '../../sim/types';

interface FleetToolbarProps {
  game: GameState;
  setTab: Dispatch<SetStateAction<'list' | 'inventory' | 'builder'>>;
  fleetSearch: string;
  setFleetSearch: Dispatch<SetStateAction<string>>;
  fleetFilter: 'depot' | 'rescue' | 'krl' | 'all' | 'operating' | 'idle_rotation' | 'alert';
  setFleetFilter: Dispatch<
    SetStateAction<'depot' | 'rescue' | 'krl' | 'all' | 'operating' | 'idle_rotation' | 'alert'>
  >;
  trains: Trainset[];
  rescueUnits: RescueUnit[];
}

/** Pencarian dan filter daftar armada. */
export function FleetToolbar({
  game,
  setTab,
  fleetSearch,
  setFleetSearch,
  fleetFilter,
  setFleetFilter,
  trains,
  rescueUnits,
}: FleetToolbarProps) {
  const openLiveryStudio = useGameStore((s) => s.openLiveryStudio);

  return (
    <div className="fleet-toolbar">
      <div className="fleet-toolbar-search">
        <Search size={12} color="var(--cobalt)" style={{ flexShrink: 0 }} />
        <input
          type="text"
          value={fleetSearch}
          onChange={(e) => setFleetSearch(e.target.value)}
          placeholder="Cari armada..."
        />
        {fleetSearch && (
          <button
            className="u-border-none u-bg-none u-pointer u-p-2 u-c-muted"
            type="button"
            onClick={() => setFleetSearch('')}
          >
            <X size={11} />
          </button>
        )}
      </div>

      <div className="fleet-toolbar-filters">
        {(() => {
          let operatingCount = 0;
          let depotCount = 0;
          let krlCount = 0;
          let rotasiCount = 0;
          let alertCount = 0;
          for (let i = 0; i < trains.length; i++) {
            const tr = trains[i];
            const isOperating = tr.routeId !== null && tr.status !== 'parked' && tr.status !== 'maintenance';
            if (isOperating) operatingCount++;
            else depotCount++;
            if (isElectricEmuTrain(tr)) krlCount++;
            if (getTrainAssignedRouteIds(tr).length > 1) rotasiCount++;
            if (
              tr.status === 'breakdown' ||
              tr.status === 'waiting_fuel' ||
              evaluateTrainMaintenance(tr, game.simTimeSec).isDueOrOverdue
            ) {
              alertCount++;
            }
          }
          return (
            [
              ['all', `Semua (${trains.length + rescueUnits.length})`],
              ['operating', `Operasi (${operatingCount})`],
              ['depot', `Depo (${depotCount})`],
              ['krl', `KRL (${krlCount})`],
              ['idle_rotation', `Rotasi (${rotasiCount})`],
              ['rescue', `Evakuasi (${rescueUnits.length})`],
              ['alert', `Gangguan (${alertCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`game-btn ${fleetFilter === id ? 'primary' : ''} u-p-4-7 u-fs-9-5`}
              onClick={() => {
                sfx.click();
                setFleetFilter(id);
              }}
            >
              {label}
            </button>
          ));
        })()}
      </div>

      <button
        type="button"
        className="game-btn"
        onClick={() => {
          sfx.click();
          openLiveryStudio();
        }}
      >
        <Palette size={13} /> Livery
      </button>
      <button
        type="button"
        className={`fleet-rakit-btn ${
          game.tutorialStep === 2 || game.tutorialStep === 9 ? 'tutorial-highlight' : ''
        }`}
        onClick={() => {
          sfx.click();
          setTab('builder');
        }}
      >
        <Plus size={13} /> Rakit
      </button>
    </div>
  );
}
