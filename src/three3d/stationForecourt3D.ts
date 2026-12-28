import * as THREE from 'three';
import { labelFont, signFont } from './canvasFonts';
import type { Station } from '../sim/types';
import { AssetRegistry3D } from './assetRegistry';
import { createAsphaltRoadPbrMaps, createTerrazzoPlatformPbrMaps } from './proceduralNoise';

function createRoadAsphaltTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('fc:road-asphalt', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#333a45';
    ctx.fillRect(0, 0, w, h);

    // Subtle asphalt aggregate texture
    let s = 7711;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }

    // Solid outer shoulder lines
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(10, 0, 5, h);
    ctx.fillRect(w - 15, 0, 5, h);

    // Double yellow Indonesian arterial road center divider
    ctx.fillStyle = '#facc15';
    ctx.fillRect(w / 2 - 5, 0, 3, h);
    ctx.fillRect(w / 2 + 2, 0, 3, h);

    // Dashed white lane dividers
    ctx.fillStyle = '#f8fafc';
    for (let y = 12; y < h; y += 56) {
      ctx.fillRect(w * 0.25 - 2, y, 4, 28);
      ctx.fillRect(w * 0.75 - 2, y, 4, 28);
    }
  });
}

function createParkingBayTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('fc:parking-lot', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3b424e';
    ctx.fillRect(0, 0, w, h);

    // Parking stall painted white lines (left & right stalls facing central aisle)
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(8, 0, 4, h);
    ctx.fillRect(w - 12, 0, 4, h);
    for (let y = 0; y < h; y += 42) {
      ctx.fillRect(8, y, 82, 4);
      ctx.fillRect(w - 90, y, 82, 4);
    }
    // Center directional aisle arrows
    ctx.fillStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.fillRect(w / 2 - 2, 24, 4, 48);
    ctx.fillRect(w / 2 - 2, 152, 4, 48);
  });
}

function createIndonesianCurbTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('fc:kanstin-bw', 128, 32, (ctx, w, h) => {
    // Authentic Indonesian black & white painted sidewalk curb (kanstin hitam-putih)
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w / 2, h);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(w / 2, 0, w / 2, h);
  });
}

function createZebraCrossingTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('fc:zebra', 256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#333a45';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    for (let x = 10; x < w - 10; x += 28) {
      ctx.fillRect(x, 6, 16, h - 12);
    }
  });
}

function createLobbySignTexture(
  registry: AssetRegistry3D,
  key: string,
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`fc:sign:${key}`, 256, 72, (ctx, w, h) => {
    ctx.fillStyle = '#0c2340';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 12, h);
    ctx.fillRect(0, h - 6, w, 6);

    ctx.fillStyle = '#ffffff';
    ctx.font = signFont(22);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 24, 26, w - 34);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = labelFont(13);
    ctx.fillText(subtitle, 24, 52, w - 34);
  });
}

/**
 * Builds the detailed station forecourt & roadside perimeter around any station:
 * 1. Lobi Keluar Masuk (Entrance/Exit glass vestibule, drop-off canopy, PINTU MASUK/KELUAR signs, bollards)
 * 2. Lahan Parkir (Painted parking lot, instanced cars/taxis/bus, sheltered motorcycle bay, automated boom gates)
 * 3. Pagar Pembatas (Iron-picket perimeter fence + concrete plinth separating tracks, parking & roads)
 * 4. Trotoar & Pinggir Jalan Raya (Black-white Indonesian kanstin curbs, sidewalks, zebra crossings,
 *    multi-lane marked roadway & glowing PJU streetlamps).
 *
 * Uses InstancedMesh batching so all 35+ vehicles, fence bays, bollards & streetlights cost ~10 draw calls!
 */
export function addStationForecourtAndRoadside(
  root: THREE.Group,
  registry: AssetRegistry3D,
  station: Station,
  options: {
    /** Outer X coordinate of the station building's street-facing facade */
    facadeX: number;
    /** Direction facing outward from building to street/parking (-1 = West side, +1 = East side) */
    outwardDir: -1 | 1;
    /** Opposite side outer X edge for rail corridor security fence, or null for no fence */
    oppositeTrackEdgeX: number | null;
    /** False when the station model already has its own entrance canopy */
    withLobby?: boolean;
    densityScale: number;
    lampLightMaterials: THREE.MeshBasicMaterial[];
  }
): void {
  const { facadeX, outwardDir, oppositeTrackEdgeX, densityScale, lampLightMaterials } = options;
  const isMajor = station.stationClass === 'besar';
  const dir = outwardDir;

  const sidewalkPbr = createTerrazzoPlatformPbrMaps(registry, 2, 48);
  const sidewalkMat = registry.getStdMaterial('fc:sidewalk-paver-v2', {
    color: '#cbd5e1',
    normalMap: sidewalkPbr.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: sidewalkPbr.ormMap,
    aoMap: sidewalkPbr.ormMap,
    aoMapIntensity: 0.78,
    roughness: 0.92,
  });
  sidewalkMat.userData.__wetSurface = true;
  sidewalkMat.userData.__baseRoughness = 0.92;
  const curbTex = createIndonesianCurbTexture(registry);
  if (curbTex) {
    curbTex.wrapS = THREE.RepeatWrapping;
    curbTex.wrapT = THREE.RepeatWrapping;
    curbTex.repeat.set(60, 1);
  }
  const curbMat = registry.getStdMaterial('fc:kanstin-mat', {
    color: '#ffffff',
    ...(curbTex ? { map: curbTex } : {}),
    roughness: 0.8,
  });
  const railBlueMat = registry.getStdMaterial('fc:rail-blue', { color: '#005a9c', roughness: 0.44 });
  const railOrangeMat = registry.getStdMaterial('fc:rail-orange', { color: '#ec7d00', roughness: 0.42 });
  const steelMat = registry.getStdMaterial('fc:steel-dark', { color: '#1e293b', roughness: 0.5, metalness: 0.55 });
  const concreteWallMat = registry.getStdMaterial('fc:fence-plinth', { color: '#cbd5e1', roughness: 0.88 });
  const glassLobbyMat = registry.getStdMaterial('fc:lobby-glass', {
    color: '#93c5fd',
    transparent: true,
    opacity: 0.52,
    roughness: 0.14,
    metalness: 0.4,
  });
  const streetLampGlowMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  lampLightMaterials.push(streetLampGlowMat);

  // ============================================================================
  // 1. LOBI KELUAR MASUK (ENTRANCE/EXIT DROP-OFF CANOPIES, SIGNS & BOLLARDS)
  // ============================================================================
  const dropOffCenterX = facadeX + dir * 4.8;
  const lobbyZones: Array<{ z: number; title: string; sub: string; accent: string; key: string }> = isMajor
    ? [
        { z: -24, title: 'PINTU MASUK', sub: 'DROP-OFF · KEBERANGKATAN', accent: '#005a9c', key: 'in' },
        { z: 24, title: 'PINTU KELUAR', sub: 'PICK-UP · KEDATANGAN', accent: '#ec7d00', key: 'out' },
      ]
    : [{ z: 0, title: 'LOBI STASIUN', sub: 'MASUK · KELUAR', accent: '#ec7d00', key: 'main' }];

  for (const lz of options.withLobby === false ? [] : lobbyZones) {
    // Glass entrance vestibule jutting cleanly from station facade
    const vest = new THREE.Mesh(registry.getBox(3.4, 3.8, 12.0), glassLobbyMat);
    vest.position.set(facadeX + dir * 1.6, 1.9, lz.z);
    root.add(vest);

    // Cantilevered porte-cochère drop-off canopy
    const canopy = new THREE.Mesh(registry.getBox(8.6, 0.38, 18.0), railBlueMat);
    canopy.position.set(dropOffCenterX, 4.4, lz.z);
    canopy.castShadow = true;
    root.add(canopy);

    const canopyAccent = new THREE.Mesh(registry.getBox(8.7, 0.16, 18.1), railOrangeMat);
    canopyAccent.position.set(dropOffCenterX, 4.14, lz.z);
    root.add(canopyAccent);

    // Support columns at outer drop-off edge
    for (const cz of [-7.5, 7.5]) {
      const col = new THREE.Mesh(registry.getCylinder(0.22, 0.24, 4.4, 8), steelMat);
      col.position.set(facadeX + dir * 8.4, 2.2, lz.z + cz);
      root.add(col);
    }

    // Illuminated PINTU MASUK / PINTU KELUAR signboard facing road
    const signTex = createLobbySignTexture(registry, lz.key, lz.title, lz.sub, lz.accent);
    if (signTex) {
      const sMat = registry.getBasicMaterial(`fc:signmat:${lz.key}`, { map: signTex });
      const sign = new THREE.Mesh(registry.getBox(0.16, 1.35, 5.2), sMat);
      sign.position.set(facadeX + dir * 9.18, 4.75, lz.z);
      root.add(sign);
    }
  }

  // Steel safety bollards lining the lobby pedestrian sidewalk
  const bollardGeo = registry.getCylinder(0.09, 0.1, 0.92, 8);
  const bollardZs: number[] = [];
  for (let z = -42; z <= 42; z += 4.2) bollardZs.push(z);
  const instBollards = new THREE.InstancedMesh(bollardGeo, steelMat, bollardZs.length);
  const dummy = new THREE.Object3D();
  bollardZs.forEach((bz, i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(facadeX + dir * 3.6, 0.56, bz);
    dummy.updateMatrix();
    instBollards.setMatrixAt(i, dummy.matrix);
  });
  instBollards.instanceMatrix.needsUpdate = true;
  root.add(instBollards);

  // ============================================================================
  // 2. TROTOAR (SIDEWALKS WITH KANSTIN CURBS) & MULTI-LANE JALAN RAYA + ZEBRA CROSSING
  // ============================================================================
  const innerSidewalkX = facadeX + dir * 2.2;
  const innerSidewalk = new THREE.Mesh(registry.getBox(4.4, 0.22, 220), sidewalkMat);
  innerSidewalk.position.set(innerSidewalkX, 0.11, 0);
  innerSidewalk.receiveShadow = true;
  root.add(innerSidewalk);

  const innerCurb = new THREE.Mesh(registry.getBox(0.32, 0.24, 220), curbMat);
  innerCurb.position.set(facadeX + dir * 4.4, 0.12, 0);
  root.add(innerCurb);

  // Station Drop-off Access Driveway + Parking Lot Apron
  const parkingCenterX = facadeX + dir * 16.5;
  const parkingW = 20.0;
  const parkingL = isMajor ? 148 : 96;
  const parkTex = createParkingBayTexture(registry);
  if (parkTex) {
    parkTex.wrapS = THREE.RepeatWrapping;
    parkTex.wrapT = THREE.RepeatWrapping;
    parkTex.repeat.set(1, Math.round(parkingL / 18));
  }
  const parkAsphaltPbr = createAsphaltRoadPbrMaps(registry, 2, 10);
  const parkMat = registry.getStdMaterial('fc:parking-surface-v2', {
    ...(parkTex ? { color: '#ffffff', map: parkTex } : { color: '#3b424e' }),
    normalMap: parkAsphaltPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: parkAsphaltPbr.ormMap,
    aoMap: parkAsphaltPbr.ormMap,
    aoMapIntensity: 0.75,
    roughness: 0.95,
  });
  parkMat.userData.__wetSurface = true;
  parkMat.userData.__baseRoughness = 0.95;
  const parkingDeck = new THREE.Mesh(registry.getBox(parkingW, 0.09, parkingL), parkMat);
  parkingDeck.position.set(parkingCenterX, 0.045, 0);
  parkingDeck.receiveShadow = true;
  root.add(parkingDeck);

  // Automated Parking Gate Booths & Striped Boom Barriers (Palang Parkir Masuk & Keluar)
  const gateBoomMat = registry.getStdMaterial('fc:gate-red', { color: '#dc2626', roughness: 0.45 });
  const boothMat = registry.getStdMaterial('fc:gate-booth', { color: '#f8fafc', roughness: 0.6 });
  for (const gz of [-parkingL / 2 + 6, parkingL / 2 - 6]) {
    const booth = new THREE.Mesh(registry.getBox(1.8, 2.35, 2.2), boothMat);
    booth.position.set(parkingCenterX - dir * 5.2, 1.18, gz);
    root.add(booth);

    const roof = new THREE.Mesh(registry.getBox(2.2, 0.24, 2.6), railBlueMat);
    roof.position.set(parkingCenterX - dir * 5.2, 2.42, gz);
    root.add(roof);

    const boom = new THREE.Mesh(registry.getBox(4.8, 0.11, 0.11), gateBoomMat);
    boom.position.set(parkingCenterX - dir * 1.9, 1.08, gz);
    root.add(boom);
  }

  // Sheltered Motorcycle Parking Canopy (Parkir Motor) on South end of parking lot
  const motoRoofMat = registry.getStdMaterial('fc:moto-roof', { color: '#475569', roughness: 0.52, metalness: 0.4 });
  const motoRoof = new THREE.Mesh(registry.getBox(6.8, 0.16, 26), motoRoofMat);
  motoRoof.position.set(parkingCenterX + dir * 4.5, 2.9, parkingL / 2 - 24);
  root.add(motoRoof);
  for (const mz of [parkingL / 2 - 35, parkingL / 2 - 24, parkingL / 2 - 13]) {
    const mp = new THREE.Mesh(registry.getCylinder(0.1, 0.1, 2.9, 6), steelMat);
    mp.position.set(parkingCenterX + dir * 4.5, 1.45, mz);
    root.add(mp);
  }

  // Instanced Parked Cars / Taxis / MPVs & Shuttle Bus inside Lahan Parkir!
  const carSlots: Array<{ x: number; z: number; rotY: number }> = [];
  const carStep = densityScale < 0.7 ? 7.6 : 5.2;
  for (let z = -parkingL / 2 + 16; z <= parkingL / 2 - 38; z += carStep) {
    if (Math.abs(z) < 7) continue; // Keep lobby drop-off lane clear
    carSlots.push({ x: parkingCenterX + dir * 5.6, z, rotY: dir === 1 ? -Math.PI / 2 : Math.PI / 2 });
    if (Math.abs(z) > 16) {
      carSlots.push({ x: parkingCenterX - dir * 5.4, z: z + 1.2, rotY: dir === 1 ? Math.PI / 2 : -Math.PI / 2 });
    }
  }
  if (carSlots.length > 0) {
    const carBodyGeo = registry.getBox(1.82, 0.76, 4.25);
    const carCabinGeo = registry.getBox(1.56, 0.62, 2.25);
    const carBodyMat = registry.getStdMaterial('fc:car-body', {
      color: '#ffffff',
      roughness: 0.34,
      metalness: 0.32,
    });
    const carCabinMat = registry.getStdMaterial('fc:car-glass', {
      color: '#1e293b',
      roughness: 0.18,
      metalness: 0.55,
    });

    const instBodies = new THREE.InstancedMesh(carBodyGeo, carBodyMat, carSlots.length);
    const instCabins = new THREE.InstancedMesh(carCabinGeo, carCabinMat, carSlots.length);
    const carColors = [
      new THREE.Color('#2563eb'), // blue taxi
      new THREE.Color('#f8fafc'), // White MPV
      new THREE.Color('#334155'), // Charcoal SUV
      new THREE.Color('#cbd5e1'), // Silver sedan
      new THREE.Color('#b91c1c'), // Maroon MPV
      new THREE.Color('#0f172a'), // Black sedan
    ];

    carSlots.forEach((c, i) => {
      dummy.rotation.set(0, c.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(c.x, 0.58, c.z);
      dummy.updateMatrix();
      instBodies.setMatrixAt(i, dummy.matrix);
      instBodies.setColorAt(i, carColors[i % carColors.length]);

      dummy.position.set(c.x, 1.18, c.z);
      dummy.updateMatrix();
      instCabins.setMatrixAt(i, dummy.matrix);
    });
    instBodies.instanceMatrix.needsUpdate = true;
    instCabins.instanceMatrix.needsUpdate = true;
    if (instBodies.instanceColor) instBodies.instanceColor.needsUpdate = true;
    root.add(instBodies, instCabins);
  }

  // Airport / Darmi Shuttle Bus parked neatly at the North Bus Bay
  const busBody = new THREE.Mesh(registry.getBox(2.55, 2.75, 10.6), railBlueMat);
  busBody.position.set(parkingCenterX - dir * 2.4, 1.72, -parkingL / 2 + 22);
  busBody.castShadow = true;
  root.add(busBody);
  const busGlass = new THREE.Mesh(registry.getBox(2.6, 1.05, 9.6), glassLobbyMat);
  busGlass.position.set(parkingCenterX - dir * 2.4, 2.25, -parkingL / 2 + 22);
  root.add(busGlass);

  // Outer Main Arterial Road (Jalan Raya) + Both Roadside Trotoar Sidewalks + Zebra Crossings
  const outerFenceX = parkingCenterX + dir * (parkingW / 2 + 0.6);
  const nearSidewalkX = outerFenceX + dir * 2.4;
  const mainRoadX = nearSidewalkX + dir * 10.2;
  const farSidewalkX = mainRoadX + dir * 10.2;

  for (const sx of [nearSidewalkX, farSidewalkX]) {
    const sw = new THREE.Mesh(registry.getBox(3.8, 0.22, 440), sidewalkMat);
    sw.position.set(sx, 0.11, 0);
    sw.receiveShadow = true;
    root.add(sw);

    const cb = new THREE.Mesh(registry.getBox(0.32, 0.24, 440), curbMat);
    cb.position.set(sx + (sx === nearSidewalkX ? dir * 1.9 : -dir * 1.9), 0.12, 0);
    root.add(cb);
  }

  const roadTex = createRoadAsphaltTexture(registry);
  if (roadTex) {
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1, 24);
  }
  const roadAsphaltPbr = createAsphaltRoadPbrMaps(registry, 2, 24);
  const roadMat = registry.getStdMaterial('fc:jalan-raya-v2', {
    ...(roadTex ? { color: '#ffffff', map: roadTex } : { color: '#333a45' }),
    normalMap: roadAsphaltPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: roadAsphaltPbr.ormMap,
    aoMap: roadAsphaltPbr.ormMap,
    aoMapIntensity: 0.78,
    roughness: 0.95,
  });
  roadMat.userData.__wetSurface = true;
  roadMat.userData.__baseRoughness = 0.95;
  const mainRoad = new THREE.Mesh(registry.getBox(16.6, 0.1, 440), roadMat);
  mainRoad.position.set(mainRoadX, 0.05, 0);
  mainRoad.receiveShadow = true;
  root.add(mainRoad);

  // Zebra Crossings across Jalan Raya leading to station pedestrian entry
  const zebraTex = createZebraCrossingTexture(registry);
  if (zebraTex) {
    const zebraMat = registry.getStdMaterial('fc:zebra-mat', { map: zebraTex, roughness: 0.82 });
    const zebraGeo = registry.getBox(15.8, 0.12, 4.2);
    for (const zz of [-26, 26]) {
      const zMesh = new THREE.Mesh(zebraGeo, zebraMat);
      zMesh.position.set(mainRoadX, 0.065, zz);
      root.add(zMesh);
    }
  }

  // ============================================================================
  // 3. PAGAR PEMBATAS STASIUN (PERIMETER IRON FENCE + CORRIDOR SECURITY WALL)
  // ============================================================================
  // Forecourt fence with entrance/exit gaps along outer edge of parking lot
  const fenceSections: Array<[number, number]> = [
    [-parkingL / 2 - 48, -parkingL / 2 + 2],
    [-parkingL / 2 + 12, parkingL / 2 - 12],
    [parkingL / 2 - 2, parkingL / 2 + 48],
  ];
  for (const [z0, z1] of fenceSections) {
    const len = Math.max(4, z1 - z0);
    const zMid = (z0 + z1) / 2;
    const plinth = new THREE.Mesh(registry.getBox(0.32, 0.72, len), concreteWallMat);
    plinth.position.set(outerFenceX, 0.36, zMid);
    root.add(plinth);

    const topRail = new THREE.Mesh(registry.getBox(0.1, 0.1, len), steelMat);
    topRail.position.set(outerFenceX, 2.05, zMid);
    root.add(topRail);

    const midRail = new THREE.Mesh(registry.getBox(0.08, 0.08, len), steelMat);
    midRail.position.set(outerFenceX, 1.38, zMid);
    root.add(midRail);
  }

  // Instanced iron picket posts along the perimeter fence
  const fencePostZs: number[] = [];
  for (let z = -parkingL / 2 - 46; z <= parkingL / 2 + 46; z += 2.6) {
    if (Math.abs(z - (-parkingL / 2 + 7)) < 4.5 || Math.abs(z - (parkingL / 2 - 7)) < 4.5) continue;
    fencePostZs.push(z);
  }
  const postGeo = registry.getBox(0.08, 1.45, 0.08);
  const instPosts = new THREE.InstancedMesh(postGeo, steelMat, fencePostZs.length);
  fencePostZs.forEach((fz, i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(outerFenceX, 1.38, fz);
    dummy.updateMatrix();
    instPosts.setMatrixAt(i, dummy.matrix);
  });
  instPosts.instanceMatrix.needsUpdate = true;
  root.add(instPosts);

  // Opposite-side railway corridor concrete security boundary wall (separating tracks from kampung!)
  if (oppositeTrackEdgeX !== null) {
    const corridorWall = new THREE.Mesh(registry.getBox(0.42, 2.35, 380), concreteWallMat);
    corridorWall.position.set(oppositeTrackEdgeX, 1.18, 0);
    root.add(corridorWall);
  }

  // ============================================================================
  // 4. GLOWING ROADSIDE PJU STREETLAMPS ALONG TROTOAR & PARKING LOT
  // ============================================================================
  const lampPositions: Array<[number, number, number]> = [];
  for (let z = -160; z <= 160; z += 32) {
    lampPositions.push([nearSidewalkX, z, dir]);
    lampPositions.push([farSidewalkX, z, -dir]);
  }
  const poleGeo = registry.getCylinder(0.09, 0.14, 7.6, 6);
  const armGeo = registry.getBox(2.2, 0.12, 0.12);
  const bulbGeo = registry.getBox(0.75, 0.14, 0.34);

  const instPoles = new THREE.InstancedMesh(poleGeo, steelMat, lampPositions.length);
  const instArms = new THREE.InstancedMesh(armGeo, steelMat, lampPositions.length);
  const instBulbs = new THREE.InstancedMesh(bulbGeo, streetLampGlowMat, lampPositions.length);

  lampPositions.forEach(([lx, lz, armDir], i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(lx, 3.8, lz);
    dummy.updateMatrix();
    instPoles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx + armDir * 1.0, 7.5, lz);
    dummy.updateMatrix();
    instArms.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx + armDir * 1.9, 7.36, lz);
    dummy.updateMatrix();
    instBulbs.setMatrixAt(i, dummy.matrix);
  });
  instPoles.instanceMatrix.needsUpdate = true;
  instArms.instanceMatrix.needsUpdate = true;
  instBulbs.instanceMatrix.needsUpdate = true;
  root.add(instPoles, instArms, instBulbs);
}
