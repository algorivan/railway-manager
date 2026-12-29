import { useState } from 'react';
import type { FreightCommodityId, FreightContract, GameState, RouteSchedule, ServiceType } from '../../sim/types';
import { getTrainIdleWindowSummary } from '../../sim/engine';

/** Lintasan relasi yang sedang diubah. */
export function useRoutePathEditState() {
  const [editingPathRouteId, setEditingPathRouteId] = useState<string | null>(null);
  const [editPathFromId, setEditPathFromId] = useState<string>('');
  const [editPathToId, setEditPathToId] = useState<string>('');
  const [editPathViaIds, setEditPathViaIds] = useState<string[]>([]);
  const [editPathAddViaId, setEditPathAddViaId] = useState<string>('');
  return {
    editingPathRouteId,
    setEditingPathRouteId,
    editPathFromId,
    setEditPathFromId,
    editPathToId,
    setEditPathToId,
    editPathViaIds,
    setEditPathViaIds,
    editPathAddViaId,
    setEditPathAddViaId,
  };
}

export type RoutePathEditState = ReturnType<typeof useRoutePathEditState>;

/** Rancangan jadwal yang belum disimpan. */
export function useScheduleDraftState() {
  const [schedRedStep, setSchedRedStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [selectedScheduleRouteId, setSelectedScheduleRouteId] = useState('');
  const [draftSched, setDraftSched] = useState<RouteSchedule | null>(null);
  const [draftStops, setDraftStops] = useState<string[] | null>(null);
  const [draftRouteViaId, setDraftRouteViaId] = useState<string | null>(null);
  const [scheduleView, setScheduleView] = useState<'gapeka' | 'blocks'>('gapeka');
  const [showAllSdStations, setShowAllSdStations] = useState(false);
  return {
    schedRedStep,
    setSchedRedStep,
    selectedScheduleRouteId,
    setSelectedScheduleRouteId,
    draftSched,
    setDraftSched,
    draftStops,
    setDraftStops,
    draftRouteViaId,
    setDraftRouteViaId,
    scheduleView,
    setScheduleView,
    showAllSdStations,
    setShowAllSdStations,
  };
}

export type ScheduleDraftState = ReturnType<typeof useScheduleDraftState>;

/** Bagian rincian relasi yang terbuka, ganti nama, dan konfirmasi hapus. */
export function useRouteDetailState(game: GameState | null) {
  const [expandedLocalRouteId, setExpandedLocalRouteId] = useState<string | null>(() =>
    game?.tutorialStep === 10 ? (Object.keys(game.routes)[0] ?? null) : null,
  );
  const [expandedTrainsetsRouteId, setExpandedTrainsetsRouteId] = useState<string | null>(null);
  const [showDetailTrainsets, setShowDetailTrainsets] = useState(false);
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [editRouteName, setEditRouteName] = useState('');
  const [confirmDeleteRouteId, setConfirmDeleteRouteId] = useState<string | null>(null);
  const [assignmentTarget, setAssignmentTarget] = useState<{ routeId: string; trainId: string } | null>(null);
  const [idleTargetForRoute, setIdleTargetForRoute] = useState<{ routeId: string; trainId: string } | null>(
    null,
  );
  return {
    expandedLocalRouteId,
    setExpandedLocalRouteId,
    expandedTrainsetsRouteId,
    setExpandedTrainsetsRouteId,
    showDetailTrainsets,
    setShowDetailTrainsets,
    editingRouteId,
    setEditingRouteId,
    editRouteName,
    setEditRouteName,
    confirmDeleteRouteId,
    setConfirmDeleteRouteId,
    assignmentTarget,
    setAssignmentTarget,
    idleTargetForRoute,
    setIdleTargetForRoute,
  };
}

export type RouteDetailState = ReturnType<typeof useRouteDetailState>;

export interface NewRoutePreset {
  /** Relasi pertama terisi dengan koridor yang baru dibeli */
  firstRoute: { fromId: string; toId: string } | null;
  toId: string | null;
  freightContract?: FreightContract;
}

/** Isian formulir relasi baru. */
export function useNewRouteState(
  game: GameState | null,
  routeDraftFromId: string | null,
  routeDraftIdleTrainId: string | null,
  preset: NewRoutePreset,
) {
  // Step-by-step Red Box spotlight walkthrough inside Route & Timetable tabs during tutorial
  const [newRouteRedStep, setNewRouteRedStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [routeName, setRouteName] = useState('');
  // Relasi untuk kontrak kargo langsung memakai komoditas dan kontraknya
  const [newRouteServiceType, setNewRouteServiceType] = useState<ServiceType>(
    preset.freightContract ? 'freight' : 'passenger',
  );
  const [freightCommodityId, setFreightCommodityId] = useState<FreightCommodityId>(
    preset.freightContract?.commodityId ?? 'container',
  );
  const [freightRatePerTonKm, setFreightRatePerTonKm] = useState<number>(850);
  const [linkedContractId, setLinkedContractId] = useState<string>(preset.freightContract?.id ?? '');
  const [fromId, setFromId] = useState(() => {
    if (routeDraftFromId && routeDraftFromId !== '__NEW__') return routeDraftFromId;
    if (routeDraftIdleTrainId && game) {
      const idleSummary = getTrainIdleWindowSummary(game, routeDraftIdleTrainId);
      return idleSummary?.stationWindows[0]?.stationId ?? idleSummary?.anchorStationIds[0] ?? '';
    }
    return preset.firstRoute?.fromId ?? '';
  });
  const [viaId, setViaId] = useState('');
  const [toId, setToId] = useState(() => preset.toId ?? preset.firstRoute?.toId ?? '');
  return {
    newRouteRedStep,
    setNewRouteRedStep,
    routeName,
    setRouteName,
    newRouteServiceType,
    setNewRouteServiceType,
    freightCommodityId,
    setFreightCommodityId,
    freightRatePerTonKm,
    setFreightRatePerTonKm,
    linkedContractId,
    setLinkedContractId,
    fromId,
    setFromId,
    viaId,
    setViaId,
    toId,
    setToId,
  };
}

export type NewRouteState = ReturnType<typeof useNewRouteState>;

/** Pencarian dan filter koridor di tab Jaringan. */
export function useCorridorFilterState() {
  const [corridorSearch, setCorridorSearch] = useState('');
  const [corridorFilter, setCorridorFilter] = useState<'all' | 'ready' | 'locked' | 'unlocked' | 'heritage'>(
    'all',
  );
  const [expandedCorridorId, setExpandedCorridorId] = useState<string | null>(null);
  return {
    corridorSearch,
    setCorridorSearch,
    corridorFilter,
    setCorridorFilter,
    expandedCorridorId,
    setExpandedCorridorId,
  };
}

export type CorridorFilterState = ReturnType<typeof useCorridorFilterState>;
