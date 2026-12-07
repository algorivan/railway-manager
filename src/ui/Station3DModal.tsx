import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Camera,
  Eye,
  FastForward,
  Maximize2,
  Pause,
  Play,
  SlidersHorizontal,
  TrainFront,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { formatSimClock, getStationPlatformCount } from '../sim/engine';
import type { Station, StationClass, TerrainType } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import type { GraphicsQualityMode } from '../three3d/graphicsProfile';
import { countStationLiveTrains } from '../three3d/liveTrainSync';
import type {
  CameraPresetId,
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

const CAMERA_PRESETS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'platform', label: 'Peron' },
  { id: 'signal', label: 'Sinyal' },
  { id: 'aerial', label: 'Udara' },
];

const INITIAL_PROGRESS: Station3DLoadProgress = {
  stage: 'engine',
  percent: 12,
  label: 'Memuat Modul 3D Stasiun',
  detail: 'Menyiapkan pipeline visual Three.js...',
};

export function Station3DLoadingOverlay({
  station,
  platformCount,
  progress,
  fadingOut,
}: {
  station: Station;
  platformCount: number;
  progress: Station3DLoadProgress;
  fadingOut: boolean;
}) {
  return (
    <div
      className={`st3d-loading-screen${fadingOut ? ' is-fading' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={`Memuat tampilan 3D ${station.name}`}
    >
      <div className="st3d-loading-card">
        <div className="st3d-loading-head">
          <div className="st3d-code-square mono">{station.code}</div>
          <div className="st3d-loading-title">
            <span className="st3d-loading-kicker">PEMANDANGAN STASIUN 3D</span>
            <h2>{station.name}</h2>
            <div className="st3d-loading-meta">
              <span className="st3d-meta-chip">{CLASS_LABEL[station.stationClass]}</span>
              <span className="st3d-meta-chip">DAOP {station.daop}</span>
              <span className="st3d-meta-chip">{TERRAIN_LABEL[station.terrain]}</span>
              <span className="st3d-meta-chip mono">{platformCount} Jalur</span>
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

export function Station3DModal() {
  const station3DId = useGameStore((s) => s.station3DId);
  const game = useGameStore((s) => (s.station3DId ? s.game : null));
  const timeSpeedMultiplier = useGameStore((s) => s.timeSpeedMultiplier);
  const setTimeSpeedMultiplier = useGameStore((s) => s.setTimeSpeedMultiplier);
  const openStation3DView = useGameStore((s) => s.openStation3DView);
  const closeStation3DView = useGameStore((s) => s.closeStation3DView);

  const [loadProgress, setLoadProgress] = useState<Station3DLoadProgress>(INITIAL_PROGRESS);
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [overlayFading, setOverlayFading] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);
  const [qualityMode, setQualityMode] = useState<GraphicsQualityMode>('auto');
  const [followTrainId, setFollowTrainId] = useState<string | null>(null);
  const [previewPassNonce, setPreviewPassNonce] = useState(0);
  const [liveTrains, setLiveTrains] = useState<StationLiveTrainTrackState[]>([]);

  const station = station3DId && game ? game.stations[station3DId] : undefined;

  // Reset loading screen cleanly whenever station switches
  useEffect(() => {
    if (!station3DId) return;
    setLoadProgress(INITIAL_PROGRESS);
    setOverlayVisible(true);
    setOverlayFading(false);
    setCameraPreset('overview');
    setFollowTrainId(null);
    setLiveTrains([]);
  }, [station3DId]);

  // Dismiss loading transition smoothly once WebGL scene signals ready
  useEffect(() => {
    if (!station3DId || loadProgress.stage !== 'ready') return;
    const tFade = window.setTimeout(() => setOverlayFading(true), 240);
    const tHide = window.setTimeout(() => setOverlayVisible(false), 560);
    return () => {
      window.clearTimeout(tFade);
      window.clearTimeout(tHide);
    };
  }, [station3DId, loadProgress.stage]);

  // Desktop keyboard shortcuts inside 3D view: Esc close, 1-4 camera presets, Space pause/play
  useEffect(() => {
    if (!station3DId) return;
    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [station3DId, closeStation3DView, setTimeSpeedMultiplier]);

  const handleLoadProgress = useCallback((next: Station3DLoadProgress) => {
    setLoadProgress(next);
  }, []);

  const handleLiveTrainsUpdate = useCallback((next: StationLiveTrainTrackState[]) => {
    setLiveTrains(next);
  }, []);

  const unlockedStations = useMemo(() => {
    if (!game) return [];
    return Object.values(game.stations)
      .filter((s) => s.unlocked || s.id === station3DId)
      .sort((a, b) => {
        if (a.isMajorHub !== b.isMajorHub) return a.isMajorHub ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [game, station3DId]);

  if (!station3DId || !game || !station) return null;

  const platformCount = getStationPlatformCount(station);
  const clock = formatSimClock(game.simTimeSec);

  return (
    <div
      className="st3d-stage"
      role="dialog"
      aria-modal="true"
      aria-label={`Tampilan 3D ${station.name}`}
    >
      {/* Lazy-Loaded Three.js 3D Canvas */}
      <Suspense fallback={null}>
        <LazyStation3DCanvas
          stationId={station.id}
          qualityMode={qualityMode}
          cameraPreset={cameraPreset}
          cameraPresetNonce={cameraPresetNonce}
          followTrainId={followTrainId}
          previewPassNonce={previewPassNonce}
          onLoadProgress={handleLoadProgress}
          onLiveTrainsUpdate={handleLiveTrainsUpdate}
        />
      </Suspense>

      {/* Top Floating HUD Bar: Back, Station Selector & Live Sim Speed */}
      <header className="st3d-topbar">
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

          <div className="st3d-station-picker">
            <span className="st3d-picker-code mono">{station.code}</span>
            <select
              aria-label="Pilih stasiun 3D"
              className="st3d-picker-select"
              value={station.id}
              onChange={(e) => {
                sfx.click();
                openStation3DView(e.target.value);
              }}
            >
              {unlockedStations.map((st) => {
                const cnt = countStationLiveTrains(game, st.id);
                return (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.code}){cnt > 0 ? ` · ${cnt} KA` : ''}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div className="st3d-topbar-right">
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

          <div className="st3d-clock-pill mono">
            <span>Hari {clock.day}</span>
            <strong>{clock.hhmm}</strong>
          </div>

          <div className="st3d-speed-group" role="group" aria-label="Kecepatan simulasi">
            {([0, 1, 5, 20] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                className={`st3d-speed-btn${timeSpeedMultiplier === spd ? ' active' : ''}`}
                aria-pressed={timeSpeedMultiplier === spd}
                onClick={() => {
                  sfx.click();
                  setTimeSpeedMultiplier(spd);
                }}
              >
                {spd === 0 ? (
                  <Pause size={12} />
                ) : spd === 1 ? (
                  <Play size={12} />
                ) : (
                  <>
                    <FastForward size={11} />
                    <span className="mono">{spd}x</span>
                  </>
                )}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Bottom Floating HUD: Camera Presets + Live Train Activity Strip */}
      <footer className="st3d-bottombar">
        <div className="st3d-camera-bar" role="group" aria-label="Sudut kamera 3D">
          <span className="st3d-cam-icon" aria-hidden="true">
            <Camera size={13} />
          </span>
          {CAMERA_PRESETS.map((preset) => (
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
          <button
            type="button"
            className="st3d-cam-btn is-accent"
            title="Jalankan animasi pratinjau rangkaian KA melintas di Jalur 1"
            onClick={() => {
              sfx.horn();
              setPreviewPassNonce((n) => n + 1);
            }}
          >
            <Box size={12} />
            <span>Simulasi KA Melintas</span>
          </button>
          <span className="st3d-desktop-hints mono" aria-hidden="true">
            WASD Geser · 1–4 Kamera · Spasi Jeda · F11 Layar Penuh
          </span>
        </div>

        <div className="st3d-live-rail" aria-label="Kereta aktif di stasiun">
          {liveTrains.length === 0 ? (
            <div className="st3d-live-empty">
              <TrainFront size={13} />
              <span>
                Belum ada KA di koridor {station.code}. Percepat simulasi atau klik Simulasi KA Melintas.
              </span>
            </div>
          ) : (
            liveTrains.map((lt) => {
              const isFocused = followTrainId === lt.trainsetId;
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
                  <span className="st3d-live-track mono">
                    {lt.isDepotSiding ? 'DEPO' : `J${lt.trackIndex}`}
                  </span>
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
      </footer>

      {/* Dedicated Loading Transition Screen */}
      {overlayVisible && (
        <Station3DLoadingOverlay
          station={station}
          platformCount={platformCount}
          progress={loadProgress}
          fadingOut={overlayFading}
        />
      )}
    </div>
  );
}
