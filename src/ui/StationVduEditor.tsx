import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Eye,
  GitBranch,
  Grid3x3,
  Layers,
  LayoutGrid,
  Maximize2,
  MousePointerClick,
  Move,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Settings2,
  Shield,
  Spline,
  TrafficCone,
  Trash2,
  Undo2,
  Warehouse,
  Waypoints,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ALL_TRAIN_SERVICE_CATEGORIES,
  getActiveMapOverrides,
  type CustomEmplasemenPlatformSpec,
  type CustomEmplasemenSignalSpec,
  type CustomEmplasemenTrackSpec,
  type CustomEmplasemenWeselSpec,
  type CustomIntegratedDepotSpec,
  type CustomStationEmplasemenOverride,
} from '../sim/mapOverrides';
import { getStationPlatformCount, isDoubleTrackStation } from '../sim/engine';
import { getStationFreightTerminal } from '../sim/freight';
import type {
  StationAccessPolicy,
  StationTrackRoutingRule,
  TrainServiceCategory,
} from '../sim/types';
import { resolveStationLayoutConfig } from '../game/stationLayoutConfig';
import {
  getCachedStationEmplasemen,
  type EmplasemenDeckFrame,
  type EmplasemenSignalHead,
  type EmplasemenTrackLane,
  type EmplasemenWesel,
} from '../game/stationEmplasemen2D';
import {
  useGameStore,
  type EmplasemenCanvasMode,
  type EmplasemenWeselKindOption,
} from '../store/useGameStore';

// Coordinate constants for VDU schematic SVG space
const VDU_HALF_SPAN_X = 430; // normalized alongRatio [-1..+1] maps to [-430..+430]
const VDU_SLOT_PITCH_Y = 74; // 1.0 slotIndex = 74 SVG px vertically
const VDU_VIEW_W = 1140;
const VDU_VIEW_H = 640;

const SERVICE_META: Array<{ id: TrainServiceCategory; label: string; short: string }> = [
  { id: 'intercity', label: 'KA Jarak Jauh', short: 'KAJJ' },
  { id: 'commuter', label: 'KRL Commuter', short: 'KRL' },
  { id: 'freight', label: 'KA Barang', short: 'BRG' },
];

const TRACK_ROLE_META: Array<{ id: CustomEmplasemenTrackSpec['role']; short: string }> = [
  { id: 'mainline', short: 'Utama' },
  { id: 'passing_loop', short: 'Loop' },
  { id: 'dead_end', short: 'Buntu' },
  { id: 'depot_siding', short: 'Depo' },
  { id: 'freight_siding', short: 'Kargo' },
  { id: 'balai_yasa_siding', short: 'BY' },
];

const WESEL_KIND_META: Array<{ id: CustomEmplasemenWeselSpec['kind']; short: string }> = [
  { id: 'turnout', short: 'Belok' },
  { id: 'scissor_upper', short: 'Inggris A' },
  { id: 'scissor_lower', short: 'Inggris B' },
  { id: 'depot_lead', short: 'Depo' },
  { id: 'freight_lead', short: 'Kargo' },
  { id: 'balai_yasa_lead', short: 'BY' },
];

interface VduSnapPoint {
  slot: number;
  alongRatio: number;
  snappedTo: 'endpoint' | 'track' | 'grid';
  trackLabel?: string;
  trackNo?: number;
  endHint?: 'left' | 'right';
}

type VduDragState =
  | { kind: 'pan'; startClientX: number; startClientY: number; startPanX: number; startPanY: number }
  | { kind: 'wesel_endpoint'; index: number; endPart: 'from' | 'to' }
  | { kind: 'track'; index: number }
  | { kind: 'platform_move'; index: number }
  | { kind: 'platform_resize'; index: number; edge: 'left' | 'right' }
  | { kind: 'signal'; index: number };

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function toRomanShort(n: number): string {
  const map: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = Math.max(1, Math.floor(n));
  let out = '';
  for (const [val, sym] of map) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function StationVduEditor({ stationId }: { stationId: string }) {
  const game = useGameStore((s) => s.game);
  const ed = useGameStore((s) => s.trackEditor);
  const mapOverrideRev = ed.mapOverrideRev;
  const activeDeck = ed.activeEmplasemenDeck;
  const canvasMode = ed.emplasemenCanvasMode;
  const showGrid = ed.emplasemenShowGrid;
  const selectedItem = ed.selectedEmplasemenItem;
  const weselDraft = ed.weselDraft;
  const highlightRuleId = ed.highlightRuleId;
  const vduPanel = ed.vduPanel;

  const openStationVdu = useGameStore((s) => s.openStationVdu);
  const closeStationVdu = useGameStore((s) => s.closeStationVdu);
  const setVduPanel = useGameStore((s) => s.setVduPanel);
  const setHighlightRuleId = useGameStore((s) => s.setHighlightRuleId);
  const setActiveEmplasemenDeck = useGameStore((s) => s.setActiveEmplasemenDeck);
  const setEmplasemenCanvasMode = useGameStore((s) => s.setEmplasemenCanvasMode);
  const setEmplasemenShowGrid = useGameStore((s) => s.setEmplasemenShowGrid);
  const setEmplasemenToolOption = useGameStore((s) => s.setEmplasemenToolOption);
  const setWeselDraft = useGameStore((s) => s.setWeselDraft);
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
  const updateStationOverride = useGameStore((s) => s.updateStationOverride);
  const resetStationToDefault = useGameStore((s) => s.resetStationToDefault);
  const deleteCustomStation = useGameStore((s) => s.deleteCustomStation);
  const updateStationEmplasemenOverride = useGameStore((s) => s.updateStationEmplasemenOverride);
  const syncDepotLayoutAndLeadTrack = useGameStore((s) => s.syncDepotLayoutAndLeadTrack);
  const transferDepotToStation = useGameStore((s) => s.transferDepotToStation);
  const detachDepotToStandaloneAction = useGameStore((s) => s.detachDepotToStandaloneAction);
  const startDepotLeadTrackFrom = useGameStore((s) => s.startDepotLeadTrackFrom);
  const setTrackEditorTool = useGameStore((s) => s.setTrackEditorTool);
  const selectEditorSegment = useGameStore((s) => s.selectEditorSegment);
  const undoTrackEdit = useGameStore((s) => s.undoTrackEdit);
  const redoTrackEdit = useGameStore((s) => s.redoTrackEdit);
  const saveMapOverridesToRepo = useGameStore((s) => s.saveMapOverridesToRepo);
  const pushTrackEditorUndoSnapshot = useGameStore((s) => s.pushTrackEditorUndoSnapshot);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoverSnap, setHoverSnap] = useState<VduSnapPoint | null>(null);
  const [dragState, setDragState] = useState<VduDragState | null>(null);
  const [deleteMode, setDeleteMode] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [stationPickerOpen, setStationPickerOpen] = useState(false);
  const [stationSearch, setStationSearch] = useState('');

  // Reset camera & local states when switching station or deck
  useEffect(() => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
    setHoverSnap(null);
    setDragState(null);
    setDeleteMode(false);
  }, [stationId, activeDeck]);

  const station = game?.stations[stationId];

  const incidentSegments = useMemo(() => {
    if (!game || !station) return [];
    return Object.values(game.segments).filter(
      (seg) => seg.fromId === station.id || seg.toId === station.id
    );
  }, [game, station, mapOverrideRev]);

  const adjacentStations = useMemo(() => {
    if (!game || !station) return [];
    const seen = new Set<string>();
    const out: Array<{ id: string; code: string; name: string }> = [];
    for (const seg of incidentSegments) {
      const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
      if (seen.has(otherId)) continue;
      const other = game.stations[otherId];
      if (other) {
        seen.add(otherId);
        out.push({ id: other.id, code: other.code, name: other.name });
      }
    }
    return out;
  }, [game, station, incidentSegments]);

  const resolvedLayout = useMemo(() => {
    if (!game || !station) return null;
    const dbl = isDoubleTrackStation(game, station.id);
    const pCount = getStationPlatformCount(station);
    const freightLevel = (getStationFreightTerminal(game, station.id)?.level ?? 0) as 0 | 1 | 2 | 3;
    return resolveStationLayoutConfig(station, dbl, pCount, freightLevel);
  }, [game, station, mapOverrideRev]);

  const empLayout = useMemo(() => {
    if (!game || !station) return null;
    return getCachedStationEmplasemen(game, station.id);
  }, [game, station, mapOverrideRev]);

  // All editable stations for quick VDU dropdown switcher
  const allStationsSorted = useMemo(() => {
    if (!game) return [];
    return Object.values(game.stations)
      .filter((s) => !s.isJunctionNode)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [game, mapOverrideRev]);

  const overrides = getActiveMapOverrides();
  const layoutOvr: CustomStationEmplasemenOverride = station
    ? (overrides.stationLayouts[station.id] ?? {})
    : {};
  const isCustomStation = station ? Boolean(overrides.newStations[station.id]) : false;
  const hasUpperDeck = Boolean(resolvedLayout?.upperDeck);
  const effectiveDeck: 'ground' | 'upper' =
    hasUpperDeck && activeDeck === 'upper' ? 'upper' : 'ground';

  const activeDeckFrame: EmplasemenDeckFrame | null = useMemo(() => {
    if (!empLayout) return null;
    if (effectiveDeck === 'upper' && empLayout.upperDeck) {
      return {
        center: empLayout.upperDeck.center,
        angle: empLayout.upperDeck.angle,
        cosA: empLayout.upperDeck.cosA,
        sinA: empLayout.upperDeck.sinA,
        isDoubleTrack: empLayout.upperDeck.isDoubleTrack,
        lanePitch: empLayout.upperDeck.lanePitch,
        outerThroatHalfLen: empLayout.upperDeck.outerThroatHalfLen,
        innerThroatHalfLen: empLayout.upperDeck.innerThroatHalfLen,
        platformHalfLen: empLayout.upperDeck.platformHalfLen,
        lanes: empLayout.upperDeck.lanes,
        platforms: empLayout.upperDeck.platforms,
        wesels: empLayout.upperDeck.wesels,
        signals: empLayout.upperDeck.signals,
        isUpperDeck: true,
        isTerminus: false,
      };
    }
    return {
      center: empLayout.center,
      angle: empLayout.angle,
      cosA: empLayout.cosA,
      sinA: empLayout.sinA,
      isDoubleTrack: empLayout.isDoubleTrack,
      lanePitch: empLayout.lanePitch,
      outerThroatHalfLen: empLayout.outerThroatHalfLen,
      innerThroatHalfLen: empLayout.innerThroatHalfLen,
      platformHalfLen: empLayout.platformHalfLen,
      lanes: empLayout.lanes,
      platforms: empLayout.platforms,
      wesels: empLayout.wesels,
      signals: empLayout.signals,
      isUpperDeck: false,
      isTerminus: empLayout.isTerminus,
      terminusDeadEnd: empLayout.terminusDeadEnd,
    };
  }, [empLayout, effectiveDeck]);

  const activeDeckSignals: EmplasemenSignalHead[] = useMemo(() => {
    if (!empLayout) return [];
    return effectiveDeck === 'upper' && empLayout.upperDeck
      ? empLayout.upperDeck.signals
      : empLayout.signals;
  }, [empLayout, effectiveDeck]);

  const activeLanePitch = Math.max(
    0.24,
    effectiveDeck === 'upper' && empLayout?.upperDeck
      ? empLayout.upperDeck.lanePitch
      : (empLayout?.lanePitch ?? 0.36)
  );
  const activeOuterHalf = Math.max(0.24, activeDeckFrame?.outerThroatHalfLen ?? 1.1);
  const activePlatHalf = Math.max(0.18, activeDeckFrame?.platformHalfLen ?? 0.6);

  // Ground vs Upper deck specs
  const groundTracks: CustomEmplasemenTrackSpec[] = useMemo(
    () =>
      resolvedLayout
        ? (layoutOvr.tracks ?? resolvedLayout.tracks.map((t) => ({ ...t })))
        : [],
    [layoutOvr.tracks, resolvedLayout]
  );
  const groundPlatforms: CustomEmplasemenPlatformSpec[] = useMemo(
    () =>
      resolvedLayout
        ? (layoutOvr.platforms ??
            resolvedLayout.platforms.map((p) => ({ ...p, servesTracks: [...p.servesTracks] })))
        : [],
    [layoutOvr.platforms, resolvedLayout]
  );
  const groundWesels: CustomEmplasemenWeselSpec[] = useMemo(
    () =>
      resolvedLayout
        ? (layoutOvr.wesels ?? resolvedLayout.wesels.map((w) => ({ ...w })))
        : [],
    [layoutOvr.wesels, resolvedLayout]
  );
  const groundSignals: CustomEmplasemenSignalSpec[] = layoutOvr.signals ?? [];

  const upperTracks: CustomEmplasemenTrackSpec[] = useMemo(
    () =>
      resolvedLayout?.upperDeck
        ? (layoutOvr.upperDeck?.tracks ?? resolvedLayout.upperDeck.tracks.map((t) => ({ ...t })))
        : [],
    [layoutOvr.upperDeck?.tracks, resolvedLayout]
  );
  const upperPlatforms: CustomEmplasemenPlatformSpec[] = useMemo(
    () =>
      resolvedLayout?.upperDeck
        ? (layoutOvr.upperDeck?.platforms ??
            resolvedLayout.upperDeck.platforms.map((p) => ({
              ...p,
              servesTracks: [...p.servesTracks],
            })))
        : [],
    [layoutOvr.upperDeck?.platforms, resolvedLayout]
  );
  const upperWesels: CustomEmplasemenWeselSpec[] = useMemo(
    () =>
      resolvedLayout?.upperDeck
        ? (layoutOvr.upperDeck?.wesels ?? resolvedLayout.upperDeck.wesels.map((w) => ({ ...w })))
        : [],
    [layoutOvr.upperDeck?.wesels, resolvedLayout]
  );
  const upperSignals: CustomEmplasemenSignalSpec[] = layoutOvr.upperDeck?.signals ?? [];

  const activeTracks = effectiveDeck === 'upper' ? upperTracks : groundTracks;
  const activePlatforms = effectiveDeck === 'upper' ? upperPlatforms : groundPlatforms;
  const activeWesels = effectiveDeck === 'upper' ? upperWesels : groundWesels;
  const activeSignals = effectiveDeck === 'upper' ? upperSignals : groundSignals;
  const activeRules: StationTrackRoutingRule[] = layoutOvr.trackRoutingRules ?? [];

  const groundPassengerTrackNos = useMemo(
    () =>
      groundTracks
        .filter((t) => (t.role === 'mainline' || t.role === 'passing_loop') && t.trackNo !== undefined)
        .map((t) => t.trackNo!)
        .sort((a, b) => a - b),
    [groundTracks]
  );
  const upperPassengerTrackNos = useMemo(
    () =>
      upperTracks
        .filter((t) => (t.role === 'mainline' || t.role === 'passing_loop') && t.trackNo !== undefined)
        .map((t) => t.trackNo!)
        .sort((a, b) => a - b),
    [upperTracks]
  );
  const allPassengerTrackNos = useMemo(
    () =>
      Array.from(new Set([...groundPassengerTrackNos, ...upperPassengerTrackNos])).sort(
        (a, b) => a - b
      ),
    [groundPassengerTrackNos, upperPassengerTrackNos]
  );
  const activeDeckPassengerTrackNos =
    effectiveDeck === 'upper' ? upperPassengerTrackNos : groundPassengerTrackNos;

  // Vertical slot range & centering
  const slotBounds = useMemo(() => {
    let minS = -1.5;
    let maxS = 1.5;
    for (const t of activeTracks) {
      if (t.slotIndex < minS) minS = t.slotIndex;
      if (t.slotIndex > maxS) maxS = t.slotIndex;
    }
    for (const p of activePlatforms) {
      if (p.slotCenter - 0.5 < minS) minS = p.slotCenter - 0.5;
      if (p.slotCenter + 0.5 > maxS) maxS = p.slotCenter + 0.5;
    }
    return { minSlot: Math.floor(minS) - 1, maxSlot: Math.ceil(maxS) + 1, midSlot: (minS + maxS) * 0.5 };
  }, [activeTracks, activePlatforms]);

  // Dynamic vertical pitch so huge stations (e.g. Manggarai 12 rows including Depo+BY) fit effortlessly!
  const effectiveSlotPitchY = useMemo(() => {
    const span = Math.max(4, slotBounds.maxSlot - slotBounds.minSlot);
    return Math.min(VDU_SLOT_PITCH_Y, Math.max(40, (VDU_VIEW_H - 135) / span));
  }, [slotBounds]);

  const toVduX = useCallback((alongRatio: number) => VDU_VIEW_W * 0.5 + alongRatio * VDU_HALF_SPAN_X, []);
  const toVduY = useCallback(
    (slot: number) => VDU_VIEW_H * 0.52 + (slot - slotBounds.midSlot) * effectiveSlotPitchY,
    [slotBounds.midSlot, effectiveSlotPitchY]
  );
  const fromVduX = useCallback((vx: number) => (vx - VDU_VIEW_W * 0.5) / VDU_HALF_SPAN_X, []);
  const fromVduY = useCallback(
    (vy: number) => slotBounds.midSlot + (vy - VDU_VIEW_H * 0.52) / effectiveSlotPitchY,
    [slotBounds.midSlot, effectiveSlotPitchY]
  );

  // Resolve visual endpoints of every track in normalized [-1..+1] alongRatio
  const resolvedTrackRanges = useMemo(() => {
    const platRatio = clamp(activePlatHalf / activeOuterHalf, 0.36, 0.85);
    return activeTracks.map((trk, idx) => {
      // Match compiled EmplasemenTrackLane when available for exact 1:1 parity!
      const matchedLane: EmplasemenTrackLane | undefined = activeDeckFrame?.lanes.find(
        (l) =>
          l.roman === trk.label ||
          Math.abs(l.across / activeLanePitch - trk.slotIndex) < 0.08
      );
      let leftRatio = -platRatio;
      let rightRatio = platRatio;
      if (trk.role === 'mainline') {
        leftRatio = activeDeckFrame?.isTerminus && activeDeckFrame.terminusDeadEnd === 'left' ? -platRatio : -1.0;
        rightRatio = activeDeckFrame?.isTerminus && activeDeckFrame.terminusDeadEnd === 'right' ? platRatio : 1.0;
      } else if (matchedLane) {
        const laneHalfRatio = clamp(matchedLane.platformHalfLen / activeOuterHalf, 0.25, 0.96);
        leftRatio = -laneHalfRatio;
        rightRatio = laneHalfRatio;
      } else {
        const lf = trk.lengthFactor ?? (trk.role === 'passing_loop' ? 0.85 : 0.72);
        const hr = clamp(platRatio * lf, 0.24, 0.92);
        leftRatio = -hr;
        rightRatio = hr;
      }
      return {
        index: idx,
        track: trk,
        lane: matchedLane,
        leftRatio,
        rightRatio,
      };
    });
  }, [activeTracks, activeDeckFrame, activeLanePitch, activeOuterHalf, activePlatHalf]);

  // Resolve visual endpoints of every wesel in normalized [-1..+1] alongRatio & slot
  const resolvedWeselGeom = useMemo(() => {
    const platRatio = clamp(activePlatHalf / activeOuterHalf, 0.36, 0.85);
    return activeWesels.map((w, idx) => {
      const compiled: EmplasemenWesel | undefined = activeDeckFrame?.wesels[idx];
      let fromAlong = w.fromAlongRatio;
      let toAlong = w.toAlongRatio;
      if (fromAlong === undefined || toAlong === undefined) {
        if (compiled) {
          fromAlong = compiled.fromLocal.along / activeOuterHalf;
          toAlong = compiled.toLocal.along / activeOuterHalf;
        } else {
          const sign = w.end === 'right' ? 1 : -1;
          const isScissor = w.kind === 'scissor_upper' || w.kind === 'scissor_lower';
          fromAlong = sign * (isScissor ? 0.94 : 0.84);
          toAlong = sign * (isScissor ? 0.80 : platRatio);
        }
      }
      return {
        index: idx,
        wesel: w,
        fromAlongRatio: clamp(fromAlong, -1.02, 1.02),
        toAlongRatio: clamp(toAlong, -1.02, 1.02),
        fromSlot: w.fromSlot,
        toSlot: w.toSlot,
      };
    });
  }, [activeWesels, activeDeckFrame, activeOuterHalf, activePlatHalf]);

  // Neighbor corridor block gates on Left & Right edges of the VDU (authentic KAI VDU!)
  const neighborGates = useMemo(() => {
    if (!game || !station || !empLayout) return { left: [] as Array<{ segId: string; code: string; name: string; stationId: string; slot: number; isDouble: boolean; isElec: boolean }>, right: [] as Array<{ segId: string; code: string; name: string; stationId: string; slot: number; isDouble: boolean; isElec: boolean }> };
    const left: Array<{ segId: string; code: string; name: string; stationId: string; slot: number; isDouble: boolean; isElec: boolean }> = [];
    const right: Array<{ segId: string; code: string; name: string; stationId: string; slot: number; isDouble: boolean; isElec: boolean }> = [];
    const wantUpper = effectiveDeck === 'upper';
    for (const conn of empLayout.throatConnectors) {
      if (Boolean(conn.isUpperDeck) !== wantUpper) continue;
      const seg = game.segments[conn.segId];
      if (!seg) continue;
      const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
      const other = game.stations[otherId];
      if (!other) continue;
      const deckRef = wantUpper && empLayout.upperDeck ? empLayout.upperDeck : empLayout;
      const dx = conn.centerLine.p1.x - deckRef.center.x;
      const dy = conn.centerLine.p1.y - deckRef.center.y;
      const across = -dx * deckRef.sinA + dy * deckRef.cosA;
      const slot = across / activeLanePitch;
      const entry = {
        segId: seg.id,
        code: other.code,
        name: other.name,
        stationId: other.id,
        slot,
        isDouble: seg.isDoubleTrack,
        isElec: Boolean(seg.isElectrified),
      };
      if (conn.end === 'left') left.push(entry);
      else right.push(entry);
    }
    return { left, right };
  }, [game, station, empLayout, effectiveDeck, activeLanePitch]);

  // Active highlighted policy rule (for live emerald/red glow directly on the VDU tracks!)
  const highlightedRule = useMemo(
    () => (highlightRuleId ? activeRules.find((r) => r.id === highlightRuleId) ?? null : null),
    [highlightRuleId, activeRules]
  );

  // Mutation helpers (100% unified with mapOverrides store!)
  const mutateLayout = useCallback(
    (
      fn: (draft: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
      seedFromResolved = false,
      pushUndo = true
    ) => {
      if (!station || !resolvedLayout) return;
      updateStationEmplasemenOverride(
        station.id,
        (prev) => {
          const next: CustomStationEmplasemenOverride = { ...prev };
          if (seedFromResolved) {
            if (!next.tracks) next.tracks = resolvedLayout.tracks.map((t) => ({ ...t }));
            if (!next.platforms) {
              next.platforms = resolvedLayout.platforms.map((p) => ({
                ...p,
                servesTracks: [...p.servesTracks],
              }));
            }
            if (!next.wesels) next.wesels = resolvedLayout.wesels.map((w) => ({ ...w }));
          }
          return fn(next);
        },
        pushUndo
      );
    },
    [station, resolvedLayout, updateStationEmplasemenOverride]
  );

  const mutateActiveDeck = useCallback(
    (
      mutator: (bucket: {
        tracks: CustomEmplasemenTrackSpec[];
        platforms: CustomEmplasemenPlatformSpec[];
        wesels: CustomEmplasemenWeselSpec[];
        signals: CustomEmplasemenSignalSpec[];
      }) => void,
      pushUndo = true
    ) => {
      if (!station || !resolvedLayout) return;
      updateStationEmplasemenOverride(
        station.id,
        (prev) => {
          const next: CustomStationEmplasemenOverride = { ...prev };
          if (effectiveDeck === 'upper' && resolvedLayout.upperDeck) {
            const u = { ...(next.upperDeck ?? {}) };
            const bucket = {
              tracks: (u.tracks ?? resolvedLayout.upperDeck.tracks).map((t) => ({ ...t })),
              platforms: (u.platforms ?? resolvedLayout.upperDeck.platforms).map((p) => ({
                ...p,
                servesTracks: [...p.servesTracks],
              })),
              wesels: (u.wesels ?? resolvedLayout.upperDeck.wesels).map((w) => ({ ...w })),
              signals: (u.signals ?? []).map((s) => ({ ...s })),
            };
            mutator(bucket);
            next.upperDeck = { ...u, ...bucket };
          } else {
            const bucket = {
              tracks: (next.tracks ?? resolvedLayout.tracks).map((t) => ({ ...t })),
              platforms: (next.platforms ?? resolvedLayout.platforms).map((p) => ({
                ...p,
                servesTracks: [...p.servesTracks],
              })),
              wesels: (next.wesels ?? resolvedLayout.wesels).map((w) => ({ ...w })),
              signals: (next.signals ?? []).map((s) => ({ ...s })),
            };
            mutator(bucket);
            next.tracks = bucket.tracks;
            next.platforms = bucket.platforms;
            next.wesels = bucket.wesels;
            next.signals = bucket.signals;
          }
          return next;
        },
        pushUndo
      );
    },
    [station, resolvedLayout, effectiveDeck, updateStationEmplasemenOverride]
  );

  // Convert client mouse event to SVG VDU viewBox coords (accounting for zoom + pan)
  const clientToVduSvg = useCallback(
    (clientX: number, clientY: number): { vx: number; vy: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1) return null;
      const vbW = VDU_VIEW_W / zoom;
      const vbH = VDU_VIEW_H / zoom;
      const vbX = (VDU_VIEW_W - vbW) * 0.5 - pan.x;
      const vbY = (VDU_VIEW_H - vbH) * 0.5 - pan.y;
      // Preserve aspect ratio xMidYMid meet math
      const scale = Math.min(rect.width / vbW, rect.height / vbH);
      const renderedW = vbW * scale;
      const renderedH = vbH * scale;
      const offX = (rect.width - renderedW) * 0.5;
      const offY = (rect.height - renderedH) * 0.5;
      const vx = vbX + (clientX - rect.left - offX) / scale;
      const vy = vbY + (clientY - rect.top - offY) / scale;
      return { vx, vy };
    },
    [zoom, pan]
  );

  // Magnetic snap resolver: prioritizes Track Endpoints -> Track Lines -> 0.5-Slot / 0.1-Along Grid
  const resolveVduSnap = useCallback(
    (vx: number, vy: number, preferTrack = true): VduSnapPoint => {
      const rawAlong = clamp(fromVduX(vx), -1.0, 1.0);
      const rawSlot = fromVduY(vy);

      // 1. Magnetic snap to any Track Endpoint (left/right ends) within 22 SVG px!
      let bestEnd: VduSnapPoint | null = null;
      let bestEndDist = 22 / Math.max(0.75, zoom);
      for (const tr of resolvedTrackRanges) {
        const ty = toVduY(tr.track.slotIndex);
        for (const [endHint, ratio] of [
          ['left', tr.leftRatio],
          ['right', tr.rightRatio],
        ] as const) {
          const tx = toVduX(ratio);
          const d = Math.hypot(vx - tx, vy - ty);
          if (d < bestEndDist) {
            bestEndDist = d;
            bestEnd = {
              slot: tr.track.slotIndex,
              alongRatio: Number(ratio.toFixed(2)),
              snappedTo: 'endpoint',
              trackLabel: tr.track.label,
              trackNo: tr.track.trackNo,
              endHint,
            };
          }
        }
      }
      if (bestEnd) return bestEnd;

      // 2. Snap onto nearest existing Track line when close vertically (useful for wesel & signals!)
      const snappedAlong = Number((Math.round(rawAlong * 20) / 20).toFixed(2));
      if (preferTrack) {
        let bestTrack: (typeof resolvedTrackRanges)[number] | null = null;
        let bestTrackDy = effectiveSlotPitchY * 0.36;
        for (const tr of resolvedTrackRanges) {
          const dy = Math.abs(vy - toVduY(tr.track.slotIndex));
          if (dy < bestTrackDy) {
            bestTrackDy = dy;
            bestTrack = tr;
          }
        }
        if (bestTrack) {
          const clampedAlong = Number(
            clamp(snappedAlong, bestTrack.leftRatio, bestTrack.rightRatio).toFixed(2)
          );
          return {
            slot: bestTrack.track.slotIndex,
            alongRatio: clampedAlong,
            snappedTo: 'track',
            trackLabel: bestTrack.track.label,
            trackNo: bestTrack.track.trackNo,
            endHint: clampedAlong >= 0 ? 'right' : 'left',
          };
        }
      }

      // 3. Snap to clean 0.5-slot VDU grid
      const snappedSlot = Number((Math.round(rawSlot * 2) / 2).toFixed(2));
      return {
        slot: clamp(snappedSlot, slotBounds.minSlot - 1, slotBounds.maxSlot + 1),
        alongRatio: snappedAlong,
        snappedTo: 'grid',
        endHint: snappedAlong >= 0 ? 'right' : 'left',
      };
    },
    [fromVduX, fromVduY, toVduX, toVduY, resolvedTrackRanges, effectiveSlotPitchY, zoom, slotBounds]
  );

  // Delete currently selected item (for Delete / Backspace key & toolbar)
  const deleteSelectedItem = useCallback(() => {
    if (!selectedItem) return;
    if (selectedItem.kind === 'ramp') {
      mutateLayout((draft) => ({
        ...draft,
        upperDeck: { ...(draft.upperDeck ?? {}), gambirGroundRamp: false },
      }));
      setSelectedEmplasemenItem(null);
      return;
    }
    if (selectedItem.deck !== effectiveDeck) return;
    if (selectedItem.kind === 'wesel') {
      mutateActiveDeck((b) => {
        b.wesels.splice(selectedItem.index, 1);
      });
    } else if (selectedItem.kind === 'platform') {
      mutateActiveDeck((b) => {
        b.platforms.splice(selectedItem.index, 1);
      });
    } else if (selectedItem.kind === 'signal') {
      mutateActiveDeck((b) => {
        b.signals.splice(selectedItem.index, 1);
      });
    } else if (selectedItem.kind === 'track') {
      mutateActiveDeck((b) => {
        if (b.tracks.length <= 1) return;
        const rem = b.tracks[selectedItem.index];
        b.tracks.splice(selectedItem.index, 1);
        if (rem) {
          b.wesels = b.wesels.filter(
            (w) =>
              Math.abs(w.fromSlot - rem.slotIndex) > 0.04 &&
              Math.abs(w.toSlot - rem.slotIndex) > 0.04
          );
        }
      });
    }
    setSelectedEmplasemenItem(null);
  }, [selectedItem, effectiveDeck, mutateLayout, mutateActiveDeck, setSelectedEmplasemenItem]);

  // Keyboard shortcuts inside VDU (Esc closes draft/mode/VDU, Delete removes selected item)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (weselDraft) {
          setWeselDraft(null);
        } else if (deleteMode) {
          setDeleteMode(false);
        } else if (canvasMode !== 'select') {
          setEmplasemenCanvasMode('select');
        } else if (selectedItem) {
          setSelectedEmplasemenItem(null);
        } else {
          closeStationVdu();
        }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedItem) {
        e.preventDefault();
        e.stopPropagation();
        deleteSelectedItem();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    weselDraft,
    deleteMode,
    canvasMode,
    selectedItem,
    setWeselDraft,
    setEmplasemenCanvasMode,
    setSelectedEmplasemenItem,
    closeStationVdu,
    deleteSelectedItem,
  ]);

  if (!game || !station || !resolvedLayout) return null;

  const sortedTracks = [...activeTracks].sort((a, b) => a.slotIndex - b.slotIndex);
  const trackLabelForSlot = (slot: number): string => {
    const hit = sortedTracks.find((t) => Math.abs(t.slotIndex - slot) < 0.08);
    return hit ? hit.label : `Slot ${slot.toFixed(1)}`;
  };

  // Pointer handlers on SVG canvas
  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragState?.kind === 'pan') {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const vbW = VDU_VIEW_W / zoom;
      const vbH = VDU_VIEW_H / zoom;
      const scale = Math.min(rect.width / vbW, rect.height / vbH);
      const dx = (e.clientX - dragState.startClientX) / Math.max(0.1, scale);
      const dy = (e.clientY - dragState.startClientY) / Math.max(0.1, scale);
      setPan({ x: dragState.startPanX + dx, y: dragState.startPanY + dy });
      return;
    }

    const pt = clientToVduSvg(e.clientX, e.clientY);
    if (!pt) return;
    const preferTrack =
      canvasMode === 'place_wesel' ||
      canvasMode === 'place_signal' ||
      dragState?.kind === 'wesel_endpoint' ||
      dragState?.kind === 'signal';
    const snap = resolveVduSnap(pt.vx, pt.vy, preferTrack);
    setHoverSnap(snap);

    if (!dragState) return;

    if (dragState.kind === 'wesel_endpoint') {
      mutateActiveDeck((b) => {
        const w = b.wesels[dragState.index];
        if (!w) return;
        if (dragState.endPart === 'from') {
          w.fromSlot = snap.slot;
          w.fromAlongRatio = snap.alongRatio;
        } else {
          w.toSlot = snap.slot;
          w.toAlongRatio = snap.alongRatio;
          if (snap.trackNo !== undefined) w.targetTrackNo = snap.trackNo;
          if (snap.trackLabel) w.targetLabel = snap.trackLabel;
        }
        const mid =
          ((w.fromAlongRatio ?? (w.end === 'right' ? 0.8 : -0.8)) +
            (w.toAlongRatio ?? (w.end === 'right' ? 0.6 : -0.6))) *
          0.5;
        w.end = mid >= 0 ? 'right' : 'left';
      }, false);
    } else if (dragState.kind === 'track') {
      const nextSlot = Number((Math.round(fromVduY(pt.vy) * 2) / 2).toFixed(2));
      mutateActiveDeck((b) => {
        const trk = b.tracks[dragState.index];
        if (!trk || Math.abs(trk.slotIndex - nextSlot) < 0.04) return;
        const oldSlot = trk.slotIndex;
        trk.slotIndex = nextSlot;
        for (const w of b.wesels) {
          if (Math.abs(w.fromSlot - oldSlot) < 0.04) w.fromSlot = nextSlot;
          if (Math.abs(w.toSlot - oldSlot) < 0.04) w.toSlot = nextSlot;
        }
      }, false);
    } else if (dragState.kind === 'platform_move') {
      const nextSlot = Number((Math.round(fromVduY(pt.vy) * 2) / 2).toFixed(2));
      const platRatio = Math.max(0.35, activePlatHalf / activeOuterHalf);
      const nextOffset = Number(
        clamp(Math.round((fromVduX(pt.vx) / platRatio) * 10) / 10, -0.75, 0.75).toFixed(2)
      );
      mutateActiveDeck((b) => {
        const p = b.platforms[dragState.index];
        if (!p) return;
        p.slotCenter = nextSlot;
        p.alongOffset = nextOffset;
      }, false);
    } else if (dragState.kind === 'platform_resize') {
      const platRatio = Math.max(0.35, activePlatHalf / activeOuterHalf);
      mutateActiveDeck((b) => {
        const p = b.platforms[dragState.index];
        if (!p) return;
        const centerAlong = (p.alongOffset ?? 0) * platRatio;
        const rawHalf = Math.abs(fromVduX(pt.vx) - centerAlong) / platRatio;
        p.lengthFactor = Number(clamp(Math.round(rawHalf * 20) / 20, 0.35, 1.35).toFixed(2));
      }, false);
    } else if (dragState.kind === 'signal') {
      const platRatio = Math.max(0.35, activePlatHalf / activeOuterHalf);
      const sigAlongRatio = Number(
        clamp(Math.round((snap.alongRatio / platRatio) * 10) / 10, -1.65, 1.65).toFixed(2)
      );
      mutateActiveDeck((b) => {
        const sig = b.signals[dragState.index];
        if (!sig) return;
        sig.alongRatio = sigAlongRatio;
        sig.acrossSlot = snap.slot;
        sig.end = sigAlongRatio >= 0 ? 'right' : 'left';
      }, false);
    }
  };

  const handleSvgPointerUp = () => {
    if (dragState) setDragState(null);
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    // Middle click or Shift+LeftClick -> pan
    if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
      e.preventDefault();
      setDragState({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      });
      return;
    }
    if (e.button !== 0) return;

    const pt = clientToVduSvg(e.clientX, e.clientY);
    if (!pt) return;

    // 1. Place Track mode: click any slot row to add a new track!
    if (canvasMode === 'place_track') {
      const snap = resolveVduSnap(pt.vx, pt.vy, false);
      const role = ed.emplasemenTrackRole;
      mutateActiveDeck((b) => {
        const existingMaxNo = b.tracks.reduce(
          (mx, t) => (typeof t.trackNo === 'number' && t.trackNo > mx ? t.trackNo : mx),
          effectiveDeck === 'upper' ? 6 : 0
        );
        let slot = snap.slot;
        while (b.tracks.some((t) => Math.abs(t.slotIndex - slot) < 0.2)) {
          slot = Number((slot + (slot >= 0 ? 1 : -1)).toFixed(2));
        }
        const isPass = role === 'mainline' || role === 'passing_loop';
        const nextNo = isPass ? existingMaxNo + 1 : undefined;
        const label =
          role === 'depot_siding'
            ? `D${b.tracks.filter((t) => t.role === 'depot_siding').length + 1}`
            : role === 'freight_siding'
              ? `K${b.tracks.filter((t) => t.role === 'freight_siding').length + 1}`
              : role === 'dead_end'
                ? `S${b.tracks.filter((t) => t.role === 'dead_end').length + 1}`
                : effectiveDeck === 'upper'
                  ? `L${b.tracks.length + 1}`
                  : toRomanShort(nextNo ?? b.tracks.length + 1);
        b.tracks.push({
          ...(nextNo !== undefined ? { trackNo: nextNo } : {}),
          label,
          role,
          slotIndex: slot,
          connectsAt: role === 'dead_end' || role === 'depot_siding' ? 'right' : 'both',
        });
      });
      return;
    }

    // 2. Place Platform mode: click any slot row to insert an island or side platform!
    if (canvasMode === 'place_platform') {
      const snap = resolveVduSnap(pt.vx, pt.vy, false);
      const platRatio = Math.max(0.35, activePlatHalf / activeOuterHalf);
      const alongOffset = Number(
        clamp(Math.round((snap.alongRatio / platRatio) * 10) / 10, -0.6, 0.6).toFixed(2)
      );
      mutateActiveDeck((b) => {
        const nearbyTrackNos = b.tracks
          .filter(
            (t) =>
              t.trackNo !== undefined && Math.abs(t.slotIndex - snap.slot) <= 0.85
          )
          .map((t) => t.trackNo!)
          .sort((a, c) => a - c);
        b.platforms.push({
          id: `PERON_${Date.now() % 100000}`,
          kind: ed.emplasemenPlatformKind,
          slotCenter: snap.slot,
          widthFactor: ed.emplasemenPlatformKind === 'island' ? 0.54 : 0.42,
          lengthFactor: 0.9,
          alongOffset,
          servesTracks: nearbyTrackNos,
        });
      });
      return;
    }

    // 3. Place Wesel mode (2-Step Pick-Point A -> Snap-to-Endpoint/Grid B!)
    if (canvasMode === 'place_wesel') {
      const snap = resolveVduSnap(pt.vx, pt.vy, true);
      if (!weselDraft) {
        const fromWorld = activeDeckFrame
          ? {
              x:
                activeDeckFrame.center.x +
                snap.alongRatio * activeOuterHalf * activeDeckFrame.cosA -
                snap.slot * activeLanePitch * activeDeckFrame.sinA,
              y:
                activeDeckFrame.center.y +
                snap.alongRatio * activeOuterHalf * activeDeckFrame.sinA +
                snap.slot * activeLanePitch * activeDeckFrame.cosA,
            }
          : { x: 0, y: 0 };
        setWeselDraft({
          stationId: station.id,
          deck: effectiveDeck,
          fromSlot: snap.slot,
          fromAlongRatio: snap.alongRatio,
          fromLabel: snap.trackLabel ?? `Slot ${snap.slot.toFixed(1)}`,
          fromWorld,
        });
        return;
      }
      // Step 2: commit wesel from weselDraft -> snap!
      if (
        Math.abs(weselDraft.fromSlot - snap.slot) < 0.08 &&
        Math.abs(weselDraft.fromAlongRatio - snap.alongRatio) < 0.08
      ) {
        setWeselDraft(null);
        return;
      }
      const end: 'left' | 'right' =
        (weselDraft.fromAlongRatio + snap.alongRatio) * 0.5 >= 0 ? 'right' : 'left';
      const chosenKind = ed.emplasemenWeselKind;
      mutateActiveDeck((b) => {
        const nextNum = b.wesels.length + 1;
        if (chosenKind === 'scissor') {
          b.wesels.push(
            {
              id: `W${nextNum}A`,
              end,
              kind: 'scissor_upper',
              fromSlot: weselDraft.fromSlot,
              toSlot: snap.slot,
              fromAlongRatio: weselDraft.fromAlongRatio,
              toAlongRatio: snap.alongRatio,
            },
            {
              id: `W${nextNum + 1}A`,
              end,
              kind: 'scissor_lower',
              fromSlot: snap.slot,
              toSlot: weselDraft.fromSlot,
              fromAlongRatio: weselDraft.fromAlongRatio,
              toAlongRatio: snap.alongRatio,
            }
          );
        } else {
          const targetTrack = b.tracks.find((t) => Math.abs(t.slotIndex - snap.slot) < 0.08);
          const autoKind: CustomEmplasemenWeselSpec['kind'] =
            chosenKind !== 'auto'
              ? chosenKind
              : targetTrack?.role === 'depot_siding'
                ? 'depot_lead'
                : targetTrack?.role === 'freight_siding'
                  ? 'freight_lead'
                  : targetTrack?.role === 'balai_yasa_siding'
                    ? 'balai_yasa_lead'
                    : 'turnout';
          b.wesels.push({
            id: `W${nextNum}${end === 'left' ? 'A' : 'B'}`,
            end,
            kind: autoKind,
            fromSlot: weselDraft.fromSlot,
            toSlot: snap.slot,
            fromAlongRatio: weselDraft.fromAlongRatio,
            toAlongRatio: snap.alongRatio,
            targetTrackNo: targetTrack?.trackNo,
            targetLabel: targetTrack?.label,
          });
        }
      });
      setWeselDraft(null);
      return;
    }

    // 4. Place Signal mode: click any track point to add a VDU signal!
    if (canvasMode === 'place_signal') {
      const snap = resolveVduSnap(pt.vx, pt.vy, true);
      const platRatio = Math.max(0.35, activePlatHalf / activeOuterHalf);
      const alongRatio = Number(
        clamp(Math.round((snap.alongRatio / platRatio) * 10) / 10, -1.65, 1.65).toFixed(2)
      );
      const kind = ed.emplasemenSignalKind;
      const prefix = kind === 'home' ? 'M' : kind === 'shunt' ? 'SL' : 'K';
      const suffix = alongRatio >= 0 ? 'T' : 'B';
      mutateActiveDeck((b) => {
        const idxNo = b.signals.length + 1;
        b.signals.push({
          id: `CSIG_${Date.now() % 100000}`,
          label: `${prefix}${snap.trackNo ?? idxNo}${suffix}`,
          kind,
          end: alongRatio >= 0 ? 'right' : 'left',
          alongRatio,
          acrossSlot: snap.slot,
          facingSign: alongRatio >= 0 ? 1 : -1,
        });
      });
      return;
    }

    // Background click in select mode clears selection
    if (canvasMode === 'select') {
      setSelectedEmplasemenItem(null);
    }
  };

  const handleSvgWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom((z) => clamp(Number((z * factor).toFixed(2)), 0.55, 2.8));
  };

  // Current effective Layer 2 stationPolicy
  const effectivePolicy: StationAccessPolicy = station.stationPolicy ?? {
    allowedPassThrough: [...ALL_TRAIN_SERVICE_CATEGORIES],
    allowedStopping:
      station.isJunctionNode || station.isDepotOnly
        ? []
        : station.krlOnly
          ? ['commuter']
          : [...ALL_TRAIN_SERVICE_CATEGORIES],
  };
  const setStationPolicy = (nextPol: StationAccessPolicy | null) => {
    updateStationOverride(station.id, { stationPolicy: nextPol }, true);
  };
  const toggleStationService = (
    field: 'allowedPassThrough' | 'allowedStopping',
    cat: TrainServiceCategory
  ) => {
    const passSet = new Set(effectivePolicy.allowedPassThrough);
    const stopSet = new Set(effectivePolicy.allowedStopping);
    if (field === 'allowedPassThrough') {
      if (passSet.has(cat)) {
        passSet.delete(cat);
        stopSet.delete(cat);
      } else {
        passSet.add(cat);
      }
    } else {
      if (stopSet.has(cat)) {
        stopSet.delete(cat);
      } else {
        passSet.add(cat);
        stopSet.add(cat);
      }
    }
    setStationPolicy({
      allowedPassThrough: ALL_TRAIN_SERVICE_CATEGORIES.filter((c) => passSet.has(c)),
      allowedStopping: ALL_TRAIN_SERVICE_CATEGORIES.filter((c) => stopSet.has(c)),
    });
  };

  const addNewRoutingRule = () => {
    const newId = `RULE_${Date.now() % 100000}`;
    const defaultTrack = allPassengerTrackNos[0] ?? 1;
    const rule: StationTrackRoutingRule = {
      id: newId,
      label: `Aturan Jalur #${activeRules.length + 1}`,
      serviceType: 'all',
      stopMode: 'any',
      preferredTracks: [defaultTrack],
      forbiddenTracks: [],
    };
    mutateLayout((draft) => ({
      ...draft,
      trackRoutingRules: [...(draft.trackRoutingRules ?? []), rule],
    }));
    setHighlightRuleId(newId);
  };
  const updateRule = (ruleId: string, patch: Partial<StationTrackRoutingRule>) => {
    mutateLayout((draft) => ({
      ...draft,
      trackRoutingRules: (draft.trackRoutingRules ?? []).map((r) =>
        r.id === ruleId ? { ...r, ...patch } : r
      ),
    }));
  };
  const moveRule = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeRules.length) return;
    mutateLayout((draft) => {
      const list = [...(draft.trackRoutingRules ?? [])];
      const [item] = list.splice(index, 1);
      list.splice(target, 0, item);
      return { ...draft, trackRoutingRules: list };
    });
  };
  const deleteRule = (ruleId: string) => {
    if (highlightRuleId === ruleId) setHighlightRuleId(null);
    mutateLayout((draft) => ({
      ...draft,
      trackRoutingRules: (draft.trackRoutingRules ?? []).filter((r) => r.id !== ruleId),
    }));
  };

  const currentDepot: CustomIntegratedDepotSpec | null =
    layoutOvr.integratedDepot !== undefined
      ? layoutOvr.integratedDepot
      : resolvedLayout.integratedDepot
        ? {
            ...resolvedLayout.integratedDepot,
            sidingLabels: [...resolvedLayout.integratedDepot.sidingLabels],
          }
        : null;
  const depotMainlineIsDouble = resolvedLayout.mainlineCount >= 2;
  const depotSidingCount = currentDepot?.sidingLabels.length ?? 4;
  const isManggaraiRampActive = Boolean(resolvedLayout.upperDeck?.gambirGroundRamp);

  // Dynamic viewBox for zoom & pan
  const vbW = VDU_VIEW_W / zoom;
  const vbH = VDU_VIEW_H / zoom;
  const vbX = (VDU_VIEW_W - vbW) * 0.5 - pan.x;
  const vbY = (VDU_VIEW_H - vbH) * 0.5 - pan.y;

  // Dynamic status banner prompt
  const statusPrompt = deleteMode
    ? 'Mode HAPUS aktif: Klik jalur, peron, wesel, atau sinyal pada layar VDU untuk menghapus instan.'
    : canvasMode === 'place_wesel'
      ? weselDraft
        ? `Pasang Wesel (Langkah 2/2): Titik A terkunci di ${weselDraft.fromLabel}. Arahkan & klik jalur/ujung TUJUAN (B).`
        : 'Pasang Wesel (Langkah 1/2): Klik titik ASAL (A) pada jalur atau ujung rel (snap magnetik aktif).'
      : canvasMode === 'place_track'
        ? `Mode + Jalur (${TRACK_ROLE_META.find((r) => r.id === ed.emplasemenTrackRole)?.short}): Klik baris grid VDU untuk menambahkan jalur baru.`
        : canvasMode === 'place_platform'
          ? `Mode + Peron (${ed.emplasemenPlatformKind === 'island' ? 'Pulau' : 'Sisi'}): Klik posisi antar jalur untuk memasang peron.`
          : canvasMode === 'place_signal'
            ? `Mode + Sinyal (${ed.emplasemenSignalKind.toUpperCase()}): Klik pada batang rel untuk memasang lampu sinyal VDU.`
            : 'Meja VDU siap · Klik elemen untuk edit, seret handle untuk pindah/snap, klik kanan untuk hapus cepat · Scroll = Zoom · Shift+Drag = Geser.';

  const activateTool = (mode: EmplasemenCanvasMode) => {
    setDeleteMode(false);
    setEmplasemenCanvasMode(mode);
  };

  const renderTrackPillGroup = (
    selectedList: number[],
    tone: 'pref' | 'forb',
    onToggle: (tn: number) => void
  ) => {
    const renderRow = (nums: number[], prefix?: string) => (
      <div className="te-pill-wrap" style={{ marginTop: prefix ? 2 : 0 }}>
        {prefix && <span className="te-deck-pill">{prefix}</span>}
        {nums.map((tn) => {
          const active = selectedList.includes(tn);
          return (
            <button
              key={tn}
              type="button"
              className={`te-track-pill ${active ? (tone === 'pref' ? 'is-pref' : 'is-forb') : ''}`}
              onClick={() => onToggle(tn)}
            >
              J{tn}
            </button>
          );
        })}
      </div>
    );
    if (hasUpperDeck && upperPassengerTrackNos.length > 0) {
      return (
        <>
          {renderRow(groundPassengerTrackNos, 'Lt.1')}
          {renderRow(upperPassengerTrackNos, 'Lt.2')}
        </>
      );
    }
    return renderRow(allPassengerTrackNos);
  };

  // Compute grid slots & longitudinal ticks
  const gridSlots: number[] = [];
  for (let s = slotBounds.minSlot; s <= slotBounds.maxSlot; s += 0.5) {
    gridSlots.push(Number(s.toFixed(2)));
  }
  const gridAlongTicks = [-1.0, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1.0];

  const platSpanRatio = clamp(activePlatHalf / activeOuterHalf, 0.36, 0.85);

  // Helper to render selected item floating bottom bar
  const renderSelectedBottomInspector = () => {
    if (!selectedItem) return null;

    if (selectedItem.kind === 'ramp') {
      return (
        <div className="vdu-float-inspector">
          <div className="vdu-fi-head">
            <span className="vdu-fi-badge is-amber">RAMP</span>
            <strong>Ramp Turun WESEL GMR→LT.1</strong>
            <span className="vdu-fi-sub">SEG_CKI_MRI (Lt.2) → Jalur I–II (Lt.1)</span>
          </div>
          <div className="vdu-fi-controls">
            <button
              type="button"
              className="vdu-key is-danger"
              onClick={() => {
                mutateLayout((draft) => ({
                  ...draft,
                  upperDeck: { ...(draft.upperDeck ?? {}), gambirGroundRamp: false },
                }));
                setSelectedEmplasemenItem(null);
              }}
            >
              <Trash2 size={12} /> Hapus Ramp
            </button>
            <button
              type="button"
              className="vdu-key"
              onClick={() => setSelectedEmplasemenItem(null)}
            >
              Tutup
            </button>
          </div>
        </div>
      );
    }

    if (selectedItem.deck !== effectiveDeck) return null;

    if (selectedItem.kind === 'track') {
      const trk = activeTracks[selectedItem.index];
      if (!trk) return null;
      return (
        <div className="vdu-float-inspector">
          <div className="vdu-fi-head">
            <span className="vdu-fi-badge">JALUR</span>
            <input
              type="text"
              className="vdu-fi-input"
              value={trk.label}
              onChange={(e) =>
                mutateActiveDeck((b) => {
                  if (b.tracks[selectedItem.index]) b.tracks[selectedItem.index].label = e.target.value;
                })
              }
            />
            <span className="vdu-fi-sub mono">Slot {trk.slotIndex.toFixed(1)}</span>
          </div>
          <div className="vdu-fi-controls">
            <div className="vdu-fi-group">
              {TRACK_ROLE_META.map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  className={`vdu-key ${trk.role === rm.id ? 'is-blue' : ''}`}
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      if (b.tracks[selectedItem.index]) b.tracks[selectedItem.index].role = rm.id;
                    })
                  }
                >
                  {rm.short}
                </button>
              ))}
            </div>
            <div className="vdu-fi-group">
              {(
                [
                  ['left', 'Kiri'],
                  ['both', 'Tembus'],
                  ['right', 'Kanan'],
                ] as const
              ).map(([ev, lbl]) => (
                <button
                  key={ev}
                  type="button"
                  className={`vdu-key ${trk.connectsAt === ev ? 'is-cyan' : ''}`}
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      if (b.tracks[selectedItem.index]) b.tracks[selectedItem.index].connectsAt = ev;
                    })
                  }
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="vdu-fi-group">
              {SERVICE_META.map((svc) => {
                const curAllowed = trk.allowedServices ?? [...ALL_TRAIN_SERVICE_CATEGORIES];
                const on = curAllowed.includes(svc.id);
                return (
                  <button
                    key={svc.id}
                    type="button"
                    className={`vdu-key ${on ? 'is-green' : ''}`}
                    onClick={() =>
                      mutateActiveDeck((b) => {
                        const t = b.tracks[selectedItem.index];
                        if (!t) return;
                        const base = t.allowedServices ?? [...ALL_TRAIN_SERVICE_CATEGORIES];
                        t.allowedServices = on
                          ? base.filter((x) => x !== svc.id)
                          : [...base, svc.id];
                      })
                    }
                  >
                    {svc.short}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="vdu-key is-danger"
              disabled={activeTracks.length <= 1}
              onClick={deleteSelectedItem}
            >
              <Trash2 size={12} /> Hapus
            </button>
          </div>
        </div>
      );
    }

    if (selectedItem.kind === 'wesel') {
      const w = activeWesels[selectedItem.index];
      if (!w) return null;
      return (
        <div className="vdu-float-inspector">
          <div className="vdu-fi-head">
            <span className="vdu-fi-badge is-blue">WESEL {w.id}</span>
            <strong>
              {trackLabelForSlot(w.fromSlot)} → {trackLabelForSlot(w.toSlot)}
            </strong>
            <span className="vdu-fi-sub">Seret titik oranye (A) / cyan (B) untuk snap</span>
          </div>
          <div className="vdu-fi-controls">
            <div className="vdu-fi-group">
              {WESEL_KIND_META.map((km) => (
                <button
                  key={km.id}
                  type="button"
                  className={`vdu-key ${w.kind === km.id ? 'is-blue' : ''}`}
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      if (b.wesels[selectedItem.index]) b.wesels[selectedItem.index].kind = km.id;
                    })
                  }
                >
                  {km.short}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="vdu-key"
              onClick={() =>
                mutateActiveDeck((b) => {
                  const cur = b.wesels[selectedItem.index];
                  if (!cur) return;
                  const ts = cur.fromSlot;
                  cur.fromSlot = cur.toSlot;
                  cur.toSlot = ts;
                  const ta = cur.fromAlongRatio;
                  cur.fromAlongRatio = cur.toAlongRatio;
                  cur.toAlongRatio = ta;
                })
              }
            >
              <ArrowRightLeft size={12} /> Tukar A↔B
            </button>
            <button type="button" className="vdu-key is-danger" onClick={deleteSelectedItem}>
              <Trash2 size={12} /> Hapus
            </button>
          </div>
        </div>
      );
    }

    if (selectedItem.kind === 'platform') {
      const p = activePlatforms[selectedItem.index];
      if (!p) return null;
      return (
        <div className="vdu-float-inspector">
          <div className="vdu-fi-head">
            <span className="vdu-fi-badge is-amber">PERON #{selectedItem.index + 1}</span>
            <span className="vdu-fi-sub">
              Slot {p.slotCenter.toFixed(1)} · Panjang {Math.round((p.lengthFactor ?? 0.9) * 100)}%
            </span>
          </div>
          <div className="vdu-fi-controls">
            <div className="vdu-fi-group">
              <button
                type="button"
                className={`vdu-key ${p.kind === 'island' ? 'is-amber' : ''}`}
                onClick={() =>
                  mutateActiveDeck((b) => {
                    if (b.platforms[selectedItem.index]) b.platforms[selectedItem.index].kind = 'island';
                  })
                }
              >
                Pulau
              </button>
              <button
                type="button"
                className={`vdu-key ${p.kind === 'side' ? 'is-amber' : ''}`}
                onClick={() =>
                  mutateActiveDeck((b) => {
                    if (b.platforms[selectedItem.index]) b.platforms[selectedItem.index].kind = 'side';
                  })
                }
              >
                Sisi
              </button>
            </div>
            <div className="vdu-fi-group">
              <button
                type="button"
                className="vdu-key"
                onClick={() =>
                  mutateActiveDeck((b) => {
                    const pl = b.platforms[selectedItem.index];
                    if (pl) pl.widthFactor = Number(Math.max(0.25, pl.widthFactor - 0.08).toFixed(2));
                  })
                }
              >
                Lebar −
              </button>
              <button
                type="button"
                className="vdu-key"
                onClick={() =>
                  mutateActiveDeck((b) => {
                    const pl = b.platforms[selectedItem.index];
                    if (pl) pl.widthFactor = Number(Math.min(1.3, pl.widthFactor + 0.08).toFixed(2));
                  })
                }
              >
                Lebar +
              </button>
            </div>
            <div className="vdu-fi-group">
              {activeDeckPassengerTrackNos.map((tn) => {
                const on = p.servesTracks.includes(tn);
                return (
                  <button
                    key={tn}
                    type="button"
                    className={`vdu-key ${on ? 'is-green' : ''}`}
                    onClick={() =>
                      mutateActiveDeck((b) => {
                        const pl = b.platforms[selectedItem.index];
                        if (!pl) return;
                        pl.servesTracks = on
                          ? pl.servesTracks.filter((x) => x !== tn)
                          : [...pl.servesTracks, tn].sort((a, c) => a - c);
                      })
                    }
                  >
                    J{tn}
                  </button>
                );
              })}
            </div>
            <button type="button" className="vdu-key is-danger" onClick={deleteSelectedItem}>
              <Trash2 size={12} /> Hapus
            </button>
          </div>
        </div>
      );
    }

    if (selectedItem.kind === 'signal') {
      const sig = activeSignals[selectedItem.index];
      if (!sig) return null;
      return (
        <div className="vdu-float-inspector">
          <div className="vdu-fi-head">
            <span className="vdu-fi-badge is-red">SINYAL</span>
            <input
              type="text"
              className="vdu-fi-input"
              value={sig.label}
              onChange={(e) =>
                mutateActiveDeck((b) => {
                  if (b.signals[selectedItem.index]) b.signals[selectedItem.index].label = e.target.value;
                })
              }
            />
          </div>
          <div className="vdu-fi-controls">
            <div className="vdu-fi-group">
              {(
                [
                  ['starter', 'SK (Keluar)'],
                  ['home', 'SM (Masuk)'],
                  ['shunt', 'SL (Langsir)'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`vdu-key ${sig.kind === k ? 'is-red' : ''}`}
                  onClick={() =>
                    mutateActiveDeck((b) => {
                      if (b.signals[selectedItem.index]) b.signals[selectedItem.index].kind = k;
                    })
                  }
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="vdu-key"
              onClick={() =>
                mutateActiveDeck((b) => {
                  const s = b.signals[selectedItem.index];
                  if (s) s.facingSign = s.facingSign === 1 ? -1 : 1;
                })
              }
            >
              Balik Arah
            </button>
            <button type="button" className="vdu-key is-danger" onClick={deleteSelectedItem}>
              <Trash2 size={12} /> Hapus
            </button>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="vdu-fullscreen" onContextMenu={(e) => e.preventDefault()}>
      {/* ROW 1: TOP STATION & SYSTEM BAR */}
      <header className="vdu-topbar">
        <div className="vdu-topbar-left">
          <div className="vdu-brand">
            <span className="vdu-live-dot" />
            <span>MEJA VDU</span>
          </div>

          {/* Station Quick-Switch Tabs (just like KAI Meja VDU!) */}
          <div className="vdu-station-tabs">
            <button
              type="button"
              className="vdu-st-tab is-active"
              onClick={() => setStationPickerOpen((v) => !v)}
              title="Klik untuk pindah ke stasiun lain"
            >
              <span className="vdu-st-dot" />
              <span>{station.code}</span>
            </button>
            {adjacentStations.slice(0, 5).map((adj) => (
              <button
                key={adj.id}
                type="button"
                className="vdu-st-tab"
                title={`Pindah VDU ke ${adj.name} (${adj.code})`}
                onClick={() => openStationVdu(adj.id)}
              >
                {adj.code}
              </button>
            ))}
          </div>

          {/* Multi-Level Deck Switcher (Manggarai / Kampung Bandan) */}
          {hasUpperDeck && (
            <div className="vdu-deck-switch">
              <button
                type="button"
                className={effectiveDeck === 'ground' ? 'is-active' : ''}
                onClick={() => setActiveEmplasemenDeck('ground')}
              >
                <Layers size={11} /> LT. 1 DASAR (J1–J{groundPassengerTrackNos.length})
              </button>
              <button
                type="button"
                className={effectiveDeck === 'upper' ? 'is-active' : ''}
                onClick={() => setActiveEmplasemenDeck('upper')}
              >
                <Layers size={11} /> LT. 2 LAYANG (J{upperPassengerTrackNos[0] ?? 7}–J
                {upperPassengerTrackNos[upperPassengerTrackNos.length - 1] ?? 10})
              </button>
            </div>
          )}
        </div>

        <div className="vdu-topbar-right">
          <div className="vdu-zoom-strip">
            <button
              type="button"
              className="vdu-icon-key"
              title="Perkecil"
              onClick={() => setZoom((z) => clamp(Number((z - 0.15).toFixed(2)), 0.55, 2.8))}
            >
              <ZoomOut size={13} />
            </button>
            <span className="vdu-zoom-pct mono">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="vdu-icon-key"
              title="Perbesar"
              onClick={() => setZoom((z) => clamp(Number((z + 0.15).toFixed(2)), 0.55, 2.8))}
            >
              <ZoomIn size={13} />
            </button>
            <button
              type="button"
              className="vdu-icon-key"
              title="Reset Posisi & Zoom (100%)"
              onClick={() => {
                setZoom(1.0);
                setPan({ x: 0, y: 0 });
              }}
            >
              <Maximize2 size={12} />
            </button>
          </div>

          <button
            type="button"
            className="vdu-icon-key"
            disabled={ed.undoStack.length === 0}
            title="Undo (Ctrl+Z)"
            onClick={undoTrackEdit}
          >
            <Undo2 size={13} />
          </button>
          <button
            type="button"
            className="vdu-icon-key"
            disabled={ed.redoStack.length === 0}
            title="Redo (Ctrl+Y)"
            onClick={redoTrackEdit}
          >
            <Redo2 size={13} />
          </button>

          {ed.devWritable && (
            <button
              type="button"
              className="vdu-top-btn is-save"
              disabled={ed.savingToRepo}
              onClick={() => void saveMapOverridesToRepo()}
            >
              <Save size={13} /> {ed.savingToRepo ? 'Menyimpan...' : 'Simpan'}
            </button>
          )}

          <button type="button" className="vdu-top-btn is-close" onClick={closeStationVdu}>
            <X size={13} /> Kembali ke Peta
          </button>
        </div>

        {/* Station quick jump popover */}
        {stationPickerOpen && (
          <div className="vdu-station-popover">
            <input
              type="text"
              placeholder="Cari nama / kode stasiun..."
              value={stationSearch}
              autoFocus
              onChange={(e) => setStationSearch(e.target.value)}
            />
            <div className="vdu-station-popover-list">
              {allStationsSorted
                .filter((s) => {
                  const q = stationSearch.trim().toLowerCase();
                  if (!q) return true;
                  return s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
                })
                .slice(0, 40)
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={s.id === station.id ? 'is-current' : ''}
                    onClick={() => {
                      openStationVdu(s.id);
                      setStationPickerOpen(false);
                      setStationSearch('');
                    }}
                  >
                    <span className="mono">{s.code}</span>
                    <span>{s.name}</span>
                  </button>
                ))}
            </div>
          </div>
        )}
      </header>

      {/* ROW 2: AUTHENTIC KAI VDU MODULAR COMMAND CONSOLE */}
      <div className="vdu-console-strip">
        {/* MODULE 1: ALAT EDIT KANVAS (BLUE) */}
        <div className="vdu-module is-blue">
          <div className="vdu-module-keys">
            <button
              type="button"
              className={`vdu-key ${canvasMode === 'select' && !deleteMode ? 'is-blue' : ''}`}
              onClick={() => activateTool('select')}
            >
              <MousePointerClick size={12} /> PILIH
            </button>
            <button
              type="button"
              className={`vdu-key ${canvasMode === 'place_track' && !deleteMode ? 'is-blue' : ''}`}
              onClick={() => activateTool('place_track')}
            >
              <Spline size={12} /> + JALUR
            </button>
            <button
              type="button"
              className={`vdu-key ${canvasMode === 'place_platform' && !deleteMode ? 'is-blue' : ''}`}
              onClick={() => activateTool('place_platform')}
            >
              <LayoutGrid size={12} /> + PERON
            </button>
            <button
              type="button"
              className={`vdu-key ${canvasMode === 'place_wesel' && !deleteMode ? 'is-blue' : ''}`}
              onClick={() => activateTool('place_wesel')}
            >
              <GitBranch size={12} /> + WESEL
            </button>
            <button
              type="button"
              className={`vdu-key ${canvasMode === 'place_signal' && !deleteMode ? 'is-blue' : ''}`}
              onClick={() => activateTool('place_signal')}
            >
              <TrafficCone size={12} /> + SINYAL
            </button>
            <button
              type="button"
              className={`vdu-key ${deleteMode ? 'is-red' : ''}`}
              onClick={() => {
                const next = !deleteMode;
                setDeleteMode(next);
                if (next) {
                  setEmplasemenCanvasMode('select');
                  setWeselDraft(null);
                }
              }}
            >
              <Trash2 size={12} /> HAPUS
            </button>
          </div>
          <div className="vdu-module-label">ALAT EDIT VDU</div>
        </div>

        {/* MODULE 2: OPSI ALAT AKTIF (AMBER / CYAN) */}
        <div className="vdu-module is-cyan">
          <div className="vdu-module-keys">
            {canvasMode === 'place_wesel' ? (
              (
                [
                  ['auto', 'OTOMATIS'],
                  ['turnout', 'BELOK'],
                  ['scissor', 'INGGRIS (X)'],
                  ['depot_lead', 'DEPO'],
                ] as Array<[EmplasemenWeselKindOption, string]>
              ).map(([wk, lbl]) => (
                <button
                  key={wk}
                  type="button"
                  className={`vdu-key ${ed.emplasemenWeselKind === wk ? 'is-cyan' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenWeselKind: wk })}
                >
                  {lbl}
                </button>
              ))
            ) : canvasMode === 'place_track' ? (
              (
                [
                  ['passing_loop', 'LOOP'],
                  ['mainline', 'UTAMA'],
                  ['dead_end', 'BUNTU'],
                  ['depot_siding', 'DEPO'],
                  ['freight_siding', 'KARGO'],
                ] as const
              ).map(([rk, lbl]) => (
                <button
                  key={rk}
                  type="button"
                  className={`vdu-key ${ed.emplasemenTrackRole === rk ? 'is-cyan' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenTrackRole: rk })}
                >
                  {lbl}
                </button>
              ))
            ) : canvasMode === 'place_platform' ? (
              <>
                <button
                  type="button"
                  className={`vdu-key ${ed.emplasemenPlatformKind === 'island' ? 'is-cyan' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenPlatformKind: 'island' })}
                >
                  PERON PULAU
                </button>
                <button
                  type="button"
                  className={`vdu-key ${ed.emplasemenPlatformKind === 'side' ? 'is-cyan' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenPlatformKind: 'side' })}
                >
                  PERON SISI
                </button>
              </>
            ) : canvasMode === 'place_signal' ? (
              (
                [
                  ['starter', 'SK KELUAR'],
                  ['home', 'SM MASUK'],
                  ['shunt', 'SL LANGSIR'],
                ] as const
              ).map(([sk, lbl]) => (
                <button
                  key={sk}
                  type="button"
                  className={`vdu-key ${ed.emplasemenSignalKind === sk ? 'is-red' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenSignalKind: sk })}
                >
                  {lbl}
                </button>
              ))
            ) : (
              <>
                <button
                  type="button"
                  className={`vdu-key ${showGrid ? 'is-cyan' : ''}`}
                  onClick={() => setEmplasemenShowGrid(!showGrid)}
                >
                  <Grid3x3 size={12} /> GRID SNAP
                </button>
                {station.isDepotOnly && (
                  <button
                    type="button"
                    className={`vdu-key ${depotMainlineIsDouble ? 'is-amber' : ''}`}
                    onClick={() =>
                      syncDepotLayoutAndLeadTrack(station.id, {
                        depotMainlineMode: depotMainlineIsDouble ? 'single' : 'double',
                        syncConnectedSegments: true,
                      })
                    }
                  >
                    {depotMainlineIsDouble ? 'DEPO 2T (L1–L2)' : 'DEPO 1T (L1)'}
                  </button>
                )}
                {resolvedLayout.variant === 'manggarai_multilevel' && (
                  <button
                    type="button"
                    className={`vdu-key ${isManggaraiRampActive ? 'is-amber' : ''}`}
                    onClick={() =>
                      mutateLayout((draft) => ({
                        ...draft,
                        upperDeck: {
                          ...(draft.upperDeck ?? {}),
                          gambirGroundRamp: !isManggaraiRampActive,
                        },
                      }))
                    }
                  >
                    RAMP GMR: {isManggaraiRampActive ? 'ON' : 'OFF'}
                  </button>
                )}
              </>
            )}
          </div>
          <div className="vdu-module-label">
            {canvasMode === 'select' ? 'BANTUAN & STRUKTUR' : 'PARAMETER ALAT'}
          </div>
        </div>

        {/* MODULE 3: POLICY, DEPO & DETAIL STASIUN (GREEN) */}
        <div className="vdu-module is-green">
          <div className="vdu-module-keys">
            <button
              type="button"
              className={`vdu-key ${vduPanel === 'policy' ? 'is-green' : ''}`}
              onClick={() => setVduPanel('policy')}
            >
              <Shield size={12} /> POLICY ({activeRules.length})
            </button>
            <button
              type="button"
              className={`vdu-key ${vduPanel === 'depo' ? 'is-green' : ''}`}
              onClick={() => setVduPanel('depo')}
            >
              <Warehouse size={12} /> DEPO &amp; FASILITAS
            </button>
            <button
              type="button"
              className={`vdu-key ${vduPanel === 'station' ? 'is-green' : ''}`}
              onClick={() => setVduPanel('station')}
            >
              <Settings2 size={12} /> INFO STASIUN
            </button>
          </div>
          <div className="vdu-module-label">PANEL &amp; POLICY</div>
        </div>

        {/* MODULE 4: INDIKATOR EMPLASEMEN (AMBER COUNTERS) */}
        <div className="vdu-module is-amber">
          <div className="vdu-counters">
            <div className="vdu-counter">
              <span className="vdu-counter-val mono">{activeTracks.length}</span>
              <span className="vdu-counter-lbl">JLR</span>
            </div>
            <div className="vdu-counter">
              <span className="vdu-counter-val mono">{activePlatforms.length}</span>
              <span className="vdu-counter-lbl">PRN</span>
            </div>
            <div className="vdu-counter">
              <span className="vdu-counter-val mono">{activeWesels.length}</span>
              <span className="vdu-counter-lbl">WSL</span>
            </div>
            <div className="vdu-counter">
              <span className="vdu-counter-val mono">
                {activeDeckSignals.length + activeSignals.length}
              </span>
              <span className="vdu-counter-lbl">SNY</span>
            </div>
          </div>
          <div className="vdu-module-label">TELEMETRI</div>
        </div>
      </div>

      {/* MAIN FULLSCREEN VDU CANVAS + OPTIONAL SLIDE-OVER DRAWER */}
      <div className="vdu-workspace">
        <div
          className={`vdu-canvas-stage ${deleteMode ? 'is-delete-cursor' : canvasMode !== 'select' ? 'is-crosshair-cursor' : ''}`}
        >
          {/* Authentic Centered VDU Station Title */}
          <div className="vdu-station-banner">
            <div className="vdu-station-title">{station.name.toUpperCase()}</div>
            <div className="vdu-station-sub mono">
              {station.code}
              {hasUpperDeck
                ? effectiveDeck === 'upper'
                  ? ' · LT. 2 LAYANG'
                  : ' · LT. 1 TINGKAT DASAR'
                : ''}
              {' · '}
              {allPassengerTrackNos.length} JALUR PENUMPANG
              {station.hasDepot ? ` · DEPO (${depotSidingCount}J)` : ''}
            </div>
          </div>

          <svg
            ref={svgRef}
            className="vdu-svg"
            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerMove={handleSvgPointerMove}
            onPointerDown={handleSvgPointerDown}
            onPointerUp={handleSvgPointerUp}
            onPointerLeave={() => {
              setHoverSnap(null);
              if (dragState) setDragState(null);
            }}
            onWheel={handleSvgWheel}
          >
            <defs>
              <pattern
                id="vduPlatHatch"
                width="8"
                height="8"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line x1="0" y1="0" x2="0" y2="8" stroke="#f59e0b" strokeOpacity="0.22" strokeWidth="2" />
              </pattern>
              <pattern
                id="vduWeselStripe"
                width="14"
                height="14"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect x="0" y="0" width="7" height="14" fill="#e2e8f0" />
                <rect x="7" y="0" width="7" height="14" fill="#facc15" />
              </pattern>
            </defs>

            {/* 1. SNAP BLUEPRINT GRID */}
            {showGrid && (
              <g className="vdu-grid-layer" pointerEvents="none">
                {gridSlots.map((slot) => {
                  const y = toVduY(slot);
                  const isMajor = Math.abs(slot - Math.round(slot)) < 0.05;
                  return (
                    <g key={`gs_${slot}`}>
                      <line
                        x1={toVduX(-1.08)}
                        y1={y}
                        x2={toVduX(1.08)}
                        y2={y}
                        stroke={isMajor ? '#1e293b' : '#0f172a'}
                        strokeWidth={isMajor ? 1 : 0.7}
                        strokeDasharray={isMajor ? undefined : '4 6'}
                      />
                      {isMajor && (
                        <text
                          x={toVduX(-1.12)}
                          y={y + 3}
                          fill="#475569"
                          fontSize="9.5"
                          fontFamily="monospace"
                          textAnchor="end"
                        >
                          {slot > 0 ? `+${slot.toFixed(0)}` : slot.toFixed(0)}
                        </text>
                      )}
                    </g>
                  );
                })}
                {gridAlongTicks.map((al) => {
                  const x = toVduX(al);
                  const isCenter = al === 0;
                  return (
                    <line
                      key={`ga_${al}`}
                      x1={x}
                      y1={toVduY(slotBounds.minSlot)}
                      x2={x}
                      y2={toVduY(slotBounds.maxSlot)}
                      stroke={isCenter ? '#1d4ed8' : '#0f172a'}
                      strokeOpacity={isCenter ? 0.45 : 0.85}
                      strokeWidth={isCenter ? 1.2 : 0.8}
                      strokeDasharray={isCenter ? '5 4' : '3 5'}
                    />
                  );
                })}
              </g>
            )}

            {/* 2. INTEGRATED DEPO / BALAI YASA BOUNDARY BOXES */}
            {effectiveDeck === 'ground' &&
              (() => {
                const renderYardBox = (
                  role: 'depot_siding' | 'balai_yasa_siding',
                  label: string,
                  color: string
                ) => {
                  const yardTracks = resolvedTrackRanges.filter((r) => r.track.role === role);
                  if (yardTracks.length === 0) return null;
                  const minY = Math.min(...yardTracks.map((r) => toVduY(r.track.slotIndex))) - effectiveSlotPitchY * 0.42;
                  const maxY = Math.max(...yardTracks.map((r) => toVduY(r.track.slotIndex))) + effectiveSlotPitchY * 0.42;
                  const minX = Math.min(...yardTracks.map((r) => toVduX(r.leftRatio))) - 18;
                  const maxX = Math.max(...yardTracks.map((r) => toVduX(r.rightRatio))) + 18;
                  return (
                    <g pointerEvents="none">
                      <rect
                        x={minX}
                        y={minY}
                        width={Math.max(40, maxX - minX)}
                        height={Math.max(30, maxY - minY)}
                        rx={6}
                        fill={color}
                        fillOpacity={0.07}
                        stroke={color}
                        strokeOpacity={0.55}
                        strokeWidth={1.4}
                        strokeDasharray="6 4"
                      />
                      <text
                        x={minX + 10}
                        y={minY - 6}
                        fill={color}
                        fontSize="10"
                        fontWeight="800"
                        fontFamily="monospace"
                        letterSpacing="0.08em"
                      >
                        {label}
                      </text>
                    </g>
                  );
                };
                return (
                  <>
                    {renderYardBox('depot_siding', currentDepot?.label ?? `DEPO ${station.code}`, '#38bdf8')}
                    {renderYardBox('balai_yasa_siding', `BALAI YASA ${station.code}`, '#fb923c')}
                  </>
                );
              })()}

            {/* 3. MANGGARAI DESCENDING RAMP SCHEMATIC (WHEN ACTIVE ON MRI) */}
            {resolvedLayout.variant === 'manggarai_multilevel' && isManggaraiRampActive && (
              <g
                className="vdu-clickable"
                onClick={(e) => {
                  e.stopPropagation();
                  if (deleteMode) {
                    mutateLayout((draft) => ({
                      ...draft,
                      upperDeck: { ...(draft.upperDeck ?? {}), gambirGroundRamp: false },
                    }));
                    return;
                  }
                  setSelectedEmplasemenItem({ kind: 'ramp', index: 0, deck: 'ground' });
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  mutateLayout((draft) => ({
                    ...draft,
                    upperDeck: { ...(draft.upperDeck ?? {}), gambirGroundRamp: false },
                  }));
                }}
              >
                {(() => {
                  const targetSlot = effectiveDeck === 'ground' ? -2.0 : 0.0;
                  const x0 = toVduX(-1.05);
                  const y0 = toVduY(targetSlot - 1.15);
                  const x1 = toVduX(-platSpanRatio);
                  const y1 = toVduY(targetSlot);
                  const isSel = selectedItem?.kind === 'ramp';
                  return (
                    <>
                      <path
                        d={`M ${x0} ${y0} C ${x0 + 85} ${y0}, ${x1 - 85} ${y1}, ${x1} ${y1}`}
                        fill="none"
                        stroke={isSel ? '#38bdf8' : '#f59e0b'}
                        strokeWidth={isSel ? 9 : 6}
                        strokeDasharray="12 6"
                        strokeLinecap="round"
                      />
                      <circle cx={x0} cy={y0} r={7} fill="#f59e0b" stroke="#020617" strokeWidth={2} />
                      <text
                        x={x0 + 12}
                        y={y0 - 8}
                        fill="#fbbf24"
                        fontSize="10"
                        fontWeight="800"
                        fontFamily="monospace"
                      >
                        WESEL RAMP GMR→LT.1 (KLIK / KLIK KANAN HAPUS)
                      </text>
                    </>
                  );
                })()}
              </g>
            )}

            {/* 4. PLATFORMS (PERON) */}
            {activePlatforms.map((plat, idx) => {
              const isSel =
                selectedItem?.kind === 'platform' &&
                selectedItem.deck === effectiveDeck &&
                selectedItem.index === idx;
              const halfLenRatio = platSpanRatio * (plat.lengthFactor ?? 0.9);
              const centerAlong = (plat.alongOffset ?? 0) * platSpanRatio;
              const x0 = toVduX(centerAlong - halfLenRatio);
              const x1 = toVduX(centerAlong + halfLenRatio);
              const h = Math.max(14, plat.widthFactor * effectiveSlotPitchY * 0.56);
              const cy = toVduY(plat.slotCenter);
              return (
                <g
                  key={plat.id}
                  className="vdu-clickable"
                  onPointerDown={(e) => {
                    if (e.button !== 0 || canvasMode !== 'select') return;
                    e.stopPropagation();
                    if (deleteMode) {
                      mutateActiveDeck((b) => {
                        b.platforms.splice(idx, 1);
                      });
                      return;
                    }
                    setSelectedEmplasemenItem({ kind: 'platform', deck: effectiveDeck, index: idx });
                    pushTrackEditorUndoSnapshot();
                    setDragState({ kind: 'platform_move', index: idx });
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    mutateActiveDeck((b) => {
                      b.platforms.splice(idx, 1);
                    });
                    if (isSel) setSelectedEmplasemenItem(null);
                  }}
                >
                  <rect
                    x={x0}
                    y={cy - h * 0.5}
                    width={Math.max(24, x1 - x0)}
                    height={h}
                    rx={4}
                    fill="url(#vduPlatHatch)"
                    stroke={isSel ? '#38bdf8' : '#b45309'}
                    strokeWidth={isSel ? 2.2 : 1.2}
                    strokeOpacity={isSel ? 1 : 0.72}
                  />
                  <text
                    x={(x0 + x1) * 0.5}
                    y={cy + 3.5}
                    fill={isSel ? '#7dd3fc' : '#fcd34d'}
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="monospace"
                    textAnchor="middle"
                    pointerEvents="none"
                  >
                    PERON {idx + 1} ({plat.kind === 'island' ? 'PULAU' : 'SISI'})
                    {plat.servesTracks.length > 0
                      ? ` · ${plat.servesTracks.map((n) => `J${n}`).join('/')}`
                      : ''}
                  </text>
                  {/* Resize handles on selected platform */}
                  {isSel && (
                    <>
                      <rect
                        x={x0 - 5}
                        y={cy - h * 0.55}
                        width={10}
                        height={h * 1.1}
                        rx={2}
                        fill="#38bdf8"
                        stroke="#020617"
                        strokeWidth={1.5}
                        style={{ cursor: 'ew-resize' }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          pushTrackEditorUndoSnapshot();
                          setDragState({ kind: 'platform_resize', index: idx, edge: 'left' });
                        }}
                      />
                      <rect
                        x={x1 - 5}
                        y={cy - h * 0.55}
                        width={10}
                        height={h * 1.1}
                        rx={2}
                        fill="#38bdf8"
                        stroke="#020617"
                        strokeWidth={1.5}
                        style={{ cursor: 'ew-resize' }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          pushTrackEditorUndoSnapshot();
                          setDragState({ kind: 'platform_resize', index: idx, edge: 'right' });
                        }}
                      />
                    </>
                  )}
                </g>
              );
            })}

            {/* 5. DIAGONAL VDU WESELS / TURNOUTS (DRAWN BEFORE TRACK BADGES, AUTHENTIC YELLOW/WHITE!) */}
            {resolvedWeselGeom.map((wg) => {
              const isSel =
                selectedItem?.kind === 'wesel' &&
                selectedItem.deck === effectiveDeck &&
                selectedItem.index === wg.index;
              const x1 = toVduX(wg.fromAlongRatio);
              const y1 = toVduY(wg.fromSlot);
              const x2 = toVduX(wg.toAlongRatio);
              const y2 = toVduY(wg.toSlot);
              const mx = (x1 + x2) * 0.5;
              const my = (y1 + y2) * 0.5;
              const isDepot =
                wg.wesel.kind === 'depot_lead' || wg.wesel.kind === 'balai_yasa_lead';
              const strokeCol = isSel
                ? '#38bdf8'
                : isDepot
                  ? '#38bdf8'
                  : 'url(#vduWeselStripe)';

              return (
                <g
                  key={`w_${wg.wesel.id}_${wg.index}`}
                  className="vdu-clickable"
                  onPointerDown={(e) => {
                    if (e.button !== 0 || canvasMode !== 'select') return;
                    e.stopPropagation();
                    if (deleteMode) {
                      mutateActiveDeck((b) => {
                        b.wesels.splice(wg.index, 1);
                      });
                      return;
                    }
                    setSelectedEmplasemenItem({ kind: 'wesel', deck: effectiveDeck, index: wg.index });
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    mutateActiveDeck((b) => {
                      b.wesels.splice(wg.index, 1);
                    });
                    if (isSel) setSelectedEmplasemenItem(null);
                  }}
                >
                  {/* Generous transparent hit line */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="transparent"
                    strokeWidth={18}
                  />
                  {/* Dark outer casing */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#020617"
                    strokeWidth={11}
                    strokeLinecap="butt"
                  />
                  {/* Diagonal VDU turnout bar */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={strokeCol}
                    strokeWidth={isSel ? 8.5 : 7}
                    strokeLinecap="butt"
                  />
                  {/* Turnout yellow point markers at frog/switch */}
                  <circle cx={x1} cy={y1} r={3.8} fill="#facc15" />
                  <circle cx={x2} cy={y2} r={3.8} fill="#facc15" />

                  {/* Authentic KAI VDU Blue Square Wesel Indicator Box */}
                  <g transform={`translate(${mx - 11}, ${my - 11})`}>
                    <rect
                      x={0}
                      y={0}
                      width={22}
                      height={16}
                      rx={2}
                      fill={isSel ? '#0284c7' : '#1d4ed8'}
                      stroke={isSel ? '#7dd3fc' : '#60a5fa'}
                      strokeWidth={1.3}
                    />
                    <text
                      x={11}
                      y={11}
                      fill="#ffffff"
                      fontSize="8.5"
                      fontWeight="800"
                      fontFamily="monospace"
                      textAnchor="middle"
                    >
                      {wg.wesel.id}
                    </text>
                  </g>

                  {/* Draggable Endpoint Handles A (Orange) & B (Cyan) when selected */}
                  {isSel && (
                    <>
                      <g
                        style={{ cursor: 'grab' }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          pushTrackEditorUndoSnapshot();
                          setDragState({ kind: 'wesel_endpoint', index: wg.index, endPart: 'from' });
                        }}
                      >
                        <circle cx={x1} cy={y1} r={10} fill="#f97316" fillOpacity={0.28} />
                        <circle cx={x1} cy={y1} r={6.5} fill="#f97316" stroke="#ffffff" strokeWidth={2} />
                        <text x={x1} y={y1 + 3} fill="#fff" fontSize="8" fontWeight="900" textAnchor="middle">
                          A
                        </text>
                      </g>
                      <g
                        style={{ cursor: 'grab' }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          pushTrackEditorUndoSnapshot();
                          setDragState({ kind: 'wesel_endpoint', index: wg.index, endPart: 'to' });
                        }}
                      >
                        <circle cx={x2} cy={y2} r={10} fill="#22d3ee" fillOpacity={0.28} />
                        <circle cx={x2} cy={y2} r={6.5} fill="#06b6d4" stroke="#ffffff" strokeWidth={2} />
                        <text x={x2} y={y2 + 3} fill="#020617" fontSize="8" fontWeight="900" textAnchor="middle">
                          B
                        </text>
                      </g>
                    </>
                  )}
                </g>
              );
            })}

            {/* 6. HORIZONTAL VDU TRACK CIRCUITS (JALUR) */}
            {resolvedTrackRanges.map((tr) => {
              const { track, index, leftRatio, rightRatio } = tr;
              const isSel =
                selectedItem?.kind === 'track' &&
                selectedItem.deck === effectiveDeck &&
                selectedItem.index === index;
              const y = toVduY(track.slotIndex);
              const x0 = toVduX(leftRatio);
              const x1 = toVduX(rightRatio);

              const isPolicyPref =
                highlightedRule &&
                track.trackNo !== undefined &&
                highlightedRule.preferredTracks.includes(track.trackNo);
              const isPolicyForb =
                highlightedRule &&
                track.trackNo !== undefined &&
                (highlightedRule.forbiddenTracks ?? []).includes(track.trackNo);

              const trackColor = isSel
                ? '#38bdf8'
                : isPolicyPref
                  ? '#22c55e'
                  : isPolicyForb
                    ? '#ef4444'
                    : track.role === 'depot_siding'
                      ? '#38bdf8'
                      : track.role === 'balai_yasa_siding'
                        ? '#fb923c'
                        : track.role === 'freight_siding'
                          ? '#f59e0b'
                          : track.role === 'dead_end'
                            ? '#cbd5e1'
                            : '#e2e8f0';

              const isDeadLeft =
                (track.role === 'dead_end' ||
                  track.role === 'depot_siding' ||
                  track.role === 'balai_yasa_siding') &&
                track.connectsAt === 'right';
              const isDeadRight =
                (track.role === 'dead_end' ||
                  track.role === 'depot_siding' ||
                  track.role === 'balai_yasa_siding') &&
                track.connectsAt === 'left';

              const showEndpoints =
                canvasMode === 'place_wesel' || dragState?.kind === 'wesel_endpoint' || isSel;
              const circuitNo = track.trackNo !== undefined ? `${track.trackNo * 10 + 1}T` : track.label;

              return (
                <g
                  key={`trk_${track.label}_${index}`}
                  className="vdu-clickable"
                  onPointerDown={(e) => {
                    if (e.button !== 0 || canvasMode !== 'select') return;
                    e.stopPropagation();
                    if (deleteMode) {
                      if (activeTracks.length <= 1) return;
                      mutateActiveDeck((b) => {
                        const rem = b.tracks[index];
                        b.tracks.splice(index, 1);
                        if (rem) {
                          b.wesels = b.wesels.filter(
                            (w) =>
                              Math.abs(w.fromSlot - rem.slotIndex) > 0.04 &&
                              Math.abs(w.toSlot - rem.slotIndex) > 0.04
                          );
                        }
                      });
                      return;
                    }
                    setSelectedEmplasemenItem({ kind: 'track', deck: effectiveDeck, index });
                    pushTrackEditorUndoSnapshot();
                    setDragState({ kind: 'track', index });
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (activeTracks.length <= 1) return;
                    mutateActiveDeck((b) => {
                      const rem = b.tracks[index];
                      b.tracks.splice(index, 1);
                      if (rem) {
                        b.wesels = b.wesels.filter(
                          (w) =>
                            Math.abs(w.fromSlot - rem.slotIndex) > 0.04 &&
                            Math.abs(w.toSlot - rem.slotIndex) > 0.04
                        );
                      }
                    });
                    if (isSel) setSelectedEmplasemenItem(null);
                  }}
                >
                  {/* Wide hit zone */}
                  <line x1={x0} y1={y} x2={x1} y2={y} stroke="transparent" strokeWidth={20} />

                  {/* Policy glow halo */}
                  {(isPolicyPref || isPolicyForb || isSel) && (
                    <line
                      x1={x0}
                      y1={y}
                      x2={x1}
                      y2={y}
                      stroke={trackColor}
                      strokeOpacity={0.28}
                      strokeWidth={16}
                      strokeLinecap="round"
                    />
                  )}

                  {/* Authentic thick VDU track circuit bar */}
                  <line
                    x1={x0}
                    y1={y}
                    x2={x1}
                    y2={y}
                    stroke={trackColor}
                    strokeWidth={track.role === 'mainline' ? 8 : 6.5}
                    strokeLinecap="butt"
                  />

                  {/* Subtle dark insulation joints (track circuit blocks) */}
                  {[-0.42, 0.42].map((joint) => {
                    const jx = toVduX(joint * platSpanRatio);
                    if (jx <= x0 + 28 || jx >= x1 - 28) return null;
                    return (
                      <line
                        key={joint}
                        x1={jx}
                        y1={y - 5}
                        x2={jx}
                        y2={y + 5}
                        stroke="#020617"
                        strokeWidth={3}
                      />
                    );
                  })}

                  {/* Red buffer stop bars for dead-end / depot sidings */}
                  {isDeadLeft && (
                    <path
                      d={`M ${x0 - 2} ${y - 10} L ${x0 - 2} ${y + 10} M ${x0 - 2} ${y - 10} L ${x0 + 6} ${y - 10} M ${x0 - 2} ${y + 10} L ${x0 + 6} ${y + 10}`}
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth={3}
                    />
                  )}
                  {isDeadRight && (
                    <path
                      d={`M ${x1 + 2} ${y - 10} L ${x1 + 2} ${y + 10} M ${x1 + 2} ${y - 10} L ${x1 - 6} ${y - 10} M ${x1 + 2} ${y + 10} L ${x1 - 6} ${y + 10}`}
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth={3}
                    />
                  )}

                  {/* Authentic KAI VDU Track Number Box centered on track (dark red frame + crisp white Roman numeral!) */}
                  <g transform={`translate(${VDU_VIEW_W * 0.5}, ${y})`}>
                    <rect
                      x={-16}
                      y={-11}
                      width={32}
                      height={22}
                      rx={2}
                      fill={isSel ? '#0c4a6e' : '#1f0b12'}
                      stroke={isSel ? '#38bdf8' : isPolicyPref ? '#22c55e' : '#dc2626'}
                      strokeWidth={1.8}
                    />
                    <text
                      x={0}
                      y={4}
                      fill="#f8fafc"
                      fontSize="11.5"
                      fontWeight="900"
                      fontFamily="monospace"
                      textAnchor="middle"
                    >
                      {track.label}
                    </text>
                    <text
                      x={0}
                      y={22}
                      fill="#94a3b8"
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="monospace"
                      textAnchor="middle"
                    >
                      {circuitNo}
                    </text>
                  </g>

                  {/* Allowed service badge when customized */}
                  {track.allowedServices && track.allowedServices.length < 3 && (
                    <text
                      x={VDU_VIEW_W * 0.5 + 26}
                      y={y - 9}
                      fill="#38bdf8"
                      fontSize="8.5"
                      fontWeight="800"
                      fontFamily="monospace"
                    >
                      {track.allowedServices.length === 0
                        ? 'TUTUP'
                        : track.allowedServices
                            .map((s) => SERVICE_META.find((m) => m.id === s)?.short ?? s)
                            .join('/')}
                    </text>
                  )}

                  {/* Endpoint Snap Rings (highlighted when placing or dragging wesels!) */}
                  {showEndpoints && (
                    <>
                      <circle
                        cx={x0}
                        cy={y}
                        r={5}
                        fill="#020617"
                        stroke="#22d3ee"
                        strokeWidth={1.8}
                        pointerEvents="none"
                      />
                      <circle
                        cx={x1}
                        cy={y}
                        r={5}
                        fill="#020617"
                        stroke="#22d3ee"
                        strokeWidth={1.8}
                        pointerEvents="none"
                      />
                    </>
                  )}
                </g>
              );
            })}

            {/* 7. STANDARD AUTO VDU SIGNAL HEADS (AUTHENTIC KAI VDU LAMP SYMBOLS!) */}
            {activeDeckSignals.map((sig) => {
              const sx = toVduX(clamp(sig.local.along / activeOuterHalf, -1.02, 1.02));
              const sy = toVduY(sig.local.across / activeLanePitch);
              const above = sig.facingSign >= 0 ? -16 : 16;
              const isHome = sig.kind === 'home';
              return (
                <g key={`asig_${sig.id}`} pointerEvents="none" opacity={0.9}>
                  <line x1={sx} y1={sy + (above < 0 ? -4 : 4)} x2={sx} y2={sy + above} stroke="#94a3b8" strokeWidth={1.5} />
                  <rect
                    x={sx - 12}
                    y={sy + above - 6}
                    width={24}
                    height={12}
                    rx={6}
                    fill="#0f172a"
                    stroke="#cbd5e1"
                    strokeWidth={1.2}
                  />
                  <circle cx={sx - 5} cy={sy + above} r={3.2} fill={isHome ? '#ef4444' : '#22c55e'} />
                  <circle cx={sx + 5} cy={sy + above} r={3.2} fill={isHome ? '#facc15' : '#ef4444'} opacity={0.45} />
                  <text
                    x={sx}
                    y={sy + above + (above < 0 ? -10 : 17)}
                    fill="#cbd5e1"
                    fontSize="8.5"
                    fontWeight="700"
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    {sig.label}
                  </text>
                </g>
              );
            })}

            {/* 8. CUSTOM INTERACTIVE VDU SIGNALS (CLICKABLE, DRAGGABLE, DELETABLE!) */}
            {activeSignals.map((sig, idx) => {
              const isSel =
                selectedItem?.kind === 'signal' &&
                selectedItem.deck === effectiveDeck &&
                selectedItem.index === idx;
              const sx = toVduX(clamp(sig.alongRatio * platSpanRatio, -1.04, 1.04));
              const sy = toVduY(sig.acrossSlot);
              const above = sig.facingSign >= 0 ? -18 : 18;
              return (
                <g
                  key={sig.id}
                  className="vdu-clickable"
                  onPointerDown={(e) => {
                    if (e.button !== 0 || canvasMode !== 'select') return;
                    e.stopPropagation();
                    if (deleteMode) {
                      mutateActiveDeck((b) => {
                        b.signals.splice(idx, 1);
                      });
                      return;
                    }
                    setSelectedEmplasemenItem({ kind: 'signal', deck: effectiveDeck, index: idx });
                    pushTrackEditorUndoSnapshot();
                    setDragState({ kind: 'signal', index: idx });
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    mutateActiveDeck((b) => {
                      b.signals.splice(idx, 1);
                    });
                    if (isSel) setSelectedEmplasemenItem(null);
                  }}
                >
                  <line x1={sx} y1={sy} x2={sx} y2={sy + above} stroke="#38bdf8" strokeWidth={2} />
                  <rect
                    x={sx - 15}
                    y={sy + above - 7}
                    width={30}
                    height={14}
                    rx={7}
                    fill="#0f172a"
                    stroke={isSel ? '#38bdf8' : '#facc15'}
                    strokeWidth={isSel ? 2.2 : 1.5}
                  />
                  <circle
                    cx={sx - 6}
                    cy={sy + above}
                    r={3.5}
                    fill={sig.kind === 'home' ? '#ef4444' : sig.kind === 'shunt' ? '#f8fafc' : '#22c55e'}
                  />
                  <circle cx={sx + 6} cy={sy + above} r={3.5} fill="#facc15" />
                  <text
                    x={sx}
                    y={sy + above + (above < 0 ? -11 : 18)}
                    fill={isSel ? '#7dd3fc' : '#fde047'}
                    fontSize="9.5"
                    fontWeight="800"
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    {sig.label}
                  </text>
                </g>
              );
            })}

            {/* 9. NEIGHBOR CORRIDOR ARROW GATES (LEFT & RIGHT EDGES, JUST LIKE KAI VDU!) */}
            {neighborGates.left.map((gate, i) => {
              const gx = toVduX(-1.14);
              const gy = toVduY(clamp(gate.slot, slotBounds.minSlot, slotBounds.maxSlot)) + i * 28 - (neighborGates.left.length - 1) * 14;
              return (
                <g
                  key={`gl_${gate.segId}`}
                  className="vdu-clickable"
                  transform={`translate(${gx}, ${gy})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openStationVdu(gate.stationId);
                  }}
                >
                  <rect x={-30} y={-13} width={28} height={26} rx={3} fill="#0f172a" stroke="#64748b" strokeWidth={1.3} />
                  <polygon points="-10,-6 -22,0 -10,6" fill="#cbd5e1" />
                  <text x={-16} y={-18} fill="#e2e8f0" fontSize="10" fontWeight="800" fontFamily="monospace" textAnchor="middle">
                    {gate.code}
                  </text>
                  <text x={-16} y={24} fill="#64748b" fontSize="8" fontFamily="monospace" textAnchor="middle">
                    {gate.isDouble ? '2T' : '1T'}{gate.isElec ? '⚡' : ''}
                  </text>
                </g>
              );
            })}
            {neighborGates.right.map((gate, i) => {
              const gx = toVduX(1.14);
              const gy = toVduY(clamp(gate.slot, slotBounds.minSlot, slotBounds.maxSlot)) + i * 28 - (neighborGates.right.length - 1) * 14;
              return (
                <g
                  key={`gr_${gate.segId}`}
                  className="vdu-clickable"
                  transform={`translate(${gx}, ${gy})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openStationVdu(gate.stationId);
                  }}
                >
                  <rect x={2} y={-13} width={28} height={26} rx={3} fill="#0f172a" stroke="#64748b" strokeWidth={1.3} />
                  <polygon points="10,-6 22,0 10,6" fill="#cbd5e1" />
                  <text x={16} y={-18} fill="#e2e8f0" fontSize="10" fontWeight="800" fontFamily="monospace" textAnchor="middle">
                    {gate.code}
                  </text>
                  <text x={16} y={24} fill="#64748b" fontSize="8" fontFamily="monospace" textAnchor="middle">
                    {gate.isDouble ? '2T' : '1T'}{gate.isElec ? '⚡' : ''}
                  </text>
                </g>
              );
            })}

            {/* 10. LIVE PLACEMENT & 2-STEP WESEL PICK/SNAP PREVIEW */}
            {hoverSnap && canvasMode !== 'select' && !deleteMode && (
              <g pointerEvents="none">
                {/* Live Wesel Step 2 Diagonal Preview */}
                {canvasMode === 'place_wesel' && weselDraft && (
                  <>
                    {(() => {
                      const ax = toVduX(weselDraft.fromAlongRatio);
                      const ay = toVduY(weselDraft.fromSlot);
                      const bx = toVduX(hoverSnap.alongRatio);
                      const by = toVduY(hoverSnap.slot);
                      const isScissor = ed.emplasemenWeselKind === 'scissor';
                      const valid =
                        Math.abs(weselDraft.fromSlot - hoverSnap.slot) >= 0.08 ||
                        Math.abs(weselDraft.fromAlongRatio - hoverSnap.alongRatio) >= 0.08;
                      const col = !valid ? '#ef4444' : isScissor ? '#f59e0b' : '#22d3ee';
                      return (
                        <>
                          <line
                            x1={ax}
                            y1={ay}
                            x2={bx}
                            y2={by}
                            stroke={col}
                            strokeWidth={7}
                            strokeDasharray="10 6"
                          />
                          {isScissor && (
                            <line
                              x1={ax}
                              y1={by}
                              x2={bx}
                              y2={ay}
                              stroke={col}
                              strokeWidth={6}
                              strokeDasharray="10 6"
                              opacity={0.85}
                            />
                          )}
                          <circle cx={ax} cy={ay} r={9} fill="#f97316" fillOpacity={0.35} />
                          <circle cx={ax} cy={ay} r={5.5} fill="#f97316" stroke="#fff" strokeWidth={1.8} />
                        </>
                      );
                    })()}
                  </>
                )}

                {/* Live Track Preview */}
                {canvasMode === 'place_track' && (
                  <line
                    x1={toVduX(-platSpanRatio)}
                    y1={toVduY(hoverSnap.slot)}
                    x2={toVduX(platSpanRatio)}
                    y2={toVduY(hoverSnap.slot)}
                    stroke="#38bdf8"
                    strokeWidth={7}
                    strokeDasharray="12 6"
                    opacity={0.75}
                  />
                )}

                {/* Live Platform Preview */}
                {canvasMode === 'place_platform' && (
                  <rect
                    x={toVduX(hoverSnap.alongRatio - platSpanRatio * 0.7)}
                    y={toVduY(hoverSnap.slot) - 11}
                    width={Math.abs(toVduX(platSpanRatio * 0.7) - toVduX(-platSpanRatio * 0.7))}
                    height={22}
                    rx={4}
                    fill="#f59e0b"
                    fillOpacity={0.22}
                    stroke="#facc15"
                    strokeWidth={1.6}
                    strokeDasharray="6 4"
                  />
                )}

                {/* Magnetic Snap Cursor Ring + Coordinate Readout */}
                <g transform={`translate(${toVduX(hoverSnap.alongRatio)}, ${toVduY(hoverSnap.slot)})`}>
                  <circle
                    cx={0}
                    cy={0}
                    r={hoverSnap.snappedTo === 'endpoint' ? 11 : 8}
                    fill={hoverSnap.snappedTo === 'endpoint' ? '#22d3ee' : '#f59e0b'}
                    fillOpacity={0.22}
                    stroke={hoverSnap.snappedTo === 'endpoint' ? '#22d3ee' : '#facc15'}
                    strokeWidth={1.8}
                  />
                  <circle cx={0} cy={0} r={3.5} fill="#ffffff" />
                  <rect x={12} y={-22} width={145} height={18} rx={3} fill="#0f172a" stroke="#334155" strokeWidth={1} />
                  <text x={18} y={-10} fill="#e2e8f0" fontSize="9" fontFamily="monospace" fontWeight="700">
                    {hoverSnap.snappedTo === 'endpoint'
                      ? `SNAP UJUNG ${hoverSnap.trackLabel ?? ''}`
                      : hoverSnap.trackLabel
                        ? `JALUR ${hoverSnap.trackLabel} (${hoverSnap.alongRatio.toFixed(2)})`
                        : `GRID S:${hoverSnap.slot.toFixed(1)} X:${hoverSnap.alongRatio.toFixed(2)}`}
                  </text>
                </g>
              </g>
            )}
          </svg>

          {/* Floating Bottom Inspector for Selected VDU Element */}
          {renderSelectedBottomInspector()}
        </div>

        {/* OPTIONAL COLLAPSIBLE RIGHT DRAWER (POLICY / DEPO / INFO STASIUN) */}
        {vduPanel !== 'none' && (
          <aside className="vdu-side-drawer">
            <div className="vdu-drawer-head">
              <strong>
                {vduPanel === 'policy'
                  ? `Policy Stasiun & Jalur (${allPassengerTrackNos.length}J)`
                  : vduPanel === 'depo'
                    ? 'Depo, Hanggar & Multi-Level'
                    : 'Info & Pengaturan Stasiun'}
              </strong>
              <button
                type="button"
                className="vdu-icon-key"
                onClick={() => setVduPanel('none')}
                title="Tutup panel samping"
              >
                <X size={13} />
              </button>
            </div>

            <div className="vdu-drawer-body">
              {/* DRAWER: POLICY (LAYER 2 + LAYER 3) */}
              {vduPanel === 'policy' && (
                <div className="te-tab-body">
                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">
                        <Shield size={13} /> Layer 2: Akses &amp; Berhenti Stasiun
                      </span>
                    </div>
                    <div className="te-card-body">
                      <div className="te-preset-row">
                        <button
                          type="button"
                          className="te-chip"
                          onClick={() =>
                            setStationPolicy({
                              allowedPassThrough: ['intercity', 'commuter', 'freight'],
                              allowedStopping: ['intercity', 'commuter', 'freight'],
                            })
                          }
                        >
                          Semua KA
                        </button>
                        <button
                          type="button"
                          className="te-chip"
                          onClick={() =>
                            setStationPolicy({
                              allowedPassThrough: ['intercity', 'commuter', 'freight'],
                              allowedStopping: ['commuter'],
                            })
                          }
                        >
                          Stop KRL Saja
                        </button>
                        <button
                          type="button"
                          className="te-chip"
                          onClick={() =>
                            setStationPolicy({
                              allowedPassThrough: ['intercity', 'freight'],
                              allowedStopping: ['intercity', 'freight'],
                            })
                          }
                        >
                          Tanpa KRL
                        </button>
                        <button
                          type="button"
                          className="te-chip"
                          onClick={() =>
                            setStationPolicy({
                              allowedPassThrough: ['intercity', 'commuter', 'freight'],
                              allowedStopping: [],
                            })
                          }
                        >
                          Melintas (LS)
                        </button>
                      </div>
                      <div className="te-policy-matrix">
                        <div className="te-policy-head">
                          <span>Jenis KA</span>
                          <span>Melintas</span>
                          <span>Berhenti</span>
                        </div>
                        {SERVICE_META.map((svc) => (
                          <div key={svc.id} className="te-policy-row">
                            <span>{svc.label}</span>
                            <input
                              type="checkbox"
                              checked={effectivePolicy.allowedPassThrough.includes(svc.id)}
                              onChange={() => toggleStationService('allowedPassThrough', svc.id)}
                            />
                            <input
                              type="checkbox"
                              checked={effectivePolicy.allowedStopping.includes(svc.id)}
                              onChange={() => toggleStationService('allowedStopping', svc.id)}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">
                        Layer 3: Prioritas Jalur ({allPassengerTrackNos.length}J)
                      </span>
                      <button type="button" className="te-mini-btn" onClick={addNewRoutingRule}>
                        <Plus size={12} /> Rule
                      </button>
                    </div>
                    <div className="te-card-body">
                      {activeRules.length === 0 ? (
                        <div className="te-empty-hint">
                          Belum ada aturan jalur. Klik <b>+ Rule</b> lalu klik ikon mata untuk
                          menyorot jalur hijau/merah langsung di layar VDU!
                        </div>
                      ) : (
                        <div className="te-rule-list">
                          {activeRules.map((rule, idx) => {
                            const isHi = highlightRuleId === rule.id;
                            return (
                              <div
                                key={rule.id}
                                className={`te-rule-card ${isHi ? 'is-highlighted' : ''}`}
                              >
                                <div className="te-rule-top">
                                  <input
                                    type="text"
                                    className="te-rule-label-input"
                                    value={rule.label}
                                    onChange={(e) => updateRule(rule.id, { label: e.target.value })}
                                  />
                                  <div className="te-rule-btns">
                                    <button
                                      type="button"
                                      className={`te-tiny-btn ${isHi ? 'active' : ''}`}
                                      title="Sorot jalur hijau/merah di layar VDU"
                                      onClick={() => setHighlightRuleId(isHi ? null : rule.id)}
                                    >
                                      <Eye size={11} />
                                    </button>
                                    <button
                                      type="button"
                                      className="te-tiny-btn"
                                      disabled={idx === 0}
                                      onClick={() => moveRule(idx, -1)}
                                    >
                                      <ArrowUp size={11} />
                                    </button>
                                    <button
                                      type="button"
                                      className="te-tiny-btn"
                                      disabled={idx === activeRules.length - 1}
                                      onClick={() => moveRule(idx, 1)}
                                    >
                                      <ArrowDown size={11} />
                                    </button>
                                    <button
                                      type="button"
                                      className="te-tiny-btn danger"
                                      onClick={() => deleteRule(rule.id)}
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  </div>
                                </div>
                                <div className="te-preset-row">
                                  {(
                                    [
                                      ['all', 'Semua'],
                                      ['intercity', 'KAJJ'],
                                      ['commuter', 'KRL'],
                                      ['freight', 'BRG'],
                                    ] as const
                                  ).map(([sv, lbl]) => (
                                    <button
                                      key={sv}
                                      type="button"
                                      className={`te-chip ${(rule.serviceType ?? 'all') === sv ? 'active' : ''}`}
                                      onClick={() => updateRule(rule.id, { serviceType: sv })}
                                    >
                                      {lbl}
                                    </button>
                                  ))}
                                  <span style={{ opacity: 0.35 }}>|</span>
                                  {(
                                    [
                                      ['any', 'Semua'],
                                      ['stopping', 'Stop'],
                                      ['pass_through', 'LS'],
                                    ] as const
                                  ).map(([sm, lbl]) => (
                                    <button
                                      key={sm}
                                      type="button"
                                      className={`te-chip ${(rule.stopMode ?? 'any') === sm ? 'active' : ''}`}
                                      onClick={() => updateRule(rule.id, { stopMode: sm })}
                                    >
                                      {lbl}
                                    </button>
                                  ))}
                                </div>
                                <div className="te-field-grid">
                                  <label className="te-field">
                                    <span>Dari/Ke Segmen</span>
                                    <select
                                      value={rule.segmentId ?? ''}
                                      onChange={(e) =>
                                        updateRule(rule.id, {
                                          segmentId: e.target.value || undefined,
                                        })
                                      }
                                    >
                                      <option value="">Semua Segmen</option>
                                      {incidentSegments.map((s) => (
                                        <option key={s.id} value={s.id}>
                                          {s.name}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <label className="te-field">
                                    <span>Tujuan Berikutnya</span>
                                    <select
                                      value={rule.nextStationId ?? ''}
                                      onChange={(e) =>
                                        updateRule(rule.id, {
                                          nextStationId: e.target.value || undefined,
                                        })
                                      }
                                    >
                                      <option value="">Semua Tujuan</option>
                                      {adjacentStations.map((st) => (
                                        <option key={st.id} value={st.id}>
                                          {st.code} ({st.name})
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                </div>
                                <div className="te-track-picker">
                                  <span className="te-mini-heading">
                                    Prioritas (Hijau): {rule.preferredTracks.join(' → ') || '-'}
                                  </span>
                                  {renderTrackPillGroup(rule.preferredTracks, 'pref', (tn) => {
                                    const active = rule.preferredTracks.includes(tn);
                                    const nextPref = active
                                      ? rule.preferredTracks.filter((x) => x !== tn)
                                      : [...rule.preferredTracks, tn];
                                    const nextForb = (rule.forbiddenTracks ?? []).filter(
                                      (x) => x !== tn
                                    );
                                    updateRule(rule.id, {
                                      preferredTracks: nextPref,
                                      forbiddenTracks: nextForb,
                                    });
                                  })}
                                </div>
                                <div className="te-track-picker">
                                  <span className="te-mini-heading">
                                    Terlarang (Merah): {(rule.forbiddenTracks ?? []).join(', ') || '-'}
                                  </span>
                                  {renderTrackPillGroup(rule.forbiddenTracks ?? [], 'forb', (tn) => {
                                    const curForb = rule.forbiddenTracks ?? [];
                                    const active = curForb.includes(tn);
                                    const nextForb = active
                                      ? curForb.filter((x) => x !== tn)
                                      : [...curForb, tn];
                                    const nextPref = rule.preferredTracks.filter((x) => x !== tn);
                                    updateRule(rule.id, {
                                      preferredTracks: nextPref,
                                      forbiddenTracks: nextForb,
                                    });
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* DRAWER: DEPO & MULTI-LEVEL */}
              {vduPanel === 'depo' && (
                <div className="te-tab-body">
                  {hasUpperDeck && resolvedLayout.upperDeck && (
                    <div className="te-card is-accent">
                      <div className="te-card-head">
                        <span className="te-card-title">
                          <Layers size={13} /> Lantai Koneksi Segmen
                        </span>
                      </div>
                      <div className="te-card-body">
                        {incidentSegments.map((seg) => {
                          const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
                          const otherCode = game.stations[otherId]?.code ?? otherId;
                          const upperSegIds = resolvedLayout.upperDeck?.segmentIds ?? [];
                          const isOnUpper = upperSegIds.includes(seg.id);
                          return (
                            <div key={seg.id} className="te-compact-row">
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#e2e8f0' }}>
                                ↔ {otherCode}
                              </span>
                              <div className="te-btn-group">
                                <button
                                  type="button"
                                  className={`te-chip ${!isOnUpper ? 'active' : ''}`}
                                  onClick={() =>
                                    mutateLayout((draft) => ({
                                      ...draft,
                                      upperDeck: {
                                        ...(draft.upperDeck ?? {}),
                                        segmentIds: upperSegIds.filter((x) => x !== seg.id),
                                      },
                                    }))
                                  }
                                >
                                  Lt. 1
                                </button>
                                <button
                                  type="button"
                                  className={`te-chip ${isOnUpper ? 'active' : ''}`}
                                  onClick={() =>
                                    mutateLayout((draft) => ({
                                      ...draft,
                                      upperDeck: {
                                        ...(draft.upperDeck ?? {}),
                                        segmentIds: Array.from(new Set([...upperSegIds, seg.id])),
                                      },
                                    }))
                                  }
                                >
                                  Lt. 2
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">
                        <Warehouse size={13} />{' '}
                        {station.isDepotOnly ? 'Depo Mandiri' : 'Fasilitas Depo'}
                      </span>
                      <label className="te-switch">
                        <input
                          type="checkbox"
                          checked={Boolean(station.hasDepot)}
                          onChange={(e) =>
                            syncDepotLayoutAndLeadTrack(station.id, {
                              disableDepot: !e.target.checked,
                            })
                          }
                        />
                        <span>{station.hasDepot ? 'Aktif' : 'Nonaktif'}</span>
                      </label>
                    </div>
                    {station.hasDepot && (
                      <div className="te-card-body">
                        {station.isDepotOnly && (
                          <div className="te-field">
                            <span>Jalur Utama Depo (Sinkron Jalur Akses)</span>
                            <div className="te-seg-control" style={{ gridTemplateColumns: '1fr 1fr' }}>
                              <button
                                type="button"
                                className={!depotMainlineIsDouble ? 'active' : ''}
                                onClick={() =>
                                  syncDepotLayoutAndLeadTrack(station.id, {
                                    depotMainlineMode: 'single',
                                    syncConnectedSegments: true,
                                  })
                                }
                              >
                                1 Single (L1)
                              </button>
                              <button
                                type="button"
                                className={depotMainlineIsDouble ? 'active' : ''}
                                onClick={() =>
                                  syncDepotLayoutAndLeadTrack(station.id, {
                                    depotMainlineMode: 'double',
                                    syncConnectedSegments: true,
                                  })
                                }
                              >
                                2 Double (L1–L2)
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="te-field">
                          <span>Jumlah Jalur Depo (otomatis + tangga wesel)</span>
                          <div className="te-stepper">
                            <button
                              type="button"
                              disabled={depotSidingCount <= 1}
                              onClick={() => {
                                const nextCnt = Math.max(1, depotSidingCount - 1);
                                syncDepotLayoutAndLeadTrack(station.id, {
                                  depotPatch: {
                                    sidingLabels: Array.from(
                                      { length: nextCnt },
                                      (_, i) => `D${i + 1}`
                                    ),
                                  },
                                });
                              }}
                            >
                              −
                            </button>
                            <span>
                              {depotSidingCount} Jalur (D1–D{depotSidingCount})
                            </span>
                            <button
                              type="button"
                              disabled={depotSidingCount >= 8}
                              onClick={() => {
                                const nextCnt = Math.min(8, depotSidingCount + 1);
                                syncDepotLayoutAndLeadTrack(station.id, {
                                  depotPatch: {
                                    sidingLabels: Array.from(
                                      { length: nextCnt },
                                      (_, i) => `D${i + 1}`
                                    ),
                                  },
                                });
                              }}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="te-field">
                          <span>Sisi Depo</span>
                          <div className="te-seg-control" style={{ gridTemplateColumns: '1fr 1fr' }}>
                            <button
                              type="button"
                              className={(currentDepot?.side ?? 'bottom') === 'top' ? 'active' : ''}
                              onClick={() =>
                                syncDepotLayoutAndLeadTrack(station.id, {
                                  depotPatch: { side: 'top' },
                                })
                              }
                            >
                              Atas / Utara
                            </button>
                            <button
                              type="button"
                              className={
                                (currentDepot?.side ?? 'bottom') === 'bottom' ? 'active' : ''
                              }
                              onClick={() =>
                                syncDepotLayoutAndLeadTrack(station.id, {
                                  depotPatch: { side: 'bottom' },
                                })
                              }
                            >
                              Bawah / Selatan
                            </button>
                          </div>
                        </div>

                        <div className="te-field">
                          <span>Ujung Sambung Tangga Wesel</span>
                          <div className="te-seg-control">
                            {(
                              [
                                ['left', 'Kiri'],
                                ['both', 'Tembus'],
                                ['right', 'Kanan'],
                              ] as const
                            ).map(([ce, lbl]) => (
                              <button
                                key={ce}
                                type="button"
                                className={(currentDepot?.connectEnd ?? 'right') === ce ? 'active' : ''}
                                onClick={() =>
                                  syncDepotLayoutAndLeadTrack(station.id, {
                                    depotPatch: { connectEnd: ce },
                                  })
                                }
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="te-check-row">
                          <label>
                            <input
                              type="checkbox"
                              checked={currentDepot?.hasShed ?? true}
                              onChange={(e) =>
                                syncDepotLayoutAndLeadTrack(station.id, {
                                  depotPatch: { hasShed: e.target.checked },
                                })
                              }
                            />
                            <span>Bangunan Hanggar / Los Depo</span>
                          </label>
                        </div>

                        <div className="te-action-row">
                          <button
                            type="button"
                            className="te-btn-primary"
                            onClick={() => {
                              closeStationVdu();
                              startDepotLeadTrackFrom(station.id);
                            }}
                          >
                            <Waypoints size={12} /> + Bangun Jalur ke Depo
                          </button>
                        </div>

                        {!station.isDepotOnly && (
                          <button
                            type="button"
                            className="te-btn-ghost"
                            onClick={() => detachDepotToStandaloneAction(station.id)}
                          >
                            <Move size={12} /> Pisahkan Jadi Depo Mandiri
                          </button>
                        )}

                        <div className="te-item-card">
                          <div className="te-mini-heading">
                            <ArrowRightLeft size={11} /> Pindahkan Depo &amp; Armada
                          </div>
                          <div className="te-action-row">
                            <select
                              style={{ flex: 1, minWidth: 0 }}
                              value={transferTargetId}
                              onChange={(e) => setTransferTargetId(e.target.value)}
                            >
                              <option value="">-- Pilih Stasiun Tujuan --</option>
                              {allStationsSorted
                                .filter((s) => s.id !== station.id && s.unlocked)
                                .map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name} ({s.code})
                                  </option>
                                ))}
                            </select>
                            <button
                              type="button"
                              className="te-mini-btn"
                              disabled={!transferTargetId}
                              onClick={() => {
                                if (!transferTargetId) return;
                                transferDepotToStation(station.id, transferTargetId);
                                setTransferTargetId('');
                              }}
                            >
                              Pindah
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* DRAWER: STATION INFO */}
              {vduPanel === 'station' && (
                <div className="te-tab-body">
                  <div className="te-card">
                    <div className="te-card-head">
                      <span className="te-card-title">Identitas &amp; Orientasi Peta</span>
                      {layoutOvr.angleDegOverride !== undefined && (
                        <button
                          type="button"
                          className="te-mini-btn"
                          onClick={() =>
                            mutateLayout((draft) => {
                              delete draft.angleDegOverride;
                              return draft;
                            })
                          }
                        >
                          Auto Sudut
                        </button>
                      )}
                    </div>
                    <div className="te-card-body">
                      <div className="te-field-grid">
                        <label className="te-field">
                          <span>Nama</span>
                          <input
                            type="text"
                            value={station.name}
                            onChange={(e) =>
                              updateStationOverride(station.id, { name: e.target.value }, false)
                            }
                          />
                        </label>
                        <label className="te-field">
                          <span>Kode</span>
                          <input
                            type="text"
                            maxLength={6}
                            value={station.code}
                            onChange={(e) =>
                              updateStationOverride(
                                station.id,
                                { code: e.target.value.toUpperCase() },
                                false
                              )
                            }
                          />
                        </label>
                      </div>

                      {!station.isDepotOnly && (
                        <div className="te-field">
                          <span>Kelas Stasiun</span>
                          <div className="te-seg-control">
                            {(
                              [
                                ['kecil', 'Kecil'],
                                ['menengah', 'Menengah'],
                                ['besar', 'Besar / Hub'],
                              ] as const
                            ).map(([cls, lbl]) => (
                              <button
                                key={cls}
                                type="button"
                                className={station.stationClass === cls ? 'active' : ''}
                                onClick={() =>
                                  updateStationOverride(station.id, { stationClass: cls }, true)
                                }
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <label className="te-field">
                        <span>
                          Sudut Koridor di Peta Iso:{' '}
                          {layoutOvr.angleDegOverride !== undefined
                            ? `${Math.round(layoutOvr.angleDegOverride)}°`
                            : 'Otomatis'}
                        </span>
                        <input
                          type="range"
                          min={-90}
                          max={90}
                          step={1}
                          value={layoutOvr.angleDegOverride ?? 0}
                          onChange={(e) =>
                            mutateLayout((draft) => ({
                              ...draft,
                              angleDegOverride: Number(e.target.value),
                            }))
                          }
                        />
                      </label>

                      {incidentSegments.length > 0 && (
                        <div className="te-throat-list">
                          <div className="te-mini-heading">
                            Segmen Terhubung — klik untuk edit kurva di peta
                          </div>
                          <div className="te-pill-wrap">
                            {incidentSegments.map((seg) => {
                              const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
                              const other = game.stations[otherId];
                              return (
                                <button
                                  key={seg.id}
                                  type="button"
                                  className="te-track-pill"
                                  onClick={() => {
                                    closeStationVdu();
                                    setTrackEditorTool('reshape');
                                    selectEditorSegment(seg.id);
                                  }}
                                >
                                  ↔ {other?.code ?? otherId} ({seg.isDoubleTrack ? '2T' : '1T'}
                                  {seg.isElectrified ? ' ⚡' : ''})
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="te-action-row">
                    <button
                      type="button"
                      className="te-btn-ghost"
                      onClick={() => resetStationToDefault(station.id)}
                    >
                      <RotateCcw size={12} /> Reset Stasiun
                    </button>
                    <button
                      type="button"
                      className="te-btn-danger"
                      onClick={() => {
                        closeStationVdu();
                        deleteCustomStation(station.id);
                      }}
                      title={
                        isCustomStation
                          ? 'Hapus stasiun/depo buatan ini'
                          : 'Hapus stasiun & segmen terkait'
                      }
                    >
                      <Trash2 size={12} /> Hapus
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* BOTTOM AUTHENTIC VDU STATUS BAR */}
      <footer className="vdu-bottombar">
        <div className="vdu-status-msg">{statusPrompt}</div>
        <div className="vdu-status-meta mono">
          {hoverSnap && (
            <span>
              SLOT {hoverSnap.slot.toFixed(1)} · POS {hoverSnap.alongRatio.toFixed(2)}
            </span>
          )}
          <span>Ctrl+Z Undo · Del Hapus · Esc Tutup VDU</span>
        </div>
      </footer>
    </div>
  );
}
