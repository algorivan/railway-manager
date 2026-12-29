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
import { PriceTag } from './PriceTag';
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
                <div className="u-row u-between u-w-full">
                  <span className="main-menu-mode-pill career">
                    <Trophy size={12} /> CAREER
                  </span>
                  <span className="mono u-fs-10 u-fw-800 u-c-cobalt">
                    GEN 1–3
                  </span>
                </div>
                <div className="u-fs-14 u-fw-900 u-c-ink u-mt-4">
                  Rintis Konsesi
                </div>
                <p className="u-m-0 u-fs-11 u-c-muted u-text-left" style={{ lineHeight: 1.35 }}>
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
                <div className="u-row u-between u-w-full">
                  <span className="main-menu-mode-pill sandbox">
                    <Sparkles size={12} /> SANDBOX
                  </span>
                  <PriceTag amount={500_000_000_000} size="xs" />
                </div>
                <div className="u-fs-14 u-fw-900 u-c-ink u-mt-4">
                  Operasi Bebas
                </div>
                <p className="u-m-0 u-fs-11 u-c-muted u-text-left" style={{ lineHeight: 1.35 }}>
                  Semua sarana, koridor, dan R&amp;D langsung terbuka.
                </p>
              </button>
            </div>

            {/* Starting Hub Selector */}
            <div className="game-card u-gap-8">
              <div className="u-row u-gap-6 u-fs-10-5 u-fw-800 u-c-muted">
                <Compass size={13} color="var(--cobalt)" /> KORIDOR AWAL
              </div>
              <div className="u-grid u-gap-7" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                <button
                  type="button"
                  className={`game-btn ${startingHub === 'west' ? 'primary' : ''} u-between u-p-10-12`}
                  onClick={() => {
                    sfx.click();
                    setStartingHub('west');
                  }}
                >
                  <span className="u-text-left">
                    <strong className="u-block u-fs-12">Koridor Barat</strong>
                    <span className="u-fs-10" style={{ opacity: 0.85 }}>Jakarta – Bandung</span>
                  </span>
                  <span className="mono u-fs-10">175 KM</span>
                </button>
                <button
                  type="button"
                  className={`game-btn ${startingHub === 'east' ? 'primary' : ''} u-between u-p-10-12`}
                  onClick={() => {
                    sfx.click();
                    setStartingHub('east');
                  }}
                >
                  <span className="u-text-left">
                    <strong className="u-block u-fs-12">Koridor Timur</strong>
                    <span className="u-fs-10" style={{ opacity: 0.85 }}>Surabaya – Malang</span>
                  </span>
                  <span className="mono u-fs-10">96 KM</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              className="game-btn primary u-w-full u-fs-12-5"
              style={{ padding: '11px 16px' }}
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
            <div className="game-card u-gap-8">
              <label className="u-fs-10-5 u-fw-800 u-c-muted" style={{ letterSpacing: 0.5 }}>
                NAMA OPERATOR
              </label>
              <input
                className="game-input"
                value={name}
                maxLength={24}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama perusahaan"
              />
              <div className="u-flex u-gap-10 u-items-end u-wrap">
                <div style={{ flex: '1 1 130px' }}>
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
                  <label className="u-fs-10-5 u-fw-800 u-c-muted">
                    WARNA
                  </label>
                  <div className="u-flex u-gap-5 u-mt-6">
                    {EMBLEM_COLORS.map((c) => (
                      <button
                        className="u-r-full u-pointer"
                        key={c}
                        type="button"
                        aria-label={`Warna ${c}`}
                        onClick={() => setAccentColor(c)}
                        style={{ width: 24, height: 24, background: c, border: accentColor === c ? '2.5px solid var(--cobalt)' : '1.5px solid var(--rule-soft)', boxShadow: accentColor === c ? '0 0 0 2px #ffffff inset' : undefined }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Tempo & Save Slot */}
            <div className="game-card u-gap-8">
              <div className="u-row u-gap-6 u-fs-10-5 u-fw-800 u-c-muted">
                <Gauge size={13} color="var(--cobalt)" /> TEMPO
              </div>
              <div className="u-grid u-cols-2 u-gap-8">
                <button
                  type="button"
                  className={`game-btn ${tempoMode === 'easy' ? 'success' : ''} u-between u-p-9-11`}
                  onClick={() => setTempoMode('easy')}
                >
                  <strong className="u-fs-12">Easy</strong>
                  <span className="mono u-fs-10" style={{ opacity: 0.85 }}>4×</span>
                </button>
                <button
                  type="button"
                  className={`game-btn ${tempoMode === 'realistic' ? 'primary' : ''} u-between u-p-9-11`}
                  onClick={() => setTempoMode('realistic')}
                >
                  <strong className="u-fs-12">Realistic</strong>
                  <span className="mono u-fs-10" style={{ opacity: 0.85 }}>1×</span>
                </button>
              </div>

              <div className="u-mt-2">
                <label className="u-fs-10 u-fw-800 u-c-muted">
                  SLOT
                </label>
                <div className="u-grid u-gap-5 u-mt-4" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                  {SAVE_SLOT_IDS.map((sid, idx) => {
                    const occupied = Boolean(saveSlots[sid]);
                    return (
                      <button
                        key={sid}
                        type="button"
                        className={`game-btn ${targetSlot === sid ? 'primary' : ''} u-fs-10 u-column`}
                        style={{ padding: '6px 4px', gap: 1 }}
                        onClick={() => setTargetSlot(sid)}
                      >
                        <span className="mono">Slot {idx + 1}</span>
                        <span className="u-fs-8-5" style={{ opacity: 0.85 }}>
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
              className="game-btn primary u-w-full u-fs-13"
              onClick={handleStartNew}
              disabled={isEntering}
              style={{ padding: '12px 18px' }}
            >
              <Zap size={14} /> Mulai
            </button>
          </div>
        );
      case 'saves':
        return (
          <div className="mm-page-body">
            <CloudAccountCard compact />

            <div className="u-col u-gap-8">
              {SAVE_SLOT_IDS.map((sid, idx) => {
                const meta = saveSlots[sid];
                return (
                  <div key={sid} className="game-card u-gap-6">
                    <div className="u-row u-between u-gap-8 u-wrap">
                      <div className="u-row u-gap-9 u-min-w-0">
                        <span
                          className="company-crest u-fs-12 u-r-10 u-shrink-0"
                          style={{ width: 36, height: 36, background: meta?.accentColor ?? '#cbd5e1' }}
                        >
                          {meta ? meta.companyCode : `S${idx + 1}`}
                        </span>
                        <div className="u-min-w-0">
                          <div className="u-fs-13 u-fw-800 u-c-ink">
                            Slot {idx + 1}: {meta ? meta.companyName : 'Kosong'}
                          </div>
                          {meta && (
                            <div className="mono u-fs-10 u-c-muted">
                              {meta.gameMode === 'sandbox' ? 'SANDBOX' : 'CAREER'} · H{meta.day} · <PriceTag amount={meta.cash} total plain /> · {meta.fleetCount} KA · {formatSavedTime(meta.savedAtMs)}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="u-flex u-gap-5 u-wrap u-justify-end">
                        {meta ? (
                          <>
                            <button
                              type="button"
                              className="game-btn primary u-fs-11"
                              style={{ padding: '6px 11px' }}
                              onClick={() => handleLoadSlot(sid)}
                            >
                              <Play size={11} /> Muat
                            </button>
                            {confirmDeleteSlot === sid ? (
                              <button
                                type="button"
                                className="game-btn danger u-p-6-10 u-fs-10-5"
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
                                className="game-btn u-p-6-8 u-fs-11 u-c-vermilion"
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
                              className="game-btn primary u-p-5-10 u-fs-10-5"
                              onClick={() => openNewGameFlow('career', sid)}
                            >
                              + Career
                            </button>
                            <button
                              type="button"
                              className="game-btn success u-p-5-10 u-fs-10-5"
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
