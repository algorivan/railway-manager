import type { SetStateAction, Dispatch } from 'react';
import type {
  CustomEmplasemenPlatformSpec,
  CustomEmplasemenSignalSpec,
  CustomEmplasemenTrackSpec,
  CustomEmplasemenWeselSpec,
} from '../../sim/mapOverrides';
import { type SelectedEmplasemenItem, useGameStore } from '../../store/useGameStore';
import type { VduUnifiedTool, VduDragState } from './vduModel';
import type { StationVduLayout } from './useStationVduLayout';

interface VduPlatformProps {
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
  plat: CustomEmplasemenPlatformSpec;
  idx: number;
}

/** Satu peron. */
export function VduPlatform({
  layout,
  selectedItem,
  vduTool,
  setDragState,
  mutateActiveDeck,
  plat,
  idx,
}: VduPlatformProps) {
  const { effectiveDeck, effectiveSlotPitchY, toVduX, toVduY, platSpanRatio } = layout;
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
  const pushTrackEditorUndoSnapshot = useGameStore((s) => s.pushTrackEditorUndoSnapshot);
  const isSel =
    selectedItem?.kind === 'platform' && selectedItem.deck === effectiveDeck && selectedItem.index === idx;
  const halfLenRatio = platSpanRatio * (plat.lengthFactor ?? 0.9);
  const centerAlong = (plat.alongOffset ?? 0) * platSpanRatio;
  const x0 = toVduX(centerAlong - halfLenRatio);
  const x1 = toVduX(centerAlong + halfLenRatio);
  const h = Math.max(14, plat.widthFactor * effectiveSlotPitchY * 0.56);
  const cy = toVduY(plat.slotCenter);
  return (
    <g
      className="vdu-clickable"
      onPointerDown={(e) => {
        if (e.button !== 0 || (vduTool !== 'select' && vduTool !== 'delete')) return;
        e.stopPropagation();
        if (vduTool === 'delete') {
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
        stroke={isSel ? '#38bdf8' : '#ec7d00'}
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
        PERON {idx + 1} · {plat.kind === 'island' ? 'PULAU' : 'SISI'}
        {plat.servesTracks.length > 0 ? ` · ${plat.servesTracks.map((n) => `J${n}`).join(' ')}` : ''}
      </text>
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
}
