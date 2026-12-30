import { useState } from 'react';
import {
  FastForward,
  Fuel,
  Map,
  Pause,
  Play,
  PlusCircle,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { areCheatsAllowed, formatSimClock, getTempoMultiplier } from '../sim/engine';
import { DYNAMIC_SCENARIOS } from '../sim/scenarioEvents';
import { useGameStore } from '../store/useGameStore';
import { SearchableSelect } from './SearchableSelect';
import { PriceTag } from './PriceTag';

const SPEED_OPTIONS: Array<{ mult: number; label: string }> = [
  { mult: 0, label: 'Jeda' },
  { mult: 1, label: '1×' },
  { mult: 2, label: '2×' },
  { mult: 5, label: '5×' },
  { mult: 10, label: '10×' },
  { mult: 30, label: '30×' },
  { mult: 60, label: '60×' },
  { mult: 120, label: '120×' },
];

const TIME_SKIP_OPTIONS: Array<{ min: number; label: string }> = [
  { min: 15, label: '+15 Menit' },
  { min: 60, label: '+1 Jam' },
  { min: 180, label: '+3 Jam' },
  { min: 360, label: '+6 Jam' },
  { min: 720, label: '+12 Jam' },
  { min: 1440, label: '+24 Jam (1 Hari)' },
];

const CASH_PRESETS = [10_000_000_000, 50_000_000_000, 250_000_000_000, 1_000_000_000_000];

/**
 * Time speed control, plus the Sandbox cheats. Career only shows the speed control.
 * - Live simulation time multiplier (Pause 0x .. 120x fast-forward)
 * - Instant time skip (+15m .. +24h)
 * - Add cash balance (strictly excludes daily revenue ledger in Staff/Finance panel!)
 * - Quick sandbox utilities (Refill all fuel, Repair all trains, Unlock all 79 Java stations)
 */
export function CheatPanel() {
  const game = useGameStore((s) => s.game);
  const timeSpeedMultiplier = useGameStore((s) => s.timeSpeedMultiplier);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setTimeSpeedMultiplier = useGameStore((s) => s.setTimeSpeedMultiplier);
  const cheatAddCash = useGameStore((s) => s.cheatAddCash);
  const cheatAdvanceTime = useGameStore((s) => s.cheatAdvanceTime);
  const cheatRefillAllFuel = useGameStore((s) => s.cheatRefillAllFuel);
  const cheatRepairAllTrains = useGameStore((s) => s.cheatRepairAllTrains);
  const cheatUnlockAllNetwork = useGameStore((s) => s.cheatUnlockAllNetwork);
  const triggerScenario = useGameStore((s) => s.triggerScenario);

  const [customMiliar, setCustomMiliar] = useState('25');
  const [selectedScenarioId, setSelectedScenarioId] = useState(DYNAMIC_SCENARIOS[0]?.id ?? '');

  if (!game) return null;

  const cheatsAllowed = areCheatsAllowed(game);
  const clock = formatSimClock(game.simTimeSec);
  const baseTempo = getTempoMultiplier(game.company.tempoMode);
  const effectiveTempo = baseTempo * timeSpeedMultiplier;
  const lockedSegCount = Object.values(game.segments).filter((s) => !s.unlocked).length;

  const handleCustomCash = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(customMiliar);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    cheatAddCash(Math.round(parsed * 1_000_000_000));
  };

  return (
    <div className="game-panel-backdrop" onClick={() => setActivePanel(null)}>
      <div className="game-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <Zap size={16} />
            <span>{cheatsAllowed ? 'Menu Cheat & Percepat Waktu' : 'Kecepatan Waktu'}</span>
          </div>
          <button type="button" className="panel-close" onClick={() => setActivePanel(null)}>
            <X size={15} />
          </button>
        </div>

        <div className="panel-body">
          {/* 1. Live Simulation Speed Multiplier */}
          <div className="game-card highlight">
            <div className="u-row u-between u-gap-8">
              <div className="u-row u-gap-6 u-fs-12 u-fw-800">
                <FastForward size={15} color="var(--cobalt)" />
                <span>KECEPATAN WAKTU SIMULASI (LIVE)</span>
              </div>
              <span
                className="badge-tag mono u-c-white"
                style={{
                  background:
                      timeSpeedMultiplier === 0
                        ? 'var(--vermilion)'
                        : timeSpeedMultiplier > 1
                          ? 'var(--amber)'
                          : 'var(--cobalt)',
                }}
              >
                {timeSpeedMultiplier === 0 ? 'JEDA' : `${effectiveTempo}× REALTIME`}
              </span>
            </div>

            <div className="mono u-fs-11 u-c-muted">
              Hari {clock.day} • {clock.hhmm} WIB
            </div>

            <div className="u-grid u-gap-6" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {SPEED_OPTIONS.map((opt) => {
                const isActive = timeSpeedMultiplier === opt.mult;
                return (
                  <button
                    key={opt.mult}
                    type="button"
                    className={`game-btn ${isActive ? 'primary' : ''} u-fs-11`}
                    style={{ padding: '8px 6px' }}
                    onClick={() => setTimeSpeedMultiplier(opt.mult)}
                  >
                    {opt.mult === 0 ? (
                      <Pause size={12} />
                    ) : opt.mult === 1 ? (
                      <Play size={12} />
                    ) : (
                      <FastForward size={12} />
                    )}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {cheatsAllowed && (
            <>
          {/* 2. Instant Time Skip */}
          <div className="game-card">
            <div className="u-fs-11-5 u-fw-800 u-c-ink">
              LOMPAT WAKTU
            </div>
            <div className="u-grid u-cols-3 u-gap-6">
              {TIME_SKIP_OPTIONS.map((opt) => (
                <button
                  key={opt.min}
                  type="button"
                  className="game-btn u-fs-10-5"
                  style={{ padding: '7px 6px' }}
                  onClick={() => cheatAdvanceTime(opt.min)}
                >
                  <FastForward size={11} /> {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Add Cash Balance (Strictly Excluded from Staff/Finance Daily Revenue!) */}
          <div className="game-card highlight">
            <div className="u-row u-between u-gap-8">
              <div className="u-row u-gap-6 u-fs-12 u-fw-800">
                <Wallet size={15} color="var(--emerald)" />
                <span>TAMBAH SALDO KAS</span>
              </div>
              <span className="mono u-fs-13 u-fw-800 u-c-emerald">
                <PriceTag amount={game.cash} total size="sm" />
              </span>
            </div>

            <div className="u-grid u-gap-6" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
              {CASH_PRESETS.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  className="game-btn success u-fs-11"
                  style={{ padding: '8px 6px' }}
                  onClick={() => cheatAddCash(amount)}
                >
                  <PriceTag amount={amount} signed size="xs" />
                </button>
              ))}
            </div>

            <form className="u-row u-gap-6" onSubmit={handleCustomCash}>
              <div className="u-row u-flex-1 u-gap-6">
                <span className="u-fs-11 u-fw-800 u-nowrap">Nominal (Miliar Rp):</span>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  className="game-input mono"
                  value={customMiliar}
                  onChange={(e) => setCustomMiliar(e.target.value)}
                />
              </div>
              <button type="submit" className="game-btn primary u-shrink-0" style={{ padding: '8px 12px' }}>
                <PlusCircle size={13} /> Tambah Kas
              </button>
            </form>
          </div>

          {/* 4. Extra Sandbox Helpers */}
          <div className="game-card">
            <div className="u-fs-11-5 u-fw-800 u-c-muted">
              UTILITAS SANDBOX CEPAT
            </div>
            <div className="u-col u-gap-6">
              <button type="button" className="game-btn" onClick={cheatRefillAllFuel}>
                <Fuel size={13} color="var(--emerald)" /> Isi Solar 100%
              </button>
              <button type="button" className="game-btn" onClick={cheatRepairAllTrains}>
                <Wrench size={13} color="var(--cobalt)" /> Perbaiki Armada 100%
              </button>
              <button
                type="button"
                className="game-btn"
                disabled={lockedSegCount === 0}
                onClick={cheatUnlockAllNetwork}
              >
                <Map size={13} color="var(--amber)" />{' '}
                {lockedSegCount === 0
                  ? 'Semua Jalur Terbuka'
                  : `Buka Semua Jalur (${lockedSegCount})`}
              </button>
            </div>
          </div>

          {/* 5. Twine Dynamic Scenario Launcher (#11 - #44) */}
          <div className="game-card">
            <div className="u-fs-11-5 u-fw-800 u-c-ink">
              UJI SKENARIO TWINE (#11–#44)
            </div>
            <div className="u-row u-gap-6">
              <SearchableSelect
                style={{ flex: 1, minWidth: 0 }}
                value={selectedScenarioId}
                searchPlaceholder="Cari nomor atau judul skenario..."
                options={DYNAMIC_SCENARIOS.map((sc) => ({
                  value: sc.id,
                  label: `#${sc.number} · ${sc.title}`,
                }))}
                onChange={(val) => setSelectedScenarioId(val)}
              />
              <button
                type="button"
                className="game-btn primary u-shrink-0"
                disabled={!selectedScenarioId || game.tutorialStep !== 'done'}
                onClick={() => triggerScenario(selectedScenarioId)}
              >
                Picu di Chat
              </button>
            </div>
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
