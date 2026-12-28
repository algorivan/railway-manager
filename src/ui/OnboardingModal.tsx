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
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '2px dashed var(--rail-orange)',
            paddingBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <div
              className="company-crest"
              style={{ width: 42, height: 42, fontSize: 15, borderRadius: 12, background: accentColor }}
            >
              {code.toUpperCase().slice(0, 3) || 'NR'}
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--cobalt)', letterSpacing: '-0.02em', lineHeight: 1.15 }}>
              Profil Operator
            </div>
          </div>
        </div>

        <div className="game-card">
          <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.6 }}>
            NAMA OPERATOR
          </label>
          <input
            className="game-input"
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama perusahaan"
          />
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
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
              <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>WARNA</label>
              <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                {EMBLEM_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAccentColor(c)}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      background: c,
                      border: accentColor === c ? '2.5px solid var(--cobalt)' : '1.5px solid var(--rule-soft)',
                      boxShadow: accentColor === c ? '0 0 0 2px #ffffff inset' : undefined,
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="game-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
            <Compass size={13} color="var(--cobalt)" /> KORIDOR AWAL
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              type="button"
              className={`game-btn ${startingHub === 'west' ? 'primary' : ''}`}
              onClick={() => setStartingHub('west')}
              style={{ justifyContent: 'space-between' }}
            >
              <span>Koridor Barat (Jakarta – Bandung)</span>
              <span className="mono" style={{ fontSize: 10 }}>175 KM</span>
            </button>
            <button
              type="button"
              className={`game-btn ${startingHub === 'east' ? 'primary' : ''}`}
              onClick={() => setStartingHub('east')}
              style={{ justifyContent: 'space-between' }}
            >
              <span>Koridor Timur (Surabaya – Malang)</span>
              <span className="mono" style={{ fontSize: 10 }}>96 KM</span>
            </button>
          </div>
        </div>

        <div className="game-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
            <Gauge size={13} color="var(--cobalt)" /> TEMPO
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              className={`game-btn ${tempoMode === 'easy' ? 'success' : ''}`}
              onClick={() => setTempoMode('easy')}
              style={{ justifyContent: 'space-between', padding: '9px 10px', textTransform: 'none' }}
            >
              <strong>Easy</strong>
              <span className="mono" style={{ fontSize: 10 }}>4×</span>
            </button>
            <button
              type="button"
              className={`game-btn ${tempoMode === 'realistic' ? 'primary' : ''}`}
              onClick={() => setTempoMode('realistic')}
              style={{ justifyContent: 'space-between', padding: '9px 10px', textTransform: 'none' }}
            >
              <strong>Realistic</strong>
              <span className="mono" style={{ fontSize: 10 }}>1×</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          className="game-btn primary"
          onClick={handleStart}
          style={{ width: '100%', padding: '12px 18px', fontSize: 13 }}
        >
          Mulai
        </button>
        </div>
      </div>
    </div>
  );
}
