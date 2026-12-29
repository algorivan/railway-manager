import { computeConsistMetrics } from '../../sim/economy';
import { FREIGHT_COMMODITY_CATALOG, isFreightTrainset } from '../../sim/freight';
import type { ConsistMetrics, Trainset } from '../../sim/types';
import { DoubleTractionIcon, FreightCommodityIcon } from '../FreightIcons';

interface OnboardLoadCardProps {
  train: Trainset;
  seats: ConsistMetrics;
}

/** Muatan saat ini: penumpang per kelas atau barang. */
export function OnboardLoadCard({ train, seats }: OnboardLoadCardProps) {
  const { economy, executive, luxury } = train.passengersOnboard;
  const passengers = economy + executive + luxury;

  return (
    <div className="ops-inset tsd-passengers">
      {isFreightTrainset(train)
        ? (() => {
            const freightMetrics = computeConsistMetrics(
              train.locoSpecId,
              train.carriageSpecIds,
              540,
              train.carriageConfigs,
              train.secondaryLocoSpecId,
            );
            const onboard = train.cargoOnboard;
            const comm = onboard ? FREIGHT_COMMODITY_CATALOG[onboard.commodityId] : null;
            const curTons = Math.round(onboard?.tons ?? 0);
            const capTons = Math.max(0, Math.round(freightMetrics.cargoCapacityTons));
            const cargoPct = capTons > 0 ? Math.min(100, Math.round((curTons / capTons) * 100)) : 0;
            return (
              <>
                <div className="tsd-pax-head">
                  <h3 className="u-iflex u-items-center u-gap-5">
                    {comm ? <FreightCommodityIcon commodityId={comm.id} size={14} /> : null}
                    Muatan Kargo
                  </h3>
                  <span className="tsd-pax-total mono u-c-amber-ink">
                    {curTons}/{capTons} t
                  </span>
                </div>
                <div className="tsd-occ-bar-track is-lg" aria-hidden="true">
                  <div className="tsd-occ-bar-fill u-bg-amber-strong" style={{ width: `${cargoPct}%` }} />
                </div>
                <div className="tsd-freight-chips mono">
                  <span>{comm?.shortName ?? 'Kosong'}</span>
                  {train.secondaryLocoSpecId && (
                    <span className="u-iflex u-items-center u-gap-3">
                      <DoubleTractionIcon size={11} /> 2× Loko
                    </span>
                  )}
                </div>
              </>
            );
          })()
        : (() => {
            const totalCap = seats.isElectricEmu
              ? (seats.totalCommuterCapacity ?? seats.totalSeats)
              : seats.totalSeats;
            const totalPct = totalCap > 0 ? Math.min(100, Math.round((passengers / totalCap) * 100)) : 0;
            const totalToneColor =
              totalCap > 0 && passengers > totalCap
                ? 'var(--vermilion)'
                : totalPct >= 88
                  ? 'var(--rail-orange)'
                  : 'var(--cobalt)';
            const paxRows = seats.isElectricEmu
              ? ([
                  ['DUDUK', Math.min(passengers, seats.totalSeats), seats.totalSeats, 'economy'],
                  [
                    'BERDIRI',
                    Math.max(0, passengers - seats.totalSeats),
                    seats.standingCapacity ?? 0,
                    'executive',
                  ],
                ] as const)
              : ([
                  ['EKO', economy, seats.economySeats, 'economy'],
                  ['EKS', executive, seats.executiveSeats, 'executive'],
                  ['LUX', luxury, seats.luxurySeats, 'luxury'],
                ] as const);

            return (
              <>
                <div className="tsd-pax-head">
                  <div className="tsd-pax-title-group">
                    <h3>Pax onboard</h3>
                    {seats.isElectricEmu && (
                      <span className="tsd-sf-pill mono">SF{1 + train.carriageSpecIds.length}</span>
                    )}
                  </div>
                  <span className="tsd-pax-total mono">
                    {passengers}/{totalCap}
                  </span>
                </div>
                <div
                  className="tsd-occ-bar-track is-lg"
                  role="progressbar"
                  aria-label="Keterisian penumpang"
                  aria-valuenow={passengers}
                  aria-valuemin={0}
                  aria-valuemax={totalCap}
                >
                  <div
                    className="tsd-occ-bar-fill"
                    style={{ width: `${totalPct}%`, background: totalToneColor }}
                  />
                </div>
                <div className="tsd-pax-bar-list">
                  {paxRows.map(([label, onboard, capacity, seatClass]) => {
                    const pct = capacity > 0 ? Math.min(100, Math.round((onboard / capacity) * 100)) : 0;
                    return (
                      <div
                        key={label}
                        className={`tsd-pax-bar-row${capacity === 0 ? ' is-empty-cap' : ''}`}
                        data-class={seatClass}
                      >
                        <span className="tsd-pax-bar-label mono">{label}</span>
                        <div className="tsd-occ-bar-track" aria-hidden="true">
                          <div className="tsd-occ-bar-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="tsd-pax-bar-count mono">
                          {onboard}/{capacity}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}
    </div>
  );
}
