import { AlertTriangle, Clock, Fuel, Gauge, Newspaper, TrainFront, Users, Wallet } from 'lucide-react';
import { formatSimClock } from '../sim/engine';
import { useGameStore } from '../store/useGameStore';
import { PriceTag } from './PriceTag';

function formatMinutesCompact(totalMin: number): string {
  const m = Math.max(1, Math.round(totalMin));
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h} j ${rem} mnt` : `${h} jam`;
}

export function OfflineReportModal() {
  const report = useGameStore((s) => s.offlineReport);
  const dismiss = useGameStore((s) => s.dismissOfflineReport);
  const game = useGameStore((s) => s.game);

  if (!report || !game) return null;

  const { company, fuel, finance } = game;
  const minsReal = Math.max(1, Math.round(report.elapsedRealSec / 60));
  const clock = formatSimClock(game.simTimeSec);
  const fuelPct = Math.max(0, Math.min(100, Math.round((fuel.currentLiters / Math.max(1, fuel.maxCapacityLiters)) * 100)));
  const avgPerTrip = report.tripsCompleted > 0 ? Math.round(report.revenueEarned / report.tripsCompleted) : 0;

  const trains = Object.values(game.trainsets);
  let activeCount = 0;
  let parkedCount = 0;
  let maintCount = 0;
  let alertCount = 0;
  for (const t of trains) {
    if (t.status === 'breakdown' || t.status === 'waiting_fuel') alertCount++;
    else if (t.status === 'maintenance') maintCount++;
    else if (t.status === 'parked') parkedCount++;
    else activeCount++;
  }
  const rescueCount = Object.keys(game.rescueUnits ?? {}).length;
  const todayRev =
    finance.todayTicketRevenue +
    finance.todayDiningRevenue +
    finance.todayPsoRevenue +
    (finance.todayFreightRevenue ?? 0) +
    (finance.todayGovSubsidyRevenue ?? 0);
  const todayCost =
    finance.todayFuelSpend +
    (finance.todayElectricityCost ?? 0) +
    finance.todayStaffCost +
    finance.todayTrackAccessCost +
    finance.todayMaintenanceCost +
    (finance.todayCabinOpexCost ?? 0) +
    (finance.todayInfraUpkeepCost ?? 0) +
    (finance.todayLoanInterestCost ?? 0) +
    (finance.todayCompensationCost ?? 0);
  const todayNet = todayRev - todayCost;

  return (
    <div className="game-panel-backdrop" style={{ zIndex: 55 }}>
      <div className="game-panel offline-report-panel" role="dialog" aria-modal="true" aria-label={`Laporan Operasi ${company.name}`}>
        <div className="panel-header">
          <div className="panel-title">
            <Newspaper size={16} />
            <span>Laporan Operasi — {company.name}</span>
          </div>
          <span className="offline-report-clock mono">
            <Clock size={12} /> H{clock.day} · {clock.hhmm}
          </span>
        </div>

        <div className="panel-body offline-report-body">
          <div className="offline-report-period mono">
            <span>Jeda {formatMinutesCompact(minsReal)}</span>
            <span aria-hidden="true">·</span>
            <span>Simulasi {formatMinutesCompact(report.elapsedSimMin)}</span>
            {trains.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{trains.length} Armada</span>
              </>
            )}
          </div>

          <div className="offline-report-kpi-grid">
            <div className="offline-report-kpi">
              <div className="offline-report-kpi-label">
                <Wallet size={13} color="var(--emerald)" /> PENDAPATAN
              </div>
              <div className="offline-report-kpi-val mono" style={{ color: 'var(--emerald)' }}>
                <PriceTag amount={report.revenueEarned} signed total plain />
              </div>
              <div className="offline-report-kpi-sub mono">
                {avgPerTrip > 0 ? <PriceTag amount={avgPerTrip} suffix="per trip" size="xs" /> : <PriceTag amount={game.cash} prefix="Kas" total size="xs" />}
              </div>
            </div>

            <div className="offline-report-kpi">
              <div className="offline-report-kpi-label">
                <Users size={13} color="var(--cobalt)" /> PENUMPANG
              </div>
              <div className="offline-report-kpi-val mono" style={{ color: 'var(--cobalt)' }}>
                {report.passengersCarried.toLocaleString('id-ID')} org
              </div>
              <div className="offline-report-kpi-sub mono">{report.tripsCompleted} trip tuntas</div>
            </div>

            <div className="offline-report-kpi">
              <div className="offline-report-kpi-label">
                <Gauge size={13} color="var(--rail-orange)" /> KINERJA OTP
              </div>
              <div className="offline-report-kpi-val mono" style={{ color: game.otpPercent >= 85 ? 'var(--emerald)' : 'var(--amber)' }}>
                {Math.round(game.otpPercent)}%
              </div>
              <div className="offline-report-kpi-sub mono">Reputasi {Math.round(game.reputation)}/100</div>
            </div>

            <div className="offline-report-kpi">
              <div className="offline-report-kpi-label">
                <Wallet size={13} color="var(--cobalt)" /> POSISI KAS
              </div>
              <div className="offline-report-kpi-val mono" style={{ color: game.cash < 0 ? 'var(--vermilion)' : 'var(--ink)' }}>
                <PriceTag amount={game.cash} total plain />
              </div>
              <div className="offline-report-kpi-sub mono" style={{ color: todayNet >= 0 ? 'var(--emerald)' : 'var(--vermilion)' }}>
                Hari ini <PriceTag amount={todayNet} signed total plain />
              </div>
            </div>
          </div>

          <div className="offline-report-detail-grid">
            <div
              className="game-card offline-report-section"
              style={{ borderColor: report.stoppedForFuel ? 'var(--vermilion)' : 'var(--rule-soft)' }}
            >
              <div className="offline-report-row">
                <span className="offline-report-sec-title">
                  <Fuel size={13} color="var(--cobalt)" /> Solar Depo
                </span>
                <strong className="mono" style={{ fontSize: 12 }}>
                  -{report.fuelUsedLiters.toLocaleString('id-ID')} L
                </strong>
              </div>
              <div className="offline-report-bar" aria-hidden="true">
                <div
                  className="offline-report-bar-fill"
                  style={{
                    width: `${fuelPct}%`,
                    background: fuelPct < 20 ? 'var(--vermilion)' : fuelPct < 45 ? 'var(--amber)' : 'var(--cobalt)',
                  }}
                />
              </div>
              <div className="offline-report-row mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                <span>Sisa {Math.round(fuel.currentLiters).toLocaleString('id-ID')} L ({fuelPct}%)</span>
                <span>Maks {fuel.maxCapacityLiters.toLocaleString('id-ID')} L</span>
              </div>
              {report.stoppedForFuel && (
                <div className="offline-report-warn">
                  <AlertTriangle size={12} /> BBM sempat habis saat jeda
                </div>
              )}
            </div>

            <div className="game-card offline-report-section">
              <div className="offline-report-row">
                <span className="offline-report-sec-title">
                  <TrainFront size={13} color="var(--cobalt)" /> Status Armada
                </span>
                <strong className="mono" style={{ fontSize: 11.5 }}>{trains.length} KA</strong>
              </div>
              <div className="offline-report-pills mono">
                <span className="offline-pill ok">Dinas {activeCount}</span>
                <span className="offline-pill neutral">Depo {parkedCount}</span>
                {maintCount > 0 && <span className="offline-pill warn">Servis {maintCount}</span>}
                {alertCount > 0 && <span className="offline-pill danger">Gangguan {alertCount}</span>}
                {rescueCount > 0 && <span className="offline-pill rescue">NR {rescueCount}</span>}
              </div>
            </div>
          </div>

          {report.incidents.length > 0 && (
            <div className="game-card offline-report-incidents">
              <div className="offline-report-sec-title" style={{ color: 'var(--vermilion)' }}>
                <AlertTriangle size={13} /> Catatan Kejadian
              </div>
              <ul>
                {report.incidents.map((inc, idx) => (
                  <li key={`${inc}_${idx}`}>{inc}</li>
                ))}
              </ul>
            </div>
          )}

          <button type="button" className="game-btn primary" onClick={dismiss} style={{ width: '100%', padding: '10px 14px' }}>
            Lanjutkan Kendali Operasi
          </button>
        </div>
      </div>
    </div>
  );
}
