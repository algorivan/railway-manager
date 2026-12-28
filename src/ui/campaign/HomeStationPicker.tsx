import { useMemo } from 'react';
import { Star } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import {
  HOME_STATIONS,
  HOME_STATION_DIFFICULTY_LABEL,
  findStarterCorridorPath,
  getHomeStationDef,
  type HomeStationId,
} from '../../sim/homeStations';
import { INITIAL_SEGMENTS, INITIAL_STATIONS } from '../../sim/javaData';
import { JavaRailMap, type JavaRailMapPoint } from './JavaRailMap';

const SEGMENTS = Object.fromEntries(INITIAL_SEGMENTS.map((s) => [s.id, s]));
const STATION_NAME = new Map(INITIAL_STATIONS.map((s) => [s.id, s.name]));

export function HomeStationPicker({
  value,
  onChange,
}: {
  value: HomeStationId;
  onChange: (id: HomeStationId) => void;
}) {
  const home = getHomeStationDef(value)!;
  const destinations = useMemo(
    () =>
      home.destinationIds.flatMap((id) => {
        const path = findStarterCorridorPath(SEGMENTS, home.id, id);
        return path ? [{ id, name: STATION_NAME.get(id) ?? id, ...path }] : [];
      }),
    [home]
  );
  const routes = useMemo(
    () => destinations.map((d, i) => ({ id: d.id, segmentIds: d.segmentIds, active: i === 0 })),
    [destinations]
  );
  const points: JavaRailMapPoint[] = HOME_STATIONS.map((h) => ({
    id: h.id,
    label: h.shortName,
    tone: h.id === value ? 'home' : 'option',
  }));

  const select = (id: string) => {
    if (id === value) return;
    sfx.click();
    onChange(id as HomeStationId);
  };

  return (
    <div className="home-picker">
      <JavaRailMap points={points} routes={routes} onSelect={select} />

      <div className="home-picker-grid" role="radiogroup" aria-label="Stasiun pertama">
        {HOME_STATIONS.map((h) => (
          <button
            key={h.id}
            type="button"
            role="radio"
            aria-checked={h.id === value}
            className={`home-picker-option ${h.id === value ? 'is-selected' : ''}`}
            onClick={() => select(h.id)}
          >
            <strong>{h.shortName}</strong>
            <span className={`home-difficulty is-${h.difficulty}`}>
              {HOME_STATION_DIFFICULTY_LABEL[h.difficulty]}
            </span>
          </button>
        ))}
      </div>

      <div className="home-picker-detail" aria-live="polite">
        <strong>{STATION_NAME.get(home.id)}</strong>
        <p>{home.pitch}</p>
        <ul>
          {destinations.map((d, i) => (
            <li key={d.id}>
              <span>
                {d.name}
                {i === 0 && <Star size={12} aria-label="Disarankan" />}
              </span>
              <span className="mono">{Math.round(d.distanceKm)} km</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
