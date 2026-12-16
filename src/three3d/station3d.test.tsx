import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getRecommendedFares } from '../sim/economy';
import { createTerminalState } from '../sim/freight';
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
import {
  ROLLING_STOCK_MANIFEST_PPM,
  ROLLING_STOCK_V2_MANIFEST,
} from '../ui/rollingStockManifest';
import { AssetRegistry3D } from './assetRegistry';
import { GAMBIR_VIADUCT_ELEVATION_Y } from './gambirStation3D';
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
      expect(typeof consist.dispose).toBe('function');
      consist.dispose();
    }

    registry.dispose();
  });

  it('builds 3D station scenes across station classes, terrains, platforms, depots & live signals', () => {
    const { g } = makeTestGame();
    const registry = new AssetRegistry3D();

    const sampleIds = ['GMR', 'PSE', 'BKS', 'JNG', 'BD'];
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
      } else if (id === 'PSE') {
        expect(handle.root.name).toBe('station:PSE:redesigned');
        expect(handle.trackElevationY).toBe(0);
        expect(handle.trackSlots.size).toBeGreaterThanOrEqual(6);
        expect(handle.signalBulbsByTrack.size).toBeGreaterThanOrEqual(6);
        expect(typeof handle.updateScheduleBoards).toBe('function');
        expect(typeof handle.sampleTrackX).toBe('function');
        expect(handle.cameraPresets?.overview).toBeDefined();
        expect(handle.cameraPresets?.signal).toBeDefined();
        handle.updateScheduleBoards?.(g);

        // Verify main-line <-> platform track switches (percabangan rel):
        // Jalur 3 & 4 remain straight main lines end-to-end
        const mainA = handle.trackSlots.get(3)!.x;
        const mainB = handle.trackSlots.get(4)!.x;
        expect(handle.sampleTrackX!(3, -220)).toBeCloseTo(mainA, 4);
        expect(handle.sampleTrackX!(3, 0)).toBeCloseTo(mainA, 4);
        expect(handle.sampleTrackX!(3, 220)).toBeCloseTo(mainA, 4);
        expect(handle.sampleTrackX!(4, -220)).toBeCloseTo(mainB, 4);
        expect(handle.sampleTrackX!(4, 220)).toBeCloseTo(mainB, 4);

        // Branch tracks Jalur 1 & 2 diverge from Main Line A on BOTH North (-Z) and South (+Z) throats
        expect(handle.sampleTrackX!(1, 0)).toBeCloseTo(0, 4);
        expect(handle.sampleTrackX!(1, -210)).toBeCloseTo(mainA, 4);
        expect(handle.sampleTrackX!(1, 210)).toBeCloseTo(mainA, 4);
        expect(handle.sampleTrackX!(1, 144)).toBeCloseTo(handle.sampleTrackX!(2, 144), 4);
        expect(handle.sampleTrackX!(2, 0)).toBeCloseTo(4.4, 4);
        expect(handle.sampleTrackX!(2, 210)).toBeCloseTo(mainA, 4);

        // Branch tracks Jalur 5 & 6 diverge from Main Line B on BOTH throats
        expect(handle.sampleTrackX!(5, 0)).toBeCloseTo(28.8, 4);
        expect(handle.sampleTrackX!(5, -210)).toBeCloseTo(mainB, 4);
        expect(handle.sampleTrackX!(6, 0)).toBeCloseTo(33.2, 4);
        expect(handle.sampleTrackX!(6, 210)).toBeCloseTo(mainB, 4);
        expect(handle.sampleTrackX!(6, -144)).toBeCloseTo(handle.sampleTrackX!(5, -144), 4);

        // Verify train consist articulates smoothly through a Pasar Senen turnout curve
        const consist = buildTrainConsist3D(
          {
            locoSpecId: 'CC206',
            carriageSpecIds: ['K3_NEWGEN', 'K1_EXEC', 'P_POWER'],
            livery: 'modern',
          },
          registry
        );
        const centerZ = 116;
        const centerX = handle.sampleTrackX!(1, centerZ);
        consist.alignUnitsToTrackCurve(centerX, centerZ, 1, (wz) => handle.sampleTrackX!(1, wz));
        // Lead locomotive (~z=147m) curves through the yard-throat turnout while trailing power car (~z=85m) stays straight at platform!
        expect(Math.abs(consist.group.children[0].rotation.y)).toBeGreaterThan(0.12);
        expect(Math.abs(consist.group.children[3].rotation.y)).toBeLessThan(0.001);
        consist.dispose();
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
    expect(mobile.shadowUpdateIntervalFrames).toBe(2);
    expect(mobile.wheelLodDistanceM).toBeLessThan(150);
    expect(mobile.maxExhaustPuffs).toBe(0);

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
    expect(desktopWeb.shadowUpdateIntervalFrames).toBe(1);
    expect(desktopWeb.maxExhaustPuffs).toBeGreaterThan(0);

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
    expect(desktopNative.maxExhaustPuffs).toBeGreaterThan(desktopWeb.maxExhaustPuffs);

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
      'pasar_senen_station.glb',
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
    expect(resolveMajorStationGlbPath(g.stations.PSE)).toBe('models/pasar_senen_station.glb');
    for (const st of Object.values(g.stations)) {
      if (st.stationClass === 'besar') {
        const mapped = resolveMajorStationGlbPath(st);
        expect(mapped).toBeTruthy();
        expect(existsSync(resolve(process.cwd(), 'public', mapped!))).toBe(true);
      }
    }

    for (const id of [...Object.keys(LOCO_CATALOG), ...Object.keys(CARRIAGE_CATALOG)]) {
      const p0 = resolve(modelsRoot, 'rolling_stock', `${id}.glb`);
      const p1 = resolve(modelsRoot, 'rolling_stock/lod1', `${id}.glb`);
      const p2 = resolve(modelsRoot, 'rolling_stock/lod2', `${id}.glb`);
      for (const [p, maxBytes, label] of [
        [p0, 512 * 1024, 'LOD0'],
        [p1, 300 * 1024, 'LOD1'],
        [p2, 200 * 1024, 'LOD2'],
      ] as const) {
        expect(existsSync(p), `Missing Blender ${label} GLB for ${id}`).toBe(true);
        const buf = readFileSync(p);
        expect(buf.subarray(0, 4).toString('ascii')).toBe('glTF');
        expect(buf.byteLength).toBeLessThan(maxBytes);
      }
    }

    // Verify V2 manifest, all 42 WebP sprites (left, right, 3/4 preview), uniform scale, and zero KAI branding in SVGs
    const v2ManifestPath = resolve(process.cwd(), 'public/assets/trains/v2/manifest.json');
    expect(existsSync(v2ManifestPath)).toBe(true);
    const v2Manifest = JSON.parse(readFileSync(v2ManifestPath, 'utf-8')) as {
      assetVersion: number;
      pixelsPerMeter: number;
      vehicles: Record<string, unknown>;
    };
    expect(v2Manifest.assetVersion).toBe(2);
    expect(v2Manifest.pixelsPerMeter).toBe(ROLLING_STOCK_MANIFEST_PPM);
    expect(ROLLING_STOCK_MANIFEST_PPM).toBe(40);

    const railBaselines = new Set<number>();
    const allIds = [...Object.keys(LOCO_CATALOG), ...Object.keys(CARRIAGE_CATALOG)];
    const vehicleCfg = JSON.parse(
      readFileSync(resolve(process.cwd(), 'tools/rolling-stock/config/vehicles.json'), 'utf-8')
    ) as { vehicles: Array<{ id: string; liveryId: string }> };
    const svgByVehicleId = new Map(vehicleCfg.vehicles.map((v) => [v.id, `${v.liveryId}.svg`]));

    for (const id of allIds) {
      const entry = ROLLING_STOCK_V2_MANIFEST[id];
      expect(entry, `Missing V2 manifest entry for ${id}`).toBeDefined();
      expect(entry.spriteMetadata.right.pixelsPerMeter).toBe(40);
      railBaselines.add(entry.spriteMetadata.right.railBaselinePx);
      for (const rel of [entry.sprites.left, entry.sprites.right, entry.sprites.preview]) {
        const sp = resolve(process.cwd(), 'public', rel.replace(/^\//, ''));
        expect(existsSync(sp), `Missing V2 WebP sprite: ${rel}`).toBe(true);
        const buf = readFileSync(sp);
        expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
        expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
      }
      const svgFile = svgByVehicleId.get(id);
      expect(svgFile, `Missing liverySvg config for ${id}`).toBeTruthy();
      const svgPath = resolve(process.cwd(), 'assets/rolling-stock/liveries', svgFile!);
      expect(existsSync(svgPath), `Missing editable SVG livery: ${svgFile}`).toBe(true);
      const svgText = readFileSync(svgPath, 'utf-8');
      expect(svgText).not.toMatch(/\bKAI\b/i);
    }
    // Every vehicle shares the exact same railhead vertical baseline in consist sprites
    expect(railBaselines.size).toBe(1);
    // Physical proportion check: short CC201 (14.2m) is strictly narrower than 20m K3 106
    expect(ROLLING_STOCK_V2_MANIFEST.CC201.spriteMetadata.right.widthPx).toBeLessThan(
      ROLLING_STOCK_V2_MANIFEST.K3_STD.spriteMetadata.right.widthPx
    );

    // Verify backward-compatible legacy 2D side-elevation & top-down PNG sprites exist
    const spriteRoot = resolve(process.cwd(), 'public/assets/trains');
    const expectedSprites = [
      'loco-cc201-side.png',
      'loco-cc203-side.png',
      'loco-cc206-side.png',
      'loco-cc205-side.png',
      'loco-bb304-side.png',
      'coach-k3-std-side.png',
      'coach-k3-prem-side.png',
      'coach-k3-newgen-side.png',
      'coach-k1-gen1-side.png',
      'coach-k1-gen2-side.png',
      'coach-k1-exec-side.png',
      'coach-k1-luxury-side.png',
      'coach-m1-dining-side.png',
      'coach-mp-hybrid-side.png',
      'coach-p-power-side.png',
      'wagon-gd-side.png',
      'wagon-gb-side.png',
      'wagon-kkw-side.png',
      'wagon-kkbw-side.png',
      'loco-cc205-top.png',
      'wagon-gd-top.png',
      'wagon-gb-top.png',
      'wagon-kkw-top.png',
      'wagon-kkbw-top.png',
    ];
    for (const file of expectedSprites) {
      const sp = resolve(spriteRoot, file);
      expect(existsSync(sp), `Missing 2D sprite: ${file}`).toBe(true);
    }
  });

  it('builds symmetrical 2-cab electric KRL consists and per-track 1500V DC LAA catenary at Y = 4.82m', () => {
    const registry = new AssetRegistry3D();
    const krlConsist = buildTrainConsist3D(
      {
        locoSpecId: 'KRL_CLI_TC',
        carriageSpecIds: ['KRL_CLI_M', 'KRL_CLI_M', 'KRL_CLI_M'],
        livery: 'modern',
        trainLabel: 'KRL Commuter Line Bogor',
      },
      registry
    );
    expect(krlConsist.isElectric).toBe(true);
    expect(krlConsist.totalLengthM).toBeGreaterThan(78);
    const childNames = krlConsist.group.children.map((c) => c.name);
    expect(childNames.some((n) => n.startsWith('carriage:krl-rear-cab:KRL_CLI_TC'))).toBe(true);
    krlConsist.dispose();

    // Electrified station (e.g. Manggarai / Yogyakarta when segments electrified) renders LAA contact wire at Y=4.82m
    const { g } = makeTestGame();
    const elecStation = Object.values(g.stations).find(
      (st) =>
        st.id !== 'GMR' &&
        Object.values(g.segments).some(
          (seg) => seg.isElectrified && (seg.fromId === st.id || seg.toId === st.id)
        )
    );
    expect(elecStation).toBeDefined();
    const sceneHandle = buildStationScene3D(g, elecStation!, registry);
    const contactWires: number[] = [];
    sceneHandle.root.traverse((obj) => {
      if (Math.abs(obj.position.y - 4.82) < 0.015) {
        contactWires.push(obj.position.x);
      }
    });
    const layout = computeStationTrackLayout(elecStation!, false);
    expect(contactWires.length).toBeGreaterThanOrEqual(layout.platformCount);
    registry.dispose();
  });

  it('builds 3D double-traction freight consists and Lv 1/Lv 3 Freight Terminal yards with RMG Gantry', () => {
    const { g } = makeTestGame();
    const registry = new AssetRegistry3D();

    // 1. Double-traction CC205 + 4 freight wagons consist
    const freightConsist = buildTrainConsist3D(
      {
        locoSpecId: 'CC205',
        secondaryLocoSpecId: 'CC205',
        carriageSpecIds: ['GD_FLAT', 'GB_BOX', 'KKW_TANK', 'KKBW_OPEN'],
        livery: 'modern',
        trainLabel: 'KA Kargo Uji',
      },
      registry
    );
    expect(freightConsist.wheelSets.length).toBeGreaterThanOrEqual(6 + 6 + 4 * 4);
    expect(freightConsist.totalLengthM).toBeGreaterThan(95);
    freightConsist.updateWheels(4);
    freightConsist.dispose();

    // 2. Station 3D scene with Lv 3 Freight Terminal (RMG Gantry + freight siding track -1)
    const bd = g.stations.BD;
    const gWithFreightTerm = {
      ...g,
      freightTerminals: {
        BD: createTerminalState('BD', 3),
      },
    };
    const sceneLv3 = buildStationScene3D(gWithFreightTerm, bd, registry);
    expect(sceneLv3.freightTrackX).not.toBeNull();
    expect(sceneLv3.trackSlots.has(-1)).toBe(true);
    expect(sceneLv3.trackSlots.get(-1)?.isFreightSiding).toBe(true);
    let foundRmg = false;
    sceneLv3.root.traverse((obj) => {
      if (obj.name === 'freight-rmg-gantry') foundRmg = true;
    });
    expect(foundRmg).toBe(true);

    registry.dispose();
  });
});
