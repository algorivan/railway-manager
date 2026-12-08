import { Capacitor, registerPlugin } from '@capacitor/core';
import { formatSimClock } from '../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import type { GameState, Station } from '../sim/types';
import { computeGambirElevatedLayout } from './gambirLayout';
import { computeStationLiveTrains } from './liveTrainSync';

const godot = registerPlugin<{ open(options: { snapshot: string }): Promise<void> }>('GambirGodot');

export function canOpenGambirGodot(): boolean {
  return Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('GambirGodot');
}

export function buildGambirSnapshot(game: GameState, station: Station) {
  const layout = computeGambirElevatedLayout(station);
  const clock = formatSimClock(game.simTimeSec);
  return {
    version: 1,
    hour: clock.hour,
    clock: clock.hhmm,
    layout: {
      tracks: Object.fromEntries([...layout.trackSlots].map(([id, slot]) => [id, slot.x])),
      platforms: layout.platforms.map(({ x, width }) => ({ x, width })),
      center: (layout.minX + layout.maxX) / 2,
      width: layout.maxX - layout.minX + 11.5,
      platformLength: Math.max(210, Math.min(280, station.platformLengthM || 240)),
    },
    trains: computeStationLiveTrains(game, station.id)
      .filter((train) => layout.trackSlots.has(train.trackIndex))
      .map((train) => {
        const locomotive = LOCO_CATALOG[train.locoSpecId] ?? LOCO_CATALOG.CC201;
        const carriages = train.carriageSpecIds.map((id) => CARRIAGE_CATALOG[id] ?? CARRIAGE_CATALOG.K3_STD);
        return {
          track: train.trackIndex,
          z: train.positionZ,
          direction: train.directionSign,
          units: [locomotive, ...carriages].map((unit) => ({ model: unit.id, length: unit.lengthM })),
        };
      }),
  };
}

export function openGambirGodot(game: GameState, station: Station): Promise<void> {
  return godot.open({ snapshot: JSON.stringify(buildGambirSnapshot(game, station)) });
}
