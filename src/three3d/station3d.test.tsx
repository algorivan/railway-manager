import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { getRecommendedFares } from '../sim/economy';
import {
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  updateRouteScheduleAction,
} from '../sim/engine';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import type { LiveryStyle } from '../sim/types';
import { Station3DLoadingOverlay } from '../ui/Station3DModal';
import { AssetRegistry3D } from './assetRegistry';
import { buildGambirStation3D, computeGambirElevatedLayout, GAMBIR_VIADUCT_ELEVATION_Y } from './gambirStation3D';
import { buildGambirSnapshot } from './gambirGodot';
import { resolveGraphicsProfile } from './graphicsProfile';
import { computeStationLiveTrains } from './liveTrainSync';
import {
  buildTrainConsist3D,
  verifyRollingStock3DCoverage,
} from './rollingStock3D';
import {
  buildStationScene3D,
  computeStationTrackLayout,
  resolveMajorStationGlbPath,
} from './stationScene3D';
import { computeTropicalSkyLighting } from './surfaceGradientAndLighting';

function makeTestGame() {
  let g = createNewGame(
    {
      name: 'Sepur 3D Express',
      code: 'S3',
      primaryColor: '#005a9c',
      accentColor: '#ec7d00',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    0
  );
  g = buyFuelAction(g, 10_000);
  g = buyTrainsetAction(g, {
    name: 'Argo 3D Uji',
    livery: 'modern',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC', 'M1_DINING', 'K1_LUXURY', 'P_POWER'],
  });
  g = createRouteAction(g, {
    name: 'Argo Parahyangan 3D',
    fromId: 'GMR',
    toId: 'BD',
    fares: getRecommendedFares(175),
  });
  const routeId = Object.keys(g.routes)[0];
  g = updateRouteScheduleAction(g, routeId, {
    firstDepartureMin: 510,
    returnDepartureMin: 720,
    tripsPerDay: 2,
    headwayMin: 180,
    configured: true,
  });
  const trainId = Object.keys(g.trainsets)[0];
  return { g, routeId, trainId };
}

describe('3D Station & Rolling Stock Pipeline', () => {
  it('covers 100% of LOCO_CATALOG and CARRIAGE_CATALOG with 3D models across all liveries', () => {
    const coverage = verifyRollingStock3DCoverage();
    expect(coverage.complete).toBe(true);
    expect(coverage.missingLocos).toEqual([]);
    expect(coverage.missingCarriages).toEqual([]);
    expect(coverage.locoCount).toBe(Object.keys(LOCO_CATALOG).length);
    expect(coverage.carriageCount).toBe(Object.keys(CARRIAGE_CATALOG).length);

    const registry = new AssetRegistry3D();
    const allCarriages = Object.keys(CARRIAGE_CATALOG);
    const liveries: LiveryStyle[] = ['modern', 'stainless', 'vintage'];

    for (const locoId of Object.keys(LOCO_CATALOG)) {
      const livery = liveries[Object.keys(LOCO_CATALOG).indexOf(locoId) % liveries.length];
      const consist = buildTrainConsist3D(
        {
          locoSpecId: locoId,
          carriageSpecIds: allCarriages,
          livery,
        },
        registry
      );
      expect(consist.totalLengthM).toBeGreaterThan(200);
      expect(consist.wheelSets.length).toBeGreaterThanOrEqual(4 + allCarriages.length * 4);
      const beforeRot = consist.wheelSets[0].rotation.x;
      consist.updateWheels(5);
      expect(consist.wheelSets[0].rotation.x).toBeGreaterThan(beforeRot);
      consist.updateRunningText(0.5);
      consist.setNightFactor(0.9, true);
      expect(consist.windowGlowMaterials[0].emissiveIntensity).toBeGreaterThan(0.5);
      expect(consist.headlightBeamMaterials[0].opacity).toBeGreaterThan(0.1);
      consist.setNightFactor(0.9, false);
      expect(consist.headlightBeamMaterials[0].opacity).toBe(0);
    }

    registry.dispose();
  });

  it('builds 3D station scenes across station classes, terrains, platforms, depots & live signals', () => {
    const { g } = makeTestGame();
    const registry = new AssetRegistry3D();

    const sampleIds = ['GMR', 'BKS', 'JNG', 'BD'];
    for (const id of sampleIds) {
      const st = g.stations[id];
      if (!st) continue;
      const layout = computeStationTrackLayout(st, false);
      expect(layout.platformCount).toBeGreaterThanOrEqual(1);
      expect(layout.trackSlots.has(1)).toBe(true);

      const handle = buildStationScene3D(g, st, registry);
      expect(handle.root.children.length).toBeGreaterThan(5);
      if (id === 'GMR') {
        expect(handle.root.name).toBe('station:GMR:elevated');
        expect(handle.trackElevationY).toBe(GAMBIR_VIADUCT_ELEVATION_Y);
        expect(handle.signalBulbsByTrack.size).toBeGreaterThanOrEqual(4);
        expect(typeof handle.updateScheduleBoards).toBe('function');
        handle.updateScheduleBoards?.(g);
      } else {
        expect(handle.trackElevationY).toBe(0);
        expect(handle.signalBulbsByTrack.size).toBe(layout.platformCount);
      }

      // Signal aspect switches red when track 1 is occupied
      handle.updateSignalOccupancy(new Set([1]));
      const bulbs1 = handle.signalBulbsByTrack.get(1)!;
      expect(bulbs1.redMat.color.getHexString()).toBe('ef4444');

      handle.updateSignalOccupancy(new Set());
      expect(bulbs1.greenMat.color.getHexString()).toBe('22c55e');

      handle.setNightFactor(1);
    }

    registry.dispose();
  });

  it('fits the Gambir shell and rail geometry to the upgraded station layout', () => {
    const { g } = makeTestGame();
    const station = { ...g.stations.GMR, platformCount: 7, hasDepot: true };
    const registry = new AssetRegistry3D();
    const shell = new Group();
    const architecture = new Group();
    const monas = new Group();
    architecture.name = 'GambirArchitecture';
    architecture.userData.deckWidthM = 46.4;
    monas.name = 'GambirMonas';
    shell.add(architecture, monas);

    const handle = buildGambirStation3D(g, station, registry, { blenderShell: shell });
    const trackAssembly = handle.root.getObjectByName('gambir:tracks')!;
    const trackXs = [...handle.trackSlots.values()].map((slot) => slot.x);
    const { platforms } = computeGambirElevatedLayout(station);
    const lastPlatform = platforms[platforms.length - 1];
    expect(handle.depotTrackX).toBeGreaterThan(lastPlatform.x + lastPlatform.width / 2 + 1.925);
    const center = (Math.min(...trackXs) + Math.max(...trackXs)) / 2;
    expect(trackXs).toHaveLength(8);
    for (const x of trackXs) {
      expect(trackAssembly.children.some((ballast) => ballast.position.x === x &&
        ballast.position.y === GAMBIR_VIADUCT_ELEVATION_Y + 0.06)).toBe(true);
    }
    expect(architecture.position.x).toBe(center);
    expect(architecture.scale.x * 46.4).toBeCloseTo(handle.trackSpanWidth);
    expect(monas.position.x).toBe(center - 165);
    expect(handle.signalBulbsByTrack.has(7)).toBe(true);
    registry.dispose();
  });

  it('captures the same expanded Gambir layout and rolling stock for the Godot pilot', () => {
    const { g, trainId } = makeTestGame();
    const station = { ...g.stations.GMR, platformCount: 7, hasDepot: true };
    g.stations.GMR = station;
    Object.assign(g.trainsets[trainId], {
      lastStationId: 'GMR',
      assignedPlatformTrack: 7,
      stablingLocation: 'station_platform',
      status: 'boarding',
    });

    const snapshot = buildGambirSnapshot(g, station);
    expect(Object.keys(snapshot.layout.tracks)).toHaveLength(8);
    expect(snapshot.trains).toHaveLength(1);
    expect(snapshot.trains[0].track).toBe(7);
    expect(snapshot.trains[0].units.map((unit) => unit.model))
      .toEqual(['CC206', 'K1_EXEC', 'M1_DINING', 'K1_LUXURY', 'P_POWER']);
  });

  it('synchronizes stopped platform trains, depot stabling, and approaching/passing trains', () => {
    const { g: base, routeId, trainId } = makeTestGame();

    // 1. Train staged at GMR platform 2
    const assigned = assignTrainsetToRouteAction(
      base,
      trainId,
      routeId,
      { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 510 },
      'manual',
      undefined,
      true
    );
    assigned.trainsets[trainId].lastStationId = 'GMR';
    assigned.trainsets[trainId].assignedPlatformTrack = 2;
    assigned.trainsets[trainId].stablingLocation = 'station_platform';
    assigned.trainsets[trainId].status = 'boarding';

    const stoppedList = computeStationLiveTrains(assigned, 'GMR');
    expect(stoppedList).toHaveLength(1);
    expect(stoppedList[0].phase).toBe('stopped');
    expect(stoppedList[0].trackIndex).toBe(2);
    expect(stoppedList[0].positionZ).toBe(0);

    // 2. Train running & approaching second station on the route (within visual approach corridor)
    const route = assigned.routes[routeId];
    const nextStationId = route.stationIds[1];
    const approachingGame = {
      ...assigned,
      trainsets: {
        ...assigned.trainsets,
        [trainId]: {
          ...assigned.trainsets[trainId],
          status: 'running' as const,
          direction: 1 as const,
          currentSegmentIndex: 0,
          segmentProgress: 0.96,
          currentSpeedKmh: 78,
        },
      },
    };

    const approachingList = computeStationLiveTrains(approachingGame, nextStationId);
    expect(approachingList).toHaveLength(1);
    expect(['approaching', 'passing']).toContain(approachingList[0].phase);
    expect(approachingList[0].speedKmh).toBe(78);
    expect(approachingList[0].positionZ).toBeLessThan(0);

    // 3. Train stabled in Depo at GMR
    const depotGame = {
      ...assigned,
      trainsets: {
        ...assigned.trainsets,
        [trainId]: {
          ...assigned.trainsets[trainId],
          status: 'parked' as const,
          stablingLocation: 'depot' as const,
          lastStationId: 'GMR',
        },
      },
    };
    const depotList = computeStationLiveTrains(depotGame, 'GMR');
    expect(depotList).toHaveLength(1);
    expect(depotList[0].isDepotSiding).toBe(true);
    expect(depotList[0].phase).toBe('depot');
  });

  it('renders the 3D Station Loading Transition screen cleanly', () => {
    const { g } = makeTestGame();
    const gmr = g.stations.GMR;
    const html = renderToStaticMarkup(
      <Station3DLoadingOverlay
        station={gmr}
        platformCount={4}
        progress={{
          stage: 'station_env',
          percent: 76,
          label: 'Merakit Jakarta Gambir',
          detail: 'Membangun peron, jalur rel 1067 mm, kanopi, sinyal & lingkungan...',
        }}
        fadingOut={false}
      />
    );
    expect(html).toContain('st3d-loading-screen');
    expect(html).toContain('GMR');
    expect(html).toContain('Jakarta Gambir');
    expect(html).toContain('Stasiun Besar');
    expect(html).toContain('4 Jalur');
    expect(html).toContain('76%');
    expect(html).toContain('Merakit Jakarta Gambir');
  });

  it('resolves adaptive 3D graphics profiles for Android mobile, Desktop web, and Desktop Native (Tauri 2)', () => {
    const mobile = resolveGraphicsProfile('auto', {
      isMobileViewport: true,
      isDesktopNative: false,
      devicePixelRatio: 3,
    });
    expect(mobile.tier).toBe('low');
    expect(mobile.shadowMapSize).toBe(512);
    expect(mobile.pixelRatio).toBe(1.5);
    expect(mobile.anisotropy).toBe(4);
    expect(mobile.enableHeadlightBeams).toBe(false);

    const desktopWeb = resolveGraphicsProfile('auto', {
      isMobileViewport: false,
      isDesktopNative: false,
      devicePixelRatio: 2,
    });
    expect(desktopWeb.tier).toBe('high');
    expect(desktopWeb.shadowMapSize).toBe(1024);
    expect(desktopWeb.antialias).toBe(true);
    expect(desktopWeb.anisotropy).toBe(8);
    expect(desktopWeb.enableHeadlightBeams).toBe(true);

    const desktopNative = resolveGraphicsProfile('auto', {
      isMobileViewport: false,
      isDesktopNative: true,
      devicePixelRatio: 2,
    });
    expect(desktopNative.tier).toBe('ultra');
    expect(desktopNative.shadowMapSize).toBe(2048);
    expect(desktopNative.anisotropy).toBe(16);
    expect(desktopNative.enableDieselExhaust).toBe(true);
    expect(desktopNative.maxTrees).toBeGreaterThan(mobile.maxTrees);

    // Tropical 3-point lighting & exposure transitions cleanly from noon to night
    const noonLight = computeTropicalSkyLighting(12 * 3600);
    const nightLight = computeTropicalSkyLighting(22 * 3600);
    expect(noonLight.sunIntensity).toBeGreaterThan(nightLight.sunIntensity);
    expect(noonLight.envIntensity).toBeGreaterThan(nightLight.envIntensity);
    expect(nightLight.concourseLightIntensity).toBeGreaterThan(noonLight.concourseLightIntensity);
  });

  it('ships valid lightweight Blender-exported glTF 2.0 (.glb) binaries for Gambir, all major station styles, and all 14 rolling stock specs', () => {
    const modelsRoot = resolve(process.cwd(), 'public/models');
    const stationFiles = [
      'gambir_station.glb',
      'stations/bandung_artdeco.glb',
      'stations/yogya_heritage.glb',
      'stations/gubeng_colonial.glb',
      'stations/kota_beos_coastal.glb',
    ];
    for (const rel of stationFiles) {
      const p = resolve(modelsRoot, rel);
      expect(existsSync(p), `Missing Blender station GLB: ${rel}`).toBe(true);
      const buf = readFileSync(p);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('glTF');
      expect(buf.byteLength).toBeLessThan(1024 * 1024);
    }

    const { g } = makeTestGame();
    for (const st of Object.values(g.stations)) {
      if (st.stationClass === 'besar') {
        const mapped = resolveMajorStationGlbPath(st);
        expect(mapped).toBeTruthy();
        expect(existsSync(resolve(process.cwd(), 'public', mapped!))).toBe(true);
      }
    }

    for (const id of [...Object.keys(LOCO_CATALOG), ...Object.keys(CARRIAGE_CATALOG)]) {
      const p = resolve(modelsRoot, 'rolling_stock', `${id}.glb`);
      expect(existsSync(p), `Missing Blender GLB for ${id}`).toBe(true);
      const buf = readFileSync(p);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('glTF');
      expect(buf.byteLength).toBeLessThan(512 * 1024);
      const model = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
      expect(model.extensionsUsed).toContain('EXT_meshopt_compression');
      expect(model.nodes.filter((node: { name?: string }) => node.name?.startsWith('WheelSet_')))
        .toHaveLength(id.startsWith('CC') ? 6 : 4);
      if (id in CARRIAGE_CATALOG) {
        expect(model.materials.some((material: { normalTexture?: object }) => material.normalTexture)).toBe(true);
      }
    }
  });
});
