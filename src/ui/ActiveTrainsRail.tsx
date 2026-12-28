import { memo, useCallback, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Compass,
  Layers,
  Minus,
  Moon,
  Plus,
  Sun,
  TrainFront,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { formatTrainCodeLabel, getTrainAssignedRouteIds } from '../sim/engine';
import { useGameStore } from '../store/useGameStore';

type OpsFilter = 'all' | 'running' | 'alert' | 'station';

interface ActiveTrainRowProps {
  id: string;
  serviceName: string;
  trainCodeLabel: string;
  locoSpecId: string;
  dirText: string;
  otherRoutesText: string;
  tripPct: number;
  hasRoute: boolean;
  statusLabel: string;
  statusColor: string;
  isFollowing: boolean;
  isAlert: boolean;
  onSelect: (id: string, isFollowing: boolean) => void;
}

const ActiveTrainRow = memo(function ActiveTrainRow({
  id,
  serviceName,
  trainCodeLabel,
  dirText,
  otherRoutesText,
  tripPct,
  hasRoute,
  statusLabel,
  statusColor,
  isFollowing,
  isAlert,
  onSelect,
}: ActiveTrainRowProps) {
  return (
    <button
      type="button"
      className={`am4-train-row ${isFollowing ? 'following' : ''} ${isAlert ? 'alert' : ''}`}
      onClick={() => onSelect(id, isFollowing)}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 5, fontSize: 11 }}>
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            fontWeight: 800,
            minWidth: 0,
            flex: 1,
          }}
        >
          <span className="am4-status-dot" style={{ background: statusColor, flexShrink: 0 }} />
          <span
            style={{
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {serviceName}
          </span>
        </span>
        <span style={{ fontSize: 9, color: statusColor, fontWeight: 800, flexShrink: 0 }}>
          {statusLabel}
        </span>
      </div>
      <div
        className="mono"
        style={{
          fontSize: 9.5,
          color: 'var(--muted)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        <strong style={{ color: 'var(--cobalt)' }}>{trainCodeLabel}</strong>
        {dirText}
      </div>
      {otherRoutesText && (
        <div
          style={{
            fontSize: 8.5,
            fontWeight: 700,
            color: '#0f766e',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          ⇄ Rotasi: {otherRoutesText}
        </div>
      )}
      {hasRoute && (
        <div className="meter-track" style={{ height: 4 }}>
          <div
            className="meter-fill"
            style={{ width: `${tripPct}%`, background: isAlert ? 'var(--vermilion)' : 'var(--cobalt)' }}
          />
        </div>
      )}
    </button>
  );
});

function ActiveTrainsListDrawer({ onClose }: { onClose: () => void }) {
  const game = useGameStore((s) => (!s.activePanel ? s.game : null));
  const followTrainId = useGameStore((s) => s.followTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const [filter, setFilter] = useState<OpsFilter>('all');

  const handleSelect = useCallback(
    (id: string, isFollowing: boolean) => {
      sfx.horn();
      setSelectedTrainId(id);
      setFollowTrainId(isFollowing ? null : id);
      onClose();
    },
    [onClose, setFollowTrainId, setSelectedTrainId]
  );

  const { rows, counts } = useMemo(() => {
    if (!game) {
      return {
        rows: [] as Omit<ActiveTrainRowProps, 'onSelect'>[],
        counts: { all: 0, running: 0, alert: 0, station: 0 },
      };
    }
    const trains = Object.values(game.trainsets);
    let runningCount = 0;
    let alertCount = 0;
    let stationCount = 0;
    const mapped: Omit<ActiveTrainRowProps, 'onSelect'>[] = [];

    for (let i = 0; i < trains.length; i++) {
      const t = trains[i];
      const isAlert =
        t.status === 'breakdown' || t.status === 'waiting_fuel' || t.status === 'waiting_signal';
      const isRunning = t.status === 'running';
      if (isRunning) runningCount++;
      if (isAlert) alertCount++;
      if (!isRunning && !isAlert) stationCount++;

      if (filter === 'running' && !isRunning) continue;
      if (filter === 'alert' && !isAlert) continue;
      if (filter === 'station' && (isRunning || isAlert)) continue;

      const route = t.routeId ? game.routes[t.routeId] : null;
      const isFollowing = followTrainId === t.id;

      let tripPct = 0;
      if (route && route.segmentIds.length > 0) {
        const segCount = route.segmentIds.length;
        const rawIdx =
          t.direction === 1
            ? t.currentSegmentIndex + t.segmentProgress
            : segCount - 1 - t.currentSegmentIndex + t.segmentProgress;
        tripPct = Math.max(2, Math.min(100, Math.round((rawIdx / segCount) * 100)));
      }

      const isCriticalAlert = t.status === 'breakdown' || t.status === 'waiting_fuel';
      const statusColor = isCriticalAlert
        ? 'var(--vermilion)'
        : t.status === 'waiting_signal'
          ? 'var(--amber)'
          : isRunning
            ? 'var(--emerald)'
            : t.status === 'boarding' || t.status === 'turnaround' || t.status === 'waiting_schedule'
              ? 'var(--cobalt)'
              : 'var(--muted)';

      const statusLabel = isRunning
        ? 'JALAN'
        : t.status === 'boarding'
          ? 'STASIUN'
          : t.status === 'waiting_schedule'
            ? 'JADWAL'
            : t.status === 'waiting_signal'
              ? 'SINYAL'
              : t.status === 'turnaround'
                ? 'LANGSIR'
                : t.status === 'waiting_fuel'
                  ? 'BBM!'
                  : t.status === 'breakdown'
                    ? 'BLB!'
                    : t.status === 'maintenance'
                      ? 'SERVIS'
                      : 'DEPO';

      const serviceName = route ? route.name : t.name;
      const trainCodeLabel = formatTrainCodeLabel(game, t);
      const rosteredRoutes = getTrainAssignedRouteIds(t)
        .map((rid) => game.routes[rid])
        .filter(Boolean);
      const otherRoutesText = rosteredRoutes
        .filter((rr) => rr.id !== t.routeId)
        .map((rr) => rr.name)
        .join(', ');
      const dirFrom = route
        ? t.direction === 1
          ? route.stationIds[0]
          : route.stationIds[route.stationIds.length - 1]
        : null;
      const dirTo = route
        ? t.direction === 1
          ? route.stationIds[route.stationIds.length - 1]
          : route.stationIds[0]
        : null;

      mapped.push({
        id: t.id,
        serviceName,
        trainCodeLabel,
        locoSpecId: t.locoSpecId,
        dirText: dirFrom && dirTo ? ` • ${dirFrom}→${dirTo}` : ' • Depo',
        otherRoutesText,
        tripPct,
        hasRoute: Boolean(route),
        statusLabel,
        statusColor,
        isFollowing,
        isAlert: isCriticalAlert,
      });
    }

    const rescueUnits = Object.values(game.rescueUnits ?? {});
    for (let i = 0; i < rescueUnits.length; i++) {
      const ru = rescueUnits[i];
      const isRunning = ru.status === 'en_route' || ru.status === 'returning';
      const isAlert = ru.status === 'en_route' || ru.status === 'recovering';
      if (isRunning) runningCount++;
      if (isAlert) alertCount++;
      if (!isRunning && !isAlert) stationCount++;

      if (filter === 'running' && !isRunning) continue;
      if (filter === 'alert' && !isAlert) continue;
      if (filter === 'station' && (isRunning || isAlert)) continue;

      const homeCode = game.stations[ru.homeDepotStationId]?.code ?? ru.homeDepotStationId;
      const destCode =
        game.stations[ru.pathStationIds[ru.pathStationIds.length - 1] ?? ru.currentStationId]?.code ??
        ru.currentStationId;
      const tripPct =
        isRunning && ru.pathSegmentIds.length > 0
          ? Math.max(
              4,
              Math.min(
                100,
                Math.round(((ru.currentPathIndex + ru.segmentProgress) / ru.pathSegmentIds.length) * 100)
              )
            )
          : ru.status === 'recovering'
            ? 100
            : 0;

      mapped.push({
        id: ru.id,
        serviceName: ru.name,
        trainCodeLabel: ru.code,
        locoSpecId: ru.locoSpecId ?? 'CC201',
        dirText:
          ru.status === 'standby'
            ? ` • Depo ${homeCode}`
            : ` • ${homeCode}→${destCode}`,
        otherRoutesText: '',
        tripPct,
        hasRoute: ru.status !== 'standby',
        statusLabel:
          ru.status === 'en_route'
            ? 'PRIORITAS'
            : ru.status === 'recovering'
              ? 'EVAKUASI'
              : ru.status === 'returning'
                ? 'KEMBALI'
                : 'NR SIAGA',
        statusColor: ru.status === 'standby' ? '#d97706' : 'var(--amber)',
        isFollowing: followTrainId === ru.id,
        isAlert,
      });
    }

    return {
      rows: mapped,
      counts: {
        all: trains.length + rescueUnits.length,
        running: runningCount,
        alert: alertCount,
        station: stationCount,
      },
    };
  }, [filter, followTrainId, game]);

  if (!game) return null;

  return (
    <div className="am4-ops-list">
      {counts.all > 8 && (
        <div
          style={{
            display: 'flex',
            gap: 3,
            padding: '2px 2px 5px',
            borderBottom: '1px solid var(--line)',
            marginBottom: 4,
          }}
        >
          {(
            [
              ['all', `Semua (${counts.all})`],
              ['running', `Jalan (${counts.running})`],
              ['alert', `Alert (${counts.alert})`],
              ['station', `Stasiun (${counts.station})`],
            ] as Array<[OpsFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                sfx.click();
                setFilter(key);
              }}
              style={{
                flex: 1,
                fontSize: 9,
                fontWeight: 800,
                padding: '3px 4px',
                borderRadius: 5,
                border: '1px solid var(--line)',
                background:
                  filter === key
                    ? key === 'alert' && counts.alert > 0
                      ? 'var(--vermilion)'
                      : 'var(--cobalt)'
                    : 'transparent',
                color: filter === key ? '#ffffff' : 'var(--ink)',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="am4-train-row" style={{ cursor: 'default' }}>
          <span style={{ fontSize: 10.5, color: 'var(--muted)' }}>
            {counts.all === 0 ? 'Belum ada kereta berdinas.' : 'Tidak ada KA pada filter ini.'}
          </span>
        </div>
      ) : (
        rows.map((row) => <ActiveTrainRow key={row.id} {...row} onSelect={handleSelect} />)
      )}
    </div>
  );
}

export function ActiveTrainsRail() {
  // Primitive selectors prevent 4Hz React re-renders while the train list drawer is closed!
  const trainCount = useGameStore((s) =>
    !s.activePanel && s.game
      ? Object.keys(s.game.trainsets).length + Object.keys(s.game.rescueUnits ?? {}).length
      : -1
  );
  const inStation3D = useGameStore((s) => Boolean(s.station3DId));
  const cameraMode = useGameStore((s) => s.cameraMode);
  const setCameraMode = useGameStore((s) => s.setCameraMode);
  const mapTheme = useGameStore((s) => s.mapTheme);
  const toggleMapTheme = useGameStore((s) => s.toggleMapTheme);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const requestZoom = useGameStore((s) => s.requestZoom);
  const hasDrawerOpen = useGameStore((s) => Boolean(s.selectedTrainId || s.selectedStationId));
  const showActiveTrainsRail = useGameStore((s) => s.settings?.showActiveTrainsRail ?? true);

  const [opsOpen, setOpsOpen] = useState(false);
  const closeOps = useCallback(() => setOpsOpen(false), []);

  if (trainCount < 0) return null;

  return (
    <>
      {showActiveTrainsRail && (
        <aside
          className={`am4-left-ops${inStation3D ? ' in-3d-scene' : ''}`}
          aria-label="Daftar Perjalanan Aktif"
        >
          <button
            type="button"
            className="am4-ops-toggle"
            onClick={() => {
              sfx.click();
              setOpsOpen((v) => !v);
            }}
          >
            {opsOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <TrainFront size={13} color="var(--cobalt)" />
            <span>Dinas ({trainCount})</span>
          </button>

          {opsOpen && <ActiveTrainsListDrawer onClose={closeOps} />}
        </aside>
      )}

      {!inStation3D && (
        <div className={`hud-right-rail ${hasDrawerOpen ? 'drawer-shifted' : ''}`}>
          <button
            type="button"
            className="map-toggle-btn"
            onClick={() => {
              sfx.click();
              requestZoom(1);
            }}
            title="Perbesar Peta (Zoom In)"
          >
            <Plus size={16} color="var(--ink)" />
          </button>

          <button
            type="button"
            className="map-toggle-btn"
            onClick={() => {
              sfx.click();
              requestZoom(-1);
            }}
            title="Perkecil Peta (Zoom Out)"
          >
            <Minus size={16} color="var(--ink)" />
          </button>

          <button
            type="button"
            className="map-toggle-btn"
            onClick={toggleMapTheme}
            title={mapTheme === 'light' ? 'Ganti ke Peta Radar Gelap' : 'Ganti ke Peta Atlas Terang'}
          >
            {mapTheme === 'light' ? <Moon size={15} color="var(--ink)" /> : <Sun size={15} color="var(--amber)" />}
          </button>

          <button
            type="button"
            className="map-toggle-btn"
            onClick={() => {
              setFollowTrainId(null);
              setCameraMode(cameraMode === 'isometric' ? 'strategic' : 'isometric');
            }}
            title={cameraMode === 'isometric' ? 'Zoom Out Seluruh Pulau Jawa' : 'Zoom Dekat Stasiun'}
          >
            {cameraMode === 'isometric' ? (
              <Compass size={15} color="var(--cobalt)" />
            ) : (
              <Layers size={15} color="var(--emerald)" />
            )}
          </button>
        </div>
      )}
    </>
  );
}
