import * as THREE from 'three';
import type { AssetRegistry3D } from './assetRegistry';

/** Platform roofs. `flat` is the plain slab of ordinary stations. */
export type CanopyStyle = 'flat' | 'vault' | 'gableWhite' | 'gableTile' | 'gableSteel' | 'concrete';

interface CanopyLook {
  roof: string;
  ceiling: string;
  steel: string;
  postSize: number;
  postStepM: number;
  /** Roof edge and highest point, relative to the canopy height. */
  edgeY: number;
  middleY: number;
  isCurved?: boolean;
  /** Half width of the translucent strip along the ridge. */
  skylightHalfM?: number;
  /** Arms from the post to the roof: [post height below the roof, share of the half width]. */
  arms: ReadonlyArray<readonly [number, number]>;
}

const LOOKS: Readonly<Record<Exclude<CanopyStyle, 'flat'>, CanopyLook>> = {
  vault: {
    roof: '#59626a', ceiling: '#7c858b', steel: '#e9e2d0', postSize: 0.26, postStepM: 10,
    edgeY: -0.5, middleY: 0.95, isCurved: true, arms: [[2.2, 0.9], [2.2, 0.45]],
  },
  gableWhite: {
    roof: '#d5dade', ceiling: '#aab2b7', steel: '#7d8790', postSize: 0.2, postStepM: 8,
    edgeY: -0.35, middleY: 0.95, skylightHalfM: 0.42, arms: [[1.5, 0.85]],
  },
  gableTile: {
    roof: '#a8492c', ceiling: '#6b5647', steel: '#33383d', postSize: 0.24, postStepM: 9,
    edgeY: -0.4, middleY: 1.15, arms: [[1.7, 0.85]],
  },
  gableSteel: {
    roof: '#c4ccd2', ceiling: '#e3e7ea', steel: '#8fa3b4', postSize: 0.22, postStepM: 7.5,
    edgeY: -0.2, middleY: 0.75, arms: [[2.6, 0.9], [2.6, 0.4]],
  },
  concrete: {
    roof: '#8d8f8c', ceiling: '#c2c0b8', steel: '#b9b7ae', postSize: 0.5, postStepM: 12,
    edgeY: 0.55, middleY: -0.1, arms: [[0.9, 0.92]],
  },
};

const ROOF_THICKNESS_M = 0.14;

interface CanopyPlacement {
  x: number;
  width: number;
  fromZ: number;
  toZ: number;
  /** World Y of the platform and of the canopy. */
  floorY: number;
  canopyY: number;
}

/** Cross-section from edge to edge: [offset from the middle, height]. */
function roofProfile(look: CanopyLook, halfW: number): Array<[number, number]> {
  const steps = look.isCurved ? 10 : 2;
  return Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const t = (i / steps) * 2 - 1;
    const share = look.isCurved ? t * t : Math.abs(t);
    return [t * halfW, look.middleY + (look.edgeY - look.middleY) * share];
  });
}

/** Extrudes the cross-section along Z: either the top of a slab with its edges, or only its underside. */
function buildSlab(
  profile: ReadonlyArray<readonly [number, number]>,
  length: number,
  part: { thickness: number } | 'underside'
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const z0 = -length / 2;
  const z1 = length / 2;
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    for (const p of [a, b, c, a, c, d]) {
      positions.push(p[0], p[1], p[2]);
      uvs.push(p[2] / 2, p[0] / 2);
    }
  };
  const isUnderside = part === 'underside';
  const bottom = isUnderside ? 0 : -part.thickness;
  for (let i = 0; i + 1 < profile.length; i++) {
    const [xa, ya] = profile[i];
    const [xb, yb] = profile[i + 1];
    if (isUnderside) {
      quad([xa, ya, z0], [xb, yb, z0], [xb, yb, z1], [xa, ya, z1]);
      continue;
    }
    quad([xa, ya, z1], [xb, yb, z1], [xb, yb, z0], [xa, ya, z0]);
    for (const [z, flip] of [[z1, false], [z0, true]] as const) {
      const face = [[xa, ya + bottom, z], [xb, yb + bottom, z], [xb, yb, z], [xa, ya, z]];
      if (flip) face.reverse();
      quad(face[0], face[1], face[2], face[3]);
    }
  }
  if (!isUnderside) {
    const [xl, yl] = profile[0];
    const [xr, yr] = profile[profile.length - 1];
    quad([xl, yl + bottom, z0], [xl, yl + bottom, z1], [xl, yl, z1], [xl, yl, z0]);
    quad([xr, yr + bottom, z1], [xr, yr + bottom, z0], [xr, yr, z0], [xr, yr, z1]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** Roof of one platform with its posts, arms and purlins. Costs five draw calls at most. */
export function addStyledCanopy(
  root: THREE.Group,
  registry: AssetRegistry3D,
  style: Exclude<CanopyStyle, 'flat'>,
  { x, width, fromZ, toZ, floorY, canopyY }: CanopyPlacement
): void {
  const look = LOOKS[style];
  const length = toZ - fromZ;
  const halfW = width / 2;
  const middleZ = (fromZ + toZ) / 2;
  const profile = roofProfile(look, halfW);
  const heightAt = (offset: number) => {
    const share = Math.abs(offset) / halfW;
    return look.middleY + (look.edgeY - look.middleY) * (look.isCurved ? share * share : share);
  };
  const key = `${width.toFixed(2)}:${length.toFixed(1)}`;

  const roofMat = registry.getStdMaterial(`st:canopy:${style}:roof`, { color: look.roof, roughness: 0.62, metalness: 0.12 });
  const ceilingMat = registry.getStdMaterial(`st:canopy:${style}:ceiling`, { color: look.ceiling, roughness: 0.8 });
  const steelMat = registry.getStdMaterial(`st:canopy:${style}:steel`, { color: look.steel, roughness: 0.55, metalness: 0.2 });
  const addSlab = (name: string, build: () => THREE.BufferGeometry, material: THREE.Material, y: number, castShadow: boolean) => {
    const mesh = new THREE.Mesh(registry.getGeometry(`st:canopy:${style}:${name}:${key}`, build), material);
    mesh.position.set(x, canopyY + y, middleZ);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  addSlab('roof', () => buildSlab(profile, length, { thickness: ROOF_THICKNESS_M }), roofMat, 0, true);
  addSlab('ceiling', () => buildSlab(profile, length, 'underside'), ceilingMat, -ROOF_THICKNESS_M, false);
  if (look.skylightHalfM) {
    const half = look.skylightHalfM;
    const glassMat = registry.getStdMaterial('st:canopy:skylight', { color: '#f4f8f8', roughness: 0.35, emissive: '#dfe9ec', emissiveIntensity: 0.25 });
    const strip: Array<[number, number]> = [[-half, heightAt(half) + 0.05], [0, look.middleY + 0.05], [half, heightAt(half) + 0.05]];
    addSlab('skylight-inside', () => buildSlab(strip, length - 1, 'underside'), glassMat, -ROOF_THICKNESS_M - 0.07, false);
    addSlab('skylight', () => buildSlab(strip, length - 1, { thickness: 0.05 }), glassMat, 0, false);
  }

  // Posts, arms and purlins are one instanced box, stretched between two points
  const bars: THREE.Matrix4[] = [];
  const direction = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const rotation = new THREE.Quaternion();
  const addBar = (a: THREE.Vector3, b: THREE.Vector3, size: number) => {
    direction.subVectors(b, a);
    const span = direction.length();
    rotation.setFromUnitVectors(up, direction.divideScalar(span));
    bars.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), rotation, new THREE.Vector3(size, span, size)));
  };
  const under = -ROOF_THICKNESS_M - 0.1;
  const bays = Math.max(1, Math.round((length - 8) / look.postStepM));
  for (let i = 0; i <= bays; i++) {
    const z = fromZ + 4 + ((length - 8) * i) / bays;
    const topY = canopyY + look.middleY + under;
    addBar(new THREE.Vector3(x, floorY, z), new THREE.Vector3(x, topY, z), look.postSize);
    addBar(new THREE.Vector3(x, floorY, z), new THREE.Vector3(x, floorY + 0.45, z), look.postSize * 1.8);
    for (const side of [-1, 1]) {
      for (const [drop, share] of look.arms) {
        const offset = side * halfW * share;
        addBar(
          new THREE.Vector3(x, canopyY - drop, z),
          new THREE.Vector3(x + offset, canopyY + heightAt(offset) + under, z),
          look.postSize * 0.55
        );
      }
      const edge = side * halfW * 0.96;
      addBar(new THREE.Vector3(x, topY, z), new THREE.Vector3(x + edge, canopyY + heightAt(edge) + under, z), look.postSize * 0.5);
    }
  }
  for (const share of [-0.9, -0.45, 0.45, 0.9]) {
    const y = canopyY + heightAt(share * halfW) + under;
    addBar(new THREE.Vector3(x + share * halfW, y, fromZ + 1), new THREE.Vector3(x + share * halfW, y, toZ - 1), 0.12);
  }
  const steel = new THREE.InstancedMesh(registry.getBox(1, 1, 1), steelMat, bars.length);
  bars.forEach((matrix, i) => steel.setMatrixAt(i, matrix));
  steel.castShadow = true;
  steel.computeBoundingSphere();
  root.add(steel);
}
