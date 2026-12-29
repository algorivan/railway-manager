import type { SetStateAction, Dispatch } from 'react';
import type {
  CustomEmplasemenPlatformSpec,
  CustomEmplasemenSignalSpec,
  CustomEmplasemenTrackSpec,
  CustomEmplasemenWeselSpec,
} from '../../sim/mapOverrides';
import { type SelectedEmplasemenItem, useGameStore } from '../../store/useGameStore';
import { type VduUnifiedTool, type VduDragState, clamp } from './vduModel';
import type { StationVduLayout } from './useStationVduLayout';

interface VduSignalProps {
  layout: StationVduLayout;
  selectedItem: SelectedEmplasemenItem | null;
  vduTool: VduUnifiedTool;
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
  sig: CustomEmplasemenSignalSpec;
  idx: number;
}

/** Satu sinyal yang bisa diubah. */
export function VduSignal({
  layout,
  selectedItem,
  vduTool,
  setDragState,
  mutateActiveDeck,
  sig,
  idx,
}: VduSignalProps) {
  const { effectiveDeck, toVduX, toVduY, platSpanRatio } = layout;
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
  const pushTrackEditorUndoSnapshot = useGameStore((s) => s.pushTrackEditorUndoSnapshot);
  const isSel =
    selectedItem?.kind === 'signal' && selectedItem.deck === effectiveDeck && selectedItem.index === idx;
  const sx = toVduX(clamp(sig.alongRatio * platSpanRatio, -1.04, 1.04));
  const sy = toVduY(sig.acrossSlot);
  const above = sig.facingSign >= 0 ? -18 : 18;
  return (
    <g
      className="vdu-clickable"
      onPointerDown={(e) => {
        if (e.button !== 0 || (vduTool !== 'select' && vduTool !== 'delete')) return;
        e.stopPropagation();
        if (vduTool === 'delete') {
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
        stroke={isSel ? '#38bdf8' : '#ec7d00'}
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
}
