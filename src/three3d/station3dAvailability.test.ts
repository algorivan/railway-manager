import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { createNewGame } from '../sim/engine';
import { hasStation3DView } from './station3dAvailability';
import { resolveMajorStationGlbPath } from './stationScene3D';

const SHARED_MODEL = 'models/stations/gubeng_colonial.glb';

it('offers the 3D view exactly at the stations with a model of their own', () => {
  const { stations } = createNewGame({
    name: 'Uji',
    code: 'UJI',
    primaryColor: '#005a9c',
    accentColor: '#ec7d00',
    tempoMode: 'easy',
    startingHub: 'west',
    createdAtRealMs: 0,
  });
  for (const station of Object.values(stations)) {
    const path = resolveMajorStationGlbPath(station);
    const hasOwnModel = path !== null && path !== SHARED_MODEL;
    expect(hasStation3DView(station.id), station.id).toBe(hasOwnModel);
    if (hasOwnModel) expect(existsSync(resolve(process.cwd(), 'public', path))).toBe(true);
  }
});
