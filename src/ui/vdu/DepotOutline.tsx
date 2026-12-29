import type { CustomIntegratedDepotSpec } from '../../sim/mapOverrides';
import type { Station } from '../../sim/types';
import type { StationVduLayout } from './useStationVduLayout';

interface DepotOutlineProps {
  layout: StationVduLayout;
  station: Station;
  currentDepot: CustomIntegratedDepotSpec | null;
}

/** Batas area depo dan balai yasa. */
export function DepotOutline({ layout, station, currentDepot }: DepotOutlineProps) {
  const { effectiveSlotPitchY, toVduX, toVduY, resolvedTrackRanges } = layout;

  const renderYardBox = (role: 'depot_siding' | 'balai_yasa_siding', label: string, color: string) => {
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
          fillOpacity={0.08}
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
      {renderYardBox('balai_yasa_siding', `BALAI YASA ${station.code}`, '#ec7d00')}
    </>
  );
}
