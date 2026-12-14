import * as THREE from 'three';
import { AssetRegistry3D } from './assetRegistry';

export interface FreightYardPropsOptions {
  /** X coordinate of the dedicated freight siding track center */
  freightTrackX: number;
  /** Terminal level (1 = Emplasemen Barang, 2 = Yard Mekanis, 3 = Terminal Peti Kemas Intermodal) */
  level: 1 | 2 | 3;
  /** Platform / siding span length in meters */
  platformLengthM: number;
  /** Optional shared array for night-emissive window/cabin materials */
  nightGlowMaterials: THREE.MeshStandardMaterial[];
  /** Optional shared array for night floodlight bulbs */
  lampLightMaterials: THREE.MeshBasicMaterial[];
}

/**
 * Adds low-poly Indonesian Railway Freight Terminal & Siding Yard props along `freightTrackX`:
 * - Level 1: Reinforced concrete apron, 20ft container stacks, corrugated cargo shelter,
 *   steel buffer stop (badug), yellow safety strip, and industrial floodlight masts.
 * - Level 2: Reachstacker container handler silhouette, twin vertical BBM/cement storage silos,
 *   and expanded 2-tier intermodal stacks.
 * - Level 3: Full Rail-Mounted Gantry (RMG) Crane straddling the freight siding track +
 *   concrete apron bays and overhead floodlights.
 */
export function addFreightYardProps3D(
  root: THREE.Group,
  registry: AssetRegistry3D,
  opts: FreightYardPropsOptions
): THREE.Group {
  const yardGroup = new THREE.Group();
  yardGroup.name = `freight-yard:lv${opts.level}`;

  const tx = opts.freightTrackX;
  const yardSideX = tx + 9.2; // Apron extends outward to +X beside the siding track
  const apronLen = Math.min(200, Math.max(110, opts.platformLengthM * 0.85));

  const concreteMat = registry.getStdMaterial('fy:concrete', {
    color: '#9ca3af',
    roughness: 0.88,
    metalness: 0.05,
  });
  const asphaltMat = registry.getStdMaterial('fy:asphalt', {
    color: '#4b5563',
    roughness: 0.9,
    metalness: 0.04,
  });
  const steelDarkMat = registry.getStdMaterial('fy:steel-dark', {
    color: '#1f2937',
    roughness: 0.62,
    metalness: 0.55,
  });
  const steelMidMat = registry.getStdMaterial('fy:steel-mid', {
    color: '#475569',
    roughness: 0.54,
    metalness: 0.48,
  });
  const hazardYellowMat = registry.getStdMaterial('fy:hazard-yellow', {
    color: '#eab308',
    roughness: 0.45,
    metalness: 0.14,
  });
  const gantryBlueMat = registry.getStdMaterial('fy:gantry-blue', {
    color: '#1e40af',
    roughness: 0.42,
    metalness: 0.36,
  });
  const gantryOrangeMat = registry.getStdMaterial('fy:gantry-orange', {
    color: '#ea580c',
    roughness: 0.4,
    metalness: 0.25,
  });
  const shelterWallMat = registry.getStdMaterial('fy:shelter-wall', {
    color: '#d1d5db',
    roughness: 0.72,
    metalness: 0.16,
  });
  const shelterRoofMat = registry.getStdMaterial('fy:shelter-roof', {
    color: '#334155',
    roughness: 0.55,
    metalness: 0.4,
  });
  const siloMat = registry.getStdMaterial('fy:silo-white', {
    color: '#e5e7eb',
    roughness: 0.36,
    metalness: 0.42,
  });
  const containerMats = [
    registry.getStdMaterial('fy:ct-blue', { color: '#1d4ed8', roughness: 0.48, metalness: 0.28 }),
    registry.getStdMaterial('fy:ct-orange', { color: '#c2410c', roughness: 0.48, metalness: 0.26 }),
    registry.getStdMaterial('fy:ct-emerald', { color: '#047857', roughness: 0.48, metalness: 0.26 }),
    registry.getStdMaterial('fy:ct-slate', { color: '#334155', roughness: 0.52, metalness: 0.32 }),
  ];

  const floodLampMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  opts.lampLightMaterials.push(floodLampMat);

  const cabinGlowMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.18,
    metalness: 0.55,
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.12,
  });
  opts.nightGlowMaterials.push(cabinGlowMat);

  // 1. Level 1 Base: Concrete cargo loading apron + yellow safety strip + bumper stops
  const apronW = opts.level >= 3 ? 18.5 : opts.level === 2 ? 15.5 : 12.5;
  const apron = new THREE.Mesh(registry.getBox(apronW, 0.24, apronLen), concreteMat);
  apron.position.set(tx + 2.4 + apronW / 2, 0.12, 0);
  apron.receiveShadow = true;
  yardGroup.add(apron);

  const safetyLine = new THREE.Mesh(registry.getBox(0.32, 0.04, apronLen - 4), hazardYellowMat);
  safetyLine.position.set(tx + 2.65, 0.26, 0);
  yardGroup.add(safetyLine);

  // Access haul road strip along the outer apron edge
  const haulRoad = new THREE.Mesh(registry.getBox(4.4, 0.06, apronLen), asphaltMat);
  haulRoad.position.set(tx + 2.4 + apronW - 2.4, 0.27, 0);
  yardGroup.add(haulRoad);

  // Heavy yellow/black steel bumper stops (badug) at both far ends of the siding track
  for (const endSign of [-1, 1]) {
    const bz = endSign * (apronLen * 0.5 + 18);
    const badugBase = new THREE.Mesh(registry.getBox(2.2, 0.9, 1.4), steelDarkMat);
    badugBase.position.set(tx, 0.65, bz);
    yardGroup.add(badugBase);
    const badugBar = new THREE.Mesh(registry.getBox(2.3, 0.35, 0.28), hazardYellowMat);
    badugBar.position.set(tx, 1.15, bz - endSign * 0.62);
    yardGroup.add(badugBar);
  }

  // Corrugated cargo transit warehouse / shelter
  const shelter = new THREE.Mesh(registry.getBox(7.2, 5.2, 22), shelterWallMat);
  shelter.position.set(yardSideX + 0.8, 2.75, -apronLen * 0.32);
  shelter.castShadow = true;
  shelter.receiveShadow = true;
  yardGroup.add(shelter);

  const shelterRoof = new THREE.Mesh(registry.getBox(8.2, 0.65, 23.2), shelterRoofMat);
  shelterRoof.position.set(yardSideX + 0.8, 5.65, -apronLen * 0.32);
  yardGroup.add(shelterRoof);

  // Cargo office window strip on shelter
  const officeWin = new THREE.Mesh(registry.getBox(0.12, 1.3, 6.2), cabinGlowMat);
  officeWin.position.set(yardSideX - 2.82, 2.4, -apronLen * 0.32);
  yardGroup.add(officeWin);

  // Container stacks (20ft ISO ~ 6.1m × 2.44m × 2.59m)
  const containerGeo = registry.getBox(2.44, 2.59, 6.06);
  const stackPositionsZ = opts.level === 1 ? [-12, -4, 6, 16] : [-14, -6, 2, 10, 18, 26];
  stackPositionsZ.forEach((cz, idx) => {
    const baseMat = containerMats[idx % containerMats.length];
    const c1 = new THREE.Mesh(containerGeo, baseMat);
    c1.position.set(tx + 6.4, 0.24 + 1.295, cz);
    c1.castShadow = true;
    c1.receiveShadow = true;
    yardGroup.add(c1);

    if (opts.level >= 2 && idx % 2 === 0) {
      const topMat = containerMats[(idx + 1) % containerMats.length];
      const c2 = new THREE.Mesh(containerGeo, topMat);
      c2.position.set(tx + 6.4, 0.24 + 2.59 + 1.295, cz);
      c2.castShadow = true;
      yardGroup.add(c2);
    }

    if (opts.level >= 3) {
      // Second parallel container bay row
      const b1 = new THREE.Mesh(containerGeo, containerMats[(idx + 2) % containerMats.length]);
      b1.position.set(tx + 9.6, 0.24 + 1.295, cz);
      b1.castShadow = true;
      yardGroup.add(b1);
      if (idx % 3 !== 2) {
        const b2 = new THREE.Mesh(containerGeo, containerMats[(idx + 3) % containerMats.length]);
        b2.position.set(tx + 9.6, 0.24 + 2.59 + 1.295, cz);
        yardGroup.add(b2);
      }
    }
  });

  // High-mast industrial floodlights
  const mastPoleGeo = registry.getCylinder(0.18, 0.26, 14.5, 8);
  const mastXs = [tx + 3.4, tx + 3.4];
  const mastZs = [-apronLen * 0.36, apronLen * 0.36];
  for (let i = 0; i < mastXs.length; i++) {
    const pole = new THREE.Mesh(mastPoleGeo, steelMidMat);
    pole.position.set(mastXs[i], 7.4, mastZs[i]);
    yardGroup.add(pole);

    const head = new THREE.Mesh(registry.getBox(1.4, 0.42, 2.2), steelDarkMat);
    head.position.set(mastXs[i] - 0.3, 14.7, mastZs[i]);
    yardGroup.add(head);

    const bulb = new THREE.Mesh(registry.getBox(1.1, 0.14, 1.9), floodLampMat);
    bulb.position.set(mastXs[i] - 0.45, 14.45, mastZs[i]);
    yardGroup.add(bulb);
  }

  // 2. Level 2+: Bulk/Fuel storage silos + Reachstacker container handler silhouette
  if (opts.level >= 2) {
    const siloGeo = registry.getCylinder(2.3, 2.3, 7.6, 14);
    for (let s = 0; s < 2; s++) {
      const sz = apronLen * 0.32 + s * 6.2;
      const silo = new THREE.Mesh(siloGeo, siloMat);
      silo.position.set(yardSideX + 1.4, 4.0, sz);
      silo.castShadow = true;
      yardGroup.add(silo);

      const band = new THREE.Mesh(registry.getCylinder(2.34, 2.34, 0.55, 14), gantryOrangeMat);
      band.position.set(yardSideX + 1.4, 6.2, sz);
      yardGroup.add(band);
    }

    // Reachstacker heavy forklift / container handler parked in loading lane
    const rsGroup = new THREE.Group();
    rsGroup.position.set(tx + 11.4, 0.24, -22);
    const rsBody = new THREE.Mesh(registry.getBox(2.9, 1.8, 5.4), gantryOrangeMat);
    rsBody.position.set(0, 1.4, 0);
    rsBody.castShadow = true;
    rsGroup.add(rsBody);
    const rsCab = new THREE.Mesh(registry.getBox(1.6, 1.5, 1.8), cabinGlowMat);
    rsCab.position.set(0, 2.9, 0.6);
    rsGroup.add(rsCab);
    const rsBoom = new THREE.Mesh(registry.getBox(0.7, 0.8, 6.8), steelDarkMat);
    rsBoom.position.set(-1.1, 3.8, 0.4);
    rsBoom.rotation.z = 0.42;
    rsGroup.add(rsBoom);
    yardGroup.add(rsGroup);
  }

  // 3. Level 3: Rail-Mounted Gantry (RMG) Crane straddling the freight siding & first container bay!
  if (opts.level >= 3) {
    const rmgGroup = new THREE.Group();
    rmgGroup.name = 'freight-rmg-gantry';
    const gantryCenterX = tx + 4.8;
    const legSpanHalfX = 7.4; // Left leg at tx - 2.6 (outside track), right leg at tx + 12.2 (past container stacks)
    const gantryH = 14.2;
    const gantryZ = 8;

    // 4 heavy A-frame portal legs + bogie rails
    for (const sideX of [-1, 1]) {
      const lx = gantryCenterX + sideX * legSpanHalfX;
      const sillBeam = new THREE.Mesh(registry.getBox(1.1, 0.95, 9.2), steelDarkMat);
      sillBeam.position.set(lx, 0.65, gantryZ);
      rmgGroup.add(sillBeam);

      for (const legZ of [-3.2, 3.2]) {
        const leg = new THREE.Mesh(registry.getBox(0.85, gantryH, 0.85), gantryBlueMat);
        leg.position.set(lx, gantryH / 2 + 0.5, gantryZ + legZ * 0.72);
        leg.rotation.x = legZ > 0 ? 0.14 : -0.14;
        leg.castShadow = true;
        rmgGroup.add(leg);
      }
    }

    // Twin overhead box girder bridge beams spanning the freight siding track
    for (const bz of [-1.4, 1.4]) {
      const girder = new THREE.Mesh(registry.getBox(legSpanHalfX * 2 + 3.6, 1.35, 0.9), gantryOrangeMat);
      girder.position.set(gantryCenterX, gantryH + 0.5, gantryZ + bz);
      girder.castShadow = true;
      rmgGroup.add(girder);
    }

    // Traveling trolley + operator cabin + yellow spreader beam suspended over the siding track
    const trolley = new THREE.Mesh(registry.getBox(3.4, 0.9, 3.8), steelDarkMat);
    trolley.position.set(tx, gantryH + 1.45, gantryZ);
    rmgGroup.add(trolley);

    const opCab = new THREE.Mesh(registry.getBox(1.9, 1.8, 2.2), cabinGlowMat);
    opCab.position.set(tx + 1.6, gantryH - 1.2, gantryZ + 1.2);
    rmgGroup.add(opCab);

    const spreader = new THREE.Mesh(registry.getBox(2.55, 0.42, 6.2), hazardYellowMat);
    spreader.position.set(tx, 7.8, gantryZ);
    rmgGroup.add(spreader);

    // 4 vertical wire hoist cables
    const cableGeo = registry.getCylinder(0.04, 0.04, gantryH - 7.4, 6);
    for (const cx of [-1.05, 1.05]) {
      for (const cz of [-2.4, 2.4]) {
        const cable = new THREE.Mesh(cableGeo, steelMidMat);
        cable.position.set(tx + cx, 7.8 + (gantryH - 7.4) / 2, gantryZ + cz);
        rmgGroup.add(cable);
      }
    }

    // Gantry under-bridge LED work floodlights
    for (const fx of [tx, tx + 6.4]) {
      const led = new THREE.Mesh(registry.getBox(1.6, 0.14, 0.9), floodLampMat);
      led.position.set(fx, gantryH - 0.22, gantryZ);
      rmgGroup.add(led);
    }

    yardGroup.add(rmgGroup);
  }

  root.add(yardGroup);
  return yardGroup;
}
