import type { StationVduLayout } from './useStationVduLayout';

interface SnapGridProps {
  layout: StationVduLayout;
  gridSlots: number[];
}

/** Garis bantu pemasangan. */
export function SnapGrid({ layout, gridSlots }: SnapGridProps) {
  const { slotBounds, toVduX, toVduY } = layout;
  const gridAlongTicks = [-1.0, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1.0];

  return (
    <g pointerEvents="none">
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
            stroke={isCenter ? '#005a9c' : '#0f172a'}
            strokeOpacity={isCenter ? 0.55 : 0.85}
            strokeWidth={isCenter ? 1.2 : 0.8}
            strokeDasharray={isCenter ? '5 4' : '3 5'}
          />
        );
      })}
    </g>
  );
}
