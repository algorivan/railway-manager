import type { CustomStationEmplasemenOverride } from '../../sim/mapOverrides';
import { type SelectedEmplasemenItem, useGameStore } from '../../store/useGameStore';
import type { VduUnifiedTool } from './vduModel';
import type { StationVduLayout } from './useStationVduLayout';

interface RampSchematicProps {
  layout: StationVduLayout;
  selectedItem: SelectedEmplasemenItem | null;
  vduTool: VduUnifiedTool;
  mutateLayout: (
    fn: (draft: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
    seedFromResolved?: boolean,
    pushUndo?: boolean,
  ) => void;
}

/** Gambar ramp Manggarai. */
export function RampSchematic({ layout, selectedItem, vduTool, mutateLayout }: RampSchematicProps) {
  const { effectiveDeck, toVduX, toVduY, platSpanRatio } = layout;
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);

  return (
    <g
      className="vdu-clickable"
      onClick={(e) => {
        e.stopPropagation();
        if (vduTool === 'delete') {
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
              stroke={isSel ? '#38bdf8' : '#ec7d00'}
              strokeWidth={isSel ? 9 : 6}
              strokeDasharray="12 6"
              strokeLinecap="round"
            />
            <circle cx={x0} cy={y0} r={7} fill="#ec7d00" stroke="#020617" strokeWidth={2} />
            <text x={x0 + 12} y={y0 - 8} fill="#fbbf24" fontSize="10" fontWeight="800" fontFamily="monospace">
              RAMP GMR→LT.1
            </text>
          </>
        );
      })()}
    </g>
  );
}
