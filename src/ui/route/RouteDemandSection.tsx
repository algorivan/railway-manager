import { Users } from 'lucide-react';
import { getDailyDemandHistory } from '../../sim/demandHistory';
import { evaluateCorridorSupplyDemand } from '../../sim/engine';
import { DataChips } from '../Chips';
import { DailyDemandChart } from '../DailyDemandChart';
import { FreightContractsBoard } from '../FreightRouteSection';
import type { GameState } from '../../sim/types';
import type { NewRouteState, ScheduleDraftState } from './routePanelState';

interface RouteDemandSectionProps {
  game: GameState;
  newRoute: NewRouteState;
  schedule: ScheduleDraftState;
  effectiveFrom: string;
  effectiveTo: string;
  effectiveVia: string | undefined;
  candidatePath: { stationIds: string[]; segmentIds: string[]; distanceKm: number } | null;
  candidateStops: string[];
}

/** Perkiraan permintaan penumpang atau barang. */
export function RouteDemandSection({
  game,
  newRoute,
  schedule,
  effectiveFrom,
  effectiveTo,
  effectiveVia,
  candidatePath,
  candidateStops,
}: RouteDemandSectionProps) {
  return (
    <section className="game-card route-builder-demand">
      <h2>
        <Users size={16} aria-hidden="true" />{' '}
        {newRoute.newRouteServiceType === 'freight' ? 'Kontrak Kargo B2B dan BUMN' : 'Supply & Demand'}
      </h2>
      <div className="route-builder-scroll">
        {newRoute.newRouteServiceType === 'freight' ? (
          <FreightContractsBoard game={game} />
        ) : candidatePath ? (
          (() => {
            const sd = evaluateCorridorSupplyDemand(
              game,
              candidatePath.stationIds,
              candidateStops,
              newRoute.newRouteServiceType,
            );
            const anchors = new Set([effectiveFrom, effectiveVia, effectiveTo]);
            const ranked = [...sd.stationBreakdown].sort(
              (a, b) =>
                Number(anchors.has(b.stationId)) - Number(anchors.has(a.stationId)) ||
                b.dailyDemandPax - a.dailyDemandPax,
            );
            const visibleStations = schedule.showAllSdStations ? sd.stationBreakdown : ranked.slice(0, 4);
            return (
              <div
                className={`route-demand-content ${game.tutorialStep === 3 && newRoute.newRouteRedStep === 4 ? 'tutorial-red-box' : ''}`}
              >
                <div className="ops-line u-mb-4">
                  <span
                    className="ops-chip"
                    data-tone={
                      sd.isOvercrowdedCorridor || sd.demandStatus === 'deficit'
                        ? 'warning'
                        : sd.demandStatus === 'oversupply'
                          ? 'accent'
                          : 'positive'
                    }
                  >
                    {sd.demandStatusLabel}
                  </span>
                  {sd.dailyVariationLabel && <span className="ops-chip mono">{sd.dailyVariationLabel}</span>}
                </div>
                <dl className="route-demand-kpis">
                  <div className="ops-inset">
                    <dt>Demand / hari</dt>
                    <dd className="mono">{sd.dailyDemandPax.toLocaleString('id-ID')}</dd>
                  </div>
                  <div className="ops-inset">
                    <dt>Supply / hari</dt>
                    <dd className="mono">{sd.existingDailySupplyPax.toLocaleString('id-ID')}</dd>
                  </div>
                  <div className="ops-inset">
                    <dt>Belum terlayani</dt>
                    <dd className="mono">{sd.unmetDailyDemandPax.toLocaleString('id-ID')}</dd>
                  </div>
                </dl>
                <DailyDemandChart history={getDailyDemandHistory(game, candidateStops, 'corridor')} />
                <div className="ops-section-heading">
                  <h3>{schedule.showAllSdStations ? 'Semua Pemberhentian' : 'Stasiun Utama'}</h3>
                  {ranked.length > 4 && (
                    <button
                      type="button"
                      className="game-btn"
                      aria-pressed={schedule.showAllSdStations}
                      onClick={() => schedule.setShowAllSdStations(!schedule.showAllSdStations)}
                    >
                      {schedule.showAllSdStations ? 'Ringkas' : 'Lihat Semua'}
                    </button>
                  )}
                </div>
                <div className="route-demand-table-wrap">
                  <table className="route-demand-table">
                    <thead>
                      <tr>
                        <th scope="col">Stasiun</th>
                        <th scope="col">Demand</th>
                        <th scope="col">Supply</th>
                        <th scope="col">Celah</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleStations.map((station) => (
                        <tr key={station.stationId}>
                          <th scope="row">
                            <strong className="mono">{station.code}</strong>
                            <span>{station.name}</span>
                          </th>
                          <td className="mono">{station.dailyDemandPax.toLocaleString('id-ID')}</td>
                          <td className="mono">{station.existingSupplyPax.toLocaleString('id-ID')}</td>
                          <td className="mono" data-gap={station.unmetDemandPax > 0}>
                            {station.unmetDemandPax.toLocaleString('id-ID')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <details className="ops-inset route-demand-by-class">
                  <summary>Demand dan supply per kelas</summary>
                  <dl className="route-demand-kpis">
                    {(['economy', 'executive', 'luxury'] as const).map((seatClass, index) => (
                      <div key={seatClass}>
                        <dt>{['Ekonomi', 'Eksekutif', 'Luxury'][index]}</dt>
                        <dd>
                          <DataChips
                            items={[
                              `Demand ${sd.dailyDemandByClass[seatClass].toLocaleString('id-ID')}`,
                              `Supply ${sd.existingSupplyByClass[seatClass].toLocaleString('id-ID')}`,
                            ]}
                          />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </div>
            );
          })()
        ) : (
          <p className="ops-meta">Hubungkan stasiun asal dan tujuan untuk melihat Demand.</p>
        )}
      </div>
    </section>
  );
}
