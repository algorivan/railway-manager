import { type SetStateAction, type RefObject, type Dispatch, useCallback } from 'react';
import type {
  CustomEmplasemenPlatformSpec,
  CustomEmplasemenSignalSpec,
  CustomEmplasemenTrackSpec,
  CustomEmplasemenWeselSpec,
  CustomIntegratedDepotSpec,
  CustomStationEmplasemenOverride,
} from '../../sim/mapOverrides';
import { isStationTrackRole } from '../../sim/stationTrackRoles';
import {
  type SelectedEmplasemenItem,
  type EmplasemenWeselDraft,
  useGameStore,
} from '../../store/useGameStore';
import {
  VDU_VIEW_W,
  VDU_VIEW_H,
  type VduUnifiedTool,
  type VduSnapPoint,
  type VduDragState,
  clamp,
  toRomanShort,
} from './vduModel';
import type { StationLayoutConfig } from '../../game/stationLayoutConfig';
import type { Station } from '../../sim/types';
import type { PlacementOptions } from './usePlacementOptions';
import type { StationVduLayout } from './useStationVduLayout';
import { SnapGrid } from './SnapGrid';
import { DepotOutline } from './DepotOutline';
import { RampSchematic } from './RampSchematic';
import { VduPlatform } from './VduPlatform';
import { VduWesel } from './VduWesel';
import { VduTrack } from './VduTrack';
import { VduSignal } from './VduSignal';
import { NeighborGate } from './NeighborGate';
import { PlacementPreview } from './PlacementPreview';
import { VduItemInspector } from './VduItemInspector';

interface VduCanvasStageProps {
  layout: StationVduLayout;
  showGrid: boolean;
  selectedItem: SelectedEmplasemenItem | null;
  weselDraft: EmplasemenWeselDraft | null;
  svgRef: RefObject<SVGSVGElement | null>;
  vduTool: VduUnifiedTool;
  placement: PlacementOptions;
  hoverSnap: VduSnapPoint | null;
  setHoverSnap: Dispatch<SetStateAction<VduSnapPoint | null>>;
  dragState: VduDragState | null;
  setDragState: Dispatch<SetStateAction<VduDragState | null>>;
  station: Station;
  resolvedLayout: StationLayoutConfig;
  mutateLayout: (
    fn: (draft: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
    seedFromResolved?: boolean,
    pushUndo?: boolean,
  ) => void;
  mutateActiveDeck: (
    mutator: (bucket: {
      tracks: CustomEmplasemenTrackSpec[];
      platforms: CustomEmplasemenPlatformSpec[];
      wesels: CustomEmplasemenWeselSpec[];
      signals: CustomEmplasemenSignalSpec[];
    }) => void,
    pushUndo?: boolean,
  ) => void;
  deleteSelectedItem: () => void;
  currentDepot: CustomIntegratedDepotSpec | null;
  depotSidingCount: number;
  isManggaraiRampActive: boolean;
  gridSlots: number[];
  zoom: number;
  setPan: Dispatch<SetStateAction<{ x: number; y: number }>>;
  pan: { x: number; y: number };
  setZoom: Dispatch<SetStateAction<number>>;
}

/** Kanvas SVG emplasemen beserta geser, zoom, dan pasang elemen. */
export function VduCanvasStage({
  layout,
  showGrid,
  selectedItem,
  weselDraft,
  svgRef,
  vduTool,
  placement,
  hoverSnap,
  setHoverSnap,
  dragState,
  setDragState,
  station,
  resolvedLayout,
  mutateLayout,
  mutateActiveDeck,
  deleteSelectedItem,
  currentDepot,
  depotSidingCount,
  isManggaraiRampActive,
  gridSlots,
  zoom,
  setPan,
  pan,
  setZoom,
}: VduCanvasStageProps) {
  const {
    hasUpperDeck,
    effectiveDeck,
    activeDeckSignals,
    activeLanePitch,
    activeOuterHalf,
    activePlatforms,
    activeSignals,
    allPassengerTrackNos,
    slotBounds,
    effectiveSlotPitchY,
    toVduX,
    toVduY,
    platSpanRatio,
    resolvedTrackRanges,
    resolvedWeselGeom,
    neighborGates,
    fromVduX,
    fromVduY,
    activeDeckFrame,
  } = layout;
  const ed = useGameStore((s) => s.trackEditor);
  const openStationVdu = useGameStore((s) => s.openStationVdu);
  const setWeselDraft = useGameStore((s) => s.setWeselDraft);
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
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
      const scale = Math.min(rect.width / vbW, rect.height / vbH);
      const renderedW = vbW * scale;
      const renderedH = vbH * scale;
      const offX = (rect.width - renderedW) * 0.5;
      const offY = (rect.height - renderedH) * 0.5;
      const vx = vbX + (clientX - rect.left - offX) / scale;
      const vy = vbY + (clientY - rect.top - offY) / scale;
      return { vx, vy };
    },
    [zoom, pan],
  );
  const resolveVduSnap = useCallback(
    (vx: number, vy: number, preferTrack = true): VduSnapPoint => {
      const rawAlong = clamp(fromVduX(vx), -1.0, 1.0);
      const rawSlot = fromVduY(vy);

      // 1. Magnetic snap to any Track Endpoint within 22 SVG px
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
            clamp(snappedAlong, bestTrack.leftRatio, bestTrack.rightRatio).toFixed(2),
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

      const snappedSlot = Number((Math.round(rawSlot * 2) / 2).toFixed(2));
      return {
        slot: clamp(snappedSlot, slotBounds.minSlot - 1, slotBounds.maxSlot + 1),
        alongRatio: snappedAlong,
        snappedTo: 'grid',
        endHint: snappedAlong >= 0 ? 'right' : 'left',
      };
    },
    [fromVduX, fromVduY, toVduX, toVduY, resolvedTrackRanges, effectiveSlotPitchY, zoom, slotBounds],
  );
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
      vduTool === 'place_wesel' ||
      vduTool === 'place_signal' ||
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
    } else if (dragState.kind === 'track_move') {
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
    } else if (dragState.kind === 'track_resize') {
      const rawHalfRatio = Math.abs(fromVduX(pt.vx));
      const nextLenFactor = Number(
        clamp(Math.round((rawHalfRatio / platSpanRatio) * 20) / 20, 0.35, 1.45).toFixed(2),
      );
      mutateActiveDeck((b) => {
        const trk = b.tracks[dragState.index];
        if (!trk || trk.role === 'mainline') return;
        trk.lengthFactor = nextLenFactor;
      }, false);
    } else if (dragState.kind === 'platform_move') {
      const nextSlot = Number((Math.round(fromVduY(pt.vy) * 2) / 2).toFixed(2));
      const nextOffset = Number(
        clamp(Math.round((fromVduX(pt.vx) / platSpanRatio) * 10) / 10, -0.75, 0.75).toFixed(2),
      );
      mutateActiveDeck((b) => {
        const p = b.platforms[dragState.index];
        if (!p) return;
        p.slotCenter = nextSlot;
        p.alongOffset = nextOffset;
      }, false);
    } else if (dragState.kind === 'platform_resize') {
      mutateActiveDeck((b) => {
        const p = b.platforms[dragState.index];
        if (!p) return;
        const centerAlong = (p.alongOffset ?? 0) * platSpanRatio;
        const rawHalf = Math.abs(fromVduX(pt.vx) - centerAlong) / platSpanRatio;
        p.lengthFactor = Number(clamp(Math.round(rawHalf * 20) / 20, 0.35, 1.35).toFixed(2));
      }, false);
    } else if (dragState.kind === 'signal') {
      const sigAlongRatio = Number(
        clamp(Math.round((snap.alongRatio / platSpanRatio) * 10) / 10, -1.65, 1.65).toFixed(2),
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

    if (vduTool === 'place_track') {
      const snap = resolveVduSnap(pt.vx, pt.vy, false);
      const role = placement.newTrackRole;
      mutateActiveDeck((b) => {
        const existingMaxNo = b.tracks.reduce(
          (mx, t) => (typeof t.trackNo === 'number' && t.trackNo > mx ? t.trackNo : mx),
          effectiveDeck === 'upper' ? 6 : 0,
        );
        let slot = snap.slot;
        while (b.tracks.some((t) => Math.abs(t.slotIndex - slot) < 0.2)) {
          slot = Number((slot + (slot >= 0 ? 1 : -1)).toFixed(2));
        }
        const isPass = isStationTrackRole(role);
        const nextNo = isPass ? existingMaxNo + 1 : undefined;
        const label =
          role === 'depot_siding'
            ? `D${b.tracks.filter((t) => t.role === 'depot_siding').length + 1}`
            : role === 'freight_siding'
              ? `K${b.tracks.filter((t) => t.role === 'freight_siding').length + 1}`
              : role === 'balai_yasa_siding'
                ? `BY${b.tracks.filter((t) => t.role === 'balai_yasa_siding').length + 1}`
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
          connectsAt: role === 'mainline' ? 'both' : placement.newTrackConnectsAt,
          ...(role !== 'mainline' ? { lengthFactor: placement.newTrackLenFactor } : {}),
          ...(placement.newTrackServices.length < 3
            ? { allowedServices: [...placement.newTrackServices] }
            : {}),
        });
      });
      return;
    }

    if (vduTool === 'place_platform') {
      const snap = resolveVduSnap(pt.vx, pt.vy, false);
      const alongOffset = Number(
        clamp(Math.round((snap.alongRatio / platSpanRatio) * 10) / 10, -0.6, 0.6).toFixed(2),
      );
      mutateActiveDeck((b) => {
        const nearbyTrackNos = b.tracks
          .filter((t) => t.trackNo !== undefined && Math.abs(t.slotIndex - snap.slot) <= 0.85)
          .map((t) => t.trackNo!)
          .sort((a, c) => a - c);
        b.platforms.push({
          id: `PERON_${Date.now() % 100000}`,
          kind: ed.emplasemenPlatformKind,
          slotCenter: snap.slot,
          widthFactor: placement.newPlatWidthFactor,
          lengthFactor: placement.newPlatLenFactor,
          alongOffset,
          servesTracks: nearbyTrackNos,
        });
      });
      return;
    }

    if (vduTool === 'place_wesel') {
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
          fromLabel: snap.trackLabel ?? `S${snap.slot.toFixed(1)}`,
          fromWorld,
        });
        return;
      }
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
            },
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

    if (vduTool === 'place_signal') {
      const snap = resolveVduSnap(pt.vx, pt.vy, true);
      const alongRatio = Number(
        clamp(Math.round((snap.alongRatio / platSpanRatio) * 10) / 10, -1.65, 1.65).toFixed(2),
      );
      const kind = ed.emplasemenSignalKind;
      const prefix = kind === 'home' ? 'M' : kind === 'shunt' ? 'SL' : 'K';
      const suffix = placement.newSignalFacing >= 0 ? 'T' : 'B';
      mutateActiveDeck((b) => {
        const idxNo = b.signals.length + 1;
        b.signals.push({
          id: `CSIG_${Date.now() % 100000}`,
          label: `${prefix}${snap.trackNo ?? idxNo}${suffix}`,
          kind,
          end: alongRatio >= 0 ? 'right' : 'left',
          alongRatio,
          acrossSlot: snap.slot,
          facingSign: placement.newSignalFacing,
        });
      });
      return;
    }

    if (vduTool === 'select') {
      setSelectedEmplasemenItem(null);
    }
  };
  const handleSvgWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom((z) => clamp(Number((z * factor).toFixed(2)), 0.55, 2.8));
  };
  const vbW = VDU_VIEW_W / zoom;
  const vbH = VDU_VIEW_H / zoom;
  const vbX = (VDU_VIEW_W - vbW) * 0.5 - pan.x;
  const vbY = (VDU_VIEW_H - vbH) * 0.5 - pan.y;

  return (
    <div
      className={`vdu-canvas-stage ${vduTool === 'delete' ? 'is-delete-cursor' : vduTool !== 'select' ? 'is-crosshair-cursor' : ''}`}
    >
      {/* Crisp VDU Station Title */}
      <div className="vdu-station-banner">
        <div className="vdu-station-title">{station.name.toUpperCase()}</div>
        <div className="vdu-station-badges">
          <span className="vdu-dark-chip mono">{station.code}</span>
          {hasUpperDeck && (
            <span className="vdu-dark-chip is-orange">
              {effectiveDeck === 'upper' ? 'LT. 2 LAYANG' : 'LT. 1 DASAR'}
            </span>
          )}
          <span className="vdu-dark-chip mono">{allPassengerTrackNos.length} JALUR</span>
          {station.hasDepot && (
            <span className="vdu-dark-chip is-blue mono">DEPO D1–D{depotSidingCount}</span>
          )}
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
            <line x1="0" y1="0" x2="0" y2="8" stroke="#ec7d00" strokeOpacity="0.24" strokeWidth="2" />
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

        {/* 1. SNAP GRID */}
        {showGrid && <SnapGrid layout={layout} gridSlots={gridSlots} />}

        {/* 2. DEPO & BALAI YASA BOUNDARY BOXES */}
        {effectiveDeck === 'ground' && (
          <DepotOutline layout={layout} station={station} currentDepot={currentDepot} />
        )}

        {/* 3. MANGGARAI DESCENDING RAMP SCHEMATIC */}
        {resolvedLayout.variant === 'manggarai_multilevel' && isManggaraiRampActive && (
          <RampSchematic
            layout={layout}
            selectedItem={selectedItem}
            vduTool={vduTool}
            mutateLayout={mutateLayout}
          />
        )}

        {/* 4. PLATFORMS (PERON) */}
        {activePlatforms.map((plat, idx) => (
          <VduPlatform
            key={plat.id}
            layout={layout}
            selectedItem={selectedItem}
            vduTool={vduTool}
            setDragState={setDragState}
            mutateActiveDeck={mutateActiveDeck}
            plat={plat}
            idx={idx}
          />
        ))}

        {/* 5. DIAGONAL VDU WESELS */}
        {resolvedWeselGeom.map((wg) => (
          <VduWesel
            key={`w_${wg.wesel.id}_${wg.index}`}
            layout={layout}
            selectedItem={selectedItem}
            vduTool={vduTool}
            setDragState={setDragState}
            mutateActiveDeck={mutateActiveDeck}
            wg={wg}
          />
        ))}

        {/* 6. HORIZONTAL VDU TRACK CIRCUITS (WITH DRAGGABLE LENGTH HANDLES!) */}
        {resolvedTrackRanges.map((tr) => (
          <VduTrack
            key={`trk_${tr.track.label}_${tr.index}`}
            layout={layout}
            selectedItem={selectedItem}
            vduTool={vduTool}
            dragState={dragState}
            setDragState={setDragState}
            mutateActiveDeck={mutateActiveDeck}
            tr={tr}
          />
        ))}

        {/* 7. AUTO VDU SIGNALS */}
        {activeDeckSignals.map((sig) => {
          const sx = toVduX(clamp(sig.local.along / activeOuterHalf, -1.02, 1.02));
          const sy = toVduY(sig.local.across / activeLanePitch);
          const above = sig.facingSign >= 0 ? -16 : 16;
          const isHome = sig.kind === 'home';
          return (
            <g key={`asig_${sig.id}`} pointerEvents="none" opacity={0.9}>
              <line
                x1={sx}
                y1={sy + (above < 0 ? -4 : 4)}
                x2={sx}
                y2={sy + above}
                stroke="#94a3b8"
                strokeWidth={1.5}
              />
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
              <circle
                cx={sx + 5}
                cy={sy + above}
                r={3.2}
                fill={isHome ? '#facc15' : '#ef4444'}
                opacity={0.45}
              />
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

        {/* 8. CUSTOM EDITABLE VDU SIGNALS */}
        {activeSignals.map((sig, idx) => (
          <VduSignal
            key={sig.id}
            layout={layout}
            selectedItem={selectedItem}
            vduTool={vduTool}
            setDragState={setDragState}
            mutateActiveDeck={mutateActiveDeck}
            sig={sig}
            idx={idx}
          />
        ))}

        {/* 9. NEIGHBOR CORRIDOR GATES (LEFT & RIGHT EDGES) */}
        {neighborGates.left.map((gate, i) => (
          <NeighborGate key={`gl_${gate.segId}`} layout={layout} gate={gate} i={i} />
        ))}
        {neighborGates.right.map((gate, i) => {
          const gx = toVduX(1.14);
          const gy =
            toVduY(clamp(gate.slot, slotBounds.minSlot, slotBounds.maxSlot)) +
            i * 28 -
            (neighborGates.right.length - 1) * 14;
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
              <rect
                x={2}
                y={-13}
                width={28}
                height={26}
                rx={4}
                fill="#0f172a"
                stroke="#64748b"
                strokeWidth={1.3}
              />
              <polygon points="10,-6 22,0 10,6" fill="#cbd5e1" />
              <text
                x={16}
                y={-18}
                fill="#e2e8f0"
                fontSize="10"
                fontWeight="800"
                fontFamily="monospace"
                textAnchor="middle"
              >
                {gate.code}
              </text>
              <text x={16} y={24} fill="#64748b" fontSize="8" fontFamily="monospace" textAnchor="middle">
                {gate.isDouble ? '2T' : '1T'}
                {gate.isElec ? ' LAA' : ''}
              </text>
            </g>
          );
        })}

        {/* 10. LIVE PLACEMENT PREVIEW (LENGTH-ACCURATE TRACK / PLATFORM / WESEL!) */}
        {hoverSnap && vduTool !== 'select' && vduTool !== 'delete' && (
          <PlacementPreview
            layout={layout}
            weselDraft={weselDraft}
            vduTool={vduTool}
            placement={placement}
            hoverSnap={hoverSnap}
          />
        )}
      </svg>

      <VduItemInspector
        layout={layout}
        selectedItem={selectedItem}
        mutateLayout={mutateLayout}
        mutateActiveDeck={mutateActiveDeck}
        deleteSelectedItem={deleteSelectedItem}
      />
    </div>
  );
}
