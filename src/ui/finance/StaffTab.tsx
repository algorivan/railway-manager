import { RotateCcw, Smile } from 'lucide-react';
import { getDailyStaffPayroll, getRequiredStaff } from '../../sim/economy';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';
import type { GameState, FinanceLedger } from '../../sim/types';

interface StaffTabProps {
  game: GameState;
  f: FinanceLedger;
}

/** Tab SDM: jumlah staf, gaji, dan pelatihan. */
export function StaffTab({ game, f }: StaffTabProps) {
  const adjustStaff = useGameStore((s) => s.adjustStaff);
  const setSalaryAndTraining = useGameStore((s) => s.setSalaryAndTraining);
  const resetGame = useGameStore((s) => s.resetGame);
  const req = getRequiredStaff(game);
  const dailyPayroll = getDailyStaffPayroll(game);
  const roles = [
    { key: 'masinis', label: 'Masinis' },
    { key: 'kondektur', label: 'Kondektur' },
    { key: 'teknisi', label: 'Teknisi' },
    { key: 'stasiun', label: 'Stasiun' },
  ] as const;

  return (
    <div className="ws-masonry">
      <div className="game-card highlight">
        <div className="u-row u-between u-gap-6">
          <span className="u-fs-11 u-fw-800 u-c-muted">
            KUOTA KRU <PriceTag amount={12_000_000} suffix="per orang" size="xs" />
          </span>
          <span
            className="badge-tag u-bg-emerald-soft u-c-emerald u-fs-9"
            style={{ border: '1px solid var(--emerald)' }}
          >
            AUTO
          </span>
        </div>
        {roles.map((r) => {
          const count = game.staff[r.key];
          const needed = req[r.key];
          const short = count < needed;
          return (
            <div
              className="u-row u-between u-p-7-9"
              key={r.key}
              style={{
                background: short ? 'var(--vermilion-soft)' : 'var(--surface)',
                border: `1px solid ${short ? 'var(--vermilion)' : 'var(--rule-soft)'}`,
              }}
            >
              <div>
                <div className="u-fs-12 u-fw-800">{r.label}</div>
                <div className="mono u-fs-10" style={{ color: short ? 'var(--vermilion)' : 'var(--muted)' }}>
                  Min {needed}
                </div>
              </div>
              <div className="u-row u-gap-6">
                <button
                  type="button"
                  className="game-btn u-p-4-9"
                  disabled={count <= needed}
                  onClick={() => adjustStaff(r.key, -1)}
                >
                  -
                </button>
                <span className="mono u-text-center u-fw-800" style={{ minWidth: 22 }}>
                  {count}
                </span>
                <button
                  type="button"
                  className="game-btn primary u-p-4-9"
                  disabled={game.cash < 12_000_000}
                  onClick={() => adjustStaff(r.key, 1)}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="game-card">
        <div className="u-row u-between">
          <span className="u-row u-gap-6 u-fs-12 u-fw-800">
            <Smile size={14} color={game.staff.morale < 55 ? 'var(--vermilion)' : 'var(--emerald)'} />
            Moral {game.staff.morale}%
          </span>
          <span className="mono u-fs-11 u-c-cobalt u-fw-800">
            <PriceTag amount={dailyPayroll} total suffix="per hari" size="xs" />
          </span>
        </div>
        <div className="meter-track">
          <div
            className="meter-fill"
            style={{
              width: `${game.staff.morale}%`,
              background: game.staff.morale < 55 ? 'var(--vermilion)' : 'var(--emerald)',
            }}
          />
        </div>

        <div>
          <div className="u-flex u-between u-fs-11">
            <span>Gaji</span>
            <strong className="mono">{Math.round(game.staff.salaryMultiplier * 100)}%</strong>
          </div>
          <input
            type="range"
            className="game-slider"
            min={0.75}
            max={1.35}
            step={0.05}
            value={game.staff.salaryMultiplier}
            onChange={(e) => setSalaryAndTraining(Number(e.target.value), game.staff.trainingLevel)}
          />
        </div>

        <div>
          <div className="u-flex u-between u-fs-11">
            <span>Pelatihan</span>
            <strong className="mono">Lv.{game.staff.trainingLevel}/5</strong>
          </div>
          <input
            type="range"
            className="game-slider"
            min={1}
            max={5}
            step={1}
            value={game.staff.trainingLevel}
            onChange={(e) => setSalaryAndTraining(game.staff.salaryMultiplier, Number(e.target.value))}
          />
        </div>
      </div>

      <div className="game-card u-between u-items-center" style={{ flexDirection: 'row' }}>
        <span className="u-fs-11-5 u-c-muted" style={{ fontWeight: 750 }}>
          Akumulasi Pendapatan
        </span>
        <span className="mono u-fs-13 u-fw-800 u-c-cobalt">
          <PriceTag amount={f.lifetimeRevenue} total size="xs" />
        </span>
      </div>

      <button
        type="button"
        className="game-btn danger ws-end-action"
        onClick={() => {
          if (window.confirm('Reset save dan mulai perusahaan baru?')) {
            void resetGame();
          }
        }}
      >
        <RotateCcw size={13} /> Reset Save
      </button>
    </div>
  );
}
