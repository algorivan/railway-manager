import { useMemo } from 'react';
import { JAVA_ISLAND_POLYGON } from '../../game/isoProjection';
import { INITIAL_SEGMENTS, INITIAL_STATIONS } from '../../sim/javaData';
import { JABODETABEK_RING_SEGMENT_IDS } from '../../sim/researchTree';

const WIDTH = 1000;
const HEIGHT = 330;
const PAD = 26;

type LatLng = readonly [number, number];

const lats = JAVA_ISLAND_POLYGON.map(([lat]) => lat);
const lngs = JAVA_ISLAND_POLYGON.map(([, lng]) => lng);
const MIN_LNG = Math.min(...lngs);
const MAX_LAT = Math.max(...lats);
const LNG_SCALE = Math.cos((7.2 * Math.PI) / 180);
const SCALE = Math.min(
  (WIDTH - PAD * 2) / ((Math.max(...lngs) - MIN_LNG) * LNG_SCALE),
  (HEIGHT - PAD * 2) / (MAX_LAT - Math.min(...lats))
);

const project = ([lat, lng]: LatLng) => ({
  x: PAD + (lng - MIN_LNG) * LNG_SCALE * SCALE,
  y: PAD + (MAX_LAT - lat) * SCALE,
});

const toPath = (points: readonly LatLng[]) =>
  points
    .map((p, i) => {
      const { x, y } = project(p);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join('');

const STATION_BY_ID = new Map(INITIAL_STATIONS.map((s) => [s.id, s]));
const SEGMENT_BY_ID = new Map(INITIAL_SEGMENTS.map((s) => [s.id, s]));
const COAST_PATH = `${toPath(JAVA_ISLAND_POLYGON)}Z`;

function segmentPath(id: string): string {
  const seg = SEGMENT_BY_ID.get(id);
  const from = seg && STATION_BY_ID.get(seg.fromId);
  const to = seg && STATION_BY_ID.get(seg.toId);
  if (!seg || !from || !to) return '';
  return toPath([[from.lat, from.lng], ...seg.waypoints, [to.lat, to.lng]]);
}

const RAIL_PATH = INITIAL_SEGMENTS.filter((s) => !s.isInactive && !JABODETABEK_RING_SEGMENT_IDS.has(s.id))
  .map((s) => segmentPath(s.id))
  .join('');

export interface JavaRailMapPoint {
  id: string;
  label: string;
  tone: 'home' | 'destination' | 'option';
}

export interface JavaRailMapRoute {
  id: string;
  segmentIds: readonly string[];
  active: boolean;
}

/** Peta kecil Pulau Jawa: garis pantai, jaringan rel, dan titik kota yang bisa dipilih */
export function JavaRailMap({
  points,
  routes = [],
  onSelect,
}: {
  points: readonly JavaRailMapPoint[];
  routes?: readonly JavaRailMapRoute[];
  onSelect?: (id: string) => void;
}) {
  const routePaths = useMemo(
    () => routes.map((r) => ({ id: r.id, active: r.active, d: r.segmentIds.map(segmentPath).join('') })),
    [routes]
  );

  return (
    <div className="java-map">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
        <path className="java-map-land" d={COAST_PATH} />
        <path className="java-map-rail" d={RAIL_PATH} />
        {routePaths.map((r) => (
          <path key={r.id} className={`java-map-route ${r.active ? 'is-active' : ''}`} d={r.d} />
        ))}
      </svg>
      {points.map((p) => {
        const station = STATION_BY_ID.get(p.id);
        if (!station) return null;
        const { x, y } = project([station.lat, station.lng]);
        const style = { left: `${(x / WIDTH) * 100}%`, top: `${(y / HEIGHT) * 100}%` };
        const className = `java-map-point is-${p.tone} ${x > WIDTH * 0.86 ? 'is-east-edge' : ''}`;
        const dot = <span className="java-map-dot" aria-hidden="true" />;
        const label = p.tone === 'option' ? null : <span className="java-map-label">{p.label}</span>;
        // Daftar di bawah peta sudah bisa dipakai lewat papan ketik, jadi titik peta cukup untuk ketukan
        return onSelect ? (
          <button
            key={p.id}
            type="button"
            className={className}
            style={style}
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => onSelect(p.id)}
          >
            {dot}
            {label}
          </button>
        ) : (
          <span key={p.id} className={className} style={style}>
            {dot}
            {label}
          </span>
        );
      })}
    </div>
  );
}
