import { App as CapApp } from '@capacitor/app';
import {
  LocalNotifications,
  type ActionPerformed,
  type LocalNotificationSchema,
} from '@capacitor/local-notifications';
import { evaluateTrainMaintenance } from '../sim/maintenance';
import type { GameState } from '../sim/types';
import { formatRupiahCompact } from '../ui/format';
import { isCapacitorNative } from './nativePlatform';

export type NotificationChannelId = 'sepur_critical' | 'sepur_ops' | 'sepur_persuasive';
export type PersuasiveCadence = 'gentle' | 'balanced' | 'active';
export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface NotificationPreferences {
  enabled: boolean;
  importantEvents: boolean;
  persuasiveReminders: boolean;
  cadence: PersuasiveCadence;
  /** Quiet hours start hour (0..23, local time). Default 22 (22:00) */
  quietHoursStart: number;
  /** Quiet hours end hour (0..23, local time). Default 7 (07:00) */
  quietHoursEnd: number;
}

export type NotificationDeepLink =
  | { kind: 'panel'; panel: 'fleet' | 'routes' | 'timetable' | 'depot' | 'staff' | 'missions' | 'research' | 'reputation' }
  | { kind: 'bank' }
  | { kind: 'train'; trainId: string }
  | { kind: 'fleet_train'; trainId: string }
  | { kind: 'phone_chat' };

export interface ScheduledNotificationDraft {
  id: number;
  channelId: NotificationChannelId;
  title: string;
  body: string;
  at: Date;
  category: string;
  deepLink: NotificationDeepLink;
}

export interface ImportantEventNotification {
  id: number;
  dedupKey: string;
  channelId: NotificationChannelId;
  title: string;
  body: string;
  cooldownMs: number;
  bypassQuietHours: boolean;
  deepLink: NotificationDeepLink;
}

const PREFS_STORAGE_KEY = 'sepur_android_notif_prefs_v1';
export const PERSUASIVE_ID_BASE = 20000;
export const PERSUASIVE_ID_MAX = 20045;
export const IMPORTANT_EVENT_ID_BASE = 30000;
export const TEST_NOTIFICATION_ID = 29999;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  importantEvents: true,
  persuasiveReminders: true,
  cadence: 'balanced',
  quietHoursStart: 22,
  quietHoursEnd: 7,
};

export interface CadenceSlotSpec {
  hour: number;
  minute: number;
  period: 'morning' | 'midday' | 'evening';
}

export const CADENCE_SLOTS: Record<PersuasiveCadence, CadenceSlotSpec[]> = {
  gentle: [{ hour: 19, minute: 0, period: 'evening' }],
  balanced: [
    { hour: 8, minute: 0, period: 'morning' },
    { hour: 19, minute: 30, period: 'evening' },
  ],
  active: [
    { hour: 8, minute: 0, period: 'morning' },
    { hour: 13, minute: 0, period: 'midday' },
    { hour: 19, minute: 30, period: 'evening' },
  ],
};

export const CADENCE_LABELS: Record<PersuasiveCadence, { label: string; scheduleHint: string }> = {
  gentle: { label: '1×/hari', scheduleHint: '19:00' },
  balanced: { label: '2×/hari', scheduleHint: '08:00 · 19:30' },
  active: { label: '3×/hari', scheduleHint: '08:00 · 13:00 · 19:30' },
};

export function loadNotificationPreferences(): NotificationPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    const cadence: PersuasiveCadence =
      parsed.cadence === 'gentle' || parsed.cadence === 'balanced' || parsed.cadence === 'active'
        ? parsed.cadence
        : DEFAULT_NOTIFICATION_PREFS.cadence;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_NOTIFICATION_PREFS.enabled,
      importantEvents:
        typeof parsed.importantEvents === 'boolean'
          ? parsed.importantEvents
          : DEFAULT_NOTIFICATION_PREFS.importantEvents,
      persuasiveReminders:
        typeof parsed.persuasiveReminders === 'boolean'
          ? parsed.persuasiveReminders
          : DEFAULT_NOTIFICATION_PREFS.persuasiveReminders,
      cadence,
      quietHoursStart:
        typeof parsed.quietHoursStart === 'number' && parsed.quietHoursStart >= 0 && parsed.quietHoursStart <= 23
          ? parsed.quietHoursStart
          : DEFAULT_NOTIFICATION_PREFS.quietHoursStart,
      quietHoursEnd:
        typeof parsed.quietHoursEnd === 'number' && parsed.quietHoursEnd >= 0 && parsed.quietHoursEnd <= 23
          ? parsed.quietHoursEnd
          : DEFAULT_NOTIFICATION_PREFS.quietHoursEnd,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPreferences(prefs: NotificationPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Checks whether `date` (local time) falls inside the configured quiet hours window.
 * Supports overnight ranges such as 22:00 -> 07:00 as well as daytime ranges.
 */
export function isInQuietHours(date: Date, startHour: number, endHour: number): boolean {
  if (startHour === endHour) return false;
  const h = date.getHours();
  if (startHour > endHour) {
    return h >= startHour || h < endHour;
  }
  return h >= startHour && h < endHour;
}

/**
 * If `date` lands inside quiet hours, shifts it cleanly to `endHour:15` (next morning if needed).
 */
export function shiftOutOfQuietHours(date: Date, startHour: number, endHour: number): Date {
  if (!isInQuietHours(date, startHour, endHour)) return new Date(date.getTime());
  const shifted = new Date(date.getTime());
  const h = shifted.getHours();
  if (startHour > endHour && h >= startHour) {
    shifted.setDate(shifted.getDate() + 1);
  }
  shifted.setHours(endHour, 15, 0, 0);
  return shifted;
}

function stableNotificationId(seed: string, base = IMPORTANT_EVENT_ID_BASE): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  return base + (Math.abs(hash) % 9000);
}

/**
 * Pure event-transition detector for important operational Android notifications.
 * Compares `prev` and `next` GameState snapshots and applies per-key anti-spam cooldowns.
 */
export function detectImportantGameNotifications(
  prev: GameState | null,
  next: GameState | null,
  nowMs: number,
  lastSentByKey: Record<string, number>
): ImportantEventNotification[] {
  if (!prev || !next || !next.initialized) return [];
  if (prev.company.createdAtRealMs !== next.company.createdAtRealMs) return [];

  const alerts: ImportantEventNotification[] = [];
  const companyName = next.company.name;

  const pushIfReady = (item: ImportantEventNotification) => {
    const prevSent = lastSentByKey[item.dedupKey] ?? 0;
    if (nowMs - prevSent < item.cooldownMs) return;
    alerts.push(item);
  };

  // 1. BLB / Emergency Breakdown (train transitions into breakdown)
  for (const train of Object.values(next.trainsets)) {
    const prevTrain = prev.trainsets[train.id];
    if (train.status === 'breakdown' && prevTrain && prevTrain.status !== 'breakdown') {
      pushIfReady({
        id: stableNotificationId(`blb_${train.id}`),
        dedupKey: `blb_${train.id}`,
        channelId: 'sepur_critical',
        title: `BLB Darurat: ${train.name}`,
        body:
          train.blbSummary ||
          `Kereta berhenti luar biasa di lintas. Segera kirim Kereta Penolong (NR) atau alihkan rute!`,
        cooldownMs: 10 * 60_000,
        bypassQuietHours: true,
        deepLink: { kind: 'train', trainId: train.id },
      });
    }
  }

  // 2. Fuel Empty (train transitions into waiting_fuel) or Critical Fuel Drop (<= 15%)
  const newFuelDryTrain = Object.values(next.trainsets).find(
    (t) => t.status === 'waiting_fuel' && prev.trainsets[t.id]?.status !== 'waiting_fuel'
  );
  if (newFuelDryTrain) {
    pushIfReady({
      id: stableNotificationId('fuel_empty'),
      dedupKey: 'fuel_empty',
      channelId: 'sepur_critical',
      title: `BBM Solar Habis: ${newFuelDryTrain.name}`,
      body: `Armada tertahan di stasiun karena solar depo kosong. Isi ulang BBM segera agar GAPEKA kembali berjalan!`,
      cooldownMs: 20 * 60_000,
      bypassQuietHours: true,
      deepLink: { kind: 'panel', panel: 'depot' },
    });
  } else {
    const prevFuelPct = (prev.fuel.currentLiters / Math.max(1, prev.fuel.maxCapacityLiters)) * 100;
    const nextFuelPct = (next.fuel.currentLiters / Math.max(1, next.fuel.maxCapacityLiters)) * 100;
    if (prevFuelPct > 15 && nextFuelPct <= 15 && Object.keys(next.trainsets).length > 0) {
      pushIfReady({
        id: stableNotificationId('fuel_low'),
        dedupKey: 'fuel_low',
        channelId: 'sepur_critical',
        title: `Stok Solar Depo Kritis (${Math.round(nextFuelPct)}%)`,
        body: `Sisa BBM ${Math.round(next.fuel.currentLiters).toLocaleString('id-ID')} L di ${companyName}. Segera isi tangki depo sebelum kereta tertahan!`,
        cooldownMs: 45 * 60_000,
        bypassQuietHours: false,
        deepLink: { kind: 'panel', panel: 'depot' },
      });
    }
  }

  // 3. Cash Deficit Crossing
  if (prev.cash >= 0 && next.cash < 0) {
    pushIfReady({
      id: stableNotificationId('cash_deficit'),
      dedupKey: 'cash_deficit',
      channelId: 'sepur_critical',
      title: `Kas ${companyName} Masuk Defisit!`,
      body: `Saldo kas turun ke ${formatRupiahCompact(next.cash)}. Pertimbangkan Kredit Modal Kerja (KMK) atau evaluasi tarif relasi.`,
      cooldownMs: 60 * 60_000,
      bypassQuietHours: true,
      deepLink: { kind: 'bank' },
    });
  }

  // 4. Critical Overdue Maintenance (brake failure / derailment risk!)
  for (const train of Object.values(next.trainsets)) {
    const prevTrain = prev.trainsets[train.id];
    if (!prevTrain || train.status === 'maintenance' || train.status === 'breakdown') continue;
    const prevMaint = evaluateTrainMaintenance(prevTrain, prev.simTimeSec);
    const nextMaint = evaluateTrainMaintenance(train, next.simTimeSec);
    if (nextMaint.overallUrgency === 'critical' && prevMaint.overallUrgency !== 'critical') {
      pushIfReady({
        id: stableNotificationId(`maint_crit_${train.id}`),
        dedupKey: `maint_crit_${train.id}`,
        channelId: 'sepur_critical',
        title: `Perawatan Kritis: ${train.name}`,
        body: `Jadwal servis melewati batas aman (${nextMaint.summaryLabel}). Risiko gagal rem tinggi — segera jadwalkan masuk Depo/Balai Yasa!`,
        cooldownMs: 60 * 60_000,
        bypassQuietHours: false,
        deepLink: { kind: 'fleet_train', trainId: train.id },
      });
    }
  }

  // 5. New Track Hazard (flood, landslide, derailment, earthquake)
  const prevHazards = prev.trackHazards ?? {};
  const nextHazards = next.trackHazards ?? {};
  for (const hz of Object.values(nextHazards)) {
    if (!hz.resolved && !prevHazards[hz.id]) {
      pushIfReady({
        id: stableNotificationId(`hazard_${hz.id}`),
        dedupKey: `hazard_${hz.id}`,
        channelId: 'sepur_critical',
        title: `Hambatan Jalur: ${hz.title}`,
        body: hz.summary,
        cooldownMs: 15 * 60_000,
        bypassQuietHours: true,
        deepLink: { kind: 'panel', panel: 'routes' },
      });
    }
  }

  // 6. New Dynamic Scenario in SepurChat
  if (!prev.activeScenarioId && next.activeScenarioId) {
    pushIfReady({
      id: stableNotificationId(`scenario_${next.activeScenarioId}`),
      dedupKey: `scenario_${next.activeScenarioId}`,
      channelId: 'sepur_ops',
      title: `Pesan Penting di SepurChat`,
      body: `Direksi ${companyName} mengirim situasi operasional baru yang memerlukan keputusan Anda.`,
      cooldownMs: 20 * 60_000,
      bypassQuietHours: false,
      deepLink: { kind: 'phone_chat' },
    });
  }

  // 7. Ministry/Pemda MoU or PSO Contract Completed!
  const prevGov = prev.govCoop?.contracts ?? {};
  const nextGov = next.govCoop?.contracts ?? {};
  for (const [cid, c] of Object.entries(nextGov)) {
    if (c.status === 'completed' && prevGov[cid]?.status !== 'completed') {
      pushIfReady({
        id: stableNotificationId(`gov_done_${cid}`),
        dedupKey: `gov_done_${cid}`,
        channelId: 'sepur_ops',
        title: `MoU ${c.agencyName} Tuntas!`,
        body: `${c.title} selesai — bonus ${formatRupiahCompact(c.completionBonus)} dan +${c.rewardRp} RP cair ke kas!`,
        cooldownMs: 30 * 60_000,
        bypassQuietHours: false,
        deepLink: { kind: 'panel', panel: 'missions' },
      });
    }
  }
  const prevLetters = prev.govCoop?.letters ?? {};
  for (const [cid, letter] of Object.entries(next.govCoop?.letters ?? {})) {
    if (letter.status === 'open' && prevLetters[cid]?.letterNo !== letter.letterNo) {
      const agencyName = nextGov[cid]?.agencyName ?? 'Pemerintah';
      pushIfReady({
        id: stableNotificationId(`gov_letter_${letter.letterNo}`),
        dedupKey: `gov_letter_${letter.letterNo}`,
        channelId: 'sepur_ops',
        title: `Surat MoU dari ${agencyName}`,
        body: `Tanda tangani sebelum akhir Hari ${letter.expiresAtDay} atau tawarannya hangus.`,
        cooldownMs: 30 * 60_000,
        bypassQuietHours: false,
        deepLink: { kind: 'panel', panel: 'missions' },
      });
    }
  }
  for (const [pid, pso] of Object.entries(next.psoContracts)) {
    if (pso.completed && !prev.psoContracts[pid]?.completed) {
      pushIfReady({
        id: stableNotificationId(`pso_done_${pid}`),
        dedupKey: `pso_done_${pid}`,
        channelId: 'sepur_ops',
        title: `Kontrak PSO Selesai: ${pso.title}`,
        body: `Target layanan terpenuhi! Cek tab Misi & Kontrak untuk mengambil ekspansi berikutnya.`,
        cooldownMs: 30 * 60_000,
        bypassQuietHours: false,
        deepLink: { kind: 'panel', panel: 'missions' },
      });
    }
  }

  // 8. Daily Financial Settlement Summary
  if (next.lastDailySettlementDay > prev.lastDailySettlementDay && Object.keys(next.trainsets).length > 0) {
    const hist = next.finance.dailyHistory ?? [];
    const latestReport = hist[hist.length - 1];
    const netProfit = latestReport?.netProfit ?? 0;
    const profitText = `${netProfit >= 0 ? '+' : ''}${formatRupiahCompact(netProfit)}`;
    pushIfReady({
      id: stableNotificationId(`daily_${next.lastDailySettlementDay}`),
      dedupKey: `daily_${next.lastDailySettlementDay}`,
      channelId: 'sepur_ops',
      title: `Laporan Hari ${next.lastDailySettlementDay} · ${companyName}`,
      body: `Laba bersih ${profitText} · OTP ${Math.round(next.otpPercent)}% · Reputasi ${(next.reputation / 20).toFixed(1)}★.`,
      cooldownMs: 90 * 60_000,
      bypassQuietHours: false,
      deepLink: { kind: 'panel', panel: 'staff' },
    });
  }

  return alerts;
}

interface PersuasiveCopyTemplate {
  period: 'morning' | 'midday' | 'evening' | 'any';
  build: (ctx: PersuasiveContext) => {
    title: string;
    body: string;
    deepLink: NotificationDeepLink;
    category: string;
  };
}

interface PersuasiveContext {
  companyName: string;
  fleetCount: number;
  runningCount: number;
  idleCount: number;
  routeCount: number;
  fuelPct: number;
  otpPct: number;
  activeGovCount: number;
  cashCompact: string;
}

const PERSUASIVE_ROTATION: PersuasiveCopyTemplate[] = [
  {
    period: 'morning',
    build: (c) => ({
      title: `Jam Sibuk Pagi di ${c.companyName}!`,
      body: `Penumpang komuter memadati peron pagi ini. Cek jadwal GAPEKA dan pastikan ${c.fleetCount || 'armada'} rangkaian beroperasi prima!`,
      deepLink: { kind: 'panel', panel: 'timetable' },
      category: 'persuasive_morning_peak',
    }),
  },
  {
    period: 'evening',
    build: (c) => ({
      title: `Laporan Laba & Okupansi Hari Ini`,
      body: `Saldo ${c.cashCompact} dengan OTP ${c.otpPct}%. Buka pos kendali malam ini untuk panen pendapatan offline & evaluasi rute.`,
      deepLink: { kind: 'panel', panel: 'staff' },
      category: 'persuasive_evening_review',
    }),
  },
  {
    period: 'midday',
    build: (c) => ({
      title: `Pantau Stok Solar & Perawatan Siang`,
      body: `Tangki depo ${c.companyName} di ${c.fuelPct}%. Isi ulang solar saat harga pasar bagus agar tidak ada KA yang tertahan.`,
      deepLink: { kind: 'panel', panel: 'depot' },
      category: 'persuasive_midday_fuel',
    }),
  },
  {
    period: 'morning',
    build: (c) => ({
      title: `Peluang Koridor Baru Pulau Jawa Menanti`,
      body: `Sudah mengoperasikan ${c.routeCount} relasi? Cek kontrak kerja sama Kementerian/Pemda untuk membuka jalur baru dengan subsidi modal!`,
      deepLink: { kind: 'panel', panel: 'missions' },
      category: 'persuasive_gov_expansion',
    }),
  },
  {
    period: 'evening',
    build: (c) => ({
      title: `Riset Rangkaian Generasi Baru (R&D)`,
      body: `Tingkatkan kenyamanan penumpang dengan riset gerbong New Generation & Eksekutif modern di menu R&D ${c.companyName}.`,
      deepLink: { kind: 'panel', panel: 'research' },
      category: 'persuasive_rd_upgrade',
    }),
  },
  {
    period: 'midday',
    build: (c) => ({
      title: `Semboyan 5 Aman — Cek Posisi Kereta Anda`,
      body: `${c.runningCount > 0 ? `${c.runningCount} rangkaian aktif di lintas` : 'Armada menanti perintah dinas'}. Pantau persilangan, penyusulan, & ketepatan waktu di peta!`,
      deepLink: { kind: 'panel', panel: 'routes' },
      category: 'persuasive_midday_ops',
    }),
  },
  {
    period: 'morning',
    build: (c) => ({
      title: `Optimalkan Tarif & Okupansi Akhir Pekan`,
      body: `Permintaan antar kota terus bergerak dinamis. Sesuaikan harga tiket EKO/EKS/LUX untuk memaksimalkan laba harian ${c.companyName}.`,
      deepLink: { kind: 'panel', panel: 'routes' },
      category: 'persuasive_tariff_tuning',
    }),
  },
  {
    period: 'evening',
    build: (c) => ({
      title: `Jaga Reputasi & Ketepatan Waktu (${c.otpPct}%)`,
      body: `Penumpang mengapresiasi perjalanan tepat waktu dan kabin bersih. Periksa diagnosa keterlambatan & jadwal langsir armada Anda.`,
      deepLink: { kind: 'panel', panel: 'reputation' },
      category: 'persuasive_otp_reputation',
    }),
  },
];

/**
 * Pure scheduler that builds a clean, anti-spam, quiet-hours-aware 7-day persuasive notification schedule.
 * - Slot 0 (ID 20000): contextual ~4-hour offline catch-up reminder if player has active fleet/routes.
 * - Slots 1..N (ID 20001+): regular daily reminders aligned to `prefs.cadence` (`gentle`, `balanced`, `active`).
 */
export function buildPersuasiveNotificationPlan(
  game: GameState | null,
  prefs: NotificationPreferences,
  nowMs: number,
  horizonDays = 7
): ScheduledNotificationDraft[] {
  if (!prefs.enabled || !prefs.persuasiveReminders) return [];

  const trainList = game ? Object.values(game.trainsets) : [];
  const routeList = game ? Object.values(game.routes) : [];
  const runningCount = trainList.filter(
    (t) =>
      t.routeId !== null &&
      t.status !== 'parked' &&
      t.status !== 'maintenance' &&
      t.status !== 'breakdown'
  ).length;
  const idleCount = trainList.filter((t) => !t.routeId && t.status === 'parked').length;
  const fuelPct = game
    ? Math.round((game.fuel.currentLiters / Math.max(1, game.fuel.maxCapacityLiters)) * 100)
    : 100;
  const activeGovCount = game
    ? Object.values(game.govCoop?.contracts ?? {}).filter((c) => c.status === 'active').length
    : 0;

  const ctx: PersuasiveContext = {
    companyName: game?.company.name ?? 'Sepur Simulator',
    fleetCount: trainList.length,
    runningCount,
    idleCount,
    routeCount: routeList.length,
    fuelPct,
    otpPct: Math.round(game?.otpPercent ?? 95),
    activeGovCount,
    cashCompact: game ? formatRupiahCompact(game.cash) : 'Rp 0',
  };

  const drafts: ScheduledNotificationDraft[] = [];
  const minLeadMs = 60 * 60_000; // Never schedule a persuasive reminder less than 1 hour from now

  // 1. Contextual 4-hour offline catch-up nudge (ID = PERSUASIVE_ID_BASE)
  if (game && game.initialized && (runningCount > 0 || idleCount > 0 || routeList.length > 0)) {
    const rawCatchup = new Date(nowMs + 4 * 3600_000);
    const catchupAt = shiftOutOfQuietHours(rawCatchup, prefs.quietHoursStart, prefs.quietHoursEnd);

    let title = `Pendapatan Offline ${ctx.companyName} Siap Dicek!`;
    let body = `${runningCount} rangkaian terus beroperasi saat Anda pergi. Buka aplikasi untuk melihat laba & progres terbaru!`;
    let deepLink: NotificationDeepLink = { kind: 'panel', panel: 'staff' };
    let category = 'persuasive_catchup_revenue';

    if (fuelPct <= 35 && runningCount > 0) {
      title = `Stok Solar ${ctx.companyName} Tinggal ${fuelPct}%`;
      body = `Kereta sedang beroperasi dan tangki depo mulai menipis. Isi ulang solar sekarang agar perjalanan tetap lancar!`;
      deepLink = { kind: 'panel', panel: 'depot' };
      category = 'persuasive_catchup_fuel';
    } else if (idleCount > 0) {
      title = `${idleCount} Rangkaian Masih Parkir di Depo`;
      body = `Tugaskan rangkaian yang menganggur ke relasi aktif agar kas ${ctx.companyName} bertumbuh lebih cepat!`;
      deepLink = { kind: 'panel', panel: 'fleet' };
      category = 'persuasive_catchup_idle';
    } else if (activeGovCount > 0) {
      title = `Progres Kontrak Pemerintah Terus Berjalan`;
      body = `Armada Anda sedang mengejar target ${activeGovCount} MoU aktif. Cek progres & klaim bonus penyelesaiannya!`;
      deepLink = { kind: 'panel', panel: 'missions' };
      category = 'persuasive_catchup_gov';
    } else if (ctx.otpPct < 80) {
      title = `Evaluasi Ketepatan Waktu (OTP ${ctx.otpPct}%)`;
      body = `Cek diagnosa keterlambatan di Detail Kereta dan atur ulang GAPEKA untuk mendongkrak reputasi!`;
      deepLink = { kind: 'panel', panel: 'reputation' };
      category = 'persuasive_catchup_otp';
    }

    drafts.push({
      id: PERSUASIVE_ID_BASE,
      channelId: 'sepur_persuasive',
      title,
      body,
      at: catchupAt,
      category,
      deepLink,
    });
  }

  // 2. Regular Multi-Day Scheduled Reminders (IDs = PERSUASIVE_ID_BASE + 1 .. + 21)
  const slots = CADENCE_SLOTS[prefs.cadence];
  const nowDate = new Date(nowMs);
  let nextId = PERSUASIVE_ID_BASE + 1;
  let templateCursor = 0;

  for (let dayOffset = 0; dayOffset < horizonDays; dayOffset++) {
    for (const slot of slots) {
      if (nextId > PERSUASIVE_ID_MAX) break;
      const candidate = new Date(
        nowDate.getFullYear(),
        nowDate.getMonth(),
        nowDate.getDate() + dayOffset,
        slot.hour,
        slot.minute,
        0,
        0
      );
      const safeAt = shiftOutOfQuietHours(candidate, prefs.quietHoursStart, prefs.quietHoursEnd);
      if (safeAt.getTime() < nowMs + minLeadMs) continue;

      // Avoid double-notifying within 90 minutes of the contextual 4-hour catch-up reminder
      const catchup = drafts[0];
      if (catchup && Math.abs(safeAt.getTime() - catchup.at.getTime()) < 90 * 60_000) {
        continue;
      }

      const periodMatches = PERSUASIVE_ROTATION.filter(
        (tpl) => tpl.period === slot.period || tpl.period === 'any'
      );
      const chosenPool = periodMatches.length > 0 ? periodMatches : PERSUASIVE_ROTATION;
      const tpl = chosenPool[(dayOffset + templateCursor) % chosenPool.length];
      templateCursor++;
      const built = tpl.build(ctx);

      drafts.push({
        id: nextId++,
        channelId: 'sepur_persuasive',
        title: built.title,
        body: built.body,
        at: safeAt,
        category: built.category,
        deepLink: built.deepLink,
      });
    }
  }

  return drafts;
}

// ============================================================================
// CAPACITOR ANDROID NATIVE BRIDGE (Safe no-op / Web fallback outside Android)
// ============================================================================

let channelsReady = false;
const runtimeCooldowns: Record<string, number> = {};

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (!isCapacitorNative() || channelsReady) return;
  try {
    await LocalNotifications.createChannel({
      id: 'sepur_critical',
      name: 'Darurat & Gangguan Operasi',
      description: 'Peringatan segera untuk BLB, BBM solar habis, hambatan jalur, kas defisit, dan perawatan kritis.',
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#DC2626',
    });
    await LocalNotifications.createChannel({
      id: 'sepur_ops',
      name: 'Operasi & Kemajuan Perusahaan',
      description: 'Laporan laba harian, kontrak MoU/PSO tuntas, dan pesan penting Direksi di SepurChat.',
      importance: 4,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#005A9C',
    });
    await LocalNotifications.createChannel({
      id: 'sepur_persuasive',
      name: 'Pengingat & Ajakan Dinas',
      description: 'Pengingat berkala terjadwal untuk cek pendapatan, stok solar, ekspansi rute, dan riset armada.',
      importance: 3,
      visibility: 1,
      vibration: false,
    });
    channelsReady = true;
  } catch {
    // Non-fatal if channel API unavailable on older OS/web
  }
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionState> {
  if (isCapacitorNative()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    const p = window.Notification.permission;
    if (p === 'granted') return 'granted';
    if (p === 'denied') return 'denied';
    return 'prompt';
  }
  return 'unsupported';
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (isCapacitorNative()) {
    try {
      await ensureAndroidNotificationChannels();
      const res = await LocalNotifications.requestPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      const res = await window.Notification.requestPermission();
      if (res === 'granted') return 'granted';
      if (res === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'denied';
    }
  }
  return 'unsupported';
}

function toCapacitorSchema(item: {
  id: number;
  channelId: NotificationChannelId;
  title: string;
  body: string;
  at: Date;
  deepLink: NotificationDeepLink;
}): LocalNotificationSchema {
  return {
    id: item.id,
    title: item.title,
    body: item.body,
    largeBody: item.body,
    channelId: item.channelId,
    smallIcon: 'ic_stat_sepur',
    iconColor: item.channelId === 'sepur_critical' ? '#DC2626' : '#005A9C',
    autoCancel: true,
    schedule: {
      at: item.at,
      allowWhileIdle: item.channelId === 'sepur_critical',
    },
    extra: {
      deepLink: item.deepLink,
    },
  };
}

/**
 * Fires detected important game notifications to Android status bar (or Web Notification when hidden).
 */
export async function dispatchImportantGameNotifications(
  prev: GameState | null,
  next: GameState | null,
  prefsOverride?: NotificationPreferences
): Promise<number> {
  const prefs = prefsOverride ?? loadNotificationPreferences();
  if (!prefs.enabled || !prefs.importantEvents) return 0;

  const nowMs = Date.now();
  const events = detectImportantGameNotifications(prev, next, nowMs, runtimeCooldowns);
  if (events.length === 0) return 0;

  const nowDate = new Date(nowMs);
  const eligible = events.filter(
    (ev) => ev.bypassQuietHours || !isInQuietHours(nowDate, prefs.quietHoursStart, prefs.quietHoursEnd)
  );
  if (eligible.length === 0) return 0;

  for (const ev of eligible) {
    runtimeCooldowns[ev.dedupKey] = nowMs;
  }

  if (isCapacitorNative()) {
    const perm = await getNotificationPermissionStatus();
    if (perm !== 'granted') return 0;
    await ensureAndroidNotificationChannels();
    try {
      await LocalNotifications.schedule({
        notifications: eligible.map((ev, idx) =>
          toCapacitorSchema({
            id: ev.id,
            channelId: ev.channelId,
            title: ev.title,
            body: ev.body,
            at: new Date(nowMs + 400 + idx * 350),
            deepLink: ev.deepLink,
          })
        ),
      });
      return eligible.length;
    } catch {
      return 0;
    }
  }

  // Web/PWA fallback when browser tab is backgrounded and Notification permission is granted
  if (
    typeof document !== 'undefined' &&
    document.hidden &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    window.Notification.permission === 'granted'
  ) {
    for (const ev of eligible) {
      try {
        new window.Notification(ev.title, { body: ev.body, tag: ev.dedupKey });
      } catch {
        // Ignore browser notification errors
      }
    }
    return eligible.length;
  }

  return 0;
}

/**
 * Cancels old persuasive slots (20000..20045) and schedules the fresh 7-day persuasive notification plan.
 */
export async function syncScheduledPersuasiveNotifications(
  game: GameState | null,
  prefsOverride?: NotificationPreferences
): Promise<ScheduledNotificationDraft[]> {
  const prefs = prefsOverride ?? loadNotificationPreferences();
  const plan = buildPersuasiveNotificationPlan(game, prefs, Date.now(), 7);

  if (!isCapacitorNative()) {
    return plan;
  }

  try {
    const pending = await LocalNotifications.getPending();
    const staleIds = pending.notifications
      .filter((n) => n.id >= PERSUASIVE_ID_BASE && n.id <= PERSUASIVE_ID_MAX)
      .map((n) => ({ id: n.id }));
    if (staleIds.length > 0) {
      await LocalNotifications.cancel({ notifications: staleIds });
    }

    if (plan.length === 0) return [];
    const perm = await getNotificationPermissionStatus();
    if (perm !== 'granted') return [];

    await ensureAndroidNotificationChannels();
    await LocalNotifications.schedule({
      notifications: plan.map((draft) =>
        toCapacitorSchema({
          id: draft.id,
          channelId: draft.channelId,
          title: draft.title,
          body: draft.body,
          at: draft.at,
          deepLink: draft.deepLink,
        })
      ),
    });
  } catch {
    // Non-fatal on unsupported platforms
  }

  return plan;
}

/**
 * Sends a single immediate test notification so the user can verify Android/browser delivery right away.
 */
export async function sendTestAndroidNotification(
  game: GameState | null
): Promise<{ ok: boolean; detail: string }> {
  const company = game?.company.name ?? 'Sepur Simulator';
  const title = `Semboyan 5 Aman · ${company}`;
  const body = `Notifikasi Android aktif! Anda akan menerima info event penting (BLB, BBM, MoU) dan ajakan dinas terjadwal.`;

  const perm = await requestNotificationPermission();
  if (perm !== 'granted') {
    return {
      ok: false,
      detail:
        perm === 'denied'
          ? 'Izin notifikasi ditolak. Aktifkan di Pengaturan Aplikasi Android.'
          : 'Notifikasi sistem tidak didukung pada browser ini.',
    };
  }

  if (isCapacitorNative()) {
    await ensureAndroidNotificationChannels();
    try {
      await LocalNotifications.schedule({
        notifications: [
          toCapacitorSchema({
            id: TEST_NOTIFICATION_ID,
            channelId: 'sepur_ops',
            title,
            body,
            at: new Date(Date.now() + 1500),
            deepLink: { kind: 'panel', panel: 'fleet' },
          }),
        ],
      });
      return { ok: true, detail: 'Notifikasi uji terkirim ke status bar Android (±2 detik).' };
    } catch {
      return { ok: false, detail: 'Gagal menjadwalkan notifikasi Android.' };
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      new window.Notification(title, { body, tag: 'sepur_test' });
      return { ok: true, detail: 'Notifikasi uji terkirim ke sistem.' };
    } catch {
      return { ok: false, detail: 'Browser memblokir notifikasi langsung.' };
    }
  }

  return { ok: false, detail: 'Notifikasi sistem tidak tersedia di perangkat ini.' };
}

/**
 * Bootstraps Android notification channels, permission check (without nagging if denied),
 * deep-link tap navigation, and background/foreground schedule refresh lifecycle.
 */
export function initAndroidNotifications(
  getGame: () => GameState | null,
  onDeepLink: (link: NotificationDeepLink) => void
): () => void {
  const cleanups: Array<() => void> = [];

  if (isCapacitorNative()) {
    void (async () => {
      await ensureAndroidNotificationChannels();
      const prefs = loadNotificationPreferences();
      const perm = await getNotificationPermissionStatus();
      if (prefs.enabled && perm === 'prompt') {
        await requestNotificationPermission();
      }
      await syncScheduledPersuasiveNotifications(getGame(), prefs);
    })();

    let actionCleanup: (() => void) | null = null;
    void LocalNotifications.addListener('localNotificationActionPerformed', (ev: ActionPerformed) => {
      const link = ev.notification?.extra?.deepLink as NotificationDeepLink | undefined;
      if (link && typeof link === 'object' && 'kind' in link) {
        onDeepLink(link);
      }
    })
      .then((handle) => {
        actionCleanup = () => {
          void handle.remove();
        };
      })
      .catch(() => undefined);

    let appStateCleanup: (() => void) | null = null;
    void CapApp.addListener('appStateChange', ({ isActive }) => {
      // Refresh persuasive schedule cleanly whenever user pauses or returns to the app!
      void syncScheduledPersuasiveNotifications(getGame());
      if (!isActive) {
        void ensureAndroidNotificationChannels();
      }
    })
      .then((handle) => {
        appStateCleanup = () => {
          void handle.remove();
        };
      })
      .catch(() => undefined);

    cleanups.push(() => {
      actionCleanup?.();
      appStateCleanup?.();
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}
