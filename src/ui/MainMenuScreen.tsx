import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  FolderOpen,
  Gauge,
  HardDrive,
  Layers,
  Play,
  Plus,
  Sparkles,
  Trash2,
  TrainFront,
  Trophy,
  Zap,
} from 'lucide-react';
import { CAREER_EXPANSIONS } from '../sim/researchTree';
import { SAVE_SLOT_IDS } from '../sim/storage';
import type { GameMode, SaveSlotId, StartingHub, TempoMode } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { CloudAccountCard } from './CloudAccountCard';
import { formatRupiahCompact } from './format';

const EMBLEM_COLORS = ['#ec7d00', '#005a9c', '#2ea44f', '#c81e2b', '#004376', '#6d28d9'];

function formatSavedTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return 'Baru saja';
  }
}

export function MainMenuScreen() {
  const saveSlots = useGameStore((s) => s.saveSlots);
  const loadSaveSlot = useGameStore((s) => s.loadSaveSlot);
  const deleteSlot = useGameStore((s) => s.deleteSlot);
  const startNewCompanyInSlot = useGameStore((s) => s.startNewCompanyInSlot);

  const [view, setView] = useState<'welcome' | 'new_game' | 'saves'>('welcome');
  const [selectedMode, setSelectedMode] = useState<GameMode>('career');
  const [targetSlot, setTargetSlot] = useState<SaveSlotId>(() => {
    const empty = SAVE_SLOT_IDS.find((sid) => !saveSlots[sid]);
    return empty ?? 'slot_1';
  });
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<SaveSlotId | null>(null);

  const [name, setName] = useState('Nusantara Rail');
  const [code, setCode] = useState('NR');
  const [accentColor, setAccentColor] = useState(EMBLEM_COLORS[0]);
  const [startingHub, setStartingHub] = useState<StartingHub>('west');
  const [tempoMode, setTempoMode] = useState<TempoMode>('easy');

  const latestSlot = useMemo(() => {
    const filled = SAVE_SLOT_IDS.map((id) => saveSlots[id]).filter(Boolean);
    if (filled.length === 0) return null;
    return filled.sort((a, b) => b!.savedAtMs - a!.savedAtMs)[0]!;
  }, [saveSlots]);

  const filledCount = SAVE_SLOT_IDS.filter((id) => Boolean(saveSlots[id])).length;

  const openNewGameFlow = (mode: GameMode, slotOverride?: SaveSlotId) => {
    setSelectedMode(mode);
    const chosenSlot =
      slotOverride ?? SAVE_SLOT_IDS.find((sid) => !saveSlots[sid]) ?? 'slot_1';
    setTargetSlot(chosenSlot);
    if (mode === 'sandbox' && name === 'Nusantara Rail') {
      setName('Sandbox Express');
      setCode('SBX');
    } else if (mode === 'career' && name === 'Sandbox Express') {
      setName('Nusantara Rail');
      setCode('NR');
    }
    setView('new_game');
  };

  const handleStart = () => {
    const cleanName = name.trim() || 'Nusantara Rail';
    const cleanCode =
      code
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4) || 'NR';

    void startNewCompanyInSlot(targetSlot, {
      name: cleanName,
      code: cleanCode,
      primaryColor: '#005a9c',
      accentColor,
      tempoMode,
      startingHub,
      gameMode: selectedMode,
      createdAtRealMs: Date.now(),
    });
  };

  return (
    <div className="onboarding-backdrop main-menu-backdrop">
      <div className="onboarding-card main-menu-card">
        {/* Top Banner */}
        <div className="onboarding-pass-banner">
          <span>SEPUR SIMULATOR · NUSANTARA RAIL MANAGER</span>
          <TrainFront size={18} color="#ffffff" />
        </div>

        <div className="onboarding-pass-body" style={{ overflowY: 'auto', maxHeight: 'calc(100dvh - 84px)' }}>
          {view === 'welcome' && (
            <>
              {/* Hero Welcome Header */}
              <div className="main-menu-hero">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    className="company-crest"
                    style={{
                      width: 48,
                      height: 48,
                      fontSize: 17,
                      borderRadius: 14,
                      background: 'linear-gradient(135deg, #ec7d00 0%, #f59e0b 100%)',
                      boxShadow: '0 6px 16px rgba(236, 125, 0, 0.35)',
                    }}
                  >
                    SS
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h1 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: 'var(--cobalt)', letterSpacing: '-0.02em', lineHeight: 1.15 }}>
                      Selamat Datang di Sepur Simulator
                    </h1>
                    <p style={{ margin: '3px 0 0', fontSize: 11.5, fontWeight: 600, color: 'var(--muted)' }}>
                      Bangun jaringan perkeretaapian Nusantara dari Gen 1 hingga era elektrifikasi modern.
                    </p>
                  </div>
                </div>

                {latestSlot && (
                  <button
                    type="button"
                    className="game-btn success"
                    onClick={() => void loadSaveSlot(latestSlot.slotId)}
                    style={{
                      width: '100%',
                      padding: '11px 14px',
                      justifyContent: 'space-between',
                      fontSize: 12.5,
                      marginTop: 10,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                      <Play size={15} fill="currentColor" />
                      <span>
                        Lanjutkan: <strong>{latestSlot.companyName}</strong> (Slot {latestSlot.slotId.replace('slot_', '')})
                      </span>
                    </span>
                    <span className="mono" style={{ fontSize: 10.5, opacity: 0.92 }}>
                      {latestSlot.gameMode === 'sandbox' ? 'SANDBOX' : 'CAREER'} · H{latestSlot.day}
                    </span>
                  </button>
                )}
              </div>

              {/* Cloud Save Account & Multi-Device Sync */}
              <CloudAccountCard />

              {/* Primary Mode Selector Cards */}
              <div className="main-menu-mode-grid">
                <button
                  type="button"
                  className="main-menu-mode-card career"
                  onClick={() => openNewGameFlow('career')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <span className="main-menu-mode-pill career">
                      <Trophy size={12} /> CAREER MODE
                    </span>
                    <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--cobalt)' }}>
                      GEN 1 → GEN 3
                    </span>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--ink)', marginTop: 4 }}>
                    Rintis Konsesi dari Nol
                  </div>
                  <p style={{ margin: 0, fontSize: 11, color: 'var(--muted)', lineHeight: 1.4, textAlign: 'left' }}>
                    Mulai dari Ekonomi Gen 1 (K3 106) & fokus 5 stasiun inti Jabodetabek. Kembangkan gerbong lewat R&amp;D dan buka 4 tahap ekspansi.
                  </p>
                  <div className="main-menu-expansion-chips">
                    {CAREER_EXPANSIONS.map((exp) => (
                      <span key={exp.id} className="expansion-mini-chip">
                        {exp.order}. {exp.shortTitle}
                      </span>
                    ))}
                  </div>
                </button>

                <button
                  type="button"
                  className="main-menu-mode-card sandbox"
                  onClick={() => openNewGameFlow('sandbox')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <span className="main-menu-mode-pill sandbox">
                      <Sparkles size={12} /> SANDBOX MODE
                    </span>
                    <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: '#0f766e' }}>
                      BEBAS PENUH
                    </span>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--ink)', marginTop: 4 }}>
                    Eksperimen &amp; Desain Bebas
                  </div>
                  <p style={{ margin: 0, fontSize: 11, color: 'var(--muted)', lineHeight: 1.4, textAlign: 'left' }}>
                    Seluruh riset R&amp;D Gen 1–3, semua kelas gerbong, Lingkar Jabodetabek &amp; 4 ekspansi langsung terbuka dengan modal Rp 500 M.
                  </p>
                  <div className="main-menu-expansion-chips">
                    <span className="expansion-mini-chip unlocked">✓ Semua Gen 1–3</span>
                    <span className="expansion-mini-chip unlocked">✓ Lingkar Jabodetabek</span>
                    <span className="expansion-mini-chip unlocked">✓ Rp 500 M</span>
                  </div>
                </button>
              </div>

              {/* Save Slots Summary Button */}
              <div className="game-card" style={{ gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, color: 'var(--cobalt)' }}>
                    <HardDrive size={14} /> SLOT PENYIMPANAN ({filledCount}/4 TERISI)
                  </div>
                  <button
                    type="button"
                    className="game-btn"
                    style={{ padding: '4px 10px', fontSize: 10.5 }}
                    onClick={() => setView('saves')}
                  >
                    <FolderOpen size={12} /> Kelola 4 Slot
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 7 }}>
                  {SAVE_SLOT_IDS.map((sid, idx) => {
                    const meta = saveSlots[sid];
                    return (
                      <div
                        key={sid}
                        className={`save-slot-mini-card ${meta ? 'filled' : 'empty'}`}
                        onClick={() => {
                          if (meta) {
                            void loadSaveSlot(sid);
                          } else {
                            openNewGameFlow('career', sid);
                          }
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                          <span className="mono" style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--muted)' }}>
                            SLOT {idx + 1}
                          </span>
                          {meta ? (
                            <span
                              className="badge-tag mono"
                              style={{
                                fontSize: 8.5,
                                padding: '1px 6px',
                                background: meta.gameMode === 'sandbox' ? '#ccfbf1' : 'var(--cobalt-soft)',
                                color: meta.gameMode === 'sandbox' ? '#0f766e' : 'var(--cobalt)',
                              }}
                            >
                              {meta.gameMode === 'sandbox' ? 'SANDBOX' : 'CAREER'}
                            </span>
                          ) : (
                            <span style={{ fontSize: 9, color: 'var(--muted)', fontWeight: 700 }}>Kosong</span>
                          )}
                        </div>
                        {meta ? (
                          <>
                            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {meta.companyName}
                            </div>
                            <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                              H{meta.day} · {formatRupiahCompact(meta.cash)} · {meta.fleetCount} KA
                            </div>
                          </>
                        ) : (
                          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--cobalt)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                            <Plus size={12} /> Mulai Baru di Slot {idx + 1}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {view === 'saves' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <button
                  type="button"
                  className="game-btn"
                  style={{ padding: '5px 10px', fontSize: 11 }}
                  onClick={() => setView('welcome')}
                >
                  <ArrowLeft size={13} /> Kembali
                </button>
                <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--cobalt)' }}>
                  4 Slot Penyimpanan (Career &amp; Sandbox)
                </div>
              </div>

              <CloudAccountCard compact />

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {SAVE_SLOT_IDS.map((sid, idx) => {
                  const meta = saveSlots[sid];
                  return (
                    <div key={sid} className="game-card" style={{ gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className="company-crest"
                            style={{
                              width: 34,
                              height: 34,
                              fontSize: 12,
                              borderRadius: 10,
                              background: meta?.accentColor ?? '#cbd5e1',
                            }}
                          >
                            {meta ? meta.companyCode : `S${idx + 1}`}
                          </span>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--ink)' }}>
                              Slot {idx + 1}: {meta ? meta.companyName : 'Kosong'}
                            </div>
                            <div className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                              {meta
                                ? `${meta.gameMode === 'sandbox' ? 'SANDBOX' : 'CAREER'} · Hari ${meta.day} · ${formatRupiahCompact(meta.cash)} · ${meta.fleetCount} KA · ${meta.routeCount} Rute`
                                : 'Siap untuk penyimpanan Career Mode atau Sandbox Mode'}
                            </div>
                            {meta && (
                              <div style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                                Tersimpan {formatSavedTime(meta.savedAtMs)} · {meta.expansionsUnlockedCount}/4 Ekspansi
                              </div>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          {meta ? (
                            <>
                              <button
                                type="button"
                                className="game-btn primary"
                                style={{ padding: '6px 11px', fontSize: 11 }}
                                onClick={() => void loadSaveSlot(sid)}
                              >
                                <Play size={11} /> Muat
                              </button>
                              {confirmDeleteSlot === sid ? (
                                <button
                                  type="button"
                                  className="game-btn danger"
                                  style={{ padding: '6px 10px', fontSize: 10.5 }}
                                  onClick={() => {
                                    void deleteSlot(sid);
                                    setConfirmDeleteSlot(null);
                                  }}
                                >
                                  Yakin Hapus?
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="game-btn"
                                  style={{ padding: '6px 8px', fontSize: 11, color: 'var(--vermilion)' }}
                                  onClick={() => setConfirmDeleteSlot(sid)}
                                  title="Hapus Slot"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="game-btn primary"
                                style={{ padding: '5px 10px', fontSize: 10.5 }}
                                onClick={() => openNewGameFlow('career', sid)}
                              >
                                + Career
                              </button>
                              <button
                                type="button"
                                className="game-btn success"
                                style={{ padding: '5px 10px', fontSize: 10.5 }}
                                onClick={() => openNewGameFlow('sandbox', sid)}
                              >
                                + Sandbox
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {view === 'new_game' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <button
                  type="button"
                  className="game-btn"
                  style={{ padding: '5px 10px', fontSize: 11 }}
                  onClick={() => setView('welcome')}
                >
                  <ArrowLeft size={13} /> Menu Utama
                </button>
                <span
                  className={`main-menu-mode-pill ${selectedMode}`}
                  style={{ fontSize: 10 }}
                >
                  {selectedMode === 'career' ? <Trophy size={11} /> : <Sparkles size={11} />}
                  {selectedMode === 'career' ? 'CAREER MODE' : 'SANDBOX MODE'}
                </span>
              </div>

              {/* Mode Switcher + Target Save Slot */}
              <div className="game-card" style={{ gap: 8 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <button
                    type="button"
                    className={`game-btn ${selectedMode === 'career' ? 'primary' : ''}`}
                    onClick={() => setSelectedMode('career')}
                  >
                    <Trophy size={13} /> Career Mode
                  </button>
                  <button
                    type="button"
                    className={`game-btn ${selectedMode === 'sandbox' ? 'success' : ''}`}
                    onClick={() => setSelectedMode('sandbox')}
                  >
                    <Sparkles size={13} /> Sandbox Mode
                  </button>
                </div>

                <div>
                  <label style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)' }}>
                    SIMPAN KE SLOT (1–4)
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5, marginTop: 4 }}>
                    {SAVE_SLOT_IDS.map((sid, idx) => {
                      const occupied = Boolean(saveSlots[sid]);
                      return (
                        <button
                          key={sid}
                          type="button"
                          className={`game-btn ${targetSlot === sid ? 'primary' : ''}`}
                          style={{ padding: '6px 4px', fontSize: 10, flexDirection: 'column', gap: 1 }}
                          onClick={() => setTargetSlot(sid)}
                        >
                          <span className="mono">Slot {idx + 1}</span>
                          <span style={{ fontSize: 8.5, opacity: 0.85 }}>
                            {occupied ? 'Timpa' : 'Kosong'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Career Expansion Roadmap Preview */}
              {selectedMode === 'career' && (
                <div className="game-card" style={{ background: 'var(--cobalt-soft)', borderColor: 'rgba(0,90,156,0.22)', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 800, color: 'var(--cobalt)' }}>
                    <Layers size={13} /> TAHAP EKSPANSI CAREER MODE
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                    {CAREER_EXPANSIONS.map((exp) => (
                      <div
                        key={exp.id}
                        style={{
                          padding: '6px 8px',
                          borderRadius: 8,
                          background: '#ffffff',
                          border: exp.order === 1 ? '1.5px solid var(--emerald)' : '1px solid var(--rule-soft)',
                        }}
                      >
                        <div style={{ fontSize: 10, fontWeight: 800, color: exp.order === 1 ? 'var(--emerald)' : 'var(--ink)' }}>
                          {exp.order}. {exp.shortTitle} {exp.order === 1 ? '✓' : '🔒'}
                        </div>
                        <div style={{ fontSize: 9, color: 'var(--muted)', lineHeight: 1.25, marginTop: 1 }}>
                          {exp.order === 1
                            ? 'Aktif Awal (Gen 1 K3 106)'
                            : 'Dibuka melalui Pohon Riset R&D'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Company Profile */}
              <div className="game-card">
                <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.5 }}>
                  NAMA PERUSAHAAN OPERATOR
                </label>
                <input
                  className="game-input"
                  value={name}
                  maxLength={24}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Jawa Ekspres"
                />
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                      KODE LOKO (2–4 HURUF)
                    </label>
                    <input
                      className="game-input mono"
                      value={code}
                      maxLength={4}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>WARNA EMBLEM</label>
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
                  <Compass size={13} color="var(--cobalt)" /> MARKAS KONSESI AWAL
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <button
                    type="button"
                    className={`game-btn ${startingHub === 'west' ? 'primary' : ''}`}
                    onClick={() => setStartingHub('west')}
                    style={{ justifyContent: 'space-between' }}
                  >
                    <span>Koridor Barat: Gambir / Senen – Bandung</span>
                    <span className="mono" style={{ fontSize: 10 }}>175 KM</span>
                  </button>
                  <button
                    type="button"
                    className={`game-btn ${startingHub === 'east' ? 'primary' : ''}`}
                    onClick={() => setStartingHub('east')}
                    style={{ justifyContent: 'space-between' }}
                  >
                    <span>Koridor Timur: Surabaya – Malang</span>
                    <span className="mono" style={{ fontSize: 10 }}>96 KM</span>
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 800, color: 'var(--muted)', marginTop: 4 }}>
                  <Gauge size={13} color="var(--cobalt)" /> MODE TEMPO WAKTU
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    className={`game-btn ${tempoMode === 'easy' ? 'success' : ''}`}
                    onClick={() => setTempoMode('easy')}
                    style={{ flexDirection: 'column', alignItems: 'flex-start', padding: '8px 10px', textAlign: 'left' }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 800 }}>EASY</div>
                    <div className="mono" style={{ fontSize: 10, opacity: 0.85 }}>4× Real-Time</div>
                  </button>
                  <button
                    type="button"
                    className={`game-btn ${tempoMode === 'realistic' ? 'primary' : ''}`}
                    onClick={() => setTempoMode('realistic')}
                    style={{ flexDirection: 'column', alignItems: 'flex-start', padding: '8px 10px', textAlign: 'left' }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 800 }}>REALISTIC</div>
                    <div className="mono" style={{ fontSize: 10, opacity: 0.85 }}>1× Real-Time</div>
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="game-btn primary"
                onClick={handleStart}
                style={{ width: '100%', padding: '12px 18px', fontSize: 13 }}
              >
                <Zap size={14} /> Mulai {selectedMode === 'career' ? 'Career Mode' : 'Sandbox Mode'} (Slot {targetSlot.replace('slot_', '')})
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
