import { useGameStore } from '../../store/useGameStore';
import { clamp } from './vduModel';
import type { StationVduLayout } from './useStationVduLayout';

interface NeighborGateProps {
  layout: StationVduLayout;
  gate: { segId: string; code: string; stationId: string; slot: number; isDouble: boolean; isElec: boolean };
  i: number;
}

/** Arah ke stasiun tetangga di tepi layar. */
export function NeighborGate({ layout, gate, i }: NeighborGateProps) {
  const { slotBounds, toVduX, toVduY, neighborGates } = layout;
  const openStationVdu = useGameStore((s) => s.openStationVdu);
  const gx = toVduX(-1.14);
  const gy =
    toVduY(clamp(gate.slot, slotBounds.minSlot, slotBounds.maxSlot)) +
    i * 28 -
    (neighborGates.left.length - 1) * 14;
  return (
    <g
      className="vdu-clickable"
      transform={`translate(${gx}, ${gy})`}
      onClick={(e) => {
        e.stopPropagation();
        openStationVdu(gate.stationId);
      }}
    >
      <rect x={-30} y={-13} width={28} height={26} rx={4} fill="#0f172a" stroke="#64748b" strokeWidth={1.3} />
      <polygon points="-10,-6 -22,0 -10,6" fill="#cbd5e1" />
      <text
        x={-16}
        y={-18}
        fill="#e2e8f0"
        fontSize="10"
        fontWeight="800"
        fontFamily="monospace"
        textAnchor="middle"
      >
        {gate.code}
      </text>
      <text x={-16} y={24} fill="#64748b" fontSize="8" fontFamily="monospace" textAnchor="middle">
        {gate.isDouble ? '2T' : '1T'}
        {gate.isElec ? ' LAA' : ''}
      </text>
    </g>
  );
}
