import { Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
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
  Pause,
  Play,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  TrainFront,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { DEFAULT_GAME_SETTINGS } from '../sim/gameSettings';
import { SAVE_SLOT_IDS } from '../sim/storage';
import type { GameMode, SaveSlotId, StartingHub, TempoMode } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { CloudAccountCard } from './CloudAccountCard';
import { formatRupiahCompact } from './format';
import { MainMenuDioramaCanvas } from './MainMenuDioramaCanvas';
import { resolveDioramaTheme } from './menu/dutyDayPalettes';
import { DUTY_BEATS } from './menu/dutyDayTimeline';
import type { LaunchKind } from './menu/journeyStages';
import { lazyPage } from './menu/lazyPage';
import { MenuPage, useLayerFocus } from './menu/MenuPage';
import { MENU_SLIDE_MS, useMenuPages, type MenuPageId } from './menu/menuPages';

const RollingStockPreviewModal = lazyPage(() =>
  import('../three3d/RollingStockPreviewModal').then((m) => m.RollingStockPreviewModal)
);
const GuidebookContent = lazyPage(() => import('./GuidebookPanel').then((m) => m.GuidebookContent));
const OptionsContent = lazyPage(() => import('./OptionsModal').then((m) => m.OptionsContent));

const PAGE_TITLES: Record<MenuPageId, string> = {
  new_mode: 'Mode Permainan',
  new_profile: 'Profil Operator',
  saves: 'Simpanan',
  cloud: 'Cloud Save',
  gallery: 'Galeri 3D',
  guidebook: 'Panduan',
  options: 'Pengaturan',
};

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

function PageLoading() {
  return (
    <div className="mm-page-loading" role="status">
      <Loader2 size={18} className="spin-icon" /> Memuat...
    </div>
  );
}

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
  const beginLaunch = useGameStore((s) => s.beginLaunch);
  const isEntering = useGameStore((s) => Boolean(s.launch));
  const isLeaving = useGameStore((s) => Boolean(s.launch?.done && s.mapReady));

  const focusRef = useRef<HTMLDivElement | null>(null);
  const [beat, setBeat] = useState(0);
  const [scenePaused, setScenePaused] = useState(false);
  const [systemReducesMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
  const isStill = settings.reduceMotion || systemReducesMotion;
  const { layers, instant, open, back, dropLeaving } = useMenuPages(isStill);
  const openCount = layers.filter((l) => !l.leaving).length;
  const homeRef = useRef<HTMLDivElement | null>(null);
  useLayerFocus(homeRef, openCount === 0);

  // Fetched once the title screen is up, so these pages slide in with their content
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const page of [OptionsContent, GuidebookContent, RollingStockPreviewModal]) {
        page.preload().catch(() => undefined);
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, []);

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
    if (mode) open('new_mode', 'new_profile');
    else open('new_mode');
  };

  const triggerLaunch = (kind: LaunchKind, title: string, action: () => Promise<void>) => {
    if (isEntering) return;
    sfx.unlockAndPreload();
    if (!muted) {
      sfx.playWestminsterChime(1, 0.42);
    }
    beginLaunch(kind, title);
    // Let the loading state paint and the station bell start before the heavy work
    window.setTimeout(() => {
      void action();
    }, 60);
  };

  const handleContinueLatest = () => {
    if (!latestSlot) return;
    handleLoadSlot(latestSlot.slotId);
  };

  const handleLoadSlot = (slotId: SaveSlotId) => {
    triggerLaunch('load', saveSlots[slotId]?.companyName ?? 'Indonesia Railway Manager', () =>
      loadSaveSlot(slotId)
    );
  };

  const handleStartNew = () => {
    const cleanName = name.trim() || 'Nusantara Rail';
    const cleanCode =
      code
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4) || 'NR';

    triggerLaunch('new', cleanName, () =>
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

  const openPage = (page: MenuPageId) => {
    sfx.unlockAndPreload();
    sfx.click();
    setConfirmDeleteSlot(null);
    open(page);
  };

  const cloudStatus =
    cloudSyncStatus === 'syncing'
      ? 'Menyinkronkan'
      : cloudSyncStatus === 'error'
        ? 'Gagal sinkron'
        : cloudUser
          ? (cloudUser.displayName ?? 'Cloud aktif')
          : 'Cloud Save';

  const renderPage = (id: MenuPageId, settled: boolean, leaving: boolean): ReactNode => {
    switch (id) {
      case 'new_mode':
        return (
          <div className="mm-page-body">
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
                open('new_profile');
              }}
            >
              Lanjut <ArrowRight size={14} />
            </button>
          </div>
        );
      case 'new_profile':
        return (
          <div className="mm-page-body">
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
          </div>
        );
      case 'saves':
        return (
          <div className="mm-page-body">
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
        );
      case 'cloud':
        return (
          <div className="mm-page-body">
            <CloudAccountCard />
          </div>
        );
      case 'gallery':
        return (
          <Suspense fallback={<PageLoading />}>
            <RollingStockPreviewModal page canvasReady={settled} canvasPaused={leaving} />
          </Suspense>
        );
      case 'guidebook':
        return (
          <Suspense fallback={<PageLoading />}>
            <GuidebookContent />
          </Suspense>
        );
      case 'options':
        return (
          <Suspense fallback={<PageLoading />}>
            <OptionsContent onClose={back} />
          </Suspense>
        );
    }
  };

  return (
    <div
      className={`mm-shell${isEntering ? ' is-entering' : ''}${isLeaving ? ' is-leaving' : ''}${instant ? ' is-instant' : ''}`}
      style={{ '--mm-slide-ms': `${MENU_SLIDE_MS}ms` } as CSSProperties}
      inert={isEntering}
    >
      <div
        ref={homeRef}
        className={`mm-home${openCount > 0 ? ' is-covered' : ''}`}
        inert={openCount > 0}
      >
        <div className="mm-diorama-stage">
          <MainMenuDioramaCanvas
            theme={resolveDioramaTheme(settings.defaultDioramaTheme)}
            focusRef={focusRef}
            paused={scenePaused || isEntering || layers.length > 0}
            still={isStill}
            maxFps={settings.graphicsQuality === 'low' ? 30 : settings.fpsLimit}
            companyCode={latestSlot?.companyCode ?? null}
            companyColor={latestSlot?.accentColor ?? null}
            onBeatChange={setBeat}
          />
        </div>

        <header className="mm-header">
          <div className="mm-brand">
            <span className="mm-brand-crest" aria-hidden="true">
              <TrainFront strokeWidth={2.2} />
            </span>
            <h1 className="mm-brand-name">Indonesia Railway Manager</h1>
          </div>

          <div className="mm-header-controls">
            <button
              type="button"
              className={`mm-round-btn${cloudUser ? ' is-connected' : ''}`}
              onClick={() => openPage('cloud')}
              aria-label={`Akun cloud: ${cloudStatus}`}
              title={cloudStatus}
            >
              {cloudSyncStatus === 'syncing' ? (
                <Loader2 size={18} className="spin-icon" />
              ) : cloudSyncStatus === 'error' ? (
                <CloudOff size={18} />
              ) : cloudUser ? (
                <CheckCircle2 size={18} />
              ) : (
                <Cloud size={18} />
              )}
            </button>
            <button
              type="button"
              className={`mm-round-btn${muted ? ' is-muted' : ''}`}
              onClick={handleToggleAudio}
              aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
              title={muted ? 'Audio Mati' : 'Audio Aktif'}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <button
              type="button"
              className="mm-round-btn"
              onClick={() => openPage('options')}
              aria-label="Pengaturan"
              title="Pengaturan"
            >
              <Settings size={18} />
            </button>
          </div>
        </header>

        <main className="mm-main">
          <nav className="mm-rail" aria-label="Menu utama">
            {latestSlot && (
              <button
                type="button"
                className="mm-btn is-primary"
                onClick={handleContinueLatest}
                title={latestSlot.companyName}
              >
                <Play size={18} fill="currentColor" />
                <strong>Lanjutkan</strong>
              </button>
            )}

            <button
              type="button"
              className={`mm-btn${latestSlot ? '' : ' is-primary'}`}
              onClick={() => openNewGameFlow()}
            >
              <Plus size={18} />
              <strong>Main Baru</strong>
            </button>

            <button type="button" className="mm-btn" onClick={() => openPage('saves')}>
              <FolderOpen size={18} />
              <strong>Simpanan</strong>
            </button>

            <div className="mm-btn-pair">
              <button type="button" className="mm-btn" onClick={() => openPage('gallery')}>
                <Box size={18} />
                <strong>Galeri 3D</strong>
              </button>
              <button type="button" className="mm-btn" onClick={() => openPage('guidebook')}>
                <BookOpen size={18} />
                <strong>Panduan</strong>
              </button>
            </div>
          </nav>

          <div className="mm-stage-col">
            <div className="mm-stage-focus" ref={focusRef} />
            <div className="mm-beats">
              {!isStill && (
                <button
                  type="button"
                  className="mm-beat-toggle"
                  onClick={() => setScenePaused((p) => !p)}
                  aria-label={scenePaused ? 'Putar animasi' : 'Jeda animasi'}
                >
                  {scenePaused ? <Play size={15} fill="currentColor" /> : <Pause size={15} fill="currentColor" />}
                </button>
              )}
              <ol aria-label="Perjalanan Malang ke Bandung">
                {DUTY_BEATS.map((b, i) => (
                  <li key={b.id} className={i === beat ? 'is-now' : i < beat ? 'is-past' : undefined}>
                    {b.label}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </main>
      </div>

      {layers.map((layer, i) => (
        <MenuPage
          key={layer.id}
          title={layer.id === 'saves' ? `Simpanan (${filledCount}/4)` : PAGE_TITLES[layer.id]}
          step={layer.id === 'new_mode' ? '1/2' : layer.id === 'new_profile' ? '2/2' : undefined}
          position={layer.leaving ? 'leaving' : i === openCount - 1 ? 'current' : 'covered'}
          instant={instant}
          onBack={back}
          onGone={() => dropLeaving(layer.id)}
        >
          {(settled) => renderPage(layer.id, settled, layer.leaving)}
        </MenuPage>
      ))}
    </div>
  );
}
