import * as THREE from 'three';
import { assetUrl } from '../utils/assetUrl';
import type { AssetRegistry3D } from './assetRegistry';
import { createContactShade, type GroundRect, type GroundSoil } from './groundSoil3D';
import { createAsphaltRoadPbrMaps } from './proceduralNoise';

/**
 * Real surroundings of a station, derived from OpenStreetMap by
 * `scripts/osm/build_station_surroundings.py`. Coordinates are decimetres on the game's ground
 * plane: x0, z0, x1, z1, ... Rings run counter-clockwise in the (x, z) plane.
 */
export interface StationSurroundings {
  /** [floors, 1 when the footprint is a rectangle that carries a pitched roof, ring] */
  buildings: Array<[number, 0 | 1, number[]]>;
  /** [width in decimetres, 1 when only for pedestrians, centre line] */
  roads: Array<[number, 0 | 1, number[]]>;
  water: number[][];
  trees: number[];
  /**
   * Valley of a river that the railway crosses. `river` holds x, z and half the width of the valley
   * along the river, `underpass` the ends of a street that dips below the railway.
   */
  valley?: { river: number[]; underpass: number[] };
}

const STATIONS_WITH_SURROUNDINGS: ReadonlySet<string> = new Set([
  'JAKK', 'TPK', 'MRI', 'BD', 'YK', 'SLO', 'SMT', 'SGU',
  'SBI', 'JNG', 'BOO', 'SI', 'CLP', 'TNG', 'BST', 'ML',
]);

/** Loads the surroundings of a station, or null when it has none or they cannot be read. */
export async function loadStationSurroundings(stationId: string): Promise<StationSurroundings | null> {
  if (!STATIONS_WITH_SURROUNDINGS.has(stationId)) return null;
  try {
    const response = await fetch(assetUrl(`models/surroundings/${stationId}.json`));
    return response.ok ? ((await response.json()) as StationSurroundings) : null;
  } catch {
    return null;
  }
}

export const UNIT_M = 0.1;
const SHOP_H = 3.8;
const FLOOR_H = 3.4;
const PARAPET_H = 0.7;
/** One texture tile covers two bays of a shophouse. */
const TILE_W = 7.2;

const WALL_COLORS = ['#efe7d6', '#e3dccb', '#dfd3bd', '#e8e6df', '#d9cfc0', '#cfd6d6', '#ead9c0', '#d8c3a8'];
const TILE_ROOF_COLORS = ['#a04a2c', '#8c3f27', '#b05a38', '#7b4030'];
const FLAT_ROOF_COLORS = ['#a7a39a', '#8f8c86', '#b5b0a5', '#7f8486'];

/** Collects triangles of many buildings or roads into one mesh. */
export class GeometryBatch {
  private positions: number[] = [];
  private uvs: number[] = [];
  private colors: number[] = [];

  /** Corners run counter-clockwise when seen from the visible side. `uv` holds u, v per corner. */
  addTriangle(corners: readonly number[], uv: readonly number[], color: THREE.Color): void {
    for (const value of corners) this.positions.push(value);
    for (const value of uv) this.uvs.push(value);
    for (let i = 0; i < 3; i++) this.colors.push(color.r, color.g, color.b);
  }

  addQuad(
    a: readonly number[],
    b: readonly number[],
    c: readonly number[],
    d: readonly number[],
    color: THREE.Color,
    [u0, v0, u1, v1]: readonly number[] = [0, 0, 1, 1]
  ): void {
    this.addTriangle([...a, ...b, ...c], [u0, v0, u1, v0, u1, v1], color);
    this.addTriangle([...a, ...c, ...d], [u0, v0, u1, v1, u0, v1], color);
  }

  /** The registry owns the geometry and disposes it with the scene. */
  addTo(
    root: THREE.Group,
    registry: AssetRegistry3D,
    name: string,
    material: THREE.Material,
    castShadow = false
  ): void {
    if (this.positions.length === 0) return;
    const geometry = registry.getGeometry(name, () => {
      const created = new THREE.BufferGeometry();
      created.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
      created.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
      created.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
      created.computeVertexNormals();
      return created;
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}

function toPoints(ring: readonly number[]): THREE.Vector2[] {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i < ring.length; i += 2) {
    points.push(new THREE.Vector2(ring[i] * UNIT_M, ring[i + 1] * UNIT_M));
  }
  return points;
}

interface FacadeTextures {
  map: THREE.CanvasTexture | null;
  emissiveMap: THREE.CanvasTexture | null;
}

/** Draws the same bays twice: in daylight colours and as a mask of what glows at night. */
function createFacadeTextures(
  registry: AssetRegistry3D,
  key: string,
  draw: (ctx: CanvasRenderingContext2D, isGlow: boolean) => void
): FacadeTextures {
  const make = (isGlow: boolean) => {
    const texture = registry.getSignTexture(`osm:${key}:${isGlow ? 'glow' : 'day'}`, 256, 256, (ctx, w, h) => {
      ctx.fillStyle = isGlow ? '#000000' : '#ffffff';
      ctx.fillRect(0, 0, w, h);
      draw(ctx, isGlow);
    });
    if (texture) {
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
    }
    return texture;
  };
  return { map: make(false), emissiveMap: make(true) };
}

/** Two storeys by two bays of shuttered windows. */
function drawUpperFloors(ctx: CanvasRenderingContext2D, isGlow: boolean): void {
  for (let row = 0; row < 2; row++) {
    if (!isGlow) {
      ctx.fillStyle = '#b9b2a4';
      ctx.fillRect(0, row * 128 + 118, 256, 10);
      ctx.fillStyle = 'rgba(70,60,50,0.16)';
      ctx.fillRect(0, row * 128, 256, 9);
    }
    for (let bay = 0; bay < 2; bay++) {
      const x = bay * 128 + 24;
      const y = row * 128 + 30;
      const isLit = (row + bay * 3) % 4 === 1;
      if (isGlow) {
        ctx.fillStyle = isLit ? '#ffe2a0' : '#1a140a';
        ctx.fillRect(x + 22, y + 4, 36, 60);
        continue;
      }
      ctx.fillStyle = '#8d8678';
      ctx.fillRect(x - 3, y - 3, 86, 74);
      ctx.fillStyle = '#5f6b62';
      ctx.fillRect(x, y, 20, 68);
      ctx.fillRect(x + 60, y, 20, 68);
      ctx.fillStyle = '#34414c';
      ctx.fillRect(x + 22, y + 2, 36, 64);
      ctx.fillStyle = '#c9c3b4';
      ctx.fillRect(x + 39, y + 2, 2, 64);
      ctx.fillRect(x + 22, y + 22, 36, 2);
    }
  }
}

/** Two ground floor bays: a roller shutter and an open shop, with an awning and a plain sign. */
function drawShops(ctx: CanvasRenderingContext2D, isGlow: boolean): void {
  if (isGlow) {
    ctx.fillStyle = '#ffdf9e';
    ctx.fillRect(140, 84, 104, 160);
    return;
  }
  ctx.fillStyle = '#8f989c';
  ctx.fillRect(14, 84, 100, 172);
  ctx.fillStyle = '#767f84';
  for (let y = 90; y < 256; y += 9) ctx.fillRect(14, y, 100, 3);
  ctx.fillStyle = '#4a4035';
  ctx.fillRect(140, 84, 104, 172);
  ctx.fillStyle = '#a58b62';
  for (let y = 116; y < 230; y += 34) ctx.fillRect(148, y, 88, 14);
  ctx.fillStyle = '#4d7391';
  ctx.fillRect(10, 26, 108, 34);
  ctx.fillStyle = '#a8553c';
  ctx.fillRect(138, 26, 108, 34);
  ctx.fillStyle = '#6d6a62';
  ctx.fillRect(0, 66, 256, 12);
}

function addBuildings(
  root: THREE.Group,
  registry: AssetRegistry3D,
  buildings: StationSurroundings['buildings'],
  isVisible: (x: number, z: number) => boolean,
  nightGlowMaterials: THREE.MeshStandardMaterial[]
): void {
  const shops = new GeometryBatch();
  const upper = new GeometryBatch();
  const roofs = new GeometryBatch();
  const wallPalette = WALL_COLORS.map((c) => new THREE.Color(c));
  const tilePalette = TILE_ROOF_COLORS.map((c) => new THREE.Color(c));
  const flatPalette = FLAT_ROOF_COLORS.map((c) => new THREE.Color(c));

  buildings.forEach(([floors, isPitched, ring], index) => {
    const points = toPoints(ring);
    if (!points.every((p) => isVisible(p.x, p.y))) return;
    const wallColor = wallPalette[(index * 7) % wallPalette.length];
    const wallTop = SHOP_H + (floors - 1) * FLOOR_H;
    const flatTop = wallTop + (isPitched ? 0 : PARAPET_H);

    points.forEach((from, i) => {
      const to = points[(i + 1) % points.length];
      // Whole bays only, so windows are never cut at a corner
      const u = Math.max(1, Math.round((from.distanceTo(to) / TILE_W) * 2)) / 2;
      const quad = (batch: GeometryBatch, y0: number, y1: number, v1: number) =>
        batch.addQuad(
          [to.x, y0, to.y],
          [from.x, y0, from.y],
          [from.x, y1, from.y],
          [to.x, y1, to.y],
          wallColor,
          [0, 0, u, v1]
        );
      quad(shops, 0, SHOP_H, 1);
      if (flatTop > SHOP_H) quad(upper, SHOP_H, flatTop, (flatTop - SHOP_H) / (2 * FLOOR_H));
    });

    if (isPitched) {
      addHipRoof(roofs, points, wallTop, tilePalette[(index * 5) % tilePalette.length]);
      return;
    }
    const roofColor = flatPalette[(index * 3) % flatPalette.length];
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(points, [])) {
      const corners = [c, b, a].flatMap((k) => [points[k].x, wallTop, points[k].y]);
      roofs.addTriangle(corners, [0, 0, 1, 0, 1, 1], roofColor);
    }
  });

  const facade = (key: string, draw: (ctx: CanvasRenderingContext2D, isGlow: boolean) => void) => {
    const { map, emissiveMap } = createFacadeTextures(registry, key, draw);
    const material = registry.getStdMaterial(`osm:${key}`, {
      vertexColors: true,
      roughness: 0.86,
      ...(map ? { map } : {}),
      ...(emissiveMap ? { emissiveMap, emissive: new THREE.Color('#ffd89a') } : {}),
      emissiveIntensity: 0.1,
    });
    nightGlowMaterials.push(material);
    return material;
  };
  shops.addTo(root, registry, 'surroundings:shops', facade('shops', drawShops), true);
  upper.addTo(root, registry, 'surroundings:floors', facade('floors', drawUpperFloors), true);
  roofs.addTo(
    root,
    registry,
    'surroundings:roofs',
    registry.getStdMaterial('osm:roof', { vertexColors: true, roughness: 0.88 }),
    true
  );
}

/** Hipped tile roof over a rectangular footprint, with small eaves. */
function addHipRoof(
  batch: GeometryBatch,
  rect: readonly THREE.Vector2[],
  wallTop: number,
  color: THREE.Color
): void {
  const isLongFirst = rect[0].distanceTo(rect[1]) >= rect[1].distanceTo(rect[2]);
  const [p0, p1, p2, p3] = isLongFirst ? rect : [rect[1], rect[2], rect[3], rect[0]];
  const along = p1.clone().sub(p0);
  const across = p3.clone().sub(p0);
  const length = along.length();
  const width = across.length();
  along.divideScalar(length);
  across.divideScalar(width);
  const eave = 0.45;
  const corner = (p: THREE.Vector2, a: number, c: number) => [
    p.x + (along.x * a + across.x * c) * eave,
    wallTop,
    p.y + (along.y * a + across.y * c) * eave,
  ];
  const [a, b, c, d] = [corner(p0, -1, -1), corner(p1, 1, -1), corner(p2, 1, 1), corner(p3, -1, 1)];
  const ridgeY = wallTop + Math.min(4.2, width * 0.32);
  const inset = Math.min(length / 2 - 0.05, width * 0.42);
  const ridge = (t: number) => [
    p0.x + along.x * t + (across.x * width) / 2,
    ridgeY,
    p0.y + along.y * t + (across.y * width) / 2,
  ];
  const r0 = ridge(inset);
  const r1 = ridge(length - inset);
  batch.addQuad(b, a, r0, r1, color);
  batch.addQuad(d, c, r1, r0, color);
  batch.addTriangle([...c, ...b, ...r1], [0, 0, 1, 0, 1, 1], color);
  batch.addTriangle([...a, ...d, ...r0], [0, 0, 1, 0, 1, 1], color);
}

/** Adds a flat ribbon along a line, with mitred joints. */
function addRibbon(
  batch: GeometryBatch,
  line: readonly THREE.Vector2[],
  width: number,
  y: number,
  color: THREE.Color
): void {
  const left: number[][] = [];
  const right: number[][] = [];
  let distance = 0;
  const distances: number[] = [];
  line.forEach((p, i) => {
    const before = line[Math.max(0, i - 1)];
    const after = line[Math.min(line.length - 1, i + 1)];
    if (i > 0) distance += p.distanceTo(before);
    distances.push(distance);
    const inDir = p.clone().sub(before).normalize();
    const outDir = after.clone().sub(p).normalize();
    const tangent = inDir.add(outDir).normalize();
    const segment = i === 0 ? after.clone().sub(p) : p.clone().sub(before);
    segment.normalize();
    const stretch = Math.min(1.6, 1 / Math.max(0.5, tangent.dot(segment)));
    const ox = -tangent.y * (width / 2) * stretch;
    const oz = tangent.x * (width / 2) * stretch;
    left.push([p.x + ox, y, p.y + oz]);
    right.push([p.x - ox, y, p.y - oz]);
  });
  for (let i = 0; i + 1 < line.length; i++) {
    batch.addQuad(left[i], left[i + 1], right[i + 1], right[i], color, [
      distances[i] / 8,
      0,
      distances[i + 1] / 8,
      width / 8,
    ]);
  }
}

function addStreets(
  root: THREE.Group,
  registry: AssetRegistry3D,
  roads: StationSurroundings['roads']
): void {
  const asphalt = new GeometryBatch();
  const paving = new GeometryBatch();
  const markings = new GeometryBatch();
  const white = new THREE.Color('#ffffff');
  const asphaltColor = new THREE.Color('#4a4e55');
  for (const [width, isPedestrian, line] of roads) {
    const points = toPoints(line);
    const w = width * UNIT_M;
    if (isPedestrian) {
      addRibbon(paving, points, w, 0.035, white);
      continue;
    }
    // Wider roads lie a little higher, so crossings do not flicker
    const y = 0.05 + w * 0.004;
    if (w > 5) addRibbon(paving, points, w + 4.4, 0.03, white);
    addRibbon(asphalt, points, w, y, asphaltColor);
    if (w > 7.5) addRibbon(markings, points, 0.16, y + 0.015, white);
  }
  const maps = createAsphaltRoadPbrMaps(registry, 1, 1);
  paving.addTo(
    root,
    registry,
    'surroundings:paving',
    wet(registry.getStdMaterial('osm:paving', { color: '#b9b4a9', roughness: 0.92 }), 0.92)
  );
  asphalt.addTo(
    root,
    registry,
    'surroundings:asphalt',
    wet(
      registry.getStdMaterial('osm:asphalt', {
        vertexColors: true,
        roughness: 0.95,
        normalMap: maps.normalMap,
        roughnessMap: maps.ormMap,
      }),
      0.95
    )
  );
  markings.addTo(
    root,
    registry,
    'surroundings:markings',
    registry.getStdMaterial('osm:marking', { color: '#e8e4d8', roughness: 0.8 })
  );
}

function wet(material: THREE.MeshStandardMaterial, roughness = material.roughness): THREE.MeshStandardMaterial {
  material.userData.__wetSurface = true;
  material.userData.__baseRoughness = roughness;
  return material;
}

function addCanals(root: THREE.Group, registry: AssetRegistry3D, water: number[][]): void {
  const surface = new GeometryBatch();
  const banks = new GeometryBatch();
  const white = new THREE.Color('#ffffff');
  for (const ring of water) {
    const points = toPoints(ring);
    for (const triangle of THREE.ShapeUtils.triangulateShape(points, [])) {
      const [a, b, c] = triangle;
      surface.addTriangle(
        [c, b, a].flatMap((k) => [points[k].x, 0.04, points[k].y]),
        [0, 0, 1, 0, 1, 1],
        white
      );
    }
    points.forEach((from, i) => {
      const to = points[(i + 1) % points.length];
      const nx = to.y - from.y;
      const nz = from.x - to.x;
      const scale = 0.45 / Math.max(0.01, Math.hypot(nx, nz));
      const top = 0.75;
      const outFrom = [from.x + nx * scale, from.y + nz * scale];
      const outTo = [to.x + nx * scale, to.y + nz * scale];
      banks.addQuad([from.x, 0, from.y], [to.x, 0, to.y], [to.x, top, to.y], [from.x, top, from.y], white);
      banks.addQuad([from.x, top, from.y], [to.x, top, to.y], [outTo[0], top, outTo[1]], [outFrom[0], top, outFrom[1]], white);
      banks.addQuad([outTo[0], 0, outTo[1]], [outFrom[0], 0, outFrom[1]], [outFrom[0], top, outFrom[1]], [outTo[0], top, outTo[1]], white);
    });
  }
  surface.addTo(
    root,
    registry,
    'surroundings:water',
    // A little rough, so that the mirror image blurs like on a slow canal
    wet(registry.getStdMaterial('osm:water', { color: '#5f6f5c', roughness: 0.16, metalness: 0.25 }))
  );
  banks.addTo(
    root,
    registry,
    'surroundings:banks',
    registry.getStdMaterial('osm:banks', { color: '#a9a498', roughness: 0.9 })
  );
}

type Road = StationSurroundings['roads'][number];

/** Shortest piece of a cut road that is still worth drawing. */
const MIN_ROAD_PIECE_M = 12;

/** Cuts a road where the station yard or forecourt has grown over it. */
function clipRoad(road: Road, isClear: (x: number, z: number) => boolean): Road[] {
  const [width, isPedestrian, line] = road;
  const corners = toPoints(line);
  const stepM = 2;
  const pieces: THREE.Vector2[][] = [];
  let piece: THREE.Vector2[] = [];
  let lastClear: THREE.Vector2 | null = null;
  let isCut = false;
  const visit = (point: THREE.Vector2, isCorner: boolean) => {
    if (isClear(point.x, point.y)) {
      if (isCorner || piece.length === 0) piece.push(point);
      lastClear = point;
      return;
    }
    isCut = true;
    if (lastClear && piece[piece.length - 1] !== lastClear) piece.push(lastClear);
    pieces.push(piece);
    piece = [];
    lastClear = null;
  };
  corners.forEach((corner, i) => {
    visit(corner, true);
    const next = corners[i + 1];
    if (!next) return;
    const steps = Math.floor(corner.distanceTo(next) / stepM);
    for (let k = 1; k <= steps; k++) visit(corner.clone().lerp(next, k / (steps + 1)), false);
  });
  if (!isCut) return [road];
  pieces.push(piece);
  return pieces
    .filter((points) => points.slice(1).reduce((sum, point, i) => sum + point.distanceTo(points[i]), 0) >= MIN_ROAD_PIECE_M)
    .map((points): Road => [width, isPedestrian, points.flatMap(({ x, y }) => [x / UNIT_M, y / UNIT_M])]);
}

export function isOnRoad(x: number, z: number, roads: readonly Road[]): boolean {
  return roads.some(([width, isPedestrian, line]) => {
    if (isPedestrian) return false;
    const reach = width / 2;
    const px = x / UNIT_M;
    const pz = z / UNIT_M;
    for (let i = 0; i + 3 < line.length; i += 2) {
      const dx = line[i + 2] - line[i];
      const dz = line[i + 3] - line[i + 1];
      const t = Math.max(0, Math.min(1, ((px - line[i]) * dx + (pz - line[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(px - line[i] - dx * t, pz - line[i + 1] - dz * t) < reach) return true;
    }
    return false;
  });
}

/** Lamp posts along the wider streets, on alternating sides. */
function addStreetLamps(
  root: THREE.Group,
  registry: AssetRegistry3D,
  roads: StationSurroundings['roads'],
  lampLightMaterials: THREE.MeshBasicMaterial[]
): void {
  const spots: Array<{ x: number; z: number; angle: number }> = [];
  const spacing = 30;
  for (const [width, , line] of roads) {
    if (width * UNIT_M <= 7.5) continue;
    const points = toPoints(line);
    let untilNext = spacing / 2;
    for (let i = 0; i + 1 < points.length; i++) {
      const direction = points[i + 1].clone().sub(points[i]);
      const length = direction.length();
      direction.normalize();
      for (; untilNext < length; untilNext += spacing) {
        const side = spots.length % 2 === 0 ? 1 : -1;
        const offset = (width * UNIT_M) / 2 + 1;
        const nx = -direction.y * side;
        const nz = direction.x * side;
        const p = points[i].clone().addScaledVector(direction, untilNext);
        const x = p.x + nx * offset;
        const z = p.y + nz * offset;
        if (!isOnRoad(x, z, roads)) spots.push({ x, z, angle: Math.atan2(nz, -nx) });
      }
      untilNext -= length;
    }
  }
  if (spots.length === 0) return;
  const steel = registry.getStdMaterial('osm:lamp-post', { color: '#39424d', roughness: 0.5, metalness: 0.5 });
  const glow = new THREE.MeshBasicMaterial({ color: '#fef3c7' });
  lampLightMaterials.push(glow);
  const parts: Array<[THREE.BufferGeometry, THREE.Material, number, number]> = [
    [registry.getCylinder(0.08, 0.13, 7.4, 6), steel, 0, 3.7],
    [registry.getBox(2, 0.1, 0.1), steel, 0.95, 7.35],
    [registry.getBox(0.7, 0.12, 0.3), glow, 1.8, 7.24],
  ];
  const dummy = new THREE.Object3D();
  for (const [geometry, material, reach, y] of parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    spots.forEach((spot, i) => {
      dummy.position.set(spot.x + Math.cos(spot.angle) * reach, y, spot.z - Math.sin(spot.angle) * reach);
      dummy.rotation.set(0, spot.angle, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
}

/**
 * Builds the real streets, buildings and canals around a station in about a dozen draw calls.
 * `isClear` tells which ground points the station itself does not use.
 */
export function addStationSurroundings(
  root: THREE.Group,
  registry: AssetRegistry3D,
  data: StationSurroundings,
  options: {
    isClear: (x: number, z: number) => boolean;
    nightGlowMaterials: THREE.MeshStandardMaterial[];
    lampLightMaterials: THREE.MeshBasicMaterial[];
  }
): void {
  const roads = data.roads.flatMap((road) => clipRoad(road, options.isClear));
  addStreets(root, registry, roads);
  addStreetLamps(root, registry, roads, options.lampLightMaterials);
  addCanals(root, registry, data.water);
  addBuildings(root, registry, data.buildings, options.isClear, options.nightGlowMaterials);
}

/** Shade at the foot of the buildings that stand clear of the station. */
export function createBuildingShade(
  registry: AssetRegistry3D,
  key: string,
  data: StationSurroundings,
  isClear: (x: number, z: number) => boolean,
  rect: GroundRect
): GroundSoil['contactShade'] {
  const footprints = data.buildings.map(([, , ring]) => toPoints(ring)).filter((ring) => ring.every((p) => isClear(p.x, p.y)));
  return createContactShade(registry, key, footprints, rect);
}

/** Tree positions in metres. */
export function getSurroundingTrees(data: StationSurroundings): Array<{ x: number; z: number }> {
  return toPoints(data.trees).map((p) => ({ x: p.x, z: p.y }));
}
