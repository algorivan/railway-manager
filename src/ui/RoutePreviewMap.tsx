import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { LocateFixed, Minus, Plus, X } from 'lucide-react';
import { JAVA_ISLAND_POLYGON, geoToIso } from '../game/isoProjection';
import { getSegmentPolyline } from '../game/trackSpline';
import { getDailyDemandHistory } from '../sim/demandHistory';
import type { GameState } from '../sim/types';
import { DailyDemandChart } from './DailyDemandChart';

interface RoutePreviewMapProps {
  game: GameState;
  stationIds: string[];
  segmentIds: string[];
  stopIds: string[];
  viaId?: string;
}

type Point = { x: number; y: number };
type Camera = Point & { scale: number };
const coast = JAVA_ISLAND_POLYGON.map(([lat, lng]) => geoToIso(lat, lng));
const WIDTH = 900;
const HEIGHT = 335;
const NETWORK: Camera = { x: 0, y: 0, scale: 1 };
const CENTER = { x: WIDTH / 2, y: HEIGHT / 2 };

function getBounds(points: Point[]) {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(1, Math.max(...xs) - minX);
  const height = Math.max(1, Math.max(...ys) - minY);
  return { width, height, center: { x: minX + width / 2, y: minY + height / 2 } };
}

function constrain({ x, y, scale }: Camera): Camera {
  return {
    scale,
    x: Math.min(WIDTH * 0.25, Math.max(WIDTH * (0.75 - scale), x)),
    y: Math.min(HEIGHT * 0.25, Math.max(HEIGHT * (0.75 - scale), y)),
  };
}

function zoom(camera: Camera, factor: number, from: Point, to = from): Camera {
  const scale = Math.min(10, Math.max(1, camera.scale * factor));
  const ratio = scale / camera.scale;
  return constrain({
    scale,
    x: to.x - (from.x - camera.x) * ratio,
    y: to.y - (from.y - camera.y) * ratio,
  });
}

function svgPoint(svg: SVGSVGElement, x: number, y: number): Point {
  const matrix = svg.getScreenCTM();
  if (!matrix) return CENTER;
  const point = svg.createSVGPoint();
  point.x = x;
  point.y = y;
  return point.matrixTransform(matrix.inverse());
}

function pinch(points: Point[]) {
  const [a, b] = points;
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.hypot(a.x - b.x, a.y - b.y),
  };
}

export function RoutePreviewMap({ game, stationIds, segmentIds, stopIds, viaId }: RoutePreviewMapProps) {
  const titleId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const stationDetailRef = useRef<HTMLDivElement>(null);
  const pointerPoints = useRef(new Map<number, Point>());
  const gesture = useRef<{ start: Point; stationId?: string; moved: boolean } | null>(null);
  const [camera, setCamera] = useState<Camera>(NETWORK);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const stations = game.stations;
  const segments = game.segments;
  const geometry = useMemo(() => {
    const markers = Object.values(stations).map((station) => ({
      station,
      world: geoToIso(station.lat, station.lng),
    }));
    const frame = getBounds(markers.map(({ world }) => world));
    const scale = Math.min((WIDTH - 72) / frame.width, (HEIGHT - 54) / frame.height);
    const project = ({ x, y }: Point) => ({
      x: (x - frame.center.x) * scale + CENTER.x,
      y: (y - frame.center.y) * scale + CENTER.y,
    });
    const toPoints = (line: Point[]) => line.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const tracks = Object.values(segments).map((segment) => {
      const points = getSegmentPolyline({ stations }, segment).points.map(project);
      return { id: segment.id, points, line: toPoints(points), unlocked: segment.unlocked };
    });
    return {
      tracks,
      trackById: new Map(tracks.map((track) => [track.id, track])),
      markers: markers.map(({ station, world }) => ({ station, ...project(world) })),
      coastline: toPoints(coast.map(project)),
    };
  }, [segments, stations]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const point = svgPoint(svg, event.clientX, event.clientY);
      setCamera((current) => zoom(current, Math.exp(-event.deltaY * 0.008), point));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    if (selectedId && window.matchMedia('(max-width: 760px)').matches) {
      stationDetailRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedId]);

  const openStation = (id: string) => setSelectedId(id);
  const setRouteCamera = () => {
    const points = segmentIds.flatMap((id) => geometry.trackById.get(id)?.points ?? []);
    if (!points.length) return;
    const bounds = getBounds(points);
    const scale = Math.min((WIDTH - 100) / bounds.width, (HEIGHT - 88) / bounds.height);
    setCamera(zoom(NETWORK, scale, bounds.center, CENTER));
  };

  const startGesture = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const point = svgPoint(event.currentTarget, event.clientX, event.clientY);
    if (pointerPoints.current.size === 0) {
      const stationId = (event.target as Element).closest<SVGGElement>('[data-station]')?.dataset.station;
      gesture.current = { start: point, stationId, moved: false };
    }
    pointerPoints.current.set(event.pointerId, point);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveGesture = (event: PointerEvent<SVGSVGElement>) => {
    const pointers = pointerPoints.current;
    const previous = pointers.get(event.pointerId);
    const active = gesture.current;
    if (!previous || !active) return;
    const point = svgPoint(event.currentTarget, event.clientX, event.clientY);
    const before = [...pointers.values()];
    pointers.set(event.pointerId, point);

    if (before.length >= 2) {
      const oldPinch = pinch(before);
      const newPinch = pinch([...pointers.values()]);
      active.moved = true;
      setIsDragging(true);
      setCamera((current) => zoom(current, newPinch.distance / Math.max(1, oldPinch.distance), oldPinch.center, newPinch.center));
      return;
    }
    if (!active.moved && Math.hypot(point.x - active.start.x, point.y - active.start.y) < 7) return;
    active.moved = true;
    setIsDragging(true);
    setCamera((current) => constrain({ ...current, x: current.x + point.x - previous.x, y: current.y + point.y - previous.y }));
  };

  const finishGesture = (event: PointerEvent<SVGSVGElement>) => {
    if (!pointerPoints.current.delete(event.pointerId) || pointerPoints.current.size > 0) return;
    const active = gesture.current;
    if (event.type === 'pointerup' && active?.stationId && !active.moved) openStation(active.stationId);
    gesture.current = null;
    setIsDragging(false);
  };

  const stops = new Set(stopIds);
  const draftStations = new Set(stationIds);
  const existingSegments = new Set(Object.values(game.routes).flatMap((route) => route.segmentIds));
  const endId = stationIds.at(-1);
  const selected = selectedId ? stations[selectedId] : null;

  return (
    <>
      <div className="route-map-toolbar" aria-label="Kontrol peta">
        <div className="route-map-legend">
          <span data-layer="draft">Draft Relasi</span>
          <span data-layer="existing">Relasi Ada</span>
          <span data-layer="network">Jaringan Rel</span>
        </div>
        <div className="ops-action-row">
          <button type="button" className="game-btn" aria-label="Perkecil peta" disabled={camera.scale <= 1} onClick={() => setCamera((current) => zoom(current, 1 / 1.5, CENTER))}><Minus size={16} /></button>
          <button type="button" className="game-btn" aria-label="Perbesar peta" disabled={camera.scale >= 10} onClick={() => setCamera((current) => zoom(current, 1.5, CENTER))}><Plus size={16} /></button>
          <button type="button" className="game-btn" onClick={() => setCamera(NETWORK)}>Jaringan</button>
          <button type="button" className="game-btn" disabled={!segmentIds.length} onClick={setRouteCamera}><LocateFixed size={15} /> Fokus Relasi</button>
        </div>
      </div>
      <svg
        className="route-preview-map"
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="group"
        aria-labelledby={titleId}
        data-dragging={isDragging}
        onPointerDown={startGesture}
        onPointerMove={moveGesture}
        onPointerUp={finishGesture}
        onPointerCancel={finishGesture}
        onLostPointerCapture={finishGesture}
      >
        <title id={titleId}>Peta jaringan dan preview lintasan. Pilih stasiun untuk membuka Demand.</title>
        <g transform={`translate(${camera.x} ${camera.y}) scale(${camera.scale})`}>
          <polygon className="route-map-coast" points={geometry.coastline} />
          {geometry.tracks.map((track) => (
            <polyline key={track.id} className="route-map-nearby" data-unlocked={track.unlocked} points={track.line} />
          ))}
          {Array.from(existingSegments).map((id) => (
            <polyline key={id} className="route-map-existing" points={geometry.trackById.get(id)?.line} />
          ))}
          {Array.from(new Set(segmentIds)).map((id) => (
            <polyline key={id} className="route-map-track" points={geometry.trackById.get(id)?.line} />
          ))}
          {geometry.markers.map(({ station, x, y }) => {
            const id = station.id;
            const isSelected = id === selectedId;
            const isAnchor = id === stationIds[0] || id === endId || id === viaId;
            const isStop = stops.has(id);
            const radius = isAnchor || isSelected ? 7.5 : isStop ? 4.5 : 3;
            const visible = x * camera.scale + camera.x > 0 && x * camera.scale + camera.x < WIDTH &&
              y * camera.scale + camera.y > 0 && y * camera.scale + camera.y < HEIGHT;
            return (
              <g
                key={id}
                transform={`translate(${x} ${y}) scale(${1 / camera.scale})`}
                data-station={id}
                data-selected={isSelected}
                data-stop={isStop}
                data-anchor={isAnchor}
                data-draft={draftStations.has(id)}
                role="button"
                tabIndex={visible ? 0 : -1}
                aria-label={`Demand ${station.name} (${station.code})`}
                aria-pressed={isSelected}
                onClick={(event) => { if (event.detail === 0) openStation(id); }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openStation(id);
                  }
                }}
              >
                <title>{`${station.name} / ${station.code}`}</title>
                <circle className="route-map-hit" r={radius + 3.5} />
                <circle className="route-map-station" r={radius} />
                {(isAnchor || isSelected || (camera.scale >= 2 && station.stationClass === 'besar')) && (
                  <text className="route-map-label" y={-13} textAnchor="middle">{station.code}</text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      {selected && (
        <div className="ops-inset route-map-demand" ref={stationDetailRef}>
          <div className="ops-section-heading">
            <h3>Demand {selected.name} <span className="mono">{selected.code}</span></h3>
            <button type="button" className="game-btn" aria-label="Tutup Demand stasiun" onClick={() => setSelectedId(null)}><X size={15} /></button>
          </div>
          <DailyDemandChart key={selected.id} history={getDailyDemandHistory(game, [selected.id], 'station')} />
        </div>
      )}
      {stopIds.length > 0 && (
        <ol className="route-map-stops" aria-label="Stasiun pemberhentian">
          {stopIds.map((id, index) => {
            const station = stations[id];
            if (!station) return null;
            const roleLabel = index === 0 ? 'Asal' : id === endId ? 'Tujuan' : id === viaId ? 'Via' : '';
            return (
              <li key={`${id}-${index}`}>
                <button type="button" aria-pressed={selectedId === id} onClick={() => openStation(id)}>
                  <strong className="mono">{station.code}</strong>
                  {station.name}{roleLabel && <span>{roleLabel}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
