import { useState } from 'react';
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

export function ActiveTrainsRail() {
  const game = useGameStore((s) => (!s.activePanel ? s.game : null));
  const cameraMode = useGameStore((s) => s.cameraMode);
  const setCameraMode = useGameStore((s) => s.setCameraMode);
  const mapTheme = useGameStore((s) => s.mapTheme);
  const toggleMapTheme = useGameStore((s) => s.toggleMapTheme);
  const followTrainId = useGameStore((s) => s.followTrainId);
  const setFollowTrainId = useGameStore((s) => s.setFollowTrainId);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const requestZoom = useGameStore((s) => s.requestZoom);
  const hasDrawerOpen = useGameStore((s) => Boolean(s.selectedTrainId || s.selectedStationId));

  const [opsOpen, setOpsOpen] = useState(false);

  if (!game) return null;

  const trains = Object.values(game.trainsets);

  return (
    <>
      <aside className="am4-left-ops" aria-label="Daftar Perjalanan Aktif">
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
          <span>Dinas ({trains.length})</span>
        </button>

        {opsOpen && (
          <div className="am4-ops-list">
            {trains.length === 0 ? (
              <div className="am4-train-row" style={{ cursor: 'default' }}>
                <span style={{ fontSize: 10.5, color: 'var(--muted)' }}>Belum ada kereta berdinas.</span>
              </div>
            ) : (
              trains.map((t) => {
                const route = t.routeId ? game.routes[t.routeId] : null;
                const isAlert = t.status === 'breakdown' || t.status === 'waiting_fuel';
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

                const statusColor = isAlert
                  ? 'var(--vermilion)'
                  : t.status === 'running'
                    ? 'var(--emerald)'
                    : t.status === 'boarding' || t.status === 'turnaround' || t.status === 'waiting_schedule'
                      ? 'var(--cobalt)'
                      : 'var(--muted)';

                const statusLabel =
                  t.status === 'running'
                    ? 'JALAN'
                    : t.status === 'boarding'
                      ? 'STASIUN'
                      : t.status === 'waiting_schedule'
                        ? 'JADWAL'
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
                const otherRoutes = rosteredRoutes.filter((rr) => rr.id !== t.routeId);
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

                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`am4-train-row ${isFollowing ? 'following' : ''} ${isAlert ? 'alert' : ''}`}
                    onClick={() => {
                      sfx.horn();
                      setSelectedTrainId(t.id);
                      setFollowTrainId(isFollowing ? null : t.id);
                      setOpsOpen(false);
                    }}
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
                      <strong style={{ color: 'var(--cobalt)' }}>{trainCodeLabel}</strong> • {t.locoSpecId}
                      {dirFrom && dirTo ? ` • ${dirFrom}→${dirTo}` : ' • Depo'}
                    </div>
                    {otherRoutes.length > 0 && (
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
                        ⇄ Rotasi: {otherRoutes.map((rr) => rr.name).join(', ')}
                      </div>
                    )}
                    {route && (
                      <div className="meter-track" style={{ height: 4 }}>
                        <div
                          className="meter-fill"
                          style={{ width: `${tripPct}%`, background: isAlert ? 'var(--vermilion)' : 'var(--cobalt)' }}
                        />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        )}
      </aside>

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
    </>
  );
}
