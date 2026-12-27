import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  Fuel,
  Lock,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  computeConsistMetrics,
  evaluateCorridorFareMarket,
  evaluateRouteDynamicDemand,
  getReputationDemandMultiplier,
  getSimDayOfWeekInfo,
  getStationDynamicDemand,
} from '../sim/economy';
import {
  computeSegmentMaxBendDeg,
  computeTrainLiveTelemetry,
  evaluateTrainMaintenance,
  findShortestUnlockedPath,
  formatSimClock,
  getConnectionOpportunity,
  getSegmentEffectiveSpeedLimit,
} from '../sim/engine';
import { getSocialSummary } from '../sim/netizenEngine';
import type { GameState } from '../sim/types';
import { useGameStore, type PhoneAppId } from '../store/useGameStore';
import { formatRupiahCompact } from './format';
import { SearchableSelect } from './SearchableSelect';

const ARCHETYPE_BADGE: Record<string, string> = {
  commuter: 'Komuter',
  tourism: 'Wisata',
  airport: 'Bandara',
  intercity: 'Antarkota',
};

const CLASS_LABEL: Record<string, string> = {
  besar: 'Besar',
  menengah: 'Menengah',
  kecil: 'Kecil',
};

function PhoneSubAppHeader({
  title,
  onBack,
  onMinimize,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  onMinimize: () => void;
}) {
  return (
    <div className="phone-app-header">
      <button
        type="button"
        className="phone-header-btn"
        aria-label="Kembali ke Menu Utama HP"
        title="Menu Utama"
        onClick={onBack}
      >
        <ChevronLeft size={16} />
      </button>
      <div className="phone-chat-title">
        <strong>{title}</strong>
      </div>
      <button
        type="button"
        className="phone-header-btn"
        aria-label="Geser ponsel ke samping"
        title="Geser ke samping"
        onClick={onMinimize}
      >
        <ChevronLeft size={15} />
      </button>
    </div>
  );
}

function OneUiAppGlyph({ id }: { id: PhoneAppId | 'guide' }) {
  switch (id) {
    case 'chat':
      return (
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <defs>
            <linearGradient id="ou-wa" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#34e879" />
              <stop offset="100%" stopColor="#128c5e" />
            </linearGradient>
          </defs>
          <rect width="48" height="48" rx="16" fill="url(#ou-wa)" />
          <path
            d="M24 11c-7.2 0-13 5.5-13 12.3 0 2.4.7 4.6 2 6.5L11.5 36l6.5-1.7c1.8 1 3.8 1.5 6 1.5 7.2 0 13-5.5 13-12.5S31.2 11 24 11z"
            fill="#ffffff"
          />
          <circle cx="19" cy="23.5" r="1.9" fill="#128c5e" />
          <circle cx="24" cy="23.5" r="1.9" fill="#128c5e" />
          <circle cx="29" cy="23.5" r="1.9" fill="#128c5e" />
        </svg>
      );
    case 'social':
      return (
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <defs>
            <linearGradient id="ou-soc" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          <rect width="48" height="48" rx="16" fill="url(#ou-soc)" />
          <path
            d="M14 16h20a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4H24l-6 5v-5h-4a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4z"
            fill="#ffffff"
          />
          <path
            d="M18 22.5h12M18 26.8h8"
            stroke="#0064ad"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="33.5" cy="14.5" r="4.2" fill="#f37021" stroke="#0f172a" strokeWidth="1.6" />
        </svg>
      );
    case 'travelin':
      return (
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <defs>
            <linearGradient id="ou-trv" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0073c6" />
              <stop offset="100%" stopColor="#004376" />
            </linearGradient>
          </defs>
          <rect width="48" height="48" rx="16" fill="url(#ou-trv)" />
          {/* KAI Access Boarding-Pass Ticket Silhouette */}
          <path
            d="M10 17a3 3 0 0 1 3-3h22a3 3 0 0 1 3 3v4a3 3 0 0 0 0 6v4a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3v-4a3 3 0 0 0 0-6v-4z"
            fill="#ffffff"
          />
          <rect x="10" y="14" width="28" height="6.5" rx="2.5" fill="#ec7d00" />
          <line
            x1="15"
            y1="26"
            x2="33"
            y2="26"
            stroke="#ec7d00"
            strokeWidth="1.6"
            strokeDasharray="2.5 2.2"
          />
          <rect x="15" y="29" width="10" height="2.4" rx="1.2" fill="#005a9c" />
          <circle cx="31" cy="30.2" r="2.2" fill="#005a9c" />
        </svg>
      );
    case 'stations':
      return (
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <rect width="48" height="48" rx="16" fill="#ffffff" />
          <path d="M0 16C0 7.16 7.16 0 16 0h16c8.84 0 16 7.16 16 16v3H0v-3z" fill="#005a9c" />
          <circle cx="24" cy="10" r="3.2" fill="#ec7d00" />
          <rect x="11" y="24" width="5" height="13" rx="2" fill="#005a9c" />
          <rect x="21.5" y="24" width="5" height="13" rx="2" fill="#005a9c" />
          <rect x="32" y="24" width="5" height="13" rx="2" fill="#005a9c" />
          <rect x="8" y="36" width="32" height="3.2" rx="1.6" fill="#ec7d00" />
        </svg>
      );
    case 'radar':
      return (
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <defs>
            <radialGradient id="ou-rad" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor="#0f172a" />
            </radialGradient>
          </defs>
          <rect width="48" height="48" rx="16" fill="url(#ou-rad)" />
          <circle cx="24" cy="24" r="14" fill="none" stroke="rgba(125,211,252,0.45)" strokeWidth="1.6" />
          <circle cx="24" cy="24" r="8.5" fill="none" stroke="rgba(125,211,252,0.7)" strokeWidth="1.6" />
          <path d="M24 24 L35 14 A14 14 0 0 1 38 24 Z" fill="rgba(56,189,248,0.42)" />
          <circle cx="24" cy="24" r="3" fill="#ffffff" />
          <circle cx="31" cy="18" r="2.6" fill="#34d399" />
        </svg>
      );
    case 'taspat':
      return (
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <defs>
            <linearGradient id="ou-tsr" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <rect width="48" height="48" rx="16" fill="url(#ou-tsr)" />
          <circle cx="24" cy="24" r="14.5" fill="#ffffff" stroke="#c81e2b" strokeWidth="3.5" />
          <text
            x="24"
            y="28.5"
            textAnchor="middle"
            fontSize="13.5"
            fontWeight="800"
            fill="#1b2a41"
            fontFamily="Outfit, DM Sans, sans-serif"
          >
            40
          </text>
        </svg>
      );
    case 'demand':
      return (
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <rect width="48" height="48" rx="16" fill="#f8fafc" />
          <rect x="9" y="26" width="6.5" height="12" rx="3" fill="#38bdf8" />
          <rect x="20.7" y="19" width="6.5" height="19" rx="3" fill="#6366f1" />
          <rect x="32.5" y="12" width="6.5" height="26" rx="3" fill="#ec7d00" />
          <path d="M11 21 L23 14 L35 9" fill="none" stroke="#10b981" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="35" cy="9" r="2.6" fill="#10b981" />
        </svg>
      );
    case 'calc':
      return (
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <rect width="48" height="48" rx="16" fill="#1e293b" />
          <rect x="9" y="9" width="13" height="13" rx="4.5" fill="#334155" />
          <rect x="26" y="9" width="13" height="13" rx="4.5" fill="#334155" />
          <rect x="9" y="26" width="13" height="13" rx="4.5" fill="#334155" />
          <rect x="26" y="26" width="13" height="13" rx="6.5" fill="#22c55e" />
          <path d="M15.5 12.5v6M12.5 15.5h6" stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" />
          <path d="M29.5 15.5h6" stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" />
          <path d="M13 30l5 5M18 30l-5 5" stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" />
          <path d="M29.5 31h6M29.5 34.5h6" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'guide':
    default:
      return (
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <defs>
            <linearGradient id="ou-gd" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          <rect width="48" height="48" rx="16" fill="url(#ou-gd)" />
          <path
            d="M24 10 L27.6 20.4 L38 24 L27.6 27.6 L24 38 L20.4 27.6 L10 24 L20.4 20.4 Z"
            fill="#ffffff"
          />
          <circle cx="34.5" cy="13.5" r="2.5" fill="#fde047" />
        </svg>
      );
  }
}

export function PhoneHomeScreen({
  game,
  hasUrgentChat,
  urgentChatLabel,
  page,
  onChangePage,
  onOpenApp,
  onOpenGuide,
  onResumeChat,
}: {
  game: GameState;
  hasUrgentChat: boolean;
  urgentChatLabel?: string;
  page: number;
  onChangePage: (page: number) => void;
  onOpenApp: (app: PhoneAppId) => void;
  onOpenGuide: () => void;
  onResumeChat: () => void;
  onMinimize?: () => void;
}) {
  const trains = Object.values(game.trainsets);
  const alertTrains = trains.filter(
    (t) => t.status === 'breakdown' || t.status === 'waiting_fuel'
  ).length;
  const hasBreakdown = trains.some((train) => train.status === 'breakdown');
  const activeTsrs = (game.speedRestrictions ?? []).filter(
    (r) => r.expiresAtSimSec > game.simTimeSec
  );
  const dayInfo = getSimDayOfWeekInfo(game.simTimeSec);
  const clock = formatSimClock(game.simTimeSec);
  const isNight = clock.hour >= 19 || clock.hour < 6;
  const socialSummary = getSocialSummary(game);
  const connection = !hasUrgentChat && !alertTrains ? getConnectionOpportunity(game) : null;

  // Dedicated phone-native utility apps ONLY (zero overlap with main bottom navbar!)
  const apps: Array<{
    id: PhoneAppId;
    page: number;
    label: string;
    badge?: string;
    badgeTone?: 'danger' | 'warn';
  }> = [
    {
      id: 'chat',
      page: 0,
      label: 'SepurChat',
      badge: hasUrgentChat ? '1' : undefined,
      badgeTone: 'danger',
    },
    {
      id: 'social',
      page: 0,
      label: 'WargaNet',
      badge:
        socialSummary.openComplaints > 0
          ? String(socialSummary.openComplaints)
          : undefined,
      badgeTone:
        socialSummary.viralComplaints > 0 || socialSummary.ramaiComplaints > 0
          ? 'danger'
          : 'warn',
    },
    {
      id: 'travelin',
      page: 0,
      label: 'Travelin!',
    },
    {
      id: 'stations',
      page: 1,
      label: 'StasiunDB',
    },
    {
      id: 'radar',
      page: 0,
      label: 'Radar KA',
      badge: alertTrains > 0 ? String(alertTrains) : undefined,
      badgeTone: 'danger',
    },
    {
      id: 'taspat',
      page: 1,
      label: 'TASPAT',
      badge: activeTsrs.length > 0 ? String(activeTsrs.length) : undefined,
      badgeTone: 'warn',
    },
    {
      id: 'demand',
      page: 1,
      label: 'Demand',
    },
    {
      id: 'calc',
      page: 1,
      label: 'Kalkulator',
    },
    { id: 'guide', page: 0, label: 'Panduan' },
  ];

  return (
    <div className="phone-home-view">
      <div className="oneui-widget-row">
        <div className={`oneui-clock-card${isNight ? ' night' : ''}`}>
          <span className="phone-clock-icon" aria-hidden="true">
            {isNight ? <Moon size={17} /> : <Sun size={17} />}
          </span>
          <strong className="mono">{clock.hhmm}</strong>
          <span>{dayInfo.dayLabel}</span>
          <small>Hari {clock.day} · WIB</small>
        </div>

        <div className="oneui-brief-stack">
          <button
            type="button"
            className="oneui-brief-pill warm"
            onClick={hasUrgentChat && !hasBreakdown ? onResumeChat : onOpenGuide}
          >
            <small>{hasBreakdown ? 'Operasi' : hasUrgentChat ? 'SepurChat' : 'Briefing'}</small>
            <strong>
              {hasBreakdown ? 'Buka Penanganan KA' : hasUrgentChat ? urgentChatLabel || 'Buka Pesan Aktif' :
                connection ? 'Sambungan 12 Menit' : 'Panduan Operasi'}
            </strong>
          </button>
          <button
            type="button"
            className="oneui-brief-pill glass"
            onClick={() =>
              onOpenApp(
                socialSummary.viralComplaints > 0
                  ? 'social'
                  : alertTrains
                    ? 'radar'
                    : activeTsrs.length
                      ? 'taspat'
                      : 'stations'
              )
            }
          >
            <strong>
              {socialSummary.viralComplaints > 0
                ? `${socialSummary.viralComplaints} isu viral WargaNet`
                : alertTrains
                  ? `${alertTrains} KA perlu dicek`
                  : activeTsrs.length
                    ? `${activeTsrs.length} TASPAT aktif`
                    : 'Cari Stasiun'}
            </strong>
          </button>
        </div>
      </div>

      <div className="phone-home-pages" role="group" aria-label="Halaman Ponsel">
        {['Utama', 'Peralatan'].map((label, index) => (
          <button key={label} type="button" aria-pressed={page === index} onClick={() => onChangePage(index)}>
            {label}
          </button>
        ))}
      </div>

      <div key={page} className="phone-app-grid" role="navigation" aria-label={page === 0 ? 'Menu Utama Ponsel' : 'Peralatan Ponsel'}>
        {apps.filter((app) => app.page === page).map((app) => (
          <button
            key={app.id}
            type="button"
            className="phone-app-tile"
            onClick={app.id === 'guide' ? onOpenGuide : () => onOpenApp(app.id)}
          >
            <span className="phone-app-icon custom-svg">
              <OneUiAppGlyph id={app.id} />
              {app.badge && (
                <span className={`phone-app-badge ${app.badgeTone ?? 'danger'}`}>
                  {app.badge}
                </span>
              )}
            </span>
            <strong>{app.label}</strong>
          </button>
        ))}
      </div>
    </div>
  );
}

export function StationDatabaseApp({
  game,
  onBack,
  onMinimize,
}: {
  game: GameState;
  onBack: () => void;
  onMinimize: () => void;
}) {
  const setSelectedStationId = useGameStore((s) => s.setSelectedStationId);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'major' | 'depot'>('all');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(game.stations)
      .filter((st) => {
        if (st.isJunctionNode) return false;
        if (filter === 'unlocked' && !st.unlocked) return false;
        if (filter === 'major' && st.stationClass !== 'besar') return false;
        if (filter === 'depot' && !st.hasDepot) return false;
        if (!q) return true;
        return (
          st.name.toLowerCase().includes(q) ||
          st.code.toLowerCase().includes(q) ||
          st.daop.toLowerCase().includes(q)
        );
      })
      .map((st) => ({
        st,
        dyn: getStationDynamicDemand(st, game.simTimeSec, game.reputation),
      }))
      .sort((a, b) => {
        if (a.st.unlocked !== b.st.unlocked) return a.st.unlocked ? -1 : 1;
        return b.dyn.effectiveDailyDemand - a.dyn.effectiveDailyDemand;
      });
  }, [game.stations, game.simTimeSec, game.reputation, query, filter]);

  return (
    <div className="phone-subapp">
      <PhoneSubAppHeader
        title="StasiunDB"
        subtitle={`${rows.length} stasiun · klik untuk inspeksi`}
        onBack={onBack}
        onMinimize={onMinimize}
      />

      <div className="phone-subapp-toolbar">
        <label className="phone-search-box">
          <Search size={13} />
          <input
            aria-label="Cari stasiun di database"
            placeholder="Cari nama, kode (GMR), Daop..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="phone-filter-row">
          {(
            [
              ['all', 'Semua'],
              ['unlocked', 'Terbuka'],
              ['major', 'Besar'],
              ['depot', 'Depo'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`phone-filter-chip${filter === id ? ' active' : ''}`}
              onClick={() => {
                sfx.click();
                setFilter(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="phone-subapp-scroll">
        {rows.length === 0 ? (
          <div className="phone-empty-note">Tidak ada stasiun yang cocok.</div>
        ) : (
          rows.map(({ st, dyn }) => (
            <button
              key={st.id}
              type="button"
              className={`phone-db-row${st.unlocked ? '' : ' locked'}`}
              onClick={() => {
                sfx.click();
                setSelectedStationId(st.id);
                onMinimize();
              }}
            >
              <span className="mono phone-db-code">{st.code}</span>
              <span className="phone-db-main">
                <strong>
                  {st.name}
                  {!st.unlocked && <Lock size={10} style={{ marginLeft: 4 }} />}
                </strong>
                <small className="mono">
                  {st.daop} · {CLASS_LABEL[st.stationClass]} · {ARCHETYPE_BADGE[dyn.archetype]}
                  {st.hasDepot ? ' · Depo' : ''}
                </small>
              </span>
              <span className="mono phone-db-metric">
                <strong>{dyn.effectiveDailyDemand.toLocaleString('id-ID')}</strong>
                <small>
                  {dyn.breakdown.totalMultiplier.toFixed(2)}× · {st.platformLengthM}m
                </small>
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

export function TrainRadarApp({
  game,
  onBack,
  onMinimize,
}: {
  game: GameState;
  onBack: () => void;
  onMinimize: () => void;
}) {
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const [filter, setFilter] = useState<'all' | 'running' | 'idle' | 'alert'>('all');

  const items = Object.values(game.trainsets)
    .map((t) => ({
      t,
      tel: computeTrainLiveTelemetry(game, t),
      metrics: computeConsistMetrics(t.locoSpecId, t.carriageSpecIds),
    }))
    .filter(({ t }) => {
      if (filter === 'running') return t.status === 'running' || t.status === 'waiting_signal';
      if (filter === 'idle')
        return t.status === 'parked' || t.status === 'waiting_schedule' || t.status === 'turnaround';
      if (filter === 'alert')
        return (
          t.status === 'breakdown' ||
          t.status === 'waiting_fuel' ||
          evaluateTrainMaintenance(t, game.simTimeSec).isDueOrOverdue
        );
      return true;
    });

  return (
    <div className="phone-subapp">
      <PhoneSubAppHeader
        title="Radar KA"
        subtitle={`${items.length} rangkaian terpantau`}
        onBack={onBack}
        onMinimize={onMinimize}
      />

      <div className="phone-subapp-toolbar">
        <div className="phone-filter-row">
          {(
            [
              ['all', 'Semua'],
              ['running', 'Jalan'],
              ['idle', 'Idle/Depo'],
              ['alert', 'Gangguan'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`phone-filter-chip${filter === id ? ' active' : ''}`}
              onClick={() => {
                sfx.click();
                setFilter(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="phone-subapp-scroll">
        {items.length === 0 ? (
          <div className="phone-empty-note">Belum ada rangkaian pada kategori ini.</div>
        ) : (
          items.map(({ t, tel, metrics }) => {
            const pax =
              t.passengersOnboard.economy +
              t.passengersOnboard.executive +
              t.passengersOnboard.luxury;
            const isAlert = t.status === 'breakdown' || t.status === 'waiting_fuel';
            return (
              <button
                key={t.id}
                type="button"
                className={`phone-db-row${isAlert ? ' alert' : ''}`}
                onClick={() => {
                  sfx.click();
                  setSelectedTrainId(t.id);
                  setFollowTrainId(t.id);
                  onMinimize();
                }}
              >
                <span className="phone-db-main">
                  <strong>{t.name}</strong>
                  <small className="mono">
                    {tel?.routeName ?? 'Parkir Depo'} · {tel?.effectiveSpeedKmh ?? 0} km/j · BBM{' '}
                    {tel?.onboardFuelPct ?? 0}%
                  </small>
                  {tel?.activeSpeedLimitLabel && (
                    <small className="mono phone-inline-warn">{tel.activeSpeedLimitLabel}</small>
                  )}
                </span>
                <span className="mono phone-db-metric">
                  <strong>
                    {pax}/{metrics.totalSeats}
                  </strong>
                  <small>{evaluateTrainMaintenance(t, game.simTimeSec).summaryLabel}</small>
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function TaspatMonitorApp({
  game,
  onBack,
  onMinimize,
}: {
  game: GameState;
  onBack: () => void;
  onMinimize: () => void;
}) {
  const activeTsrs = (game.speedRestrictions ?? []).filter(
    (r) => r.expiresAtSimSec > game.simTimeSec
  );

  const permanentZones = useMemo(() => {
    const out: Array<{
      id: string;
      pair: string;
      kind: 'mountain' | 'curve';
      limitKmh: number;
      isDoubleTrack: boolean;
    }> = [];
    for (const seg of Object.values(game.segments)) {
      if (!seg.unlocked) continue;
      const info = getSegmentEffectiveSpeedLimit(
        { ...game, speedRestrictions: [] },
        seg.id,
        0.5
      );
      if (info.restrictionKind === 'mountain' || info.restrictionKind === 'curve') {
        const sA = game.stations[seg.fromId];
        const sB = game.stations[seg.toId];
        out.push({
          id: seg.id,
          pair: `${sA?.code ?? seg.fromId} ↔ ${sB?.code ?? seg.toId}`,
          kind: info.restrictionKind,
          limitKmh: info.effectiveLimitKmh,
          isDoubleTrack: seg.isDoubleTrack,
        });
      } else if (seg.waypoints && seg.waypoints.length > 0) {
        const sA = game.stations[seg.fromId];
        const sB = game.stations[seg.toId];
        if (sA && sB && computeSegmentMaxBendDeg(sA, sB, seg.waypoints) >= 28) {
          out.push({
            id: seg.id,
            pair: `${sA.code} ↔ ${sB.code}`,
            kind: 'curve',
            limitKmh: info.effectiveLimitKmh,
            isDoubleTrack: seg.isDoubleTrack,
          });
        }
      }
    }
    return out.sort((a, b) => a.limitKmh - b.limitKmh).slice(0, 14);
  }, [game]);

  return (
    <div className="phone-subapp">
      <PhoneSubAppHeader
        title="Info TASPAT"
        subtitle="Batas kecepatan event & petak lintas"
        onBack={onBack}
        onMinimize={onMinimize}
      />

      <div className="phone-subapp-scroll">
        <div className="phone-section-label">TASPAT EVENT AKTIF ({activeTsrs.length})</div>
        {activeTsrs.length === 0 ? (
          <div className="phone-ok-card">
            Tidak ada pembatasan sementara (TASPAT) aktif. Lintas beroperasi normal.
          </div>
        ) : (
          activeTsrs.map((tsr) => {
            const remMin = Math.max(1, Math.round((tsr.expiresAtSimSec - game.simTimeSec) / 60));
            const h = Math.floor(remMin / 60);
            const m = remMin % 60;
            return (
              <div key={tsr.id} className="phone-alert-card">
                <div className="phone-alert-card-head">
                  <strong>
                    <AlertTriangle size={12} /> {tsr.reason}
                  </strong>
                  <span className="mono">{tsr.maxSpeedKmh} km/j</span>
                </div>
                <div className="mono phone-alert-card-sub">
                  {tsr.segmentIds.length} petak terdampak · sisa {h > 0 ? `${h}j ${m}m` : `${m}m`}
                </div>
              </div>
            );
          })
        )}

        <div className="phone-section-label" style={{ marginTop: 8 }}>
          ZONA PERMANEN (PEGUNUNGAN / TIKUNGAN)
        </div>
        {permanentZones.length === 0 ? (
          <div className="phone-empty-note">Semua petak terbuka berprofil datar lurus.</div>
        ) : (
          permanentZones.map((z) => (
            <div key={z.id} className="phone-static-row">
              <div>
                <strong className="mono">{z.pair}</strong>
                <small className="mono">
                  {z.kind === 'mountain' ? 'Kontur Pegunungan' : 'Tikungan Tajam'} ·{' '}
                  {z.isDoubleTrack ? 'Ganda' : 'Tunggal'}
                </small>
              </div>
              <span className="mono phone-speed-pill">{z.limitKmh} km/j</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function DemandPulseApp({
  game,
  onBack,
  onMinimize,
}: {
  game: GameState;
  onBack: () => void;
  onMinimize: () => void;
}) {
  const setSelectedStationId = useGameStore((s) => s.setSelectedStationId);
  const dayInfo = getSimDayOfWeekInfo(game.simTimeSec);
  const repEco = getReputationDemandMultiplier(game.reputation, 'economy');
  const repExec = getReputationDemandMultiplier(game.reputation, 'executive');
  const repLux = getReputationDemandMultiplier(game.reputation, 'luxury');

  const topStations = useMemo(() => {
    return Object.values(game.stations)
      .filter((s) => s.unlocked && !s.isJunctionNode && !s.isDepotOnly)
      .map((st) => ({
        st,
        dyn: getStationDynamicDemand(st, game.simTimeSec, game.reputation),
      }))
      .sort((a, b) => b.dyn.effectiveDailyDemand - a.dyn.effectiveDailyDemand)
      .slice(0, 5);
  }, [game.stations, game.simTimeSec, game.reputation]);

  const activeRoutes = Object.values(game.routes)
    .filter((r) => r.active)
    .map((r) => ({
      route: r,
      dyn: evaluateRouteDynamicDemand(game, r, undefined, game.simTimeSec),
    }));

  return (
    <div className="phone-subapp">
      <PhoneSubAppHeader
        title="Radar Demand"
        subtitle={`${dayInfo.dayLabel} ${dayInfo.isWeekend ? '(Akhir Pekan)' : '(Hari Kerja)'} · Rep ${Math.round(game.reputation)}`}
        onBack={onBack}
        onMinimize={onMinimize}
      />

      <div className="phone-subapp-scroll">
        <div className="phone-section-label">EFEK REPUTASI PER KELAS</div>
        <div className="phone-kpi-widget mono">
          <div>
            <span>Ekonomi</span>
            <strong>{repEco.toFixed(2)}×</strong>
          </div>
          <div>
            <span>Eksekutif</span>
            <strong>{repExec.toFixed(2)}×</strong>
          </div>
          <div>
            <span>Luxury</span>
            <strong>{repLux.toFixed(2)}×</strong>
          </div>
        </div>

        <div className="phone-section-label" style={{ marginTop: 8 }}>
          TOP 5 STASIUN RAMAI SAAT INI
        </div>
        {topStations.map(({ st, dyn }) => (
          <button
            key={st.id}
            type="button"
            className="phone-db-row"
            onClick={() => {
              sfx.click();
              setSelectedStationId(st.id);
              onMinimize();
            }}
          >
            <span className="mono phone-db-code">{st.code}</span>
            <span className="phone-db-main">
              <strong>{st.name}</strong>
              <small className="mono">{dyn.breakdown.windowLabel}</small>
            </span>
            <span className="mono phone-db-metric">
              <strong>{dyn.effectiveDailyDemand.toLocaleString('id-ID')}</strong>
              <small>{dyn.breakdown.totalMultiplier.toFixed(2)}×</small>
            </span>
          </button>
        ))}

        <div className="phone-section-label" style={{ marginTop: 8 }}>
          DEMAND RELASI AKTIF ({activeRoutes.length})
        </div>
        {activeRoutes.length === 0 ? (
          <div className="phone-empty-note">Belum ada relasi aktif.</div>
        ) : (
          activeRoutes.map(({ route, dyn }) => (
            <div key={route.id} className="phone-static-row">
              <div>
                <strong>{route.name}</strong>
                <small className="mono">
                  {dyn.windowLabel}
                  {dyn.saturationMultiplier < 0.95
                    ? ` · Saturasi ${Math.round(dyn.saturationMultiplier * 100)}%`
                    : ''}
                </small>
              </div>
              <span className="mono phone-speed-pill">{dyn.totalMultiplier.toFixed(2)}×</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function FareFuelCalcApp({
  game,
  onBack,
  onMinimize,
}: {
  game: GameState;
  onBack: () => void;
  onMinimize: () => void;
}) {
  const openRouteBuilderFromStation = useGameStore((s) => s.openRouteBuilderFromStation);
  const openPanelWithRouteTab = useGameStore((s) => s.openPanelWithRouteTab);

  const unlockedStations = useMemo(
    () =>
      Object.values(game.stations)
        .filter((s) => s.unlocked && !s.isJunctionNode && !s.isDepotOnly)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [game.stations]
  );

  const [fromId, setFromId] = useState(unlockedStations[0]?.id ?? 'GMR');
  const [toId, setToId] = useState(unlockedStations[1]?.id ?? unlockedStations[0]?.id ?? 'BD');

  const path = useMemo(() => {
    if (!fromId || !toId || fromId === toId) return null;
    return findShortestUnlockedPath(game, fromId, toId);
  }, [game, fromId, toId]);

  const market = useMemo(() => {
    if (!path) return null;
    return evaluateCorridorFareMarket(game, {
      stationIds: path.stationIds,
      segmentIds: path.segmentIds,
      distanceKm: path.distanceKm,
    });
  }, [game, path]);
  const fares = market?.fares ?? null;
  const estMin = path ? Math.round((path.distanceKm / 78) * 60) : 0;
  const fuelPct =
    game.fuel.maxCapacityLiters > 0
      ? Math.round((game.fuel.currentLiters / game.fuel.maxCapacityLiters) * 100)
      : 0;

  return (
    <div className="phone-subapp">
      <PhoneSubAppHeader
        title="Kalkulator"
        subtitle="Estimasi tarif koridor & monitor BBM"
        onBack={onBack}
        onMinimize={onMinimize}
      />

      <div className="phone-subapp-scroll">
        <div className="phone-section-label">KALKULATOR TARIF RELASI</div>
        <div className="phone-calc-card">
          <div className="phone-calc-selects">
            <SearchableSelect
              value={fromId}
              searchPlaceholder="Cari stasiun asal..."
              options={unlockedStations.map((st) => ({
                value: st.id,
                label: `${st.code} · ${st.name}`,
              }))}
              onChange={(val) => setFromId(val)}
            />
            <SearchableSelect
              value={toId}
              searchPlaceholder="Cari stasiun tujuan..."
              options={unlockedStations.map((st) => ({
                value: st.id,
                label: `${st.code} · ${st.name}`,
              }))}
              onChange={(val) => setToId(val)}
            />
          </div>

          {path && fares ? (
            <>
              <div className="phone-kpi-widget mono">
                <div>
                  <span>Jarak</span>
                  <strong>{Math.round(path.distanceKm)} km</strong>
                </div>
                <div>
                  <span>Est. Tempuh</span>
                  <strong>
                    {Math.floor(estMin / 60)}j {estMin % 60}m
                  </strong>
                </div>
                <div>
                  <span>Petak</span>
                  <strong>{path.segmentIds.length}</strong>
                </div>
              </div>
              <div className="phone-kpi-widget mono">
                <div>
                  <span>Ekonomi</span>
                  <strong>{formatRupiahCompact(fares.economy)}</strong>
                </div>
                <div>
                  <span>Eksekutif</span>
                  <strong>{formatRupiahCompact(fares.executive)}</strong>
                </div>
                <div>
                  <span>Luxury</span>
                  <strong>{formatRupiahCompact(fares.luxury)}</strong>
                </div>
              </div>
              {market && (
                <div
                  className="mono"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 9.5,
                    color: 'var(--muted)',
                    padding: '4px 6px',
                    background: 'var(--surface-alt)',
                    border: '1px solid var(--rule-soft)',
                  }}
                >
                  <span>Daya Beli {market.wtpLabel}</span>
                  <span>{market.modal.label}</span>
                </div>
              )}
              <button
                type="button"
                className="game-btn primary"
                style={{ width: '100%' }}
                onClick={() => {
                  onMinimize();
                  openRouteBuilderFromStation(fromId);
                }}
              >
                Buka Pembuat Relasi dari {game.stations[fromId]?.code ?? fromId}
              </button>
            </>
          ) : (
            <div className="phone-empty-note">
              Pilih dua stasiun berbeda yang terhubung rel terbuka.
            </div>
          )}
        </div>

        <div className="phone-section-label" style={{ marginTop: 8 }}>
          MONITOR TANGKI & HARGA SOLAR
        </div>
        <div className="phone-calc-card">
          <div className="phone-kpi-widget mono">
            <div>
              <span>Harga BBM</span>
              <strong>Rp {game.fuel.marketPricePerLiter.toLocaleString('id-ID')}/L</strong>
            </div>
            <div>
              <span>Stok Tangki</span>
              <strong>{fuelPct}%</strong>
            </div>
          </div>
          <button
            type="button"
            className="game-btn"
            style={{ width: '100%' }}
            onClick={() => {
              onMinimize();
              openPanelWithRouteTab('depot');
            }}
          >
            <Fuel size={12} /> Buka Depo & Beli BBM
          </button>
        </div>
      </div>
    </div>
  );
}
