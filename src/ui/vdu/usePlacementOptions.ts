import { useState } from 'react';
import { ALL_TRAIN_SERVICE_CATEGORIES, type CustomEmplasemenTrackSpec } from '../../sim/mapOverrides';
import type { TrainServiceCategory } from '../../sim/types';
import type { TrackEditorState } from '../../store/useGameStore';

/** Pilihan ukuran dan jenis untuk jalur, peron, dan sinyal yang akan dipasang. */
export function usePlacementOptions(ed: TrackEditorState) {
  // Rich placement options for +Jalur, +Peron, +Sinyal
  const [newTrackRole, setNewTrackRole] = useState<CustomEmplasemenTrackSpec['role']>(ed.emplasemenTrackRole);
  const [newTrackLenFactor, setNewTrackLenFactor] = useState<number>(1.0);
  const [newTrackConnectsAt, setNewTrackConnectsAt] = useState<'left' | 'both' | 'right'>('both');
  const [newTrackServices, setNewTrackServices] = useState<TrainServiceCategory[]>([
    ...ALL_TRAIN_SERVICE_CATEGORIES,
  ]);
  const [newPlatLenFactor, setNewPlatLenFactor] = useState<number>(0.9);
  const [newPlatWidthFactor, setNewPlatWidthFactor] = useState<number>(0.54);
  const [newSignalFacing, setNewSignalFacing] = useState<1 | -1>(1);
  return {
    newTrackRole,
    setNewTrackRole,
    newTrackLenFactor,
    setNewTrackLenFactor,
    newTrackConnectsAt,
    setNewTrackConnectsAt,
    newTrackServices,
    setNewTrackServices,
    newPlatLenFactor,
    setNewPlatLenFactor,
    newPlatWidthFactor,
    setNewPlatWidthFactor,
    newSignalFacing,
    setNewSignalFacing,
  };
}

export type PlacementOptions = ReturnType<typeof usePlacementOptions>;
