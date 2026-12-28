import { useState } from 'react';
import {
  Bell,
  Check,
  Maximize2,
  Monitor,
  Radio,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  DEFAULT_GAME_SETTINGS,
  type AutoSaveIntervalSec,
  type BasemapStyleOption,
  type FpsLimitOption,
  type ResolutionCapOption,
} from '../sim/gameSettings';
import { useGameStore } from '../store/useGameStore';
import type { GraphicsQualityMode } from '../three3d/graphicsProfile';
import {
  CADENCE_LABELS,
  loadNotificationPreferences,
  saveNotificationPreferences,
  sendTestAndroidNotification,
  syncScheduledPersuasiveNotifications,
  type NotificationPreferences,
  type PersuasiveCadence,
} from '../utils/androidNotifications';
import { isDesktopNativeApp, toggleDesktopFullscreen } from '../utils/nativePlatform';
import type { DioramaTheme } from './MainMenuDioramaCanvas';

export type OptionsTabId = 'graphics' | 'audio' | 'additional';

export interface OptionsModalProps {
  initialTab?: OptionsTabId;
  onClose?: () => void;
}

const QUALITY_OPTIONS: Array<{
  id: GraphicsQualityMode;
  label: string;
}> = [
  { id: 'auto', label: 'Otomatis' },
  { id: 'low', label: 'Hemat' },
  { id: 'high', label: 'Tinggi' },
  { id: 'ultra', label: 'Ultra' },
];

const FPS_OPTIONS: Array<{ id: FpsLimitOption; label: string }> = [
  { id: 30, label: '30 FPS' },
  { id: 60, label: '60 FPS' },
  { id: 0, label: 'Tanpa Batas' },
];

const RESOLUTION_OPTIONS: Array<{ id: ResolutionCapOption; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: '1', label: '1.0×' },
  { id: '1.5', label: '1.5×' },
  { id: '2', label: '2.0×' },
];

const BASEMAP_OPTIONS: Array<{ id: BasemapStyleOption; label: string; dark: boolean }> = [
  { id: 'relief', label: 'Relief', dark: false },
  { id: 'natgeo', label: 'Topografi', dark: false },
  { id: 'minimal', label: 'Minimalis', dark: false },
  { id: 'dark', label: 'Radar Gelap', dark: true },
];

const AUTOSAVE_OPTIONS: Array<{ sec: AutoSaveIntervalSec; label: string }> = [
  { sec: 30, label: '30 dtk' },
  { sec: 60, label: '1 mnt' },
  { sec: 120, label: '2 mnt' },
  { sec: 300, label: '5 mnt' },
];

const DIORAMA_THEME_OPTIONS: Array<{ id: DioramaTheme; label: string }> = [
  { id: 'morning', label: 'Pagi' },
  { id: 'dusk', label: 'Senja' },
  { id: 'night', label: 'Malam' },
];

function OptionSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className={`opt-row${disabled ? ' is-disabled' : ''}`}>
      <div className="opt-row-copy">
        <strong>{label}</strong>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className={`opt-switch${checked ? ' is-on' : ''}`}
        onClick={() => {
          sfx.click();
          onChange(!checked);
        }}
      >
        <span className="opt-switch-thumb" />
      </button>
    </div>
  );
}

function VolumeSliderRow({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}) {
  return (
    <div className={`opt-slider-row${disabled ? ' is-disabled' : ''}`}>
      <div className="opt-slider-head">
        <div className="opt-row-copy">
          <strong>{label}</strong>
        </div>
        <span className="opt-slider-val mono">{value}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        disabled={disabled}
        aria-label={label}
        className="opt-range"
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function OptionsModal({ initialTab = 'graphics', onClose }: OptionsModalProps = {}) {
  const settings = useGameStore((s) => s.settings ?? DEFAULT_GAME_SETTINGS);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const resetSettings = useGameStore((s) => s.resetSettings);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const game = useGameStore((s) => s.game ?? null);

  const [activeTab, setActiveTab] = useState<OptionsTabId>(initialTab);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() =>
    loadNotificationPreferences()
  );
  const [testNotifStatus, setTestNotifStatus] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleClose = onClose ?? (() => setActivePanel(null));

  const patchNotifPrefs = (patch: Partial<NotificationPreferences>) => {
    const next = { ...notifPrefs, ...patch };
    setNotifPrefs(next);
    saveNotificationPreferences(next);
    if (game && game.initialized) {
      void syncScheduledPersuasiveNotifications(game);
    }
  };

  const handleFullscreen = async () => {
    sfx.click();
    if (isDesktopNativeApp()) {
      await toggleDesktopFullscreen();
      return;
    }
    if (typeof document !== 'undefined') {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore fullscreen rejection on unsupported mobile browsers
      }
    }
  };

  const handleSendTestNotif = async () => {
    sfx.click();
    setTestNotifStatus('Mengirim...');
    const res = await sendTestAndroidNotification(game);
    setTestNotifStatus(res.ok ? 'Notifikasi terkirim.' : res.detail);
    window.setTimeout(() => setTestNotifStatus(null), 3500);
  };

  return (
    <div
      className="game-panel-backdrop opt-backdrop"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan"
    >
      <div
        className="game-panel opt-panel"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="panel-header">
          <div className="panel-title">
            <Settings size={15} />
            <span>Pengaturan</span>
          </div>
          <button
            type="button"
            className="panel-close"
            aria-label="Tutup Pengaturan"
            onClick={() => {
              sfx.click();
              handleClose();
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* 3 Primary Tabs: Grafis | Audio | Tambahan */}
        <div className="panel-tabs opt-tabs" role="tablist" aria-label="Kategori Pengaturan">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'graphics'}
            className={`tab-btn${activeTab === 'graphics' ? ' active' : ''}`}
            onClick={() => {
              sfx.click();
              setActiveTab('graphics');
            }}
          >
            <Monitor size={13} /> Grafis
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'audio'}
            className={`tab-btn${activeTab === 'audio' ? ' active' : ''}`}
            onClick={() => {
              sfx.click();
              setActiveTab('audio');
            }}
          >
            <Volume2 size={13} /> Audio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'additional'}
            className={`tab-btn${activeTab === 'additional' ? ' active' : ''}`}
            onClick={() => {
              sfx.click();
              setActiveTab('additional');
            }}
          >
            <SlidersHorizontal size={13} /> Tambahan
          </button>
        </div>

        {/* Tab Body */}
        <div className="panel-body opt-body">
          {/* ==============================================================
              TAB 1: GRAPHICS & DISPLAY
             ============================================================== */}
          {activeTab === 'graphics' && (
            <div className="opt-section-stack">
              <div className="game-card opt-card">
                <div className="opt-card-title">
                  <Sparkles size={13} color="var(--cobalt)" />
                  <span>KUALITAS RENDER</span>
                </div>

                <div className="opt-quality-grid">
                  {QUALITY_OPTIONS.map((q) => {
                    const selected = settings.graphicsQuality === q.id;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        className={`opt-choice-card${selected ? ' is-active' : ''}`}
                        onClick={() => {
                          sfx.click();
                          updateSettings({ graphicsQuality: q.id });
                        }}
                      >
                        <div className="opt-choice-head">
                          <strong>{q.label}</strong>
                          {selected && <Check size={13} />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="opt-seg-row">
                  <div className="opt-row-copy">
                    <strong>Batas FPS</strong>
                  </div>
                  <div className="opt-seg-group">
                    {FPS_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`opt-seg-btn${settings.fpsLimit === opt.id ? ' is-active' : ''}`}
                        onClick={() => {
                          sfx.click();
                          updateSettings({ fpsLimit: opt.id });
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="opt-seg-row">
                  <div className="opt-row-copy">
                    <strong>Skala Resolusi</strong>
                  </div>
                  <div className="opt-seg-group">
                    {RESOLUTION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`opt-seg-btn mono${settings.resolutionCap === opt.id ? ' is-active' : ''}`}
                        onClick={() => {
                          sfx.click();
                          updateSettings({ resolutionCap: opt.id });
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="game-card opt-card">
                <div className="opt-card-title">
                  <Monitor size={13} color="var(--cobalt)" />
                  <span>TAMPILAN PETA</span>
                </div>

                <div className="opt-seg-row">
                  <div className="opt-row-copy">
                    <strong>Gaya Peta</strong>
                  </div>
                  <div className="opt-seg-group">
                    {BASEMAP_OPTIONS.map((bm) => (
                      <button
                        key={bm.id}
                        type="button"
                        className={`opt-seg-btn${settings.basemapStyle === bm.id ? ' is-active' : ''}`}
                        onClick={() => {
                          sfx.click();
                          updateSettings({
                            basemapStyle: bm.id,
                            mapTheme: bm.dark ? 'dark' : 'light',
                          });
                        }}
                      >
                        {bm.label}
                      </button>
                    ))}
                  </div>
                </div>

                <OptionSwitch
                  label="Label & Badge Kereta"
                  checked={settings.showTrainBadges}
                  onChange={(v) => updateSettings({ showTrainBadges: v })}
                />
                <OptionSwitch
                  label="Panah Jalur & Sinyal"
                  checked={settings.showRouteArrows}
                  onChange={(v) => updateSettings({ showRouteArrows: v })}
                />
                <OptionSwitch
                  label="Notifikasi Peta (+Rp)"
                  checked={settings.showFloatingEvents}
                  onChange={(v) => updateSettings({ showFloatingEvents: v })}
                />
                <OptionSwitch
                  label="Kurangi Animasi"
                  checked={settings.reduceMotion}
                  onChange={(v) => updateSettings({ reduceMotion: v })}
                />
                <OptionSwitch
                  label="Counter FPS"
                  checked={settings.showFpsCounter}
                  onChange={(v) => updateSettings({ showFpsCounter: v })}
                />
              </div>
            </div>
          )}

          {/* ==============================================================
              TAB 2: AUDIO & MIXER
             ============================================================== */}
          {activeTab === 'audio' && (
            <div className="opt-section-stack">
              <div className="game-card opt-card">
                <div className="opt-card-title">
                  {settings.muted ? (
                    <VolumeX size={13} color="var(--vermilion)" />
                  ) : (
                    <Volume2 size={13} color="var(--cobalt)" />
                  )}
                  <span>VOLUME</span>
                </div>

                <OptionSwitch
                  label="Bisukan Semua Suara"
                  checked={settings.muted}
                  onChange={(v) => updateSettings({ muted: v })}
                />

                <VolumeSliderRow
                  label="Volume Utama"
                  value={settings.masterVolume}
                  disabled={settings.muted}
                  onChange={(v) => updateSettings({ masterVolume: v })}
                />

                <VolumeSliderRow
                  label="Efek Kereta & Rel"
                  value={settings.sfxVolume}
                  disabled={settings.muted}
                  onChange={(v) => updateSettings({ sfxVolume: v })}
                />

                <VolumeSliderRow
                  label="Pengumuman PA & Bel"
                  value={settings.paVolume}
                  disabled={settings.muted || !settings.paAnnouncementsEnabled}
                  onChange={(v) => updateSettings({ paVolume: v })}
                />

                <VolumeSliderRow
                  label="Suasana & Antarmuka"
                  value={settings.ambienceVolume}
                  disabled={settings.muted}
                  onChange={(v) => updateSettings({ ambienceVolume: v })}
                />
              </div>

              <div className="game-card opt-card">
                <div className="opt-card-title">
                  <Radio size={13} color="var(--cobalt)" />
                  <span>UJI AUDIO</span>
                </div>

                <OptionSwitch
                  label="Pengumuman PA Stasiun"
                  checked={settings.paAnnouncementsEnabled}
                  disabled={settings.muted}
                  onChange={(v) => updateSettings({ paAnnouncementsEnabled: v })}
                />

                <OptionSwitch
                  label="Suara Klik Tombol"
                  checked={settings.uiSoundsEnabled}
                  disabled={settings.muted}
                  onChange={(v) => updateSettings({ uiSoundsEnabled: v })}
                />

                <div className="opt-audio-test-row">
                  <button
                    type="button"
                    className="game-btn"
                    disabled={settings.muted}
                    onClick={() => {
                      sfx.unlockAndPreload();
                      sfx.horn(0, 0.7);
                    }}
                  >
                    Tes Klakson
                  </button>
                  <button
                    type="button"
                    className="game-btn"
                    disabled={settings.muted || !settings.paAnnouncementsEnabled}
                    onClick={() => {
                      sfx.unlockAndPreload();
                      sfx.playWestminsterChime(1, 0.72, true);
                    }}
                  >
                    Tes Bel
                  </button>
                  <button
                    type="button"
                    className="game-btn primary"
                    disabled={settings.muted || !settings.paAnnouncementsEnabled}
                    onClick={() => {
                      sfx.unlockAndPreload();
                      void sfx.playDynamicPaAnnouncement('departure', 'GMR', { force: true });
                    }}
                  >
                    Tes PA
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              TAB 3: ADDITIONAL & GAMEPLAY SETTINGS
             ============================================================== */}
          {activeTab === 'additional' && (
            <div className="opt-section-stack">
              <div className="game-card opt-card">
                <div className="opt-card-title">
                  <SlidersHorizontal size={13} color="var(--cobalt)" />
                  <span>GAMEPLAY</span>
                </div>

                <OptionSwitch
                  label="Info Operasi (Ticker)"
                  checked={settings.showOpsTicker}
                  onChange={(v) => updateSettings({ showOpsTicker: v })}
                />
                <OptionSwitch
                  label="Daftar Dinas Kereta"
                  checked={settings.showActiveTrainsRail}
                  onChange={(v) => updateSettings({ showActiveTrainsRail: v })}
                />

                <div className="opt-seg-row">
                  <div className="opt-row-copy">
                    <strong>Tema Menu Utama</strong>
                  </div>
                  <div className="opt-seg-group">
                    {DIORAMA_THEME_OPTIONS.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        className={`opt-seg-btn${settings.defaultDioramaTheme === th.id ? ' is-active' : ''}`}
                        onClick={() => {
                          sfx.click();
                          updateSettings({ defaultDioramaTheme: th.id });
                        }}
                      >
                        {th.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="opt-seg-row">
                  <div className="opt-row-copy">
                    <strong>Interval Auto-Save</strong>
                  </div>
                  <div className="opt-seg-group">
                    {AUTOSAVE_OPTIONS.map((opt) => (
                      <button
                        key={opt.sec}
                        type="button"
                        className={`opt-seg-btn mono${settings.autoSaveIntervalSec === opt.sec ? ' is-active' : ''}`}
                        onClick={() => {
                          sfx.click();
                          updateSettings({ autoSaveIntervalSec: opt.sec });
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Notifications Section */}
              <div className="game-card opt-card">
                <div className="opt-card-title">
                  <Bell size={13} color="var(--cobalt)" />
                  <span>NOTIFIKASI</span>
                </div>

                <OptionSwitch
                  label="Notifikasi Permainan"
                  checked={notifPrefs.enabled}
                  onChange={(v) => patchNotifPrefs({ enabled: v })}
                />
                <OptionSwitch
                  label="Peringatan Operasional"
                  checked={notifPrefs.importantEvents}
                  disabled={!notifPrefs.enabled}
                  onChange={(v) => patchNotifPrefs({ importantEvents: v })}
                />
                <OptionSwitch
                  label="Pengingat Berkala"
                  checked={notifPrefs.persuasiveReminders}
                  disabled={!notifPrefs.enabled}
                  onChange={(v) => patchNotifPrefs({ persuasiveReminders: v })}
                />

                <div className={`opt-seg-row${!notifPrefs.enabled || !notifPrefs.persuasiveReminders ? ' is-disabled' : ''}`}>
                  <div className="opt-row-copy">
                    <strong>Frekuensi Pengingat</strong>
                  </div>
                  <div className="opt-seg-group">
                    {(['gentle', 'balanced', 'active'] as PersuasiveCadence[]).map((cad) => (
                      <button
                        key={cad}
                        type="button"
                        disabled={!notifPrefs.enabled || !notifPrefs.persuasiveReminders}
                        className={`opt-seg-btn mono${notifPrefs.cadence === cad ? ' is-active' : ''}`}
                        onClick={() => {
                          sfx.click();
                          patchNotifPrefs({ cadence: cad });
                        }}
                      >
                        {CADENCE_LABELS[cad].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="opt-notif-footer">
                  <span className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                    Hening {String(notifPrefs.quietHoursStart).padStart(2, '0')}:00–{String(notifPrefs.quietHoursEnd).padStart(2, '0')}:00
                  </span>
                  <button
                    type="button"
                    className="game-btn"
                    style={{ padding: '5px 10px', fontSize: 10.5 }}
                    disabled={!notifPrefs.enabled}
                    onClick={() => void handleSendTestNotif()}
                  >
                    <Bell size={11} /> Tes Notifikasi
                  </button>
                </div>
                {testNotifStatus && (
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--cobalt)', fontWeight: 700 }}>
                    {testNotifStatus}
                  </div>
                )}
              </div>

              {/* System & Reset */}
              <div className="game-card opt-card">
                <div className="opt-card-title">
                  <Settings size={13} color="var(--cobalt)" />
                  <span>SISTEM</span>
                </div>
                <div className="opt-sys-actions">
                  <button
                    type="button"
                    className="game-btn"
                    onClick={() => void handleFullscreen()}
                  >
                    <Maximize2 size={13} /> Layar Penuh
                  </button>

                  {confirmReset ? (
                    <button
                      type="button"
                      className="game-btn danger"
                      onClick={() => {
                        resetSettings();
                        setConfirmReset(false);
                      }}
                    >
                      <RotateCcw size={13} /> Reset?
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="game-btn"
                      style={{ color: 'var(--vermilion)' }}
                      onClick={() => {
                        sfx.click();
                        setConfirmReset(true);
                      }}
                    >
                      <RotateCcw size={13} /> Reset Default
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Clean Footer */}
        <div className="opt-footer">
          <button
            type="button"
            className="game-btn primary"
            style={{ padding: '7px 18px', fontSize: 11.5 }}
            onClick={() => {
              sfx.click();
              handleClose();
            }}
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
