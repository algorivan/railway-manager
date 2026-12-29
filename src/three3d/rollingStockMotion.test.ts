import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buyTrainsetAction, createNewGame } from '../sim/engine';
import { computeStationLiveTrains } from './liveTrainSync';
import { assignPlatformSides } from './platformSides';
import { collectUnitMotion, TrainMotion } from './rollingStockMotion';
import { optimizeRollingStockTemplate } from './rollingStockTemplate';
import type { TrackLayoutSlot } from './types';

function buildVehicle(): THREE.Group {
  const scene = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  const add = (name: string, userData: Record<string, number> = {}) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    mesh.name = name;
    mesh.userData = userData;
    scene.add(mesh);
    return mesh;
  };
  add('Body_X');
  add('Roof_X');
  add('Door_L_0_X', { doorSide: -1, doorSlideM: 0.7 });
  add('Door_R_0_X', { doorSide: 1, doorSlideM: 0.7 });
  add('Vestibule_X');
  optimizeRollingStockTemplate(scene);
  return scene;
}

function run(motion: TrainMotion, platformSide: -1 | 0 | 1, doorsOpen: boolean, seconds: number) {
  for (let t = 0; t < seconds; t += 0.1) motion.update(0.1, { doorsOpen, platformSide, pantographUp: true });
}

describe('rolling stock motion', () => {
  it('merges the fixed parts and draws one closed copy of the doors', () => {
    const scene = buildVehicle();
    const visible = scene.children.filter((node) => node.visible).map((node) => node.name);
    expect(visible).toEqual(['Static_0', 'DoorsClosed_0']);
  });

  it('opens only the doors on the platform side and closes them again', () => {
    const scene = buildVehicle();
    const motion = new TrainMotion([collectUnitMotion([scene], false)]);
    const left = scene.getObjectByName('Door_L_0_X')!;
    const right = scene.getObjectByName('Door_R_0_X')!;
    run(motion, 1, false, 0.2);
    run(motion, 1, true, 1);
    expect(Math.abs(right.position.z)).toBeGreaterThan(0);
    expect(Math.abs(right.position.z)).toBeLessThan(0.7);
    run(motion, 1, true, 3);
    expect(Math.abs(right.position.z)).toBeCloseTo(0.7);
    expect(left.position.z).toBeCloseTo(0);
    run(motion, 1, false, 3);
    expect(right.position.z).toBeCloseTo(0);
    expect(right.visible).toBe(false);
  });

  it('mirrors the door side for a vehicle that is turned around', () => {
    const scene = buildVehicle();
    run(new TrainMotion([collectUnitMotion([scene], true)]), 1, true, 0.2);
    expect(Math.abs(scene.getObjectByName('Door_L_0_X')!.position.z)).toBeCloseTo(0.7);
    expect(scene.getObjectByName('Door_R_0_X')!.position.z).toBeCloseTo(0);
  });

  it('finds the platform side of each track', () => {
    const slots = new Map<number, TrackLayoutSlot>(
      [0, 10, 14.5].map((x, i) => [i + 1, { trackIndex: i + 1, x, isDepotSiding: false }])
    );
    assignPlatformSides(slots, [
      { x: -5, tracks: [1] },
      { x: 5, tracks: [1, 2] },
    ]);
    expect([1, 2, 3].map((track) => slots.get(track)?.platformSide)).toEqual([-1, -1, undefined]);
  });
});

describe('player liveries on live trains', () => {
  it('passes only liveries that the player drew', () => {
    let game = createNewGame(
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
    game = buyTrainsetAction(game, {
      name: 'Argo 3D Uji',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'M1_DINING', 'K1_LUXURY', 'P_POWER'],
    });
    const train = Object.values(game.trainsets)[0];
    const stationId = train.lastStationId!;
    train.status = 'boarding';
    const read = () => computeStationLiveTrains(game, stationId).find((s) => s.trainsetId === train.id)!;
    expect(read().carriagePaints).toBeUndefined();

    const livery = { id: 'mine', name: 'Mine' } as NonNullable<typeof game.customLiveries>[number];
    game.customLiveries = [livery];
    train.customLiveryId = 'mine';
    train.carriageConfigs = [{ livery: 'plain' }];
    const paints = read().carriagePaints!;
    expect(paints).toHaveLength(train.carriageSpecIds.length);
    expect(paints[0]).toBeNull();
    expect(paints.slice(1).every((paint) => paint === livery)).toBe(true);
    expect(read().trainPaint).toBe(livery);
  });
});
