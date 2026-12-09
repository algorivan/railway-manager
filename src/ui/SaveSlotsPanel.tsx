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
import { formatRupiahCompact } from './format';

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
  const game = useGameStore((s) => s.game);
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
            <span>Simpan &amp; Muat Permainan (4 Slot)</span>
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
                        setNotifFeedback('Izin aktif & jadwal notifikasi tersinkron.');
                      } else {
                        setNotifFeedback('Izin belum diberikan. Cek Pengaturan Aplikasi Android.');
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
                  Jadwal {CADENCE_LABELS[notifPrefs.cadence].scheduleHint} · Hening {String(notifPrefs.quietHoursStart).padStart(2, '0')}:00–{String(notifPrefs.quietHoursEnd).padStart(2, '0')}:00
                </span>
              </div>
            )}

            {notifFeedback && (
              <div className="android-notif-feedback">{notifFeedback}</div>
            )}
          </div>

          <div className="game-card highlight" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--cobalt)' }}>
                Sesi Aktif: {game.company.name} ({game.company.gameMode === 'sandbox' ? 'Sandbox' : 'Career'})
              </div>
              <div className="mono" style={{ fontSize: 10.5, color: 'var(--muted)' }}>
                Auto-save aktif pada Slot {activeSaveSlotId.replace('slot_', '')} · Simpan manual ke slot mana saja di bawah.
              </div>
            </div>
            <button
              type="button"
              className="game-btn"
              style={{ padding: '7px 12px', fontSize: 11 }}
              onClick={() => void returnToMainMenu()}
            >
              <Home size={13} /> Simpan &amp; Menu Utama
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {SAVE_SLOT_IDS.map((sid, idx) => {
              const meta = saveSlots[sid];
              const cloudMeta = cloudSlots[sid];
              const isActive = sid === activeSaveSlotId;
              const cloudBusy = cloudSyncStatus === 'syncing';
              return (
                <div
                  key={sid}
                  className="game-card"
                  style={{
                    borderColor: isActive ? 'var(--cobalt)' : undefined,
                    background: isActive ? 'var(--cobalt-soft)' : undefined,
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <div
                        className="company-crest"
                        style={{
                          width: 36,
                          height: 36,
                          fontSize: 12,
                          borderRadius: 10,
                          background: meta?.accentColor ?? '#cbd5e1',
                        }}
                      >
                        {meta ? meta.companyCode : `S${idx + 1}`}
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 13 }}>
                            Slot {idx + 1}: {meta ? meta.companyName : 'Slot Kosong'}
                          </strong>
                          {isActive && (
                            <span className="badge-tag" style={{ background: 'var(--cobalt)', color: '#fff', fontSize: 8.5 }}>
                              AKTIF
                            </span>
                          )}
                          {meta && (
                            <span
                              className="badge-tag mono"
                              style={{
                                fontSize: 8.5,
                                background: meta.gameMode === 'sandbox' ? '#ccfbf1' : '#ffffff',
                                color: meta.gameMode === 'sandbox' ? '#0f766e' : 'var(--cobalt)',
                                border: '1px solid var(--rule-soft)',
                              }}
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
                        {meta ? (
                          <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>
                            Hari {meta.day} · {formatRupiahCompact(meta.cash)} · {meta.fleetCount} KA · {meta.routeCount} Rute · {formatDateTime(meta.savedAtMs)}
                          </div>
                        ) : (
                          <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>
                            Belum ada data tersimpan pada slot ini.
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="game-btn success"
                        style={{ padding: '6px 10px', fontSize: 10.5 }}
                        onClick={() => void saveToSlot(sid)}
                      >
                        <Save size={12} /> Simpan
                      </button>
                      {cloudUser && meta && (
                        <button
                          type="button"
                          className="game-btn"
                          style={{ padding: '6px 9px', fontSize: 10.5 }}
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
                          className="game-btn"
                          style={{ padding: '6px 9px', fontSize: 10.5, color: 'var(--cobalt)', borderColor: 'var(--cobalt)' }}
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
                            className="game-btn primary"
                            style={{ padding: '6px 10px', fontSize: 10.5 }}
                            onClick={() => void loadSaveSlot(sid)}
                          >
                            {isActive ? <FolderOpen size={12} /> : <Play size={12} />} Muat
                          </button>
                          {confirmDelete === sid ? (
                            <button
                              type="button"
                              className="game-btn danger"
                              style={{ padding: '6px 9px', fontSize: 10 }}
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
                              className="game-btn"
                              style={{ padding: '6px 8px', color: 'var(--vermilion)' }}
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
