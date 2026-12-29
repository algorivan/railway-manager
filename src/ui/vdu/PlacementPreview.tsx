import { type EmplasemenWeselDraft, useGameStore } from '../../store/useGameStore';
import { type VduSnapPoint, clamp } from './vduModel';
import type { PlacementOptions } from './usePlacementOptions';
import type { StationVduLayout } from './useStationVduLayout';

interface PlacementPreviewProps {
  layout: StationVduLayout;
  weselDraft: EmplasemenWeselDraft | null;
  vduTool: 'place_wesel' | 'place_track' | 'place_platform' | 'place_signal';
  placement: PlacementOptions;
  hoverSnap: VduSnapPoint;
}

/** Bayangan elemen sebelum dipasang. */
export function PlacementPreview({
  layout,
  weselDraft,
  vduTool,
  placement,
  hoverSnap,
}: PlacementPreviewProps) {
  const { effectiveSlotPitchY, toVduX, toVduY, platSpanRatio } = layout;
  const ed = useGameStore((s) => s.trackEditor);

  return (
    <g pointerEvents="none">
      {vduTool === 'place_wesel' && weselDraft && (
        <>
          {(() => {
            const ax = toVduX(weselDraft.fromAlongRatio);
            const ay = toVduY(weselDraft.fromSlot);
            const bx = toVduX(hoverSnap.alongRatio);
            const by = toVduY(hoverSnap.slot);
            const isScissor = ed.emplasemenWeselKind === 'scissor';
            const valid =
              Math.abs(weselDraft.fromSlot - hoverSnap.slot) >= 0.08 ||
              Math.abs(weselDraft.fromAlongRatio - hoverSnap.alongRatio) >= 0.08;
            const col = !valid ? '#ef4444' : isScissor ? '#ec7d00' : '#22d3ee';
            return (
              <>
                <line x1={ax} y1={ay} x2={bx} y2={by} stroke={col} strokeWidth={7} strokeDasharray="10 6" />
                {isScissor && (
                  <line
                    x1={ax}
                    y1={by}
                    x2={bx}
                    y2={ay}
                    stroke={col}
                    strokeWidth={6}
                    strokeDasharray="10 6"
                    opacity={0.85}
                  />
                )}
                <circle cx={ax} cy={ay} r={9} fill="#ec7d00" fillOpacity={0.35} />
                <circle cx={ax} cy={ay} r={5.5} fill="#ec7d00" stroke="#fff" strokeWidth={1.8} />
              </>
            );
          })()}
        </>
      )}

      {vduTool === 'place_track' &&
        (() => {
          const previewHalf =
            placement.newTrackRole === 'mainline'
              ? 1.0
              : clamp(platSpanRatio * placement.newTrackLenFactor, 0.18, 0.96);
          const px0 = toVduX(-previewHalf);
          const px1 = toVduX(previewHalf);
          const py = toVduY(hoverSnap.slot);
          return (
            <>
              <line
                x1={px0}
                y1={py}
                x2={px1}
                y2={py}
                stroke="#38bdf8"
                strokeWidth={7}
                strokeDasharray="12 6"
                opacity={0.85}
              />
              {placement.newTrackRole !== 'mainline' && placement.newTrackConnectsAt === 'right' && (
                <line x1={px0} y1={py - 10} x2={px0} y2={py + 10} stroke="#ef4444" strokeWidth={3} />
              )}
              {placement.newTrackRole !== 'mainline' && placement.newTrackConnectsAt === 'left' && (
                <line x1={px1} y1={py - 10} x2={px1} y2={py + 10} stroke="#ef4444" strokeWidth={3} />
              )}
            </>
          );
        })()}

      {vduTool === 'place_platform' &&
        (() => {
          const half = platSpanRatio * placement.newPlatLenFactor;
          const h = Math.max(14, placement.newPlatWidthFactor * effectiveSlotPitchY * 0.56);
          const x0 = toVduX(hoverSnap.alongRatio - half);
          const x1 = toVduX(hoverSnap.alongRatio + half);
          return (
            <rect
              x={x0}
              y={toVduY(hoverSnap.slot) - h * 0.5}
              width={Math.max(24, x1 - x0)}
              height={h}
              rx={4}
              fill="#ec7d00"
              fillOpacity={0.22}
              stroke="#fbbf24"
              strokeWidth={1.6}
              strokeDasharray="6 4"
            />
          );
        })()}

      {/* Magnetic Snap Cursor Ring */}
      <g transform={`translate(${toVduX(hoverSnap.alongRatio)}, ${toVduY(hoverSnap.slot)})`}>
        <circle
          cx={0}
          cy={0}
          r={hoverSnap.snappedTo === 'endpoint' ? 11 : 8}
          fill={hoverSnap.snappedTo === 'endpoint' ? '#22d3ee' : '#ec7d00'}
          fillOpacity={0.22}
          stroke={hoverSnap.snappedTo === 'endpoint' ? '#22d3ee' : '#fbbf24'}
          strokeWidth={1.8}
        />
        <circle cx={0} cy={0} r={3.5} fill="#ffffff" />
        <rect x={12} y={-22} width={144} height={18} rx={4} fill="#0f172a" stroke="#334155" strokeWidth={1} />
        <text x={18} y={-10} fill="#e2e8f0" fontSize="9" fontFamily="monospace" fontWeight="700">
          {hoverSnap.snappedTo === 'endpoint'
            ? `UJUNG ${hoverSnap.trackLabel ?? ''}`
            : hoverSnap.trackLabel
              ? `J${hoverSnap.trackLabel} · ${hoverSnap.alongRatio.toFixed(2)}`
              : `S:${hoverSnap.slot.toFixed(1)} X:${hoverSnap.alongRatio.toFixed(2)}`}
        </text>
      </g>
    </g>
  );
}
