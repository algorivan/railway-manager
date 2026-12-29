import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Eye,
  Info,
  Maximize2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sun,
  TrainFront,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  ensureBalaiYasaMap,
  getBalaiYasaSlots,
  getStationPlatformCount,
} from '../sim/engine';
import { stationHasMapDepot } from '../sim/facilities';
import type { BalaiYasaFacility, Station, StationClass, TerrainType } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import {
  getInitialWeather3DMode,
  type GraphicsQualityMode,
  type Weather3DMode,
} from '../three3d/graphicsProfile';
import { countStationLiveTrains } from '../three3d/liveTrainSync';
import { hasStation3DView } from '../three3d/station3dAvailability';
import type {
  CameraMoveControl,
  CameraPresetId,
  Scene3DMode,
  Station3DLoadProgress,
  StationLiveTrainTrackState,
} from '../three3d/types';
import { toggleDesktopFullscreen } from '../utils/nativePlatform';

const LazyStation3DCanvas = lazy(() => import('../three3d/Station3DCanvas'));

const CLASS_LABEL: Record<StationClass, string> = {
  besar: 'Stasiun Besar',
  menengah: 'Stasiun Menengah',
  kecil: 'Stasiun Kecil',
};

const TERRAIN_LABEL: Record<TerrainType, string> = {
  urban: 'Perkotaan',
  coastal: 'Pesisir',
  highland: 'Pegunungan',
  valley: 'Lembah Sawah',
};

const CAMERA_PRESETS_BY_MODE: Record<
  Scene3DMode,
  Array<{ id: CameraPresetId; label: string }>
> = {
  station: [
    { id: 'overview', label: 'Overview' },
    { id: 'platform', label: 'Peron' },
    { id: 'signal', label: 'Sinyal' },
    { id: 'aerial', label: 'Udara' },
  ],
  depo: [
    { id: 'overview', label: 'Utama' },
    { id: 'platform', label: 'Los Dipo' },
    { id: 'signal', label: 'Meja Putar' },
    { id: 'aerial', label: 'Udara' },
  ],
  balai_yasa: [
    { id: 'overview', label: 'Utama' },
    { id: 'platform', label: 'Los PA & Crane' },
    { id: 'signal', label: 'Traverser' },
    { id: 'aerial', label: 'Udara' },
  ],
};

const INITIAL_PROGRESS: Station3DLoadProgress = {
  stage: 'engine',
  percent: 12,
  label: 'Memuat Modul 3D',
  detail: 'Menyiapkan pipeline visual Three.js & GLSL Shader...',
};

export function Station3DLoadingOverlay({
  station,
  platformCount,
  progress,
  fadingOut,
  sceneMode = 'station',
  balaiYasa,
  facilitySlots,
}: {
  station: Station;
  platformCount: number;
  progress: Station3DLoadProgress;
  fadingOut: boolean;
  sceneMode?: Scene3DMode;
  balaiYasa?: BalaiYasaFacility;
  facilitySlots?: number;
}) {
  const kicker =
    sceneMode === 'depo'
      ? 'PEMANDANGAN DEPO LOKOMOTIF 3D'
      : sceneMode === 'balai_yasa'
        ? 'PEMANDANGAN BALAI YASA 3D'
        : 'PEMANDANGAN STASIUN 3D';
  const title =
    sceneMode === 'depo'
      ? `Depo Lokomotif ${station.name}`
      : sceneMode === 'balai_yasa' && balaiYasa
        ? balaiYasa.name
        : station.name;
  const badgeCode =
    sceneMode === 'depo'
      ? `DP ${station.code}`
      : sceneMode === 'balai_yasa' && balaiYasa
        ? balaiYasa.code
        : station.code;

  return (
    <div
      className={`st3d-loading-screen${fadingOut ? ' is-fading' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={`Memuat tampilan 3D ${title}`}
    >
      <div className="st3d-loading-card">
        <div className="st3d-loading-head">
          <div className="st3d-code-square mono">{badgeCode}</div>
          <div className="st3d-loading-title">
            <span className="st3d-loading-kicker">{kicker}</span>
            <h2>{title}</h2>
            <div className="st3d-loading-meta">
              {sceneMode === 'station' ? (
                <>
                  <span className="st3d-meta-chip">{CLASS_LABEL[station.stationClass]}</span>
                  <span className="st3d-meta-chip">DAOP {station.daop}</span>
                  <span className="st3d-meta-chip">{TERRAIN_LABEL[station.terrain]}</span>
                  <span className="st3d-meta-chip mono">{platformCount} Jalur</span>
                </>
              ) : sceneMode === 'depo' ? (
                <>
                  <span className="st3d-meta-chip">Perawatan P1–P12</span>
                  <span className="st3d-meta-chip">DAOP {station.daop}</span>
                  <span className="st3d-meta-chip mono">{facilitySlots ?? 2} Bay Servis</span>
                </>
              ) : (
                <>
                  <span className="st3d-meta-chip">Overhaul Besar PA</span>
                  <span className="st3d-meta-chip">{balaiYasa?.regionLabel ?? station.daop}</span>
                  <span className="st3d-meta-chip mono">{facilitySlots ?? 1} Bay PA</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="st3d-loading-track-bar" aria-hidden="true">
          <div
            className="st3d-loading-track-fill"
            style={{ width: `${Math.max(8, Math.min(100, progress.percent))}%` }}
          />
        </div>

        <div className="st3d-loading-foot">
          <div className="st3d-loading-stage">
            <strong>{progress.label}</strong>
            <span>{progress.detail}</span>
          </div>
          <span className="st3d-loading-pct mono">{Math.round(progress.percent)}%</span>
        </div>
      </div>
    </div>
  );
}

export function Station3DModal({ hudHidden = false }: { hudHidden?: boolean } = {}) {
  const station3DId = useGameStore((s) => s.station3DId);
  const scene3DMode = useGameStore((s) => s.scene3DMode);
  const scene3DBalaiYasaId = useGameStore((s) => s.scene3DBalaiYasaId);
  const game = useGameStore((s) => (s.station3DId ? s.game : null));
  const selectedStationId = useGameStore((s) => s.selectedStationId);
  const hasDrawerOpen = useGameStore(
    (s) => s.activePanel === null && Boolean(s.selectedTrainId || s.selectedStationId)
  );
  const setSelectedStationId = useGameStore((s) => s.setSelectedStationId);
  const setTimeSpeedMultiplier = useGameStore((s) => s.setTimeSpeedMultiplier);
  const openStation3DView = useGameStore((s) => s.openStation3DView);
  const openDepo3DView = useGameStore((s) => s.openDepo3DView);
  const openBalaiYasa3DView = useGameStore((s) => s.openBalaiYasa3DView);
  const closeStation3DView = useGameStore((s) => s.closeStation3DView);

  const [loadProgress, setLoadProgress] = useState<Station3DLoadProgress>(INITIAL_PROGRESS);
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [overlayFading, setOverlayFading] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);
  const qualityMode = useGameStore((s) => s.settings?.graphicsQuality ?? 'auto');
  const updateSettings = useGameStore((s) => s.updateSettings);
  const setQualityMode = useCallback(
    (mode: GraphicsQualityMode) => updateSettings?.({ graphicsQuality: mode }),
    [updateSettings]
  );
  const [weatherMode, setWeatherMode] = useState<Weather3DMode>(
    getInitialWeather3DMode
  );
  const [followTrainId, setFollowTrainId] = useState<string | null>(null);
  const [previewPassNonce, setPreviewPassNonce] = useState(0);
  const [liveTrains, setLiveTrains] = useState<StationLiveTrainTrackState[]>([]);
  const [cornerMenuOpen, setCornerMenuOpen] = useState(true);
  const activeMoveControlsRef = useRef<Set<CameraMoveControl>>(new Set());

  const releaseAllMoveControls = useCallback(() => {
    activeMoveControlsRef.current.clear();
  }, []);

  const holdMoveProps = useCallback(
    (control: CameraMoveControl) => ({
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        setFollowTrainId(null);
        activeMoveControlsRef.current.add(control);
      },
      onPointerUp: () => {
        activeMoveControlsRef.current.delete(control);
      },
      onPointerLeave: () => {
        activeMoveControlsRef.current.delete(control);
      },
      onPointerCancel: () => {
        activeMoveControlsRef.current.delete(control);
      },
    }),
    []
  );

  useEffect(() => {
    window.addEventListener('pointerup', releaseAllMoveControls);
    window.addEventListener('blur', releaseAllMoveControls);
    return () => {
      window.removeEventListener('pointerup', releaseAllMoveControls);
      window.removeEventListener('blur', releaseAllMoveControls);
      releaseAllMoveControls();
    };
  }, [releaseAllMoveControls]);

  const station = station3DId && game ? game.stations[station3DId] : undefined;

  const unlockedStations = useMemo(() => {
    if (!game) return [];
    return Object.values(game.stations)
      .filter((s) => !s.isJunctionNode && (s.unlocked || s.id === station3DId))
      .sort((a, b) => {
        if (a.isMajorHub !== b.isMajorHub) return a.isMajorHub ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [game, station3DId]);

  const viewableStations = useMemo(
    () => unlockedStations.filter((s) => hasStation3DView(s.id) || s.id === station3DId),
    [unlockedStations, station3DId]
  );

  const unlockedDepotStations = useMemo(
    () => unlockedStations.filter((s) => stationHasMapDepot(s) || s.id === station3DId),
    [unlockedStations, station3DId]
  );

  const unlockedBalaiYasa = useMemo(() => {
    if (!game) return [];
    return Object.values(ensureBalaiYasaMap(game)).filter(
      (b) => b.unlocked || b.id === scene3DBalaiYasaId
    );
  }, [game, scene3DBalaiYasaId]);

  const activeBalaiYasa = useMemo(() => {
    if (!game) return undefined;
    const byMap = ensureBalaiYasaMap(game);
    if (scene3DBalaiYasaId && byMap[scene3DBalaiYasaId]) return byMap[scene3DBalaiYasaId];
    return unlockedBalaiYasa.find((b) => b.stationId === station3DId) ?? unlockedBalaiYasa[0];
  }, [game, scene3DBalaiYasaId, unlockedBalaiYasa, station3DId]);

  // Reset loading screen cleanly whenever station or 3D scene mode switches
  // (NOT on live layout upgrades like +1 Peron / +1 Bay so camera orbit stays seamless)
  useEffect(() => {
    if (!station3DId) return;
    setLoadProgress(INITIAL_PROGRESS);
    setOverlayVisible(true);
    setOverlayFading(false);
    setCameraPreset('overview');
    setFollowTrainId(null);
    setLiveTrains([]);
  }, [station3DId, scene3DMode, scene3DBalaiYasaId]);

  // Dismiss loading transition smoothly once WebGL scene signals ready
  useEffect(() => {
    if (!station3DId || loadProgress.stage !== 'ready') return;
    const tFade = window.setTimeout(() => setOverlayFading(true), 240);
    const tHide = window.setTimeout(() => setOverlayVisible(false), 560);
    return () => {
      window.clearTimeout(tFade);
      window.clearTimeout(tHide);
    };
  }, [station3DId, scene3DMode, scene3DBalaiYasaId, loadProgress.stage]);

  // Desktop keyboard shortcuts inside 3D view: Esc close, 1-4 camera presets, Space pause/play
  useEffect(() => {
    if (!station3DId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (useGameStore.getState().activePanel !== null) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'Escape') {
        sfx.click();
        closeStation3DView();
        return;
      }
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        sfx.click();
        const curSpd = useGameStore.getState().timeSpeedMultiplier;
        setTimeSpeedMultiplier(curSpd === 0 ? 1 : 0);
        return;
      }
      if (
        e.key.toLowerCase() === 'p' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        scene3DMode === 'station'
      ) {
        sfx.horn();
        setPreviewPassNonce((n) => n + 1);
        return;
      }
      const presetMap: Record<string, CameraPresetId> = {
        '1': 'overview',
        '2': 'platform',
        '3': 'signal',
        '4': 'aerial',
      };
      const picked = presetMap[e.key];
      if (picked) {
        sfx.click();
        setFollowTrainId(null);
        setCameraPreset(picked);
        setCameraPresetNonce((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [station3DId, scene3DMode, closeStation3DView, setTimeSpeedMultiplier]);

  const handleLoadProgress = useCallback((next: Station3DLoadProgress) => {
    setLoadProgress(next);
  }, []);

  const handleLiveTrainsUpdate = useCallback((next: StationLiveTrainTrackState[]) => {
    setLiveTrains(next);
  }, []);

  if (!station3DId || !game || !station) return null;

  const platformCount = getStationPlatformCount(station);
  const freightLevel = game.freightTerminals?.[station.id]?.level ?? 0;
  const hasByHere = unlockedBalaiYasa.some((b) => b.stationId === station.id);
  const paSlots = getBalaiYasaSlots(game);
  const sceneLayoutKey =
    scene3DMode === 'depo'
      ? `depo|${game.fuel.serviceSlots}`
      : scene3DMode === 'balai_yasa'
        ? `by|${paSlots}`
        : `st|${platformCount}|${freightLevel}|${hasByHere ? 1 : 0}|${station.hasDepot ? 1 : 0}`;

  const isDetailOpen = selectedStationId === station.id;
  const canOpenDepoHere = stationHasMapDepot(station);
  const preferredBalaiYasa =
    unlockedBalaiYasa.find((b) => b.stationId === station.id) ?? unlockedBalaiYasa[0];
  const cameraPresets = CAMERA_PRESETS_BY_MODE[scene3DMode];
  const sceneAriaLabel =
    scene3DMode === 'depo'
      ? `Tampilan 3D Depo Lokomotif ${station.name}`
      : scene3DMode === 'balai_yasa' && activeBalaiYasa
        ? `Tampilan 3D ${activeBalaiYasa.name}`
        : `Tampilan 3D ${station.name}`;

  return (
    <div
      className={`st3d-stage${hasDrawerOpen && !hudHidden ? ' drawer-shifted' : ''}`}
      role="region"
      aria-label={sceneAriaLabel}
    >
      {/* Lazy-Loaded Three.js 3D Canvas */}
      <Suspense fallback={null}>
        <LazyStation3DCanvas
          stationId={station.id}
          sceneMode={scene3DMode}
          balaiYasaId={scene3DMode === 'balai_yasa' ? activeBalaiYasa?.id ?? null : null}
          sceneLayoutKey={sceneLayoutKey}
          qualityMode={qualityMode}
          weatherMode={weatherMode}
          cameraPreset={cameraPreset}
          cameraPresetNonce={cameraPresetNonce}
          followTrainId={followTrainId}
          previewPassNonce={previewPassNonce}
          activeMoveControlsRef={activeMoveControlsRef}
          onLoadProgress={handleLoadProgress}
          onLiveTrainsUpdate={handleLiveTrainsUpdate}
        />
      </Suspense>

      {/* Top Floating HUD Bar: Back to Map, Mode Switcher, Target Selector, Detail Toggle & Graphics Quality */}
      <header
        className="st3d-topbar"
        hidden={hudHidden}
        style={hudHidden ? { display: 'none' } : undefined}
      >
        <div className="st3d-topbar-left">
          <button
            type="button"
            className="st3d-back-btn"
            onClick={() => {
              sfx.click();
              closeStation3DView();
            }}
          >
            <ArrowLeft size={14} />
            <span>Peta</span>
          </button>

          {/* Compact Mode Switcher: Stasiun · Depo · Balai Yasa */}
          <div className="st3d-mode-switch" role="group" aria-label="Mode tampilan 3D">
            {(scene3DMode === 'station' || hasStation3DView(station.id)) && (
              <button
                type="button"
                className={`st3d-mode-btn${scene3DMode === 'station' ? ' active' : ''}`}
                aria-pressed={scene3DMode === 'station'}
                onClick={() => {
                  if (scene3DMode === 'station') return;
                  sfx.click();
                  openStation3DView(station.id);
                }}
              >
                Stasiun
              </button>
            )}
            {canOpenDepoHere && (
              <button
                type="button"
                className={`st3d-mode-btn${scene3DMode === 'depo' ? ' active' : ''}`}
                aria-pressed={scene3DMode === 'depo'}
                onClick={() => {
                  if (scene3DMode === 'depo') return;
                  sfx.click();
                  openDepo3DView(station.id);
                }}
              >
                Depo
              </button>
            )}
            {preferredBalaiYasa && (
              <button
                type="button"
                className={`st3d-mode-btn${scene3DMode === 'balai_yasa' ? ' active' : ''}`}
                aria-pressed={scene3DMode === 'balai_yasa'}
                onClick={() => {
                  if (scene3DMode === 'balai_yasa') return;
                  sfx.click();
                  openBalaiYasa3DView(preferredBalaiYasa.id);
                }}
              >
                Balai Yasa
              </button>
            )}
          </div>

          <div className="st3d-station-picker">
            <span className="st3d-picker-code mono">
              {scene3DMode === 'depo'
                ? `DP ${station.code}`
                : scene3DMode === 'balai_yasa' && activeBalaiYasa
                  ? activeBalaiYasa.code
                  : station.code}
            </span>
            {scene3DMode === 'balai_yasa' && activeBalaiYasa ? (
              <select
                aria-label="Pilih Balai Yasa 3D"
                className="st3d-picker-select"
                value={activeBalaiYasa.id}
                onChange={(e) => {
                  sfx.click();
                  openBalaiYasa3DView(e.target.value);
                }}
              >
                {unlockedBalaiYasa.map((by) => (
                  <option key={by.id} value={by.id}>
                    {by.name} ({by.code})
                  </option>
                ))}
              </select>
            ) : (
              <select
                aria-label={scene3DMode === 'depo' ? 'Pilih Depo 3D' : 'Pilih stasiun 3D'}
                className="st3d-picker-select"
                value={station.id}
                onChange={(e) => {
                  sfx.click();
                  const nextId = e.target.value;
                  if (scene3DMode === 'depo') {
                    openDepo3DView(nextId);
                  } else {
                    openStation3DView(nextId);
                  }
                  if (selectedStationId !== null) {
                    setSelectedStationId(nextId);
                  }
                }}
              >
                {(scene3DMode === 'depo' ? unlockedDepotStations : viewableStations).map((st) => {
                  const cnt = countStationLiveTrains(game, st.id);
                  return (
                    <option key={st.id} value={st.id}>
                      {scene3DMode === 'depo' ? `Depo ${st.name}` : st.name} ({st.code})
                      {scene3DMode === 'station' && cnt > 0 ? ` · ${cnt} KA` : ''}
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          <button
            type="button"
            className={`st3d-back-btn${isDetailOpen ? ' active' : ''}`}
            aria-pressed={isDetailOpen}
            title={isDetailOpen ? 'Tutup Detail Stasiun' : 'Buka Detail Stasiun'}
            onClick={() => {
              sfx.click();
              setSelectedStationId(isDetailOpen ? null : station.id);
            }}
          >
            <Info size={14} />
            <span>Detail</span>
          </button>
        </div>

        <div className="st3d-topbar-right">
          <button
            type="button"
            data-weather-toggle="true"
            className={`st3d-back-btn${weatherMode === 'rain' ? ' active' : ''}`}
            aria-pressed={weatherMode === 'rain'}
            title={
              weatherMode === 'rain'
                ? 'Cuaca Hujan Tropis aktif — klik untuk kembali Cerah'
                : 'Aktifkan cuaca Hujan Tropis & pantulan peron basah'
            }
            onClick={() => {
              sfx.click();
              setWeatherMode((prev) => (prev === 'rain' ? 'clear' : 'rain'));
            }}
          >
            {weatherMode === 'rain' ? <CloudRain size={13} /> : <Sun size={13} />}
            <span>{weatherMode === 'rain' ? 'Hujan' : 'Cerah'}</span>
          </button>

          <div className="st3d-quality-picker" title="Kualitas grafis 3D adaptif">
            <SlidersHorizontal size={12} />
            <select
              aria-label="Kualitas grafis 3D"
              className="st3d-quality-select"
              value={qualityMode}
              onChange={(e) => {
                sfx.click();
                setQualityMode(e.target.value as GraphicsQualityMode);
              }}
            >
              <option value="auto">Auto</option>
              <option value="low">Hemat</option>
              <option value="high">Tinggi</option>
              <option value="ultra">Ultra</option>
            </select>
          </div>

          <button
            type="button"
            className="st3d-icon-btn"
            title="Layar Penuh (F11)"
            aria-label="Layar Penuh"
            onClick={() => {
              sfx.click();
              void toggleDesktopFullscreen();
            }}
          >
            <Maximize2 size={14} />
          </button>
        </div>
      </header>

      {/* Unified Corner Menu: All 3D Movement, Zoom/Orbit, Camera Presets & Live Train Follow */}
      <aside
        className={`st3d-corner-dock${cornerMenuOpen ? ' is-open' : ' is-collapsed'}`}
        aria-label="Kontrol gerak dan kamera 3D"
        hidden={hudHidden}
        style={hudHidden ? { display: 'none' } : undefined}
      >
        <div className="st3d-corner-head">
          <button
            type="button"
            className="st3d-corner-toggle"
            aria-expanded={cornerMenuOpen}
            onClick={() => {
              sfx.click();
              setCornerMenuOpen((v) => !v);
            }}
          >
            <Camera size={13} />
            <span>Kamera &amp; Gerak</span>
            {cornerMenuOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
          </button>
          {cornerMenuOpen && (
            <button
              type="button"
              className="st3d-corner-reset"
              title="Reset sudut kamera"
              aria-label="Reset kamera"
              onClick={() => {
                sfx.click();
                setFollowTrainId(null);
                setCameraPreset('overview');
                setCameraPresetNonce((n) => n + 1);
              }}
            >
              <RotateCcw size={12} />
            </button>
          )}
        </div>

        {cornerMenuOpen && (
          <div className="st3d-corner-body">
            {/* 1. Directional Pan, Orbit, Elevation & Zoom Pad */}
            <div className="st3d-move-row" role="group" aria-label="Kontrol gerak kamera 3D">
              <div className="st3d-dpad">
                <button
                  type="button"
                  className="st3d-pad-btn is-subtle"
                  aria-label="Putar kiri"
                  title="Putar kiri"
                  {...holdMoveProps('rotate_left')}
                >
                  <RotateCcw size={12} />
                </button>
                <button
                  type="button"
                  className="st3d-pad-btn"
                  aria-label="Gerak maju (W)"
                  title="Maju (W)"
                  {...holdMoveProps('forward')}
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  className="st3d-pad-btn is-subtle"
                  aria-label="Putar kanan"
                  title="Putar kanan"
                  {...holdMoveProps('rotate_right')}
                >
                  <RotateCw size={12} />
                </button>

                <button
                  type="button"
                  className="st3d-pad-btn"
                  aria-label="Geser kiri (A)"
                  title="Kiri (A)"
                  {...holdMoveProps('left')}
                >
                  <ArrowLeft size={13} />
                </button>
                <button
                  type="button"
                  className="st3d-pad-btn is-center"
                  aria-label="Pusatkan kamera"
                  title="Pusatkan"
                  onClick={() => {
                    sfx.click();
                    setFollowTrainId(null);
                    setCameraPresetNonce((n) => n + 1);
                  }}
                >
                  <Camera size={12} />
                </button>
                <button
                  type="button"
                  className="st3d-pad-btn"
                  aria-label="Geser kanan (D)"
                  title="Kanan (D)"
                  {...holdMoveProps('right')}
                >
                  <ArrowRight size={13} />
                </button>

                <button
                  type="button"
                  className="st3d-pad-btn is-subtle"
                  aria-label="Perkecil zoom"
                  title="Zoom keluar"
                  {...holdMoveProps('zoom_out')}
                >
                  <ZoomOut size={12} />
                </button>
                <button
                  type="button"
                  className="st3d-pad-btn"
                  aria-label="Gerak mundur (S)"
                  title="Mundur (S)"
                  {...holdMoveProps('backward')}
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  className="st3d-pad-btn is-subtle"
                  aria-label="Perbesar zoom"
                  title="Zoom masuk"
                  {...holdMoveProps('zoom_in')}
                >
                  <ZoomIn size={12} />
                </button>
              </div>

              <div className="st3d-elev-rail">
                <button
                  type="button"
                  className="st3d-elev-btn"
                  aria-label="Kamera naik (E)"
                  title="Naik (E)"
                  {...holdMoveProps('up')}
                >
                  <ChevronUp size={13} />
                  <span>Naik</span>
                </button>
                <button
                  type="button"
                  className="st3d-elev-btn"
                  aria-label="Kamera turun (Q)"
                  title="Turun (Q)"
                  {...holdMoveProps('down')}
                >
                  <ChevronDown size={13} />
                  <span>Turun</span>
                </button>
              </div>
            </div>

            {/* 2. Camera Presets Grid + Simulasi KA Melintas */}
            <div className="st3d-preset-grid" role="group" aria-label="Sudut kamera 3D">
              {cameraPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`st3d-cam-btn${cameraPreset === preset.id && !followTrainId ? ' active' : ''}`}
                  onClick={() => {
                    sfx.click();
                    setFollowTrainId(null);
                    setCameraPreset(preset.id);
                    setCameraPresetNonce((n) => n + 1);
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {scene3DMode === 'station' && (
              <button
                type="button"
                className="st3d-cam-btn is-accent st3d-preview-btn"
                title="Jalankan animasi pratinjau rangkaian KA melintas langsung di Jalur 1"
                onClick={() => {
                  sfx.unlockAndPreload();
                  sfx.click();
                  setPreviewPassNonce((n) => n + 1);
                }}
              >
                <Box size={12} />
                <span>Simulasi KA Melintas</span>
              </button>
            )}

            {/* 3. Compact Live 3D Trains Follow List */}
            <div className="st3d-corner-trains" aria-label="Kereta aktif di tampilan 3D">
              {liveTrains.length === 0 ? (
                <div className="st3d-corner-empty">
                  <TrainFront size={12} />
                  <span>Belum ada KA aktif</span>
                </div>
              ) : (
                liveTrains.map((lt) => {
                  const isFocused = followTrainId === lt.trainsetId;
                  const trackBadge =
                    scene3DMode === 'depo'
                      ? lt.trackIndex <= 3
                        ? `BAY ${lt.trackIndex}`
                        : `STAB ${lt.trackIndex - 3}`
                      : scene3DMode === 'balai_yasa'
                        ? lt.trackIndex <= 5
                          ? `PA ${lt.trackIndex}`
                          : 'UJI'
                        : lt.isDepotSiding
                          ? 'DEPO'
                          : `J${lt.trackIndex}`;
                  return (
                    <button
                      key={lt.trainsetId}
                      type="button"
                      className={`st3d-live-chip${isFocused ? ' active' : ''}`}
                      onClick={() => {
                        sfx.click();
                        if (isFocused) {
                          setFollowTrainId(null);
                        } else {
                          setFollowTrainId(lt.trainsetId);
                          setCameraPreset('follow');
                          setCameraPresetNonce((n) => n + 1);
                        }
                      }}
                    >
                      <span className="st3d-live-track mono">{trackBadge}</span>
                      <span className="st3d-live-info">
                        <strong>{lt.name}</strong>
                        <small>
                          {lt.statusLabel}
                          {lt.speedKmh > 0 ? ` · ${lt.speedKmh} kmh` : ''}
                        </small>
                      </span>
                      <Eye size={12} className="st3d-live-eye" />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </aside>

      {/* Dedicated Loading Transition Screen */}
      {overlayVisible && (
        <Station3DLoadingOverlay
          station={station}
          platformCount={platformCount}
          progress={loadProgress}
          fadingOut={overlayFading}
          sceneMode={scene3DMode}
          balaiYasa={activeBalaiYasa}
          facilitySlots={scene3DMode === 'depo' ? game.fuel.serviceSlots : paSlots}
        />
      )}
    </div>
  );
}
