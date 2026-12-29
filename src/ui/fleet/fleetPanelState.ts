import { useState } from 'react';
import type { CarriageCustomConfig, GameState, MaintenanceFacility } from '../../sim/types';
import type { TrainAssignDraft } from '../trainAssignDraft';
import type { AssignRouteSortKey, AssignRouteSortDir } from './assignSort';

/** Kartu rangkaian yang terbuka, ganti nama, duplikat, dan konfirmasi bubar. */
export function useFleetCardState(fleetInitialTrainId: string | null, game: GameState | null) {
  const [editingTrainId, setEditingTrainId] = useState<string | null>(null);
  const [editTrainName, setEditTrainName] = useState('');
  const [confirmDisbandId, setConfirmDisbandId] = useState<string | null>(null);
  const [expandedTrainId, setExpandedTrainId] = useState<string | null>(() => {
    if (fleetInitialTrainId) return fleetInitialTrainId;
    if (!game) return null;
    if (game.tutorialStep === 6 || game.tutorialStep === 10) {
      const unassigned = Object.values(game.trainsets).find((t) => !t.routeId);
      return unassigned?.id ?? Object.keys(game.trainsets)[0] ?? null;
    }
    return null;
  });
  const [expandedMode, setExpandedMode] = useState<'menu' | 'assign' | 'detail'>(() =>
    fleetInitialTrainId
      ? 'detail'
      : game?.tutorialStep === 6 || game?.tutorialStep === 10
        ? 'assign'
        : 'menu',
  );
  const [dupTargetId, setDupTargetId] = useState<string | null>(null);
  const [dupQty, setDupQty] = useState<number>(1);
  return {
    editingTrainId,
    setEditingTrainId,
    editTrainName,
    setEditTrainName,
    confirmDisbandId,
    setConfirmDisbandId,
    expandedTrainId,
    setExpandedTrainId,
    expandedMode,
    setExpandedMode,
    dupTargetId,
    setDupTargetId,
    dupQty,
    setDupQty,
  };
}

export type FleetCardState = ReturnType<typeof useFleetCardState>;

/** Rancangan penugasan rangkaian ke relasi dan jam berangkat. */
export function useTrainAssignState() {
  const [assignDraft, setAssignDraft] = useState<TrainAssignDraft | null>(null);
  const [parkingTarget, setParkingTarget] = useState<{
    trainId: string;
    facility: MaintenanceFacility;
  } | null>(null);
  const [idleSlotPickTarget, setIdleSlotPickTarget] = useState<{ trainId: string; routeId: string } | null>(
    null,
  );
  const [assignSortBy, setAssignSortBy] = useState<AssignRouteSortKey>('newest');
  const [assignSortDir, setAssignSortDir] = useState<AssignRouteSortDir>('desc');
  return {
    assignDraft,
    setAssignDraft,
    parkingTarget,
    setParkingTarget,
    idleSlotPickTarget,
    setIdleSlotPickTarget,
    assignSortBy,
    setAssignSortBy,
    assignSortDir,
    setAssignSortDir,
  };
}

export type TrainAssignState = ReturnType<typeof useTrainAssignState>;

/** Isian perakitan rangkaian baru. */
export function useFleetBuilderState(fleetInitialBalaiYasaId: string | null, game: GameState | null) {
  const [selectedBalaiYasaId, setSelectedBalaiYasaId] = useState<string>(() => fleetInitialBalaiYasaId ?? '');
  const [newName, setNewName] = useState(() => {
    const nextIdx = (game ? Object.keys(game.trainsets).length : 0) + 1;
    return `Trainset ${String(nextIdx).padStart(2, '0')}`;
  });
  const [locoId, setLocoId] = useState(() => (game?.tutorialStep === 9 ? 'CC203' : 'CC201'));
  const [builderMode, setBuilderMode] = useState<'passenger' | 'krl' | 'freight'>('passenger');
  const [selectedKrlDepotId, setSelectedKrlDepotId] = useState<string>('MRI');
  const [secondaryLocoId, setSecondaryLocoId] = useState<string | null>(null);
  const [buyQty, setBuyQty] = useState<number>(1);
  // During Tutorial Step 2, start with an EMPTY consist (NO preset!) so the player learns to pick every unit step-by-step
  const [carriages, setCarriages] = useState<string[]>(() =>
    game?.tutorialStep === 2
      ? []
      : game?.tutorialStep === 9
        ? ['K3_STD', 'K3_STD', 'K1_GEN1', 'M1_DINING', 'P_POWER']
        : ['K3_STD', 'K3_STD', 'K1_EXEC', 'P_POWER'],
  );
  const [carriageConfigs, setCarriageConfigs] = useState<Array<CarriageCustomConfig | null>>([]);
  return {
    selectedBalaiYasaId,
    setSelectedBalaiYasaId,
    newName,
    setNewName,
    locoId,
    setLocoId,
    builderMode,
    setBuilderMode,
    selectedKrlDepotId,
    setSelectedKrlDepotId,
    secondaryLocoId,
    setSecondaryLocoId,
    buyQty,
    setBuyQty,
    carriages,
    setCarriages,
    carriageConfigs,
    setCarriageConfigs,
  };
}

export type FleetBuilderState = ReturnType<typeof useFleetBuilderState>;
