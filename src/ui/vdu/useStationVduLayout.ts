import { useCallback, useMemo } from 'react';
import {
  getActiveMapOverrides,
  type CustomEmplasemenPlatformSpec,
  type CustomEmplasemenSignalSpec,
  type CustomEmplasemenTrackSpec,
  type CustomEmplasemenWeselSpec,
  type CustomStationEmplasemenOverride,
} from '../../sim/mapOverrides';
import { getStationPlatformCount, isDoubleTrackStation } from '../../sim/engine';
import { getStationFreightTerminal } from '../../sim/freight';
import type { GameState, StationTrackRoutingRule } from '../../sim/types';
import { resolveStationLayoutConfig } from '../../game/stationLayoutConfig';
import { isStationTrackRole } from '../../sim/stationTrackRoles';
import {
  getCachedStationEmplasemen,
  type EmplasemenDeckFrame,
  type EmplasemenSignalHead,
  type EmplasemenTrackLane,
  type EmplasemenWesel,
} from '../../game/stationEmplasemen2D';
import { buildRelativeCorridorSequence } from '../../game/trackBuildGeometry';
import { VDU_HALF_SPAN_X, VDU_SLOT_PITCH_Y, VDU_VIEW_W, VDU_VIEW_H, clamp } from './vduModel';

/** Tata letak emplasemen yang sudah dihitung untuk digambar di layar VDU. */
export function useStationVduLayout(
  game: GameState | null,
  stationId: string,
  mapOverrideRev: number,
  activeDeck: 'ground' | 'upper',
  highlightRuleId: string | null,
) {
  const station = game?.stations[stationId];
  const incidentSegments = useMemo(() => {
    if (!game || !station) return [];
    return Object.values(game.segments).filter((seg) => seg.fromId === station.id || seg.toId === station.id);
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
  const effectiveDeck: 'ground' | 'upper' = hasUpperDeck && activeDeck === 'upper' ? 'upper' : 'ground';
  // Relative corridor station sequence centered on current station & active deck!
  const relativeSeq = useMemo(() => {
    if (!game || !station) return null;
    return buildRelativeCorridorSequence(game, station.id, effectiveDeck, 3);
  }, [game, station, effectiveDeck, mapOverrideRev]);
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
    return effectiveDeck === 'upper' && empLayout.upperDeck ? empLayout.upperDeck.signals : empLayout.signals;
  }, [empLayout, effectiveDeck]);
  const activeLanePitch = Math.max(
    0.24,
    effectiveDeck === 'upper' && empLayout?.upperDeck
      ? empLayout.upperDeck.lanePitch
      : (empLayout?.lanePitch ?? 0.36),
  );
  const activeOuterHalf = Math.max(0.24, activeDeckFrame?.outerThroatHalfLen ?? 1.1);
  const activePlatHalf = Math.max(0.18, activeDeckFrame?.platformHalfLen ?? 0.6);
  const groundTracks: CustomEmplasemenTrackSpec[] = useMemo(
    () => (resolvedLayout ? (layoutOvr.tracks ?? resolvedLayout.tracks.map((t) => ({ ...t }))) : []),
    [layoutOvr.tracks, resolvedLayout],
  );
  const groundPlatforms: CustomEmplasemenPlatformSpec[] = useMemo(
    () =>
      resolvedLayout
        ? (layoutOvr.platforms ??
          resolvedLayout.platforms.map((p) => ({ ...p, servesTracks: [...p.servesTracks] })))
        : [],
    [layoutOvr.platforms, resolvedLayout],
  );
  const groundWesels: CustomEmplasemenWeselSpec[] = useMemo(
    () => (resolvedLayout ? (layoutOvr.wesels ?? resolvedLayout.wesels.map((w) => ({ ...w }))) : []),
    [layoutOvr.wesels, resolvedLayout],
  );
  const groundSignals: CustomEmplasemenSignalSpec[] = layoutOvr.signals ?? [];
  const upperTracks: CustomEmplasemenTrackSpec[] = useMemo(
    () =>
      resolvedLayout?.upperDeck
        ? (layoutOvr.upperDeck?.tracks ?? resolvedLayout.upperDeck.tracks.map((t) => ({ ...t })))
        : [],
    [layoutOvr.upperDeck?.tracks, resolvedLayout],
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
    [layoutOvr.upperDeck?.platforms, resolvedLayout],
  );
  const upperWesels: CustomEmplasemenWeselSpec[] = useMemo(
    () =>
      resolvedLayout?.upperDeck
        ? (layoutOvr.upperDeck?.wesels ?? resolvedLayout.upperDeck.wesels.map((w) => ({ ...w })))
        : [],
    [layoutOvr.upperDeck?.wesels, resolvedLayout],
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
        .filter((t) => isStationTrackRole(t.role) && t.trackNo !== undefined)
        .map((t) => t.trackNo!)
        .sort((a, b) => a - b),
    [groundTracks],
  );
  const upperPassengerTrackNos = useMemo(
    () =>
      upperTracks
        .filter((t) => isStationTrackRole(t.role) && t.trackNo !== undefined)
        .map((t) => t.trackNo!)
        .sort((a, b) => a - b),
    [upperTracks],
  );
  const allPassengerTrackNos = useMemo(
    () => Array.from(new Set([...groundPassengerTrackNos, ...upperPassengerTrackNos])).sort((a, b) => a - b),
    [groundPassengerTrackNos, upperPassengerTrackNos],
  );
  const activeDeckPassengerTrackNos =
    effectiveDeck === 'upper' ? upperPassengerTrackNos : groundPassengerTrackNos;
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
    return {
      minSlot: Math.floor(minS) - 1,
      maxSlot: Math.ceil(maxS) + 1,
      midSlot: (minS + maxS) * 0.5,
    };
  }, [activeTracks, activePlatforms]);
  const effectiveSlotPitchY = useMemo(() => {
    const span = Math.max(4, slotBounds.maxSlot - slotBounds.minSlot);
    return Math.min(VDU_SLOT_PITCH_Y, Math.max(40, (VDU_VIEW_H - 125) / span));
  }, [slotBounds]);
  const toVduX = useCallback((alongRatio: number) => VDU_VIEW_W * 0.5 + alongRatio * VDU_HALF_SPAN_X, []);
  const toVduY = useCallback(
    (slot: number) => VDU_VIEW_H * 0.52 + (slot - slotBounds.midSlot) * effectiveSlotPitchY,
    [slotBounds.midSlot, effectiveSlotPitchY],
  );
  const fromVduX = useCallback((vx: number) => (vx - VDU_VIEW_W * 0.5) / VDU_HALF_SPAN_X, []);
  const fromVduY = useCallback(
    (vy: number) => slotBounds.midSlot + (vy - VDU_VIEW_H * 0.52) / effectiveSlotPitchY,
    [slotBounds.midSlot, effectiveSlotPitchY],
  );
  const platSpanRatio = clamp(activePlatHalf / activeOuterHalf, 0.36, 0.85);
  const resolvedTrackRanges = useMemo(() => {
    return activeTracks.map((trk, idx) => {
      const matchedLane: EmplasemenTrackLane | undefined = activeDeckFrame?.lanes.find(
        (l) => l.roman === trk.label || Math.abs(l.across / activeLanePitch - trk.slotIndex) < 0.08,
      );
      let leftRatio = -platSpanRatio;
      let rightRatio = platSpanRatio;
      if (trk.role === 'mainline') {
        leftRatio =
          activeDeckFrame?.isTerminus && activeDeckFrame.terminusDeadEnd === 'left' ? -platSpanRatio : -1.0;
        rightRatio =
          activeDeckFrame?.isTerminus && activeDeckFrame.terminusDeadEnd === 'right' ? platSpanRatio : 1.0;
      } else if (typeof trk.lengthFactor === 'number' && Number.isFinite(trk.lengthFactor)) {
        const hr = clamp(platSpanRatio * trk.lengthFactor, 0.18, 0.96);
        leftRatio = -hr;
        rightRatio = hr;
      } else if (matchedLane) {
        const laneHalfRatio = clamp(matchedLane.platformHalfLen / activeOuterHalf, 0.22, 0.96);
        leftRatio = -laneHalfRatio;
        rightRatio = laneHalfRatio;
      } else {
        const hr = clamp(platSpanRatio * (isStationTrackRole(trk.role) ? 0.88 : 0.72), 0.22, 0.92);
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
  }, [activeTracks, activeDeckFrame, activeLanePitch, activeOuterHalf, platSpanRatio]);
  const resolvedWeselGeom = useMemo(() => {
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
          toAlong = sign * (isScissor ? 0.8 : platSpanRatio);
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
  }, [activeWesels, activeDeckFrame, activeOuterHalf, platSpanRatio]);
  const neighborGates = useMemo(() => {
    const left: Array<{
      segId: string;
      code: string;
      stationId: string;
      slot: number;
      isDouble: boolean;
      isElec: boolean;
    }> = [];
    const right: Array<{
      segId: string;
      code: string;
      stationId: string;
      slot: number;
      isDouble: boolean;
      isElec: boolean;
    }> = [];
    if (!game || !station || !empLayout) return { left, right };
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
  const highlightedRule = useMemo(
    () => (highlightRuleId ? (activeRules.find((r) => r.id === highlightRuleId) ?? null) : null),
    [highlightRuleId, activeRules],
  );
  return {
    station,
    incidentSegments,
    adjacentStations,
    resolvedLayout,
    allStationsSorted,
    layoutOvr,
    isCustomStation,
    hasUpperDeck,
    effectiveDeck,
    relativeSeq,
    activeDeckFrame,
    activeDeckSignals,
    activeLanePitch,
    activeOuterHalf,
    activeTracks,
    activePlatforms,
    activeWesels,
    activeSignals,
    activeRules,
    groundPassengerTrackNos,
    upperPassengerTrackNos,
    allPassengerTrackNos,
    activeDeckPassengerTrackNos,
    slotBounds,
    effectiveSlotPitchY,
    toVduX,
    toVduY,
    fromVduX,
    fromVduY,
    platSpanRatio,
    resolvedTrackRanges,
    resolvedWeselGeom,
    neighborGates,
    highlightedRule,
  };
}

export type StationVduLayout = ReturnType<typeof useStationVduLayout>;
