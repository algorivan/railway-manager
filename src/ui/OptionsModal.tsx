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
import { APP_VERSION, isDesktopNativeApp, toggleDesktopFullscreen } from '../utils/nativePlatform';
import type { DioramaThemeSetting } from './menu/dutyDayPalettes';

export type OptionsTabId = 'graphics' | 'audio' | 'additional';

export interface OptionsModalProps {
  initialTab?: OptionsTabId;
  onClose?: () => void;
}

const QUALITY_OPTIONS: Array<{
  id: GraphicsQualityMode;
  label: string;
  desc: string;
}> = [
  { id: 'auto', label: 'Otomatis', desc: 'Adaptif sesuai perangkat' },
  { id: 'low', label: 'Hemat', desc: 'Bayangan 512px · Hemat baterai' },
  { id: 'high', label: 'Tinggi', desc: 'Bayangan 1024px · Shader & AA' },
  { id: 'ultra', label: 'Ultra', desc: 'Bayangan 2048px · Maksimal' },
];

const FPS_OPTIONS: Array<{ id: FpsLimitOption; label: string }> = [
  { id: 30, label: '30 FPS (Hemat)' },
  { id: 60, label: '60 FPS (Stabil)' },
  { id: 0, label: 'Tanpa Batas' },
];

const RESOLUTION_OPTIONS: Array<{ id: ResolutionCapOption; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: '1', label: '1.0×' },
  { id: '1.5', label: '1.5×' },
  { id: '2', label: '2.0×' },
];

const BASEMAP_OPTIONS: Array<{ id: BasemapStyleOption; label: string; dark: boolean }> = [
  { id: 'relief', label: 'Atlas Relief', dark: false },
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

const DIORAMA_THEME_OPTIONS: Array<{ id: DioramaThemeSetting; label: string }> = [
  { id: 'auto', label: 'Ikuti Jam' },
  { id: 'morning', label: 'Pagi' },
  { id: 'dusk', label: 'Senja' },
  { id: 'night', label: 'Malam' },
];

function OptionSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <div className={`opt-row${disabled ? ' is-disabled' : ''}`}>
      <div className="opt-row-copy">
        <strong>{label}</strong>
        {description && <small>{description}</small>}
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
  description,
  value,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  value: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}) {
  return (
    <div className={`opt-slider-row${disabled ? ' is-disabled' : ''}`}>
      <div className="opt-slider-head">
        <div className="opt-row-copy">
          <strong>{label}</strong>
          <small>{description}</small>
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
    setTestNotifStatus(res.ok ? 'Notifikasi uji terkirim!' : res.detail);
    window.setTimeout(() => setTestNotifStatus(null), 3500);
  };

  return (
    <div
      className="game-panel-backdrop opt-backdrop"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Permainan (Options)"
    >
      <div
        className="game-panel opt-panel"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="panel-header">
          <div className="panel-title">
            <Settings size={15} />
            <span>Pengaturan Permainan (Options)</span>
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
            <Monitor size={13} /> Grafis &amp; Tampilan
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
            <Volume2 size={13} /> Audio &amp; Suara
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
                  <span>KUALITAS RENDER 3D &amp; 2D</span>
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
                        <small>{q.desc}</small>
                      </button>
                    );
                  })}
                </div>

                <div className="opt-seg-row">
                  <div className="opt-row-copy">
                    <strong>Batas Frame Rate (FPS)</strong>
                    <small>Batasi FPS untuk menjaga suhu &amp; baterai perangkat</small>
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
                    <strong>Skala Resolusi (DPR)</strong>
                    <small>Ketajaman kanvas peta 2D &amp; stasiun 3D (efektif penuh saat muat ulang peta)</small>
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
                  <span>GAYA PETA &amp; ELEMEN VISUAL</span>
                </div>

                <div className="opt-seg-row">
                  <div className="opt-row-copy">
                    <strong>Gaya Peta Lintas Jawa</strong>
                    <small>Ubah tampilan atlas siang atau mode radar malam</small>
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
                  label="Label & Badge Kereta di Peta"
                  description="Tampilkan nama KA, kode dinas, dan status sinyal mengambang di atas rangkaian"
                  checked={settings.showTrainBadges}
                  onChange={(v) => updateSettings({ showTrainBadges: v })}
                />
                <OptionSwitch
                  label="Panah Arah Jalur & Sinyal Dinamis"
                  description="Tampilkan indikator arah jalur masuk/keluar stasiun dan lampu blok PPKA"
                  checked={settings.showRouteArrows}
                  onChange={(v) => updateSettings({ showRouteArrows: v })}
                />
                <OptionSwitch
                  label="Notifikasi Mengambang (+Rp / +Pnp)"
                  description="Efek teks pendapatan tiket & kejadian operasional langsung di atas stasiun"
                  checked={settings.showFloatingEvents}
                  onChange={(v) => updateSettings({ showFloatingEvents: v })}
                />
                <OptionSwitch
                  label="Kurangi Animasi Dekoratif"
                  description="Jeda animasi latar diorama menu utama untuk kenyamanan mata & hemat daya"
                  checked={settings.reduceMotion}
                  onChange={(v) => updateSettings({ reduceMotion: v })}
                />
                <OptionSwitch
                  label="Tampilkan Counter FPS"
                  description="Tampilkan indikator FPS & frame time (ms) real-time di pojok layar peta"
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
                  <span>MIXER VOLUME PER KANAL</span>
                </div>

                <OptionSwitch
                  label="Bisukan Semua Suara (Mute)"
                  description="Matikan seluruh efek kereta, pengumuman PA stasiun, dan klik antarmuka"
                  checked={settings.muted}
                  onChange={(v) => updateSettings({ muted: v })}
                />

                <VolumeSliderRow
                  label="Volume Utama (Master)"
                  description="Kontrol kekerasan keseluruhan semua kanal suara permainan"
                  value={settings.masterVolume}
                  disabled={settings.muted}
                  onChange={(v) => updateSettings({ masterVolume: v })}
                />

                <VolumeSliderRow
                  label="Efek Kereta, Klakson & Rel (SFX)"
                  description="Semboyan 35 (klakson lokomotif), peluit kondektur, rem, deru rel, dan JPL"
                  value={settings.sfxVolume}
                  disabled={settings.muted}
                  onChange={(v) => updateSettings({ sfxVolume: v })}
                />

                <VolumeSliderRow
                  label="Pengumuman PA & Bel Stasiun"
                  description="Suara penyiar stasiun Bahasa Indonesia dan bel kedatangan Westminster"
                  value={settings.paVolume}
                  disabled={settings.muted || !settings.paAnnouncementsEnabled}
                  onChange={(v) => updateSettings({ paVolume: v })}
                />

                <VolumeSliderRow
                  label="Suasana Stasiun & Antarmuka (UI)"
                  description="Ambience peron stasiun dan efek klik tombol menu"
                  value={settings.ambienceVolume}
                  disabled={settings.muted}
                  onChange={(v) => updateSettings({ ambienceVolume: v })}
                />
              </div>

              <div className="game-card opt-card">
                <div className="opt-card-title">
                  <Radio size={13} color="var(--cobalt)" />
                  <span>PREFERENSI &amp; UJI AUDIO</span>
                </div>

                <OptionSwitch
                  label="Pengumuman PA Stasiun Indonesia"
                  description="Putar pengumuman keberangkatan, kedatangan, dan keselamatan penumpang"
                  checked={settings.paAnnouncementsEnabled}
                  disabled={settings.muted}
                  onChange={(v) => updateSettings({ paAnnouncementsEnabled: v })}
                />

                <OptionSwitch
                  label="Suara Klik Tombol (UI SFX)"
                  description="Umpan balik suara saat menekan menu, tab, dan tombol aksi"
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
                    Tes Klakson (S.35)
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
                    Tes Bel Stasiun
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
                    Tes Pengumuman PA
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
                  <span>ANTARMUKA &amp; GAMEPLAY</span>
                </div>

                <OptionSwitch
                  label="Running Text Info Operasi (Ops Ticker)"
                  description="Tampilkan bar informasi perjalanan KA di bawah TopBar (PLH darurat tetap muncul)"
                  checked={settings.showOpsTicker}
                  onChange={(v) => updateSettings({ showOpsTicker: v })}
                />
                <OptionSwitch
                  label="Panel Daftar Dinas Kereta (Kiri)"
                  description="Tampilkan tombol cepat daftar dinas KA aktif pada sisi kiri peta"
                  checked={settings.showActiveTrainsRail}
                  onChange={(v) => updateSettings({ showActiveTrainsRail: v })}
                />

                <div className="opt-seg-row">
                  <div className="opt-row-copy">
                    <strong>Suasana Menu Utama</strong>
                    <small>Waktu pada animasi layar pembuka dan layar muat</small>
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
                    <strong>Interval Auto-Save Lokal</strong>
                    <small>Jeda penyimpanan otomatis progres ke slot aktif</small>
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
                  <span>NOTIFIKASI PERANGKAT (ANDROID &amp; WEB)</span>
                </div>

                <OptionSwitch
                  label="Aktifkan Notifikasi Permainan"
                  description="Terima peringatan saat aplikasi di latar belakang atau perangkat Android"
                  checked={notifPrefs.enabled}
                  onChange={(v) => patchNotifPrefs({ enabled: v })}
                />
                <OptionSwitch
                  label="Peringatan Kritis & Operasional (BLB, PLH, BBM)"
                  description="Segera beritahu jika terjadi mogok sarana, gangguan lintas, stok solar rendah, atau defisit kas"
                  checked={notifPrefs.importantEvents}
                  disabled={!notifPrefs.enabled}
                  onChange={(v) => patchNotifPrefs({ importantEvents: v })}
                />
                <OptionSwitch
                  label="Pengingat Harian & Jadwal Puncak"
                  description="Pengingat santai anti-spam di luar jam tenang (22:00–07:00)"
                  checked={notifPrefs.persuasiveReminders}
                  disabled={!notifPrefs.enabled}
                  onChange={(v) => patchNotifPrefs({ persuasiveReminders: v })}
                />

                <div className={`opt-seg-row${!notifPrefs.enabled || !notifPrefs.persuasiveReminders ? ' is-disabled' : ''}`}>
                  <div className="opt-row-copy">
                    <strong>Frekuensi Pengingat</strong>
                    <small>Jadwal: {CADENCE_LABELS[notifPrefs.cadence].scheduleHint}</small>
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
                    Jam Tenang: {String(notifPrefs.quietHoursStart).padStart(2, '0')}:00 –{' '}
                    {String(notifPrefs.quietHoursEnd).padStart(2, '0')}:00
                  </span>
                  <button
                    type="button"
                    className="game-btn"
                    style={{ padding: '5px 10px', fontSize: 10.5 }}
                    disabled={!notifPrefs.enabled}
                    onClick={() => void handleSendTestNotif()}
                  >
                    <Bell size={11} /> Kirim Tes Notifikasi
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
                  <span>SISTEM &amp; LAYAR</span>
                </div>
                <div className="opt-sys-actions">
                  <button
                    type="button"
                    className="game-btn"
                    onClick={() => void handleFullscreen()}
                  >
                    <Maximize2 size={13} /> Layar Penuh (Fullscreen)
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
                      <RotateCcw size={13} /> Konfirmasi Reset Default?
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
                      <RotateCcw size={13} /> Reset ke Default
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Clean Footer */}
        <div className="opt-footer">
          <span className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
            Tersimpan otomatis di perangkat · Indonesia Railway Manager v{APP_VERSION}
          </span>
          <button
            type="button"
            className="game-btn primary"
            style={{ padding: '7px 16px', fontSize: 11.5 }}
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
