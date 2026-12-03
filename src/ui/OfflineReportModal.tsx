import { Fuel, Newspaper, Users, Wallet } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact } from './format';

export function OfflineReportModal() {
  const report = useGameStore((s) => s.offlineReport);
  const dismiss = useGameStore((s) => s.dismissOfflineReport);
  const company = useGameStore((s) => s.game?.company);

  if (!report || !company) return null;

  const minsReal = Math.max(1, Math.round(report.elapsedRealSec / 60));

  return (
    <div className="game-panel-backdrop" style={{ zIndex: 55 }}>
      <div className="game-panel">
        <div className="panel-header">
          <div className="panel-title">
            <Newspaper size={16} />
            <span>Laporan Operasi — {company.name}</span>
          </div>
        </div>
        <div className="panel-body">
          <div className="mono" style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 700 }}>
            Jeda {minsReal} mnt · Sim {report.elapsedSimMin} mnt
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div className="game-card">
              <div style={{ fontSize: 10.5, color: 'var(--muted)', display: 'flex', gap: 5, fontWeight: 700 }}>
                <Wallet size={13} color="var(--emerald)" /> PENDAPATAN
              </div>
              <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--emerald)' }}>
                +{formatRupiahCompact(report.revenueEarned)}
              </div>
            </div>
            <div className="game-card">
              <div style={{ fontSize: 10.5, color: 'var(--muted)', display: 'flex', gap: 5, fontWeight: 700 }}>
                <Users size={13} color="var(--cobalt)" /> PENUMPANG
              </div>
              <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--cobalt)' }}>
                {report.passengersCarried.toLocaleString('id-ID')} org
              </div>
              <div style={{ fontSize: 10, color: 'var(--muted)' }}>{report.tripsCompleted} trip tuntas</div>
            </div>
          </div>

          <div className="game-card" style={{ borderColor: report.stoppedForFuel ? 'var(--vermilion)' : 'var(--rule-soft)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700 }}>
                <Fuel size={14} color="var(--cobalt)" /> Konsumsi Solar Depo
              </span>
              <strong className="mono">{report.fuelUsedLiters.toLocaleString('id-ID')} Liter</strong>
            </div>
            {report.stoppedForFuel && (
              <div style={{ fontSize: 11, color: 'var(--vermilion)', fontWeight: 800 }}>
                ⚠ BBM sempat habis
              </div>
            )}
          </div>

          <button type="button" className="game-btn primary" onClick={dismiss} style={{ width: '100%', padding: 11 }}>
            Lanjutkan Kendali Operasi
          </button>
        </div>
      </div>
    </div>
  );
}
