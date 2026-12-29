import type { SetStateAction, Dispatch } from 'react';
import type {
  CustomEmplasemenPlatformSpec,
  CustomEmplasemenSignalSpec,
  CustomEmplasemenTrackSpec,
  CustomEmplasemenWeselSpec,
} from '../../sim/mapOverrides';
import { type SelectedEmplasemenItem, useGameStore } from '../../store/useGameStore';
import { VDU_VIEW_W, type VduUnifiedTool, SERVICE_META, type VduDragState } from './vduModel';
import type { StationVduLayout } from './useStationVduLayout';
import type { EmplasemenTrackLane } from '../../game/stationEmplasemen2D';

interface VduTrackProps {
  layout: StationVduLayout;
  selectedItem: SelectedEmplasemenItem | null;
  vduTool: VduUnifiedTool;
  dragState: VduDragState | null;
  setDragState: Dispatch<SetStateAction<VduDragState | null>>;
  mutateActiveDeck: (
    mutator: (bucket: {
      tracks: CustomEmplasemenTrackSpec[];
      platforms: CustomEmplasemenPlatformSpec[];
      wesels: CustomEmplasemenWeselSpec[];
      signals: CustomEmplasemenSignalSpec[];
    }) => void,
    pushUndo?: boolean,
  ) => void;
  tr: {
    index: number;
    track: CustomEmplasemenTrackSpec;
    lane: EmplasemenTrackLane | undefined;
    leftRatio: number;
    rightRatio: number;
  };
}

/** Satu jalur, nomornya, dan pegangan panjangnya. */
export function VduTrack({
  layout,
  selectedItem,
  vduTool,
  dragState,
  setDragState,
  mutateActiveDeck,
  tr,
}: VduTrackProps) {
  const { effectiveDeck, activeTracks, toVduX, toVduY, platSpanRatio, highlightedRule } = layout;
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
  const pushTrackEditorUndoSnapshot = useGameStore((s) => s.pushTrackEditorUndoSnapshot);
  const { track, index, leftRatio, rightRatio } = tr;
  const isSel =
    selectedItem?.kind === 'track' && selectedItem.deck === effectiveDeck && selectedItem.index === index;
  const y = toVduY(track.slotIndex);
  const x0 = toVduX(leftRatio);
  const x1 = toVduX(rightRatio);

  const isPolicyPref =
    highlightedRule && track.trackNo !== undefined && highlightedRule.preferredTracks.includes(track.trackNo);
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
            ? '#ec7d00'
            : track.role === 'freight_siding'
              ? '#f59e0b'
              : track.role === 'stabling_siding'
                ? '#2dd4bf'
                : '#e2e8f0';

  const isDeadLeft =
    (track.role === 'dead_end' || track.role === 'depot_siding' || track.role === 'balai_yasa_siding') &&
    track.connectsAt === 'right';
  const isDeadRight =
    (track.role === 'dead_end' || track.role === 'depot_siding' || track.role === 'balai_yasa_siding') &&
    track.connectsAt === 'left';

  const showEndpoints = vduTool === 'place_wesel' || dragState?.kind === 'wesel_endpoint';
  const circuitNo = track.trackNo !== undefined ? `${track.trackNo * 10 + 1}T` : track.label;

  return (
    <g
      className="vdu-clickable"
      onPointerDown={(e) => {
        if (e.button !== 0 || (vduTool !== 'select' && vduTool !== 'delete')) return;
        e.stopPropagation();
        if (vduTool === 'delete') {
          if (activeTracks.length <= 1) return;
          mutateActiveDeck((b) => {
            const rem = b.tracks[index];
            b.tracks.splice(index, 1);
            if (rem) {
              b.wesels = b.wesels.filter(
                (w) =>
                  Math.abs(w.fromSlot - rem.slotIndex) > 0.04 && Math.abs(w.toSlot - rem.slotIndex) > 0.04,
              );
            }
          });
          return;
        }
        setSelectedEmplasemenItem({ kind: 'track', deck: effectiveDeck, index });
        pushTrackEditorUndoSnapshot();
        setDragState({ kind: 'track_move', index });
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
              (w) => Math.abs(w.fromSlot - rem.slotIndex) > 0.04 && Math.abs(w.toSlot - rem.slotIndex) > 0.04,
            );
          }
        });
        if (isSel) setSelectedEmplasemenItem(null);
      }}
    >
      <line x1={x0} y1={y} x2={x1} y2={y} stroke="transparent" strokeWidth={20} />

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

      <line
        x1={x0}
        y1={y}
        x2={x1}
        y2={y}
        stroke={trackColor}
        strokeWidth={track.role === 'mainline' ? 8 : 6.5}
      />

      {[-0.42, 0.42].map((joint) => {
        const jx = toVduX(joint * platSpanRatio);
        if (jx <= x0 + 28 || jx >= x1 - 28) return null;
        return <line key={joint} x1={jx} y1={y - 5} x2={jx} y2={y + 5} stroke="#020617" strokeWidth={3} />;
      })}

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

      {/* Rounded-Square Track Number Badge */}
      <g transform={`translate(${VDU_VIEW_W * 0.5}, ${y})`}>
        <rect
          x={-16}
          y={-11}
          width={32}
          height={22}
          rx={4}
          fill={isSel ? '#005a9c' : '#1f0b12'}
          stroke={isSel ? '#38bdf8' : isPolicyPref ? '#22c55e' : '#c81e2b'}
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

      {track.allowedServices && track.allowedServices.length < 3 && (
        <text
          x={VDU_VIEW_W * 0.5 + 24}
          y={y - 9}
          fill="#38bdf8"
          fontSize="8.5"
          fontWeight="800"
          fontFamily="monospace"
        >
          {track.allowedServices.length === 0
            ? 'TUTUP'
            : track.allowedServices.map((s) => SERVICE_META.find((m) => m.id === s)?.short ?? s).join(' · ')}
        </text>
      )}

      {/* Draggable Track Length Handles when selected (non-mainline tracks!) */}
      {isSel && track.role !== 'mainline' && (
        <>
          <rect
            x={x0 - 5}
            y={y - 9}
            width={10}
            height={18}
            rx={3}
            fill="#ec7d00"
            stroke="#ffffff"
            strokeWidth={1.5}
            style={{ cursor: 'ew-resize' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              pushTrackEditorUndoSnapshot();
              setDragState({ kind: 'track_resize', index, edge: 'left' });
            }}
          />
          <rect
            x={x1 - 5}
            y={y - 9}
            width={10}
            height={18}
            rx={3}
            fill="#ec7d00"
            stroke="#ffffff"
            strokeWidth={1.5}
            style={{ cursor: 'ew-resize' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              pushTrackEditorUndoSnapshot();
              setDragState({ kind: 'track_resize', index, edge: 'right' });
            }}
          />
        </>
      )}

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
}
