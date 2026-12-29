import { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  Cloud,
  CloudDownload,
  CloudUpload,
  FolderOpen,
  HardDrive,
  Home,
  Play,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { SAVE_SLOT_IDS } from '../sim/storage';
import type { SaveSlotId } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { usePacedGame } from './usePacedGame';
import {
  CADENCE_LABELS,
  getNotificationPermissionStatus,
  loadNotificationPreferences,
  requestNotificationPermission,
  saveNotificationPreferences,
  sendTestAndroidNotification,
  syncScheduledPersuasiveNotifications,
  type NotificationPermissionState,
  type NotificationPreferences,
  type PersuasiveCadence,
} from '../utils/androidNotifications';
import { CloudAccountCard } from './CloudAccountCard';
import { PriceTag } from './PriceTag';

function formatDateTime(ts: number): string {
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

export function SaveSlotsPanel() {
  const game = usePacedGame();
  const saveSlots = useGameStore((s) => s.saveSlots);
  const activeSaveSlotId = useGameStore((s) => s.activeSaveSlotId);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const refreshSaveSlots = useGameStore((s) => s.refreshSaveSlots);
  const saveToSlot = useGameStore((s) => s.saveToSlot);
  const loadSaveSlot = useGameStore((s) => s.loadSaveSlot);
  const deleteSlot = useGameStore((s) => s.deleteSlot);
  const returnToMainMenu = useGameStore((s) => s.returnToMainMenu);
  const cloudUser = useGameStore((s) => s.cloudUser);
  const cloudSlots = useGameStore((s) => s.cloudSlots);
  const cloudSyncStatus = useGameStore((s) => s.cloudSyncStatus);
  const uploadSlotToCloud = useGameStore((s) => s.uploadSlotToCloud);
  const downloadSlotFromCloud = useGameStore((s) => s.downloadSlotFromCloud);

  const [confirmDelete, setConfirmDelete] = useState<SaveSlotId | null>(null);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() =>
    loadNotificationPreferences()
  );
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>('prompt');
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  useEffect(() => {
    void refreshSaveSlots();
    void getNotificationPermissionStatus().then(setNotifPerm);
  }, [refreshSaveSlots]);

  const updateNotifPrefs = (patch: Partial<NotificationPreferences>) => {
    const next: NotificationPreferences = { ...notifPrefs, ...patch };
    setNotifPrefs(next);
    saveNotificationPreferences(next);
    void syncScheduledPersuasiveNotifications(game, next);
  };

  if (!game) return null;

  return (
    <div className="game-panel-backdrop" onClick={() => setActivePanel(null)}>
      <div className="game-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <HardDrive size={16} />
            <span>Simpanan</span>
          </div>
          <button type="button" className="panel-close" onClick={() => setActivePanel(null)}>
            <X size={15} />
          </button>
        </div>

        <div className="panel-body">
          <CloudAccountCard compact />

          {/* Pengaturan Notifikasi Android (Event Penting & Ajakan Persuasif Terjadwal) */}
          <div className="game-card android-notif-card">
            <div className="android-notif-head">
              <div className="android-notif-title">
                {notifPrefs.enabled ? (
                  <Bell size={14} color="var(--cobalt)" />
                ) : (
                  <BellOff size={14} color="var(--muted)" />
                )}
                <strong>Notifikasi Android</strong>
                <span
                  className="ops-chip mono"
                  data-tone={notifPerm === 'granted' ? 'positive' : notifPerm === 'denied' ? 'negative' : 'neutral'}
                >
                  {notifPerm === 'granted'
                    ? 'Aktif'
                    : notifPerm === 'denied'
                      ? 'Diblokir'
                      : notifPerm === 'unsupported'
                        ? 'Web'
                        : 'Perlu Izin'}
                </span>
              </div>
              <div className="android-notif-head-actions">
                {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
                  <button
                    type="button"
                    className="game-btn primary"
                    onClick={async () => {
                      const nextPerm = await requestNotificationPermission();
                      setNotifPerm(nextPerm);
                      if (nextPerm === 'granted') {
                        await syncScheduledPersuasiveNotifications(game, notifPrefs);
                        setNotifFeedback('Notifikasi aktif.');
                      } else {
                        setNotifFeedback('Izin notifikasi belum diberikan.');
                      }
                    }}
                  >
                    Izinkan
                  </button>
                )}
                <button
                  type="button"
                  className="game-btn"
                  onClick={async () => {
                    const res = await sendTestAndroidNotification(game);
                    setNotifFeedback(res.detail);
                    setNotifPerm(await getNotificationPermissionStatus());
                  }}
                >
                  <Send size={11} /> Uji
                </button>
              </div>
            </div>

            <div className="android-notif-toggles">
              <button
                type="button"
                className={`game-btn ${notifPrefs.enabled && notifPrefs.importantEvents ? 'primary' : ''}`}
                aria-pressed={notifPrefs.enabled && notifPrefs.importantEvents}
                onClick={() =>
                  updateNotifPrefs({
                    enabled: true,
                    importantEvents: !(notifPrefs.enabled && notifPrefs.importantEvents),
                  })
                }
              >
                Event Penting (BLB · BBM · MoU)
              </button>
              <button
                type="button"
                className={`game-btn ${notifPrefs.enabled && notifPrefs.persuasiveReminders ? 'primary' : ''}`}
                aria-pressed={notifPrefs.enabled && notifPrefs.persuasiveReminders}
                onClick={() =>
                  updateNotifPrefs({
                    enabled: true,
                    persuasiveReminders: !(notifPrefs.enabled && notifPrefs.persuasiveReminders),
                  })
                }
              >
                Ajakan Berkala
              </button>
            </div>

            {notifPrefs.enabled && notifPrefs.persuasiveReminders && (
              <div className="android-notif-cadence">
                <div className="android-notif-cadence-btns" role="group" aria-label="Frekuensi pengingat">
                  {(['gentle', 'balanced', 'active'] as PersuasiveCadence[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`game-btn mono ${notifPrefs.cadence === c ? 'primary' : ''}`}
                      aria-pressed={notifPrefs.cadence === c}
                      onClick={() => updateNotifPrefs({ cadence: c })}
                    >
                      {CADENCE_LABELS[c].label}
                    </button>
                  ))}
                </div>
                <span className="android-notif-hint mono">
                  {CADENCE_LABELS[notifPrefs.cadence].scheduleHint} · Hening {String(notifPrefs.quietHoursStart).padStart(2, '0')}:00–{String(notifPrefs.quietHoursEnd).padStart(2, '0')}:00
                </span>
              </div>
            )}

            {notifFeedback && (
              <div className="android-notif-feedback">{notifFeedback}</div>
            )}
          </div>

          <div className="game-card highlight u-items-center u-between u-wrap u-gap-8" style={{ flexDirection: 'row' }}>
            <div className="u-fs-12 u-fw-800 u-c-cobalt">
              {game.company.name} · Slot {activeSaveSlotId.replace('slot_', '')} ({game.company.gameMode === 'sandbox' ? 'Sandbox' : 'Career'})
            </div>
            <button
              type="button"
              className="game-btn u-p-7-12 u-fs-11"
              onClick={() => void returnToMainMenu()}
            >
              <Home size={13} /> Menu Utama
            </button>
          </div>

          <div className="u-col u-gap-8">
            {SAVE_SLOT_IDS.map((sid, idx) => {
              const meta = saveSlots[sid];
              const cloudMeta = cloudSlots[sid];
              const isActive = sid === activeSaveSlotId;
              const cloudBusy = cloudSyncStatus === 'syncing';
              return (
                <div
                  key={sid}
                  className="game-card u-gap-6"
                  style={{ borderColor: isActive ? 'var(--cobalt)' : undefined, background: isActive ? 'var(--cobalt-soft)' : undefined }}
                >
                  <div className="u-row u-between u-gap-8 u-wrap">
                    <div className="u-row u-gap-9">
                      <div
                        className="company-crest u-fs-12 u-r-10"
                        style={{ width: 36, height: 36, background: meta?.accentColor ?? '#cbd5e1' }}
                      >
                        {meta ? meta.companyCode : `S${idx + 1}`}
                      </div>
                      <div>
                        <div className="u-row u-gap-6 u-wrap">
                          <strong className="u-fs-13">
                            Slot {idx + 1}: {meta ? meta.companyName : 'Kosong'}
                          </strong>
                          {isActive && (
                            <span className="badge-tag u-bg-cobalt u-c-white u-fs-8-5">
                              AKTIF
                            </span>
                          )}
                          {meta && (
                            <span
                              className="badge-tag mono u-fs-8-5"
                              style={{ background: meta.gameMode === 'sandbox' ? '#ccfbf1' : '#ffffff', color: meta.gameMode === 'sandbox' ? '#0f766e' : 'var(--cobalt)', border: '1px solid var(--rule-soft)' }}
                            >
                              {meta.gameMode === 'sandbox' ? 'SANDBOX' : 'CAREER'}
                            </span>
                          )}
                          {cloudUser && cloudMeta && (
                            <span className="cloud-slot-badge mono">
                              <Cloud size={9} /> Cloud H{cloudMeta.meta.day}
                            </span>
                          )}
                        </div>
                        {meta && (
                          <div className="mono u-fs-10 u-c-muted u-mt-2">
                            H{meta.day} · <PriceTag amount={meta.cash} total plain /> · {meta.fleetCount} KA · {meta.routeCount} Rute · {formatDateTime(meta.savedAtMs)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="u-flex u-gap-5 u-wrap">
                      <button
                        type="button"
                        className="game-btn success u-p-6-10 u-fs-10-5"
                        onClick={() => void saveToSlot(sid)}
                      >
                        <Save size={12} /> Simpan
                      </button>
                      {cloudUser && meta && (
                        <button
                          type="button"
                          className="game-btn u-p-6-9 u-fs-10-5"
                          disabled={cloudBusy}
                          title="Unggah slot lokal ini ke Cloud"
                          onClick={() => void uploadSlotToCloud(sid)}
                        >
                          <CloudUpload size={12} /> Unggah
                        </button>
                      )}
                      {cloudUser && cloudMeta && (
                        <button
                          type="button"
                          className="game-btn u-p-6-9 u-fs-10-5 u-c-cobalt"
                          style={{ borderColor: 'var(--cobalt)' }}
                          disabled={cloudBusy}
                          title="Unduh versi Cloud ke perangkat ini"
                          onClick={() => void downloadSlotFromCloud(sid)}
                        >
                          <CloudDownload size={12} /> Unduh
                        </button>
                      )}
                      {meta && (
                        <>
                          <button
                            type="button"
                            className="game-btn primary u-p-6-10 u-fs-10-5"
                            onClick={() => void loadSaveSlot(sid)}
                          >
                            {isActive ? <FolderOpen size={12} /> : <Play size={12} />} Muat
                          </button>
                          {confirmDelete === sid ? (
                            <button
                              type="button"
                              className="game-btn danger u-p-6-9 u-fs-10"
                              onClick={() => {
                                void deleteSlot(sid);
                                setConfirmDelete(null);
                              }}
                            >
                              Hapus?
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="game-btn u-p-6-8 u-c-vermilion"
                              onClick={() => setConfirmDelete(sid)}
                              title="Hapus Slot"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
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
  );
}
