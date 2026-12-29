import { ChevronDown, ChevronUp } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { analyzeClassTariff, evaluateCorridorFareMarket } from '../../sim/economy';
import type { Route, GameState } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';
import type { RouteDetailState } from './routePanelState';

interface LocalTariffEditorProps {
  game: GameState;
  detail: RouteDetailState;
  r: Route;
  moodColor: (m: string) => 'var(--emerald)' | 'var(--cobalt)' | 'var(--amber)' | 'var(--vermilion)';
}

/** Tarif antarstasiun di dalam relasi. */
export function LocalTariffEditor({ game, detail, r, moodColor }: LocalTariffEditorProps) {
  const updateRouteLocalFare = useGameStore((s) => s.updateRouteLocalFare);
  const isLocalExpanded = detail.expandedLocalRouteId === r.id;

  return (
    <div style={{ borderTop: '1px solid var(--rule-soft)', paddingTop: 6 }}>
      <button
        type="button"
        className={`game-btn ${isLocalExpanded ? 'primary' : ''} u-w-full u-between u-fs-10-5`}
        onClick={() => {
          sfx.click();
          detail.setExpandedLocalRouteId(isLocalExpanded ? null : r.id);
        }}
      >
        <span>Tarif Lokal ({r.segmentIds.length} Segmen)</span>
        <span className="u-iflex u-items-center u-gap-4">
          {isLocalExpanded ? 'Tutup' : 'Atur'}
          {isLocalExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </span>
      </button>

      {isLocalExpanded && (
        <div className="u-col u-gap-6 u-mt-6">
          {r.segmentIds.map((segId) => {
            const seg = game.segments[segId];
            if (!seg) return null;
            const segMarket = evaluateCorridorFareMarket(game, {
              stationIds: [seg.fromId, seg.toId],
              segmentIds: [segId],
              distanceKm: seg.distanceKm,
              routeId: r.id,
              segmentId: segId,
            });
            const lf = r.localFares?.[segId] ?? segMarket.fares;
            const segEco = analyzeClassTariff(
              lf.economy,
              'economy',
              seg.distanceKm,
              game.fuel.marketPricePerLiter,
              game.reputation,
              game.otpPercent,
              72,
              r.schedule?.tripsPerDay ?? 3,
              segMarket,
            );
            const segExec = analyzeClassTariff(
              lf.executive,
              'executive',
              seg.distanceKm,
              game.fuel.marketPricePerLiter,
              game.reputation,
              game.otpPercent,
              88,
              r.schedule?.tripsPerDay ?? 3,
              segMarket,
            );
            return (
              <div
                className="u-p-9-11 u-bg-surface-alt"
                key={segId}
                style={{ borderRadius: 14, border: '1px solid transparent' }}
              >
                <div className="u-flex u-between u-fs-10-5 u-fw-600">
                  <span>
                    {seg.fromId} ↔ {seg.toId}
                  </span>
                  <span className="mono" style={{ color: moodColor(segEco.mood) }}>
                    {Math.round(segEco.loadFactor * 100)}%
                  </span>
                </div>

                <div className="u-mt-4">
                  <div className="u-flex u-between u-fs-9-5">
                    <span>Ekonomi</span>
                    <PriceTag amount={lf.economy} exact total size="xs" />
                  </div>
                  <input
                    type="range"
                    className="game-slider"
                    min={10_000}
                    max={Math.max(120_000, segEco.idealFare * 2)}
                    step={5_000}
                    value={lf.economy}
                    onChange={(e) => {
                      sfx.sliderTick();
                      updateRouteLocalFare(r.id, segId, {
                        ...lf,
                        economy: Number(e.target.value),
                      });
                    }}
                  />
                </div>

                <div>
                  <div className="u-flex u-between u-fs-9-5">
                    <span>Eksekutif (LF {Math.round(segExec.loadFactor * 100)}%)</span>
                    <PriceTag amount={lf.executive} exact total size="xs" />
                  </div>
                  <input
                    type="range"
                    className="game-slider"
                    min={25_000}
                    max={Math.max(250_000, segExec.idealFare * 2)}
                    step={5_000}
                    value={lf.executive}
                    onChange={(e) => {
                      sfx.sliderTick();
                      updateRouteLocalFare(r.id, segId, {
                        ...lf,
                        executive: Number(e.target.value),
                      });
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
