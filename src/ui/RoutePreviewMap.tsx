import { useId, useMemo } from 'react';
import { JAVA_ISLAND_POLYGON, geoToIso } from '../game/isoProjection';
import { getSegmentPolyline } from '../game/trackSpline';
import type { GameState } from '../sim/types';

interface RoutePreviewMapProps {
  game: GameState;
  stationIds: string[];
  segmentIds: string[];
  stopIds: string[];
  viaId?: string;
}

const coast = JAVA_ISLAND_POLYGON.map(([lat, lng]) => geoToIso(lat, lng));
const VIEW_WIDTH = 900;
const VIEW_HEIGHT = 300;

export function RoutePreviewMap({ game, stationIds, segmentIds, stopIds, viaId }: RoutePreviewMapProps) {
  const titleId = useId();
  const stations = game.stations;
  const segments = game.segments;
  const geometry = useMemo(() => {
    const points = segmentIds.flatMap((id) => {
      const segment = segments[id];
      if (!segment) return [];
      return [getSegmentPolyline({ stations }, segment).points];
    });
    const allPoints = points.flat();
    if (allPoints.length === 0) return null;

    const xs = allPoints.map(({ x }) => x);
    const ys = allPoints.map(({ y }) => y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const width = Math.max(...xs) - minX;
    const height = Math.max(...ys) - minY;
    const scale = Math.min((VIEW_WIDTH - 120) / Math.max(1, width), (VIEW_HEIGHT - 96) / Math.max(1, height));
    const project = ({ x, y }: { x: number; y: number }) => ({
      x: (x - minX - width / 2) * scale + VIEW_WIDTH / 2,
      y: (y - minY - height / 2) * scale + VIEW_HEIGHT / 2,
    });
    const toPoints = (line: typeof coast) => line.map((point) => {
      const { x, y } = project(point);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

    const routeSegments = new Set(segmentIds);
    const routeStations = new Set(stationIds);
    const nearbyTracks = Object.values(segments)
      .filter((segment) => !routeSegments.has(segment.id) &&
        (routeStations.has(segment.fromId) || routeStations.has(segment.toId)))
      .map((segment) => toPoints(getSegmentPolyline({ stations }, segment).points));

    return { project, routeTracks: points.map(toPoints), nearbyTracks, coastline: toPoints(coast) };
  }, [segmentIds, stationIds, segments, stations]);

  if (!geometry) return null;
  const stops = new Set(stopIds);
  const endId = stationIds[stationIds.length - 1];

  return (
    <>
      <svg className="route-preview-map" viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} role="img" aria-labelledby={titleId}>
        <title id={titleId}>Peta lintasan {stations[stationIds[0]]?.name} ke {stations[endId]?.name}{viaId ? ` via ${stations[viaId]?.name}` : ''}. Stasiun pemberhentian tercantum di bawah peta.</title>
        <polygon className="route-map-coast" points={geometry.coastline} />
        {geometry.nearbyTracks.map((points, index) => <polyline key={index} className="route-map-nearby" points={points} />)}
        {geometry.routeTracks.map((points, index) => <polyline key={index} className="route-map-track" points={points} />)}
        {Array.from(new Set(stationIds)).map((id) => {
          const station = stations[id];
          if (!station) return null;
          const { x, y } = geometry.project(geoToIso(station.lat, station.lng));
          const isStop = stops.has(id);
          const isAnchor = id === stationIds[0] || id === endId || id === viaId;
          return (
            <g key={id} data-stop={isStop} data-anchor={isAnchor}>
              <title>{station.name} ({station.code}) / {isStop ? 'Berhenti' : 'Melintas'}</title>
              <circle className="route-map-station" cx={x} cy={y} r={isAnchor ? 8 : isStop ? 4 : 2.5} />
              {isAnchor && <text className="route-map-label" x={x} y={y - 15} textAnchor="middle">{station.code}</text>}
            </g>
          );
        })}
      </svg>
      <ol className="route-map-stops" aria-label="Stasiun pemberhentian">
        {stopIds.map((id, index) => {
          const station = stations[id];
          if (!station) return null;
          const roleLabel = index === 0 ? 'Asal' : id === endId ? 'Tujuan' : id === viaId ? 'Via' : '';
          return (
            <li key={`${id}-${index}`}>
              <strong className="mono">{station.code}</strong>
              {station.name}{roleLabel && <span>{roleLabel}</span>}
            </li>
          );
        })}
      </ol>
    </>
  );
}
