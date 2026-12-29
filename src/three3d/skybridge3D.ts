import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';
import type { StationPlatform3D } from './stationPlans';

/** Enclosed bridge from platform 1 to the building beyond the tracks, with escalators to every platform. */
export interface Skybridge {
  /** Model with the parts `BridgeBay`, `BridgePortal`, `BridgeEscalator`, `BridgeEnd` and `BridgePier`. */
  model: string;
  z: number;
  /** How far the bridge reaches past the platform side of the far building's node. */
  reachM: number;
}

type PartName = 'BridgeBay' | 'BridgePortal' | 'BridgeEscalator' | 'BridgeEnd' | 'BridgePier';

interface PartPlacement {
  x: number;
  /** Stretch along the bridge, so that the bays fill the gap between two platforms exactly. */
  scaleX: number;
}

interface SkybridgeYard {
  platforms: readonly StationPlatform3D[];
  trackSlots: ReadonlyMap<number, { x: number }>;
  freightTrackX: number | null;
  farSideX: number;
}

/** Sizes of the parts in `scripts/blender/stations/malang_bridge.py`. */
const BAY_M = 4.5;
const PORTAL_M = 4.4;
export const SKYBRIDGE_HALF_WIDTH_M = 2.8;
/** The escalators leave the bridge towards -Z and end this far from its middle. */
const ESCALATOR_REACH_M = 16.2;

const MAX_FREE_SPAN_M = 24;
const PIER_TRACK_CLEARANCE_M = 2.8;
/** Loading area beside the freight track, where no pier can stand. */
const FREIGHT_APRON_M = 13;

/** Stretch of the platforms that the bridge and its escalators need for themselves. */
export function getSkybridgeZone({ z }: Skybridge): readonly [number, number] {
  return [z - ESCALATOR_REACH_M, z + SKYBRIDGE_HALF_WIDTH_M + 0.6];
}

function placePiers(from: number, to: number, yard: SkybridgeYard): PartPlacement[] {
  const tracks = Array.from(yard.trackSlots.values(), (slot) => slot.x);
  const isFree = (x: number) =>
    tracks.every((track) => Math.abs(track - x) >= PIER_TRACK_CLEARANCE_M) &&
    (yard.freightTrackX === null || x < yard.freightTrackX || x > yard.freightTrackX + FREIGHT_APRON_M);
  const count = Math.ceil((to - from) / MAX_FREE_SPAN_M) - 1;
  const piers: PartPlacement[] = [];
  for (let i = 1; i <= count; i++) {
    const ideal = from + ((to - from) * i) / (count + 1);
    for (let offset = 0; offset < MAX_FREE_SPAN_M / 2; offset += 0.5) {
      const x = [ideal + offset, ideal - offset].find((candidate) => candidate < to - 2 && candidate > from + 2 && isFree(candidate));
      if (x === undefined) continue;
      if (piers.every((pier) => Math.abs(pier.x - x) > 4)) piers.push({ x, scaleX: 1 });
      break;
    }
  }
  return piers;
}

/** Where every part of the bridge stands for the platforms and sidings of the station. */
export function planSkybridge(yard: SkybridgeYard, reachM: number): Record<PartName, PartPlacement[]> {
  const portals = yard.platforms.map(({ x }) => ({ x, scaleX: 1 }));
  const east = yard.farSideX + reachM;
  const bays: PartPlacement[] = [];
  const piers: PartPlacement[] = [];
  portals.forEach((portal, i) => {
    const from = portal.x + PORTAL_M / 2;
    const to = i + 1 < portals.length ? portals[i + 1].x - PORTAL_M / 2 : east;
    const count = Math.max(1, Math.round((to - from) / BAY_M));
    const length = (to - from) / count;
    for (let k = 0; k < count; k++) bays.push({ x: from + length * (k + 0.5), scaleX: length / BAY_M });
    piers.push(...placePiers(from, to, yard));
  });
  return {
    BridgeBay: bays,
    BridgePortal: portals,
    BridgeEscalator: portals,
    BridgeEnd: [{ x: portals[0].x - PORTAL_M / 2, scaleX: 1 }],
    BridgePier: piers,
  };
}

/** Repeats the parts of the bridge model along the plan, one draw call for each material of a part. */
export function addSkybridge(
  root: THREE.Group,
  registry: AssetRegistry3D,
  parts: THREE.Group,
  yard: SkybridgeYard,
  { z, reachM }: Skybridge
): void {
  // The station glass imitates a room behind the pane, but people look right through a bridge
  const paneMat = registry.getStdMaterial('st:skybridge-pane', {
    color: '#a9c6d0',
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const bridge = new THREE.Group();
  bridge.name = 'station:skybridge';
  parts.updateMatrixWorld(true);
  const placement = new THREE.Matrix4();
  const matrix = new THREE.Matrix4();
  for (const [name, places] of Object.entries(planSkybridge(yard, reachM))) {
    if (places.length === 0) continue;
    parts.getObjectByName(name)?.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return;
      const isPane = (node.material as THREE.Material).name === 'BridgePane';
      const copies = new THREE.InstancedMesh(node.geometry, isPane ? paneMat : node.material, places.length);
      places.forEach(({ x, scaleX }, i) => {
        placement.makeScale(scaleX, 1, 1).setPosition(x, 0, z);
        copies.setMatrixAt(i, matrix.multiplyMatrices(placement, node.matrixWorld));
      });
      copies.castShadow = !isPane;
      copies.receiveShadow = !isPane;
      copies.computeBoundingSphere();
      bridge.add(copies);
    });
  }
  root.add(bridge);
}
