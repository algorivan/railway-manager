import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudOff,
  Compass,
  FolderOpen,
  Gauge,
  Layers,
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
import { CAREER_EXPANSIONS } from '../sim/researchTree';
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
const APP_VERSION = 'v0.3.20';

const OPERATIONAL_TIPS = [
  'PPKA 3-Aspek: Kereta lintas langsung (LS) otomatis memilih sepur lurus agar kecepatan terjaga tanpa belok wesel.',
  'Balai Yasa: Buka Balai Yasa baru (Kiaracondong, Yogyakarta, Gubeng) untuk menambah bay Overhaul PA & perakitan.',
  'KRL Commuter: Rangkaian KRL menggunakan Depo khusus (Depok, Manggarai, Bukit Duri, Bogor) dengan tarif subsidi PSO.',
  'Track Editor: Anda dapat menggambar percabangan jalur, mengatur batas kecepatan, dan memasang sinyal elektrik langsung di peta.',
  'Pemeriksaan Habis Dinas: Pastikan jeda turnaround minimal 20 menit sim agar lokomotif selalu prima tanpa penalti BLB.',
];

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
  const [tipIndex, setTipIndex] = useState(0);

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

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % OPERATIONAL_TIPS.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, []);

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

  const themeMeta: Record<DioramaTheme, { label: string; tag: string }> = {
    morning: { label: 'Pagi', tag: 'PAGI CERAH · LINTAS PARAHYANGAN' },
    dusk: { label: 'Senja', tag: 'SENJA PARAHYANGAN · CC 206 & KRL' },
    night: { label: 'Malam', tag: 'DINAS MALAM · SINYAL PPKA 3-ASPEK' },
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

      {/* Floating Minimal Header */}
      <header className="mm-header">
        <div className="mm-brand-lockup">
          <div className="mm-brand-crest" aria-hidden="true">
            <TrainFront size={19} strokeWidth={2.4} />
          </div>
          <div className="mm-brand-text">
            <div className="mm-brand-title-row">
              <span className="mm-brand-name">SEPUR SIMULATOR</span>
              <span className="mm-version-pill mono">{APP_VERSION}</span>
            </div>
            <span className="mm-brand-sub">NUSANTARA RAIL MANAGER</span>
          </div>
        </div>

        <div className="mm-header-controls">
          {/* Interactive Time-of-Day Switcher */}
          <div className="mm-theme-switcher" role="group" aria-label="Suasana Diorama">
            <button
              type="button"
              className={`mm-theme-btn${dioramaTheme === 'morning' ? ' active' : ''}`}
              onClick={() => {
                sfx.click();
                setDioramaTheme('morning');
                updateSettings?.({ defaultDioramaTheme: 'morning' });
              }}
              title="Suasana Pagi"
            >
              <Sun size={13} />
              <span>Pagi</span>
            </button>
            <button
              type="button"
              className={`mm-theme-btn${dioramaTheme === 'dusk' ? ' active' : ''}`}
              onClick={() => {
                sfx.click();
                setDioramaTheme('dusk');
                updateSettings?.({ defaultDioramaTheme: 'dusk' });
              }}
              title="Suasana Senja"
            >
              <Sunrise size={13} />
              <span>Senja</span>
            </button>
            <button
              type="button"
              className={`mm-theme-btn${dioramaTheme === 'night' ? ' active' : ''}`}
              onClick={() => {
                sfx.click();
                setDioramaTheme('night');
                updateSettings?.({ defaultDioramaTheme: 'night' });
              }}
              title="Suasana Malam"
            >
              <Moon size={13} />
              <span>Malam</span>
            </button>
          </div>

          {/* Compact Cloud Account Pill */}
          <button
            type="button"
            className={`mm-pill-btn${cloudUser ? ' is-connected' : ''}`}
            onClick={() => {
              sfx.click();
              setActiveModal('cloud');
            }}
            aria-label="Akun Cloud Save"
          >
            {cloudSyncStatus === 'syncing' ? (
              <Loader2 size={13} className="spin-icon" />
            ) : cloudSyncStatus === 'error' ? (
              <CloudOff size={13} />
            ) : cloudUser ? (
              <CheckCircle2 size={13} />
            ) : (
              <Cloud size={13} />
            )}
            <span className="mm-pill-label">
              {cloudUser ? (cloudUser.displayName ?? 'Cloud Aktif') : 'Cloud Save'}
            </span>
          </button>

          {/* Audio Ambience Mute Toggle */}
          <button
            type="button"
            className={`mm-icon-btn${muted ? ' is-muted' : ''}`}
            onClick={handleToggleAudio}
            aria-label={muted ? 'Aktifkan Audio' : 'Bisukan Audio'}
            title={muted ? 'Aktifkan Audio Stasiun' : 'Bisukan Audio'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          {/* Options / Pengaturan Quick Trigger */}
          <button
            type="button"
            className="mm-icon-btn"
            onClick={() => {
              sfx.click();
              setActiveModal('options');
            }}
            aria-label="Pengaturan Permainan (Options)"
            title="Pengaturan (Options)"
          >
            <Settings size={15} />
          </button>
        </div>
      </header>

      {/* Main Asymmetric Split Content */}
      <main className="mm-main">
        {/* Left Action Rail */}
        <section className="mm-rail" aria-label="Menu Utama">
          <div className="mm-hero-copy">
            <div className="mm-eyebrow mono">
              <span className="mm-live-dot" />
              KONSESI PERKERETAAPIAN JAWA
            </div>
            <h1 className="mm-headline">Kendalikan Lintas Nusantara.</h1>
            <p className="mm-tagline">
              Rancang relasi KA Jarak Jauh, KRL Commuter, dan Angkutan Barang dengan persinyalan PPKA nyata dari era Gen 1 hingga elektrifikasi modern.
            </p>
          </div>

          {/* Hero Continue CTA (when save exists) */}
          {latestSlot && (
            <button
              type="button"
              className="mm-continue-card"
              onClick={handleContinueLatest}
              disabled={isEntering}
            >
              <div className="mm-continue-top">
                <span className="mm-continue-eyebrow">
                  <Play size={12} fill="currentColor" /> LANJUTKAN PERJALANAN
                </span>
                <span
                  className={`mm-mode-tag mono ${latestSlot.gameMode === 'sandbox' ? 'sandbox' : 'career'}`}
                >
                  {latestSlot.gameMode === 'sandbox' ? 'SANDBOX' : 'CAREER'} · SLOT{' '}
                  {latestSlot.slotId.replace('slot_', '')}
                </span>
              </div>
              <div className="mm-continue-body">
                <span
                  className="mm-slot-crest mono"
                  style={{ background: latestSlot.accentColor || '#ec7d00' }}
                >
                  {latestSlot.companyCode}
                </span>
                <div className="mm-continue-meta">
                  <strong className="mm-continue-company">{latestSlot.companyName}</strong>
                  <span className="mm-continue-stats mono">
                    Hari {latestSlot.day} · {formatRupiahCompact(latestSlot.cash)} ·{' '}
                    {latestSlot.fleetCount} KA
                  </span>
                </div>
                <ArrowRight size={17} className="mm-continue-arrow" />
              </div>
            </button>
          )}

          {/* Clean Primary Action Stack */}
          <nav className="mm-action-stack" aria-label="Navigasi Awal">
            <button
              type="button"
              className={`mm-action-item${!latestSlot ? ' is-primary' : ''}`}
              onClick={() => openNewGameFlow()}
            >
              <span className="mm-action-ico career">
                <Plus size={16} />
              </span>
              <span className="mm-action-copy">
                <strong>Permainan Baru</strong>
                <small>Rintis Career Mode atau bangun bebas di Sandbox</small>
              </span>
              <ChevronRight size={16} className="mm-action-chevron" />
            </button>

            <button
              type="button"
              className="mm-action-item"
              onClick={() => {
                sfx.click();
                setConfirmDeleteSlot(null);
                setActiveModal('saves');
              }}
            >
              <span className="mm-action-ico saves">
                <FolderOpen size={15} />
              </span>
              <span className="mm-action-copy">
                <strong>Muat &amp; Kelola Simpanan</strong>
                <small>
                  {filledCount > 0
                    ? `${filledCount} dari 4 slot terisi · Lokal & Cloud`
                    : '4 slot penyimpanan siap dipakai'}
                </small>
              </span>
              <span className="mm-action-badge mono">{filledCount}/4</span>
            </button>

            <div className="mm-action-split">
              <button
                type="button"
                className="mm-action-tile"
                onClick={() => {
                  sfx.unlockAndPreload();
                  sfx.click();
                  setActiveModal('gallery');
                }}
              >
                <span className="mm-action-ico gallery">
                  <Box size={15} />
                </span>
                <strong>Galeri Armada 3D</strong>
                <small>Inspeksi lokomotif &amp; kereta</small>
              </button>

              <button
                type="button"
                className="mm-action-tile"
                onClick={() => {
                  sfx.click();
                  setActiveModal('guidebook');
                }}
              >
                <span className="mm-action-ico guide">
                  <BookOpen size={15} />
                </span>
                <strong>Panduan Operasi</strong>
                <small>PPKA, Balai Yasa &amp; GAPEKA</small>
              </button>
            </div>

            <button
              type="button"
              className="mm-action-item"
              onClick={() => {
                sfx.click();
                setActiveModal('options');
              }}
            >
              <span className="mm-action-ico options">
                <Settings size={15} />
              </span>
              <span className="mm-action-copy">
                <strong>Pengaturan (Options)</strong>
                <small>Grafis 3D/2D, mixer audio, notifikasi &amp; gameplay</small>
              </span>
              <ChevronRight size={16} className="mm-action-chevron" />
            </button>
          </nav>
        </section>

        {/* Right Open Diorama Breathing Space + Subtle Telemetry Pill */}
        <aside className="mm-diorama-overlay-info" aria-hidden="true">
          <div className="mm-live-telemetry">
            <span className="mm-signal-dot" />
            <span className="mono">{themeMeta[dioramaTheme].tag}</span>
          </div>
        </aside>
      </main>

      {/* Slim Bottom Operational Tip Strip */}
      <footer className="mm-footer">
        <div className="mm-tip-strip">
          <span className="mm-tip-badge mono">INFO PPKA</span>
          <span className="mm-tip-text">{OPERATIONAL_TIPS[tipIndex]}</span>
        </div>
        <div className="mm-footer-specs mono">
          <span>367 Stasiun Jawa</span>
          <span>·</span>
          <span>3D &amp; 2D Emplasemen</span>
        </div>
      </footer>

      {/* ====================================================================
          SUB-OVERLAY 1: NEW GAME 2-STEP WIZARD (CAREER / SANDBOX)
         ==================================================================== */}
      {activeModal === 'new_game' && (
        <div
          className="mm-modal-backdrop"
          onClick={() => setActiveModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Buat Permainan Baru"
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
                <div>
                  <div className="mm-modal-title">
                    {newGameStep === 1 ? 'Pilih Mode & Markas Konsesi' : 'Identitas Operator & Slot'}
                  </div>
                  <div className="mm-modal-sub mono">
                    LANGKAH {newGameStep} DARI 2 ·{' '}
                    {selectedMode === 'career' ? 'CAREER MODE' : 'SANDBOX MODE'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="panel-close"
                aria-label="Tutup Permainan Baru"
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
                        Mulai dari Ekonomi Gen 1 (K3 106) &amp; 5 stasiun inti. Kembangkan armada lewat R&amp;D dan buka 4 tahap ekspansi.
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
                        Seluruh R&amp;D Gen 1–3, semua kelas gerbong, Lingkar Jabodetabek &amp; 4 ekspansi langsung terbuka dengan kas Rp 500 M.
                      </p>
                      <div className="main-menu-expansion-chips">
                        <span className="expansion-mini-chip unlocked">✓ Semua Gen 1–3</span>
                        <span className="expansion-mini-chip unlocked">✓ Lingkar Jabodetabek</span>
                        <span className="expansion-mini-chip unlocked">✓ Rp 500 M</span>
                      </div>
                    </button>
                  </div>

                  {/* Starting Hub Selector */}
                  <div className="game-card" style={{ gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                      <Compass size={13} color="var(--cobalt)" /> MARKAS KONSESI AWAL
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
                          <span style={{ fontSize: 10, opacity: 0.85 }}>Gambir / Senen – Bandung</span>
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
                    Lanjut ke Profil Perusahaan <ArrowRight size={14} />
                  </button>
                </>
              ) : (
                <>
                  {/* Career Roadmap Summary */}
                  {selectedMode === 'career' && (
                    <div className="game-card" style={{ background: 'var(--cobalt-soft)', borderColor: 'rgba(0,90,156,0.2)', gap: 6 }}>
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
                              {exp.order === 1 ? 'Aktif Awal (Gen 1 K3 106)' : 'Dibuka melalui R&D'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Company Profile */}
                  <div className="game-card" style={{ gap: 8 }}>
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
                    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                      <div style={{ flex: '1 1 130px' }}>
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
                        <label style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--muted)' }}>
                          WARNA EMBLEM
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

                    <div style={{ marginTop: 2 }}>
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

                  <button
                    type="button"
                    className="game-btn primary"
                    onClick={handleStartNew}
                    disabled={isEntering}
                    style={{ width: '100%', padding: '12px 18px', fontSize: 13 }}
                  >
                    <Zap size={14} /> Mulai {selectedMode === 'career' ? 'Career Mode' : 'Sandbox Mode'} (Slot {targetSlot.replace('slot_', '')})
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
          aria-label="Kelola 4 Slot Penyimpanan"
        >
          <div className="mm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="mm-modal-header">
              <div>
                <div className="mm-modal-title">Slot Penyimpanan ({filledCount}/4)</div>
                <div className="mm-modal-sub mono">CAREER &amp; SANDBOX · LOKAL &amp; CLOUD</div>
              </div>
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
          aria-label="Sinkronisasi Akun Cloud"
        >
          <div className="mm-modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="mm-modal-header">
              <div>
                <div className="mm-modal-title">Akun &amp; Cloud Save</div>
                <div className="mm-modal-sub mono">SINKRONISASI WEB · ANDROID · DESKTOP</div>
              </div>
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
                <Loader2 size={15} className="spin-icon" /> Memuat Galeri Armada 3D...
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
                <Loader2 size={15} className="spin-icon" /> Memuat Panduan Operasi...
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
                <Loader2 size={15} className="spin-icon" /> Memuat Pengaturan...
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
