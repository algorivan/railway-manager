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

interface VduWeselProps {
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
  wg: {
    index: number;
    wesel: CustomEmplasemenWeselSpec;
    fromAlongRatio: number;
    toAlongRatio: number;
    fromSlot: number;
    toSlot: number;
  };
}

/** Satu wesel. */
export function VduWesel({
  layout,
  selectedItem,
  vduTool,
  setDragState,
  mutateActiveDeck,
  wg,
}: VduWeselProps) {
  const { effectiveDeck, toVduX, toVduY } = layout;
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
  const pushTrackEditorUndoSnapshot = useGameStore((s) => s.pushTrackEditorUndoSnapshot);
  const isSel =
    selectedItem?.kind === 'wesel' && selectedItem.deck === effectiveDeck && selectedItem.index === wg.index;
  const x1 = toVduX(wg.fromAlongRatio);
  const y1 = toVduY(wg.fromSlot);
  const x2 = toVduX(wg.toAlongRatio);
  const y2 = toVduY(wg.toSlot);
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const isDepot = wg.wesel.kind === 'depot_lead' || wg.wesel.kind === 'balai_yasa_lead';
  const strokeCol = isSel ? '#38bdf8' : isDepot ? '#38bdf8' : 'url(#vduWeselStripe)';

  return (
    <g
      className="vdu-clickable"
      onPointerDown={(e) => {
        if (e.button !== 0 || (vduTool !== 'select' && vduTool !== 'delete')) return;
        e.stopPropagation();
        if (vduTool === 'delete') {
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
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={18} />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#020617" strokeWidth={11} />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={strokeCol} strokeWidth={isSel ? 8.5 : 7} />
      <circle cx={x1} cy={y1} r={3.8} fill="#facc15" />
      <circle cx={x2} cy={y2} r={3.8} fill="#facc15" />

      <g transform={`translate(${mx - 12}, ${my - 9})`}>
        <rect
          x={0}
          y={0}
          width={24}
          height={16}
          rx={3}
          fill={isSel ? '#0284c7' : '#005a9c'}
          stroke={isSel ? '#7dd3fc' : '#60a5fa'}
          strokeWidth={1.3}
        />
        <text
          x={12}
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
            <circle cx={x1} cy={y1} r={10} fill="#ec7d00" fillOpacity={0.28} />
            <circle cx={x1} cy={y1} r={6.5} fill="#ec7d00" stroke="#ffffff" strokeWidth={2} />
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
}
