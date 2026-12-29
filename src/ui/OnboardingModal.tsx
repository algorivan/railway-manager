import { useState } from 'react';
import { Compass, Gauge, TrainFront } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import type { StartingHub, TempoMode } from '../sim/types';

const EMBLEM_COLORS = ['#ec7d00', '#005a9c', '#2ea44f', '#c81e2b', '#004376', '#6d28d9'];

export function OnboardingModal() {
  const startNewCompany = useGameStore((s) => s.startNewCompany);
  const [name, setName] = useState('Nusantara Rail');
  const [code, setCode] = useState('NR');
  const [accentColor, setAccentColor] = useState(EMBLEM_COLORS[0]);
  const [startingHub, setStartingHub] = useState<StartingHub>('west');
  const [tempoMode, setTempoMode] = useState<TempoMode>('easy');

  const handleStart = () => {
    const cleanName = name.trim() || 'Nusantara Rail';
    const cleanCode =
      code
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4) || 'NR';

    startNewCompany({
      name: cleanName,
      code: cleanCode,
      primaryColor: '#005a9c',
      accentColor,
      tempoMode,
      startingHub,
      createdAtRealMs: Date.now(),
    });
  };

  return (
    <div className="onboarding-backdrop">
      <div className="onboarding-card">
        <div className="onboarding-pass-banner">
          <span>SEPUR SIMULATOR</span>
          <TrainFront size={18} color="#ffffff" />
        </div>

        <div className="onboarding-pass-body">
        <div
          className="u-row u-between"
          style={{ borderBottom: '2px dashed var(--rail-orange)', paddingBottom: 12 }}
        >
          <div className="u-row" style={{ gap: 11 }}>
            <div
              className="company-crest u-fs-15 u-r-12"
              style={{ width: 42, height: 42, background: accentColor }}
            >
              {code.toUpperCase().slice(0, 3) || 'NR'}
            </div>
            <div className="u-fw-800 u-c-cobalt" style={{ fontSize: 18, letterSpacing: '-0.02em', lineHeight: 1.15 }}>
              Profil Operator
            </div>
          </div>
        </div>

        <div className="game-card">
          <label className="u-fs-10-5 u-fw-800 u-c-muted" style={{ letterSpacing: 0.6 }}>
            NAMA OPERATOR
          </label>
          <input
            className="game-input"
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama perusahaan"
          />
          <div className="u-flex u-gap-10 u-items-end">
            <div className="u-flex-1">
              <label className="u-fs-10-5 u-fw-800 u-c-muted">
                KODE
              </label>
              <input
                className="game-input mono"
                value={code}
                maxLength={4}
                placeholder="Kode"
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            </div>
            <div>
              <label className="u-fs-10-5 u-fw-800 u-c-muted">WARNA</label>
              <div className="u-flex u-gap-5 u-mt-6">
                {EMBLEM_COLORS.map((c) => (
                  <button
                    className="u-r-full u-pointer"
                    key={c}
                    type="button"
                    onClick={() => setAccentColor(c)}
                    style={{ width: 24, height: 24, background: c, border: accentColor === c ? '2.5px solid var(--cobalt)' : '1.5px solid var(--rule-soft)', boxShadow: accentColor === c ? '0 0 0 2px #ffffff inset' : undefined }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="game-card">
          <div className="u-row u-gap-6 u-fs-10-5 u-fw-800 u-c-muted">
            <Compass size={13} color="var(--cobalt)" /> KORIDOR AWAL
          </div>
          <div className="u-col u-gap-6">
            <button
              type="button"
              className={`game-btn ${startingHub === 'west' ? 'primary' : ''} u-between`}
              onClick={() => setStartingHub('west')}
            >
              <span>Koridor Barat (Jakarta – Bandung)</span>
              <span className="mono u-fs-10">175 KM</span>
            </button>
            <button
              type="button"
              className={`game-btn ${startingHub === 'east' ? 'primary' : ''} u-between`}
              onClick={() => setStartingHub('east')}
            >
              <span>Koridor Timur (Surabaya – Malang)</span>
              <span className="mono u-fs-10">96 KM</span>
            </button>
          </div>
        </div>

        <div className="game-card">
          <div className="u-row u-gap-6 u-fs-10-5 u-fw-800 u-c-muted">
            <Gauge size={13} color="var(--cobalt)" /> TEMPO
          </div>
          <div className="u-grid u-cols-2 u-gap-8">
            <button
              type="button"
              className={`game-btn ${tempoMode === 'easy' ? 'success' : ''} u-between u-p-9-10`}
              onClick={() => setTempoMode('easy')}
              style={{ textTransform: 'none' }}
            >
              <strong>Easy</strong>
              <span className="mono u-fs-10">4×</span>
            </button>
            <button
              type="button"
              className={`game-btn ${tempoMode === 'realistic' ? 'primary' : ''} u-between u-p-9-10`}
              onClick={() => setTempoMode('realistic')}
              style={{ textTransform: 'none' }}
            >
              <strong>Realistic</strong>
              <span className="mono u-fs-10">1×</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          className="game-btn primary u-w-full u-fs-13"
          onClick={handleStart}
          style={{ padding: '12px 18px' }}
        >
          Mulai
        </button>
        </div>
      </div>
    </div>
  );
}
