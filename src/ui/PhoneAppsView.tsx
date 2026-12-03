import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Fuel,
  Gauge,
  Lock,
  MessageCircle,
  Radio,
  Search,
  Sparkles,
  TrainFront,
  TrendingUp,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  computeConsistMetrics,
  evaluateRouteDynamicDemand,
  getRecommendedFares,
  getReputationDemandMultiplier,
  getSimDayOfWeekInfo,
  getStationDynamicDemand,
} from '../sim/economy';
import {
  computeSegmentMaxBendDeg,
  computeTrainLiveTelemetry,
  findShortestUnlockedPath,
  getSegmentEffectiveSpeedLimit,
} from '../sim/engine';
import { POST_TUTORIAL_PRO_HUB_SCENE_ID } from '../sim/tutorialDialogue';
import type { GameState } from '../sim/types';
import { useGameStore, type PhoneAppId } from '../store/useGameStore';
import { formatRupiahCompact } from './format';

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
  subtitle,
  onBack,
  onMinimize,
}: {
  title: string;
  subtitle: string;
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
        <ChevronLeft size={15} />
      </button>
      <div className="phone-chat-title">
        <strong>{title}</strong>
        <span>{subtitle}</span>
      </div>
      <button
        type="button"
        className="phone-header-btn"
        aria-label="Sembunyikan ponsel"
        title="Sembunyikan ke kiri bawah"
        onClick={onMinimize}
      >
        <ChevronRight size={14} style={{ transform: 'rotate(90deg)' }} />
      </button>
    </div>
  );
}

export function PhoneHomeScreen({
  game,
  hasUrgentChat,
  urgentChatLabel,
  onOpenApp,
  onMinimize,
}: {
  game: GameState;
  hasUrgentChat: boolean;
  urgentChatLabel: string;
  onOpenApp: (app: PhoneAppId) => void;
  onMinimize: () => void;
}) {
  const openPostTutorialDialogue = useGameStore((s) => s.openPostTutorialDialogue);
  const openPanelWithRouteTab = useGameStore((s) => s.openPanelWithRouteTab);

  const stations = Object.values(game.stations);
  const unlockedStations = stations.filter((s) => s.unlocked).length;
  const trains = Object.values(game.trainsets);
  const alertTrains = trains.filter(
    (t) => t.status === 'breakdown' || t.status === 'waiting_fuel'
  ).length;
  const activeTsrs = (game.speedRestrictions ?? []).filter(
    (r) => r.expiresAtSimSec > game.simTimeSec
  );
  const dayInfo = getSimDayOfWeekInfo(game.simTimeSec);
  const repAvg = getReputationDemandMultiplier(game.reputation);

  const apps: Array<{
    id: PhoneAppId;
    label: string;
    sub: string;
    color: string;
    badge?: string;
    badgeTone?: 'danger' | 'warn' | 'good';
    icon: React.ReactNode;
  }> = [
    {
      id: 'chat',
      label: 'SepurChat',
      sub: hasUrgentChat ? 'Pesan aktif' : 'Grup Direksi',
      color: '#0f766e',
      badge: hasUrgentChat ? '1' : undefined,
      badgeTone: 'danger',
      icon: <MessageCircle size={19} />,
    },
    {
      id: 'stations',
      label: 'StasiunDB',
      sub: `${unlockedStations}/${stations.length} buka`,
      color: '#184a8c',
      icon: <Building2 size={19} />,
    },
    {
      id: 'radar',
      label: 'Radar KA',
      sub: `${trains.length} armada`,
      color: '#0369a1',
      badge: alertTrains > 0 ? String(alertTrains) : undefined,
      badgeTone: 'danger',
      icon: <Radio size={19} />,
    },
    {
      id: 'taspat',
      label: 'Info TASPAT',
      sub: activeTsrs.length > 0 ? `${activeTsrs.length} aktif` : 'Lintas aman',
      color: '#b45309',
      badge: activeTsrs.length > 0 ? String(activeTsrs.length) : undefined,
      badgeTone: 'warn',
      icon: <Gauge size={19} />,
    },
    {
      id: 'demand',
      label: 'Radar Demand',
      sub: `${dayInfo.dayLabel} · ${repAvg.toFixed(2)}×`,
      color: '#4f46e5',
      icon: <TrendingUp size={19} />,
    },
    {
      id: 'calc',
      label: 'Kalkulator',
      sub: 'Tarif & BBM',
      color: '#334155',
      icon: <Calculator size={19} />,
    },
  ];

  return (
    <div className="phone-home-view">
      <div className="phone-home-top">
        <div>
          <strong className="phone-home-brand">{game.company.name}</strong>
          <span className="mono phone-home-sub">
            SepurOS · {dayInfo.dayLabel} · {game.company.code}
          </span>
        </div>
        <button
          type="button"
          className="phone-header-btn"
          aria-label="Sembunyikan ponsel"
          title="Sembunyikan ke kiri bawah"
          onClick={onMinimize}
        >
          <ChevronRight size={14} style={{ transform: 'rotate(90deg)' }} />
        </button>
      </div>

      {/* Live Operations KPI Widget */}
      <div className="phone-kpi-widget mono">
        <div>
          <span>Kas</span>
          <strong>{formatRupiahCompact(game.cash)}</strong>
        </div>
        <div>
          <span>OTP</span>
          <strong>{Math.round(game.otpPercent)}%</strong>
        </div>
        <div>
          <span>Rep</span>
          <strong>{Math.round(game.reputation)}</strong>
        </div>
        <div>
          <span>Relasi</span>
          <strong>{Object.values(game.routes).filter((r) => r.active).length}</strong>
        </div>
      </div>

      {hasUrgentChat && (
        <button
          type="button"
          className="phone-urgent-banner"
          onClick={() => onOpenApp('chat')}
        >
          <MessageCircle size={14} />
          <span className="phone-urgent-copy">
            <strong>SepurChat membutuhkan balasan</strong>
            <small>{urgentChatLabel}</small>
          </span>
          <ChevronRight size={14} />
        </button>
      )}

      {/* 2x3 App Grid */}
      <div className="phone-app-grid" role="navigation" aria-label="Menu Utama Ponsel">
        {apps.map((app) => (
          <button
            key={app.id}
            type="button"
            className="phone-app-tile"
            onClick={() => onOpenApp(app.id)}
          >
            <span className="phone-app-icon" style={{ background: app.color }}>
              {app.icon}
              {app.badge && (
                <span className={`phone-app-badge ${app.badgeTone ?? 'danger'}`}>
                  {app.badge}
                </span>
              )}
            </span>
            <strong>{app.label}</strong>
            <small className="mono">{app.sub}</small>
          </button>
        ))}
      </div>

      {/* Quick Utility Footer Shortcuts */}
      <div className="phone-home-shortcuts">
        <button
          type="button"
          className="phone-shortcut-btn"
          onClick={() => openPostTutorialDialogue(POST_TUTORIAL_PRO_HUB_SCENE_ID)}
        >
          <Sparkles size={12} /> Panduan Pro
        </button>
        <button
          type="button"
          className="phone-shortcut-btn"
          onClick={() => {
            onMinimize();
            openPanelWithRouteTab('missions');
          }}
        >
          <TrainFront size={12} /> Misi & PSO
        </button>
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
        return t.status === 'breakdown' || t.status === 'waiting_fuel' || t.condition < 45;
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
                  <small>Kondisi {Math.round(t.condition)}%</small>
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
      .filter((s) => s.unlocked)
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
        .filter((s) => s.unlocked)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [game.stations]
  );

  const [fromId, setFromId] = useState(unlockedStations[0]?.id ?? 'GMR');
  const [toId, setToId] = useState(unlockedStations[1]?.id ?? unlockedStations[0]?.id ?? 'BD');

  const path = useMemo(() => {
    if (!fromId || !toId || fromId === toId) return null;
    return findShortestUnlockedPath(game, fromId, toId);
  }, [game, fromId, toId]);

  const fares = path ? getRecommendedFares(path.distanceKm) : null;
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
            <select
              className="game-select"
              aria-label="Stasiun asal kalkulator"
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
            >
              {unlockedStations.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.code} · {st.name}
                </option>
              ))}
            </select>
            <select
              className="game-select"
              aria-label="Stasiun tujuan kalkulator"
              value={toId}
              onChange={(e) => setToId(e.target.value)}
            >
              {unlockedStations.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.code} · {st.name}
                </option>
              ))}
            </select>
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
