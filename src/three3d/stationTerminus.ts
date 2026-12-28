import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import type { StationLiveTrainTrackState } from './types';

/**
 * Terminus stations whose dedicated 3D scene has stub-end tracks. Their buffer stops and head
 * building always stand at the -Z end, and trains come and go through the +Z end.
 */
const TERMINUS_SPECS: Readonly<Record<string, TerminusSpec>> = {
  JAKK: { headBuildingDepthM: 58, plazaDepthM: 36, plazaWidthM: 104, cameraTrackX: 22.7, cameraStreetX: -46 },
  TPK: {
    headBuildingDepthM: 46,
    plazaDepthM: 14,
    plazaWidthM: 86,
    modelCenterX: 15.5,
    trainShedLengthM: 184,
    cameraTrackX: 11.4,
    cameraStreetX: 44,
  },
  BST: {
    headBuildingDepthM: 84,
    plazaDepthM: 30,
    plazaWidthM: 84,
    cameraTrackX: 8,
    cameraStreetX: -40,
    cameraStreetZ: -150,
  },
};

export interface TerminusSpec {
  /** Distance from the platform ends to the street front of the head building model. */
  headBuildingDepthM: number;
  /** Paved square between the head building and the street. */
  plazaDepthM: number;
  plazaWidthM: number;
  /** World X of the model's axis. Without it the model is centred on the platforms. */
  modelCenterX?: number;
  /** Length of a train shed that starts at the head building and replaces the platform canopies. */
  trainShedLengthM?: number;
  /** World X of the platform camera. */
  cameraTrackX: number;
  /** X of the street camera, relative to the model's axis. */
  cameraStreetX: number;
  /** Z of the street camera, relative to the platform ends. */
  cameraStreetZ?: number;
}

/** Free track between the front of a stopped train and the buffer stop. */
const BUFFER_CLEARANCE_M = 4;

export function isStubEndStation(stationId: string): boolean {
  return stationId in TERMINUS_SPECS;
}

export function getTerminusSpec(stationId: string): TerminusSpec | null {
  return TERMINUS_SPECS[stationId] ?? null;
}

/**
 * Turns a through-station state into a terminus state: trains always enter and leave through the
 * open end, and face the buffers from arrival until they are turned around for departure.
 */
export function applyStubEndToTrain(state: StationLiveTrainTrackState, isOutbound: boolean): void {
  if (state.isDepotSiding || state.isFreightSiding) return;
  state.positionZ = Math.abs(state.positionZ);
  state.directionSign = isOutbound ? 1 : -1;
}

/**
 * World Z of a consist's centre at a terminus. Trains stop with their front just before the buffer
 * stops, so the stopping point depends on their length, unlike at through stations (Z = 0).
 */
export function getTerminusTrainZ(
  distanceZ: number,
  lengthM: number,
  bufferZ: number,
  corridorHalfM: number
): number {
  const stopZ = bufferZ + BUFFER_CLEARANCE_M + lengthM / 2;
  return stopZ + distanceZ * (1 - stopZ / corridorHalfM);
}

/** Buffer stops (sepur badug): rail-built frame, striped beam and a red lamp on every track. */
export function addBufferStops(
  root: THREE.Group,
  registry: AssetRegistry3D,
  trackXs: readonly number[],
  bufferZ: number
): void {
  if (trackXs.length === 0) return;
  const frameMat = registry.getStdMaterial('st:buffer-frame', {
    color: '#3f4650',
    roughness: 0.62,
    metalness: 0.55,
  });
  const redMat = registry.getStdMaterial('st:buffer-red', { color: '#c81e1e', roughness: 0.55 });
  const whiteMat = registry.getStdMaterial('st:buffer-white', { color: '#f1f5f9', roughness: 0.6 });
  const lampMat = registry.getBasicMaterial('st:buffer-lamp', { color: '#ff3b30' });
  const dummy = new THREE.Object3D();

  const addParts = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    parts: ReadonlyArray<{ x: number; y: number; z: number; tilt?: number }>,
    castShadow = false
  ) => {
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length * trackXs.length);
    mesh.castShadow = castShadow;
    trackXs.forEach((x, t) => {
      parts.forEach((part, i) => {
        dummy.position.set(x + part.x, part.y, bufferZ - part.z);
        dummy.rotation.set(-(part.tilt ?? 0), 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(t * parts.length + i, dummy.matrix);
      });
    });
    mesh.computeBoundingSphere();
    root.add(mesh);
  };

  const sides = [-0.53, 0.53];
  addParts(registry.getBox(0.16, 1.25, 0.16), frameMat, sides.map((x) => ({ x, y: 0.72, z: 0.16 })), true);
  addParts(
    registry.getBox(0.12, 1.95, 0.12),
    frameMat,
    sides.map((x) => ({ x, y: 0.75, z: 0.82, tilt: -0.86 }))
  );
  addParts(registry.getBox(0.44, 0.36, 0.2), redMat, [-0.88, 0, 0.88].map((x) => ({ x, y: 1.18, z: 0 })), true);
  addParts(registry.getBox(0.44, 0.36, 0.2), whiteMat, [-0.44, 0.44].map((x) => ({ x, y: 1.18, z: 0 })), true);
  addParts(registry.getBox(0.2, 0.2, 0.12), lampMat, [{ x: 0, y: 1.5, z: 0 }]);
}
