import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  CheckCircle2,
  Cloud,
  CloudOff,
  Compass,
  FolderOpen,
  Gauge,
  Loader2,
  Moon,
  Play,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  TrainFront,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { DEFAULT_GAME_SETTINGS } from '../sim/gameSettings';
import { SAVE_SLOT_IDS } from '../sim/storage';
import type { GameMode, SaveSlotId, StartingHub, TempoMode } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { CloudAccountCard } from './CloudAccountCard';
import { formatRupiahCompact } from './format';
import { MainMenuDioramaCanvas, type DioramaTheme } from './MainMenuDioramaCanvas';

const RollingStockPreviewModal = lazy(() =>
  import('../three3d/RollingStockPreviewModal').then((m) => ({
    default: m.RollingStockPreviewModal,
  }))
);
const GuidebookPanel = lazy(() =>
  import('./GuidebookPanel').then((m) => ({ default: m.GuidebookPanel }))
);
const OptionsModal = lazy(() =>
  import('./OptionsModal').then((m) => ({ default: m.OptionsModal }))
);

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

type ActiveModal = null | 'new_game' | 'saves' | 'cloud' | 'gallery' | 'guidebook' | 'options';

export function MainMenuScreen() {
  const saveSlots = useGameStore((s) => s.saveSlots);
  const loadSaveSlot = useGameStore((s) => s.loadSaveSlot);
  const deleteSlot = useGameStore((s) => s.deleteSlot);
  const startNewCompanyInSlot = useGameStore((s) => s.startNewCompanyInSlot);
  const cloudUser = useGameStore((s) => s.cloudUser);
  const cloudSyncStatus = useGameStore((s) => s.cloudSyncStatus);
  const muted = useGameStore((s) => s.muted);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const settings = useGameStore((s) => s.settings ?? DEFAULT_GAME_SETTINGS);
  const updateSettings = useGameStore((s) => s.updateSettings);

  const [dioramaTheme, setDioramaTheme] = useState<DioramaTheme>(
    () => settings.defaultDioramaTheme ?? 'dusk'
  );
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [newGameStep, setNewGameStep] = useState<1 | 2>(1);
  const [isEntering, setIsEntering] = useState(false);

  useEffect(() => {
    setDioramaTheme(settings.defaultDioramaTheme);
  }, [settings.defaultDioramaTheme]);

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

  const openNewGameFlow = (mode?: GameMode, slotOverride?: SaveSlotId) => {
    sfx.unlockAndPreload();
    sfx.click();
    if (mode) {
      setSelectedMode(mode);
      if (mode === 'sandbox' && name === 'Nusantara Rail') {
        setName('Sandbox Express');
        setCode('SBX');
      } else if (mode === 'career' && name === 'Sandbox Express') {
        setName('Nusantara Rail');
        setCode('NR');
      }
    }
    const chosenSlot =
      slotOverride ?? SAVE_SLOT_IDS.find((sid) => !saveSlots[sid]) ?? 'slot_1';
    setTargetSlot(chosenSlot);
    setNewGameStep(mode ? 2 : 1);
    setActiveModal('new_game');
  };

  const triggerLaunch = (action: () => Promise<void>) => {
    if (isEntering) return;
    sfx.unlockAndPreload();
    if (!muted) {
      sfx.playWestminsterChime(1, 0.42);
    }
    setIsEntering(true);
    window.setTimeout(() => {
      void action();
    }, 180);
  };

  const handleContinueLatest = () => {
    if (!latestSlot) return;
    triggerLaunch(() => loadSaveSlot(latestSlot.slotId));
  };

  const handleLoadSlot = (slotId: SaveSlotId) => {
    triggerLaunch(() => loadSaveSlot(slotId));
  };

  const handleStartNew = () => {
    const cleanName = name.trim() || 'Nusantara Rail';
    const cleanCode =
      code
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4) || 'NR';

    triggerLaunch(() =>
      startNewCompanyInSlot(targetSlot, {
        name: cleanName,
        code: cleanCode,
        primaryColor: '#005a9c',
        accentColor,
        tempoMode,
        startingHub,
        gameMode: selectedMode,
        createdAtRealMs: Date.now(),
      })
    );
  };

  const handleToggleAudio = () => {
    sfx.unlockAndPreload();
    toggleMute();
    if (muted) {
      sfx.playSample('station_ambience', { volume: 0.22, preventOverlap: true });
    }
  };

  return (
    <div className={`mm-shell${isEntering ? ' is-entering' : ''}`}>
      {/* Full-Bleed 60fps Living Railway Diorama Background */}
      <div className="mm-diorama-stage">
        <MainMenuDioramaCanvas
          theme={dioramaTheme}
          paused={activeModal === 'gallery' || Boolean(settings.reduceMotion)}
        />
        <div className="mm-diorama-scrim" aria-hidden="true" />
      </div>

      {/* Minimal Top-Right Utility Controls (Icon-Only) */}
      <header className="mm-header">
        <div className="mm-header-controls">
          <div className="mm-theme-switcher" role="group" aria-label="Waktu">
            <button
              type="button"
              className={`mm-theme-btn${dioramaTheme === 'morning' ? ' active' : ''}`}
              onClick={() => {
                sfx.click();
                setDioramaTheme('morning');
                updateSettings?.({ defaultDioramaTheme: 'morning' });
              }}
              aria-label="Pagi"
              title="Pagi"
            >
              <Sun size={14} />
            </button>
            <button
              type="button"
              className={`mm-theme-btn${dioramaTheme === 'dusk' ? ' active' : ''}`}
              onClick={() => {
                sfx.click();
                setDioramaTheme('dusk');
                updateSettings?.({ defaultDioramaTheme: 'dusk' });
              }}
              aria-label="Senja"
              title="Senja"
            >
              <Sunrise size={14} />
            </button>
            <button
              type="button"
              className={`mm-theme-btn${dioramaTheme === 'night' ? ' active' : ''}`}
              onClick={() => {
                sfx.click();
                setDioramaTheme('night');
                updateSettings?.({ defaultDioramaTheme: 'night' });
              }}
              aria-label="Malam"
              title="Malam"
            >
              <Moon size={14} />
            </button>
          </div>

          <button
            type="button"
            className={`mm-icon-btn${cloudUser ? ' is-connected' : ''}`}
            onClick={() => {
              sfx.click();
              setActiveModal('cloud');
            }}
            aria-label={cloudUser ? `Cloud (${cloudUser.displayName ?? 'Aktif'})` : 'Cloud'}
            title={cloudUser ? (cloudUser.displayName ?? 'Cloud') : 'Cloud'}
          >
            {cloudSyncStatus === 'syncing' ? (
              <Loader2 size={15} className="spin-icon" />
            ) : cloudSyncStatus === 'error' ? (
              <CloudOff size={15} />
            ) : cloudUser ? (
              <CheckCircle2 size={15} />
            ) : (
              <Cloud size={15} />
            )}
          </button>

          <button
            type="button"
            className={`mm-icon-btn${muted ? ' is-muted' : ''}`}
            onClick={handleToggleAudio}
            aria-label={muted ? 'Audio Mati' : 'Audio Aktif'}
            title={muted ? 'Audio Mati' : 'Audio Aktif'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
        </div>
      </header>

      {/* Clean Cardless Title + 1–2 Word Menu List */}
      <main className="mm-main">
        <section className="mm-rail" aria-label="Menu Utama">
          <div className="mm-title-block">
            <div className="mm-brand-crest" aria-hidden="true">
              <TrainFront size={22} strokeWidth={2.4} />
            </div>
            <h1 className="mm-brand-title">SEPUR SIMULATOR</h1>
          </div>

          <nav className="mm-action-stack" aria-label="Navigasi Awal">
            {latestSlot && (
              <button
                type="button"
                className="mm-menu-btn is-continue"
                onClick={handleContinueLatest}
                disabled={isEntering}
                title={latestSlot.companyName}
              >
                <Play size={16} fill="currentColor" />
                <span>Lanjutkan</span>
              </button>
            )}

            <button
              type="button"
              className={`mm-menu-btn${!latestSlot ? ' is-primary' : ''}`}
              onClick={() => openNewGameFlow()}
            >
              <Plus size={16} />
              <span>Main Baru</span>
            </button>

            <button
              type="button"
              className="mm-menu-btn"
              onClick={() => {
                sfx.click();
                setConfirmDeleteSlot(null);
                setActiveModal('saves');
              }}
            >
              <FolderOpen size={15} />
              <span>Simpanan</span>
            </button>

            <button
              type="button"
              className="mm-menu-btn"
              onClick={() => {
                sfx.unlockAndPreload();
                sfx.click();
                setActiveModal('gallery');
              }}
            >
              <Box size={15} />
              <span>Galeri 3D</span>
            </button>

            <button
              type="button"
              className="mm-menu-btn"
              onClick={() => {
                sfx.click();
                setActiveModal('guidebook');
              }}
            >
              <BookOpen size={15} />
              <span>Panduan</span>
            </button>

            <button
              type="button"
              className="mm-menu-btn"
              onClick={() => {
                sfx.click();
                setActiveModal('options');
              }}
            >
              <Settings size={15} />
              <span>Pengaturan</span>
            </button>
          </nav>
        </section>
      </main>

      {/* ====================================================================
          SUB-OVERLAY 1: NEW GAME 2-STEP WIZARD (CAREER / SANDBOX)
         ==================================================================== */}
      {activeModal === 'new_game' && (
        <div
          className="mm-modal-backdrop"
          onClick={() => setActiveModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Main Baru"
        >
          <div className="mm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="mm-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {newGameStep === 2 && (
                  <button
                    type="button"
                    className="game-btn"
                    style={{ padding: '4px 8px', fontSize: 11 }}
                    onClick={() => {
                      sfx.click();
                      setNewGameStep(1);
                    }}
                  >
                    <ArrowLeft size={13} />
                  </button>
                )}
                <div className="mm-modal-title">
                  {newGameStep === 1 ? 'Mode Permainan' : 'Profil Operator'}
                </div>
              </div>
              <button
                type="button"
                className="panel-close"
                aria-label="Tutup"
                onClick={() => setActiveModal(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="mm-modal-body">
              {newGameStep === 1 ? (
                <>
                  <div className="main-menu-mode-grid">
                    <button
                      type="button"
                      className={`main-menu-mode-card career${selectedMode === 'career' ? ' is-selected' : ''}`}
                      onClick={() => {
                        sfx.click();
                        setSelectedMode('career');
                        if (name === 'Sandbox Express') {
                          setName('Nusantara Rail');
                          setCode('NR');
                        }
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                        <span className="main-menu-mode-pill career">
                          <Trophy size={12} /> CAREER
                        </span>
                        <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--cobalt)' }}>
                          GEN 1–3
                        </span>
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--ink)', marginTop: 4 }}>
                        Rintis Konsesi
                      </div>
                      <p style={{ margin: 0, fontSize: 11, color: 'var(--muted)', lineHeight: 1.35, textAlign: 'left' }}>
                        Mulai dari 5 stasiun inti dan kembangkan armada lewat R&amp;D.
                      </p>
                    </button>

                    <button
                      type="button"
                      className={`main-menu-mode-card sandbox${selectedMode === 'sandbox' ? ' is-selected' : ''}`}
                      onClick={() => {
                        sfx.click();
                        setSelectedMode('sandbox');
                        if (name === 'Nusantara Rail') {
                          setName('Sandbox Express');
                          setCode('SBX');
                        }
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                        <span className="main-menu-mode-pill sandbox">
                          <Sparkles size={12} /> SANDBOX
                        </span>
                        <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: '#0f766e' }}>
                          Rp 500 M
                        </span>
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--ink)', marginTop: 4 }}>
                        Operasi Bebas
                      </div>
                      <p style={{ margin: 0, fontSize: 11, color: 'var(--muted)', lineHeight: 1.35, textAlign: 'left' }}>
                        Semua sarana, koridor, dan R&amp;D langsung terbuka.
                      </p>
                    </button>
                  </div>

                  {/* Starting Hub Selector */}
                  <div className="game-card" style={{ gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                      <Compass size={13} color="var(--cobalt)" /> KORIDOR AWAL
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 7 }}>
                      <button
                        type="button"
                        className={`game-btn ${startingHub === 'west' ? 'primary' : ''}`}
                        onClick={() => {
                          sfx.click();
                          setStartingHub('west');
                        }}
                        style={{ justifyContent: 'space-between', padding: '10px 12px' }}
                      >
                        <span style={{ textAlign: 'left' }}>
                          <strong style={{ display: 'block', fontSize: 12 }}>Koridor Barat</strong>
                          <span style={{ fontSize: 10, opacity: 0.85 }}>Jakarta – Bandung</span>
                        </span>
                        <span className="mono" style={{ fontSize: 10 }}>175 KM</span>
                      </button>
                      <button
                        type="button"
                        className={`game-btn ${startingHub === 'east' ? 'primary' : ''}`}
                        onClick={() => {
                          sfx.click();
                          setStartingHub('east');
                        }}
                        style={{ justifyContent: 'space-between', padding: '10px 12px' }}
                      >
                        <span style={{ textAlign: 'left' }}>
                          <strong style={{ display: 'block', fontSize: 12 }}>Koridor Timur</strong>
                          <span style={{ fontSize: 10, opacity: 0.85 }}>Surabaya – Malang</span>
                        </span>
                        <span className="mono" style={{ fontSize: 10 }}>96 KM</span>
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="game-btn primary"
                    style={{ width: '100%', padding: '11px 16px', fontSize: 12.5 }}
                    onClick={() => {
                      sfx.click();
                      setNewGameStep(2);
                    }}
                  >
                    Lanjut <ArrowRight size={14} />
                  </button>
                </>
              ) : (
                <>
                  {/* Company Profile */}
                  <div className="game-card" style={{ gap: 8 }}>
                    <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.5 }}>
                      NAMA OPERATOR
                    </label>
                    <input
                      className="game-input"
                      value={name}
                      maxLength={24}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama perusahaan"
                    />
                    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                      <div style={{ flex: '1 1 130px' }}>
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
                        <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                          WARNA
                        </label>
                        <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                          {EMBLEM_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              aria-label={`Warna ${c}`}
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

                  {/* Tempo & Save Slot */}
                  <div className="game-card" style={{ gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                      <Gauge size={13} color="var(--cobalt)" /> TEMPO
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <button
                        type="button"
                        className={`game-btn ${tempoMode === 'easy' ? 'success' : ''}`}
                        onClick={() => setTempoMode('easy')}
                        style={{ justifyContent: 'space-between', padding: '9px 11px' }}
                      >
                        <strong style={{ fontSize: 12 }}>Easy</strong>
                        <span className="mono" style={{ fontSize: 10, opacity: 0.85 }}>4×</span>
                      </button>
                      <button
                        type="button"
                        className={`game-btn ${tempoMode === 'realistic' ? 'primary' : ''}`}
                        onClick={() => setTempoMode('realistic')}
                        style={{ justifyContent: 'space-between', padding: '9px 11px' }}
                      >
                        <strong style={{ fontSize: 12 }}>Realistic</strong>
                        <span className="mono" style={{ fontSize: 10, opacity: 0.85 }}>1×</span>
                      </button>
                    </div>

                    <div style={{ marginTop: 2 }}>
                      <label style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)' }}>
                        SLOT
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

                  <button
                    type="button"
                    className="game-btn primary"
                    onClick={handleStartNew}
                    disabled={isEntering}
                    style={{ width: '100%', padding: '12px 18px', fontSize: 13 }}
                  >
                    <Zap size={14} /> Mulai
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          SUB-OVERLAY 2: 4 SAVE SLOTS MANAGER
         ==================================================================== */}
      {activeModal === 'saves' && (
        <div
          className="mm-modal-backdrop"
          onClick={() => setActiveModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Simpanan"
        >
          <div className="mm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="mm-modal-header">
              <div className="mm-modal-title">Simpanan ({filledCount}/4)</div>
              <button
                type="button"
                className="panel-close"
                aria-label="Tutup Daftar Simpanan"
                onClick={() => setActiveModal(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="mm-modal-body">
              <CloudAccountCard compact />

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {SAVE_SLOT_IDS.map((sid, idx) => {
                  const meta = saveSlots[sid];
                  return (
                    <div key={sid} className="game-card" style={{ gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                          <span
                            className="company-crest"
                            style={{
                              width: 36,
                              height: 36,
                              fontSize: 12,
                              borderRadius: 10,
                              background: meta?.accentColor ?? '#cbd5e1',
                              flexShrink: 0,
                            }}
                          >
                            {meta ? meta.companyCode : `S${idx + 1}`}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--ink)' }}>
                              Slot {idx + 1}: {meta ? meta.companyName : 'Kosong'}
                            </div>
                            {meta && (
                              <div className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                                {meta.gameMode === 'sandbox' ? 'SANDBOX' : 'CAREER'} · H{meta.day} · {formatRupiahCompact(meta.cash)} · {meta.fleetCount} KA · {formatSavedTime(meta.savedAtMs)}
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
                                onClick={() => handleLoadSlot(sid)}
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
                                  Hapus?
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
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          SUB-OVERLAY 3: CLOUD ACCOUNT SYNC MODAL
         ==================================================================== */}
      {activeModal === 'cloud' && (
        <div
          className="mm-modal-backdrop"
          onClick={() => setActiveModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Cloud Save"
        >
          <div className="mm-modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="mm-modal-header">
              <div className="mm-modal-title">Cloud Save</div>
              <button
                type="button"
                className="panel-close"
                aria-label="Tutup Cloud Save"
                onClick={() => setActiveModal(null)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="mm-modal-body">
              <CloudAccountCard />
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          SUB-OVERLAY 4: LAZY 3D ROLLING STOCK SHOWROOM
         ==================================================================== */}
      {activeModal === 'gallery' && (
        <Suspense
          fallback={
            <div className="mm-modal-backdrop">
              <div className="mm-loading-pill">
                <Loader2 size={15} className="spin-icon" /> Memuat...
              </div>
            </div>
          }
        >
          <RollingStockPreviewModal onClose={() => setActiveModal(null)} />
        </Suspense>
      )}

      {/* ====================================================================
          SUB-OVERLAY 5: LAZY GUIDEBOOK PANEL
         ==================================================================== */}
      {activeModal === 'guidebook' && (
        <Suspense
          fallback={
            <div className="mm-modal-backdrop">
              <div className="mm-loading-pill">
                <Loader2 size={15} className="spin-icon" /> Memuat...
              </div>
            </div>
          }
        >
          <GuidebookPanel onClose={() => setActiveModal(null)} />
        </Suspense>
      )}

      {/* ====================================================================
          SUB-OVERLAY 6: LAZY OPTIONS / SETTINGS MODAL
         ==================================================================== */}
      {activeModal === 'options' && (
        <Suspense
          fallback={
            <div className="mm-modal-backdrop">
              <div className="mm-loading-pill">
                <Loader2 size={15} className="spin-icon" /> Memuat...
              </div>
            </div>
          }
        >
          <OptionsModal onClose={() => setActiveModal(null)} />
        </Suspense>
      )}
    </div>
  );
}
