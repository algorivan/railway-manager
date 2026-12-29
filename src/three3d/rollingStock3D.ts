import * as THREE from 'three';
import { signFont } from './canvasFonts';
import { isFreightCarriageSpec } from '../sim/freight';
import { CARRIAGE_CATALOG, LOCO_CATALOG, MAINTENANCE_RESCUE_CATALOG } from '../sim/javaData';
import type { CustomLivery, LiveryStyle } from '../sim/types';
import { AssetRegistry3D, createLocoPlateTexture } from './assetRegistry';
import { requestLiveryImages } from '../livery/imageStore';
import { getLiveryRole, resolveLiveryVariant } from '../livery/model';
import { applyLiveryPaint, ensureLiveryUv, getLiveryPaintTexture } from './customLiveryTexture';
import { createBellowsGeometry, updateBellows, type GangwayJoint } from './gangwayBellows';
import { getCachedRollingStockLodBundle, getRollingStockTier } from './glbLoader';
import { setInteriorStyle, type InteriorStyle } from './interiorParallax';
import { collectUnitMotion, TrainMotion, type TrainMotionState, type UnitMotion } from './rollingStockMotion';
import { createContactAoShadowTexture } from './proceduralNoise';
import { createCoachSideLiveryTexture } from './proceduralTextures';
import { createVolumetricBeamShaderMaterial } from './shaders3D';
import { bakeSceneSurfaceGradientsAndLighting } from './surfaceGradientAndLighting';

export const ALL_3D_LOCO_IDS = [
  'CC201',
  'CC203',
  'CC206',
  'CC205',
  'BB303',
  'BB304',
  'KRL_T8500_TC',
  'KRL_203_TC',
  'KRL_205_TC',
  'KRL_TM6000_TC',
  'KRL_TM7000_TC',
  'KRL_I9000_TC',
  'KRL_EA203_TC',
  'KRL_CLI_TC',
  'KRL_CLI225_TC',
] as const;
export const ALL_3D_CARRIAGE_IDS = [
  'K3_STD',
  'K3_PREM',
  'K3_NEWGEN',
  'K1_GEN1',
  'K1_GEN2',
  'K1_EXEC',
  'K1_LUXURY',
  'M1_DINING',
  'M1_SSNG',
  'MP_DINING_POWER',
  'P_POWER',
  'P_SSNG',
  'KRL_T8500_M',
  'KRL_203_M',
  'KRL_205_M',
  'KRL_TM6000_M',
  'KRL_TM7000_M',
  'KRL_I9000_M',
  'KRL_EA203_M',
  'KRL_CLI_M',
  'KRL_CLI225_M',
  'GD_FLAT',
  'GB_BOX',
  'KKW_TANK',
  'KKBW_OPEN',
] as const;
export const ALL_3D_SPECIAL_IDS = [
  'NR_RESCUE',
  'KRD_PENOLONG',
  'MTT_TAMPER',
  'PBR_BALLAST',
] as const;

export interface RollingStock3DCoverageReport {
  missingLocos: string[];
  missingCarriages: string[];
  locoCount: number;
  carriageCount: number;
  complete: boolean;
}

/**
 * Verifies every single locomotive & carriage in LOCO_CATALOG and CARRIAGE_CATALOG
 * has a registered 3D asset blueprint.
 */
export function verifyRollingStock3DCoverage(): RollingStock3DCoverageReport {
  const locoSet = new Set<string>(ALL_3D_LOCO_IDS);
  const carSet = new Set<string>(ALL_3D_CARRIAGE_IDS);
  const missingLocos = Object.keys(LOCO_CATALOG).filter((id) => !locoSet.has(id));
  const missingCarriages = Object.keys(CARRIAGE_CATALOG).filter((id) => !carSet.has(id));
  return {
    missingLocos,
    missingCarriages,
    locoCount: locoSet.size,
    carriageCount: carSet.size,
    complete: missingLocos.length === 0 && missingCarriages.length === 0,
  };
}

interface LiveryPalette {
  body: string;
  roof: string;
  primaryStripe: string;
  accentStripe: string;
  underframe: string;
  metalness: number;
  roughness: number;
}

function resolveLiveryPalette(
  livery: LiveryStyle,
  isStainlessCar = false,
  customLivery?: import('../sim/types').CustomLivery | null
): LiveryPalette {
  if (customLivery) {
    const isMetal = customLivery.finish === 'stainless' || isStainlessCar;
    return {
      body: customLivery.bodyColor,
      roof: customLivery.roofColor,
      primaryStripe: customLivery.pattern === 'none' ? customLivery.bodyColor : customLivery.primaryStripe,
      accentStripe: customLivery.pattern === 'none' ? customLivery.bodyColor : customLivery.accentStripe,
      underframe: '#1e293b',
      metalness: isMetal ? 0.56 : 0.16,
      roughness: isMetal ? 0.32 : 0.46,
    };
  }
  if (livery === 'plain') {
    return {
      body: isStainlessCar ? '#dce2ea' : '#e2e8f0',
      roof: '#64748b',
      primaryStripe: isStainlessCar ? '#cbd5e1' : '#d5dde6',
      accentStripe: isStainlessCar ? '#cbd5e1' : '#d5dde6',
      underframe: '#1e293b',
      metalness: isStainlessCar ? 0.52 : 0.14,
      roughness: isStainlessCar ? 0.34 : 0.52,
    };
  }
  if (livery === 'vintage') {
    return {
      body: '#f4ecd8',
      roof: '#475569',
      primaryStripe: '#1e3a8a',
      accentStripe: '#dc2626',
      underframe: '#1f2937',
      metalness: 0.12,
      roughness: 0.56,
    };
  }
  if (livery === 'stainless' || isStainlessCar) {
    return {
      body: '#d8dee6',
      roof: '#64748b',
      primaryStripe: '#005a9c',
      accentStripe: '#ec7d00',
      underframe: '#1e293b',
      metalness: 0.58,
      roughness: 0.3,
    };
  }
  return {
    body: '#f8fafc',
    roof: '#475569',
    primaryStripe: '#005a9c',
    accentStripe: '#ec7d00',
    underframe: '#1e293b',
    metalness: 0.18,
    roughness: 0.44,
  };
}

export interface TrainConsist3DHandle {
  group: THREE.Group;
  /** Every vehicle from front to rear, centred on its own length */
  units: ReadonlyArray<{ group: THREE.Object3D; lengthM: number }>;
  totalLengthM: number;
  isElectric: boolean;
  wheelSets: THREE.Object3D[];
  headlightMaterials: THREE.MeshBasicMaterial[];
  headlightBeamMaterials: Array<THREE.ShaderMaterial | THREE.MeshBasicMaterial>;
  windowGlowMaterials: THREE.MeshStandardMaterial[];
  runningTextTextures: THREE.CanvasTexture[];
  exhaustAnchorLocal: THREE.Vector3;
  updateWheels: (distanceDeltaM: number) => void;
  updateRunningText: (dtSec: number) => void;
  setNightFactor: (nightFactor: number, enableBeams?: boolean) => void;
  /** Moves the doors and pantographs towards the given state */
  updateMotion: (dtSec: number, state: TrainMotionState) => void;
  /** Articulates individual locomotive and carriages smoothly along curved yard-throat turnouts */
  alignUnitsToTrackCurve: (
    consistCenterX: number,
    consistCenterZ: number,
    directionSign: 1 | -1,
    sampleX: (worldZ: number) => number
  ) => void;
  /** Disposes per-consist cloned dynamic materials (glass glow, headlight beam, livery tints) */
  dispose: () => void;
}

const RAIL_TOP_Y = 0.31;
const WHEEL_RADIUS = 0.44;
const CAR_WIDTH = 2.94;
const CAR_COUPLER_GAP = 0.72;
/** How far the modelled gangway frames reach past the nominal vehicle length. */
const GANGWAY_OVERHANG_M = 0.12;

function addBogie(
  parent: THREE.Group,
  registry: AssetRegistry3D,
  zOffset: number,
  axleCount: 2 | 3,
  wheelSets: THREE.Object3D[]
): void {
  const bogieMat = registry.getStdMaterial('rs:bogie', {
    color: '#1f2937',
    roughness: 0.78,
    metalness: 0.35,
  });
  const wheelMat = registry.getStdMaterial('rs:wheel', {
    color: '#475569',
    roughness: 0.38,
    metalness: 0.78,
  });
  const springMat = registry.getStdMaterial('rs:coil-spring', {
    color: '#64748b',
    roughness: 0.52,
    metalness: 0.65,
  });

  const bogieLen = axleCount === 3 ? 3.55 : 2.35;
  const frame = new THREE.Mesh(registry.getBox(1.92, 0.34, bogieLen), bogieMat);
  frame.position.set(0, RAIL_TOP_Y + WHEEL_RADIUS + 0.08, zOffset);
  frame.castShadow = false;
  parent.add(frame);

  // Side bolster beams + secondary coil springs + brake cylinders
  const springGeo = registry.getCylinder(0.14, 0.14, 0.38, 8);
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(registry.getBox(0.18, 0.38, bogieLen + 0.16), bogieMat);
    beam.position.set(side * 1.02, RAIL_TOP_Y + WHEEL_RADIUS + 0.02, zOffset);
    parent.add(beam);

    for (const sz of [-0.32, 0.32]) {
      const spring = new THREE.Mesh(springGeo, springMat);
      spring.position.set(side * 1.04, RAIL_TOP_Y + WHEEL_RADIUS + 0.22, zOffset + sz);
      parent.add(spring);
    }
  }

  const wheelGeo = registry.getCylinder(WHEEL_RADIUS, WHEEL_RADIUS, 0.14, 12);
  const axleGeo = registry.getCylinder(0.08, 0.08, 1.56, 8);
  const offsets = axleCount === 3 ? [-1.22, 0, 1.22] : [-0.78, 0.78];

  for (const axZ of offsets) {
    const wheelSet = new THREE.Group();
    wheelSet.position.set(0, RAIL_TOP_Y + WHEEL_RADIUS, zOffset + axZ);

    const axle = new THREE.Mesh(axleGeo, bogieMat);
    axle.rotation.z = Math.PI / 2;
    wheelSet.add(axle);

    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.x = side * 0.62;
      wheelSet.add(wheel);
    }

    parent.add(wheelSet);
    wheelSets.push(wheelSet);
  }
}

function addCouplersAndCowcatcher(
  parent: THREE.Group,
  registry: AssetRegistry3D,
  halfLen: number,
  isLoco: boolean
): void {
  const darkMat = registry.getStdMaterial('rs:coupler', {
    color: '#111827',
    roughness: 0.65,
    metalness: 0.45,
  });
  const redPilotMat = registry.getStdMaterial('rs:cowcatcher-red', {
    color: '#b8121b', // Iconic crimson-red Indonesian locomotive cowcatcher skirt
    roughness: 0.34,
    metalness: 0.14,
  });

  for (const end of [-1, 1]) {
    const coupler = new THREE.Mesh(registry.getBox(0.36, 0.24, 0.52), darkMat);
    coupler.position.set(0, RAIL_TOP_Y + 0.86, end * (halfLen + 0.2));
    parent.add(coupler);

    if (isLoco) {
      const plow = new THREE.Mesh(registry.getBox(2.68, 0.62, 0.46), redPilotMat);
      plow.position.set(0, RAIL_TOP_Y + 0.46, end * (halfLen - 0.08));
      plow.rotation.x = end * 0.28;
      parent.add(plow);
    }
  }
}

/**
 * Builds an authentic low-poly 3D model for any of the 4 Indonesian locomotives:
 * CC201, CC203, CC206, BB304.
 */
export function buildLocomotive3D(
  locoSpecId: string,
  livery: LiveryStyle,
  registry: AssetRegistry3D,
  wheelSets: THREE.Object3D[],
  headlightMaterials: THREE.MeshBasicMaterial[],
  windowGlowMaterials: THREE.MeshStandardMaterial[]
): { group: THREE.Group; lengthM: number } {
  const spec = LOCO_CATALOG[locoSpecId] ?? LOCO_CATALOG.CC201;
  if (spec.tractionType === 'electric_emu') {
    return buildKrlEmuProcedural3D(spec.id, true, registry, wheelSets, headlightMaterials, windowGlowMaterials);
  }
  const lengthM = spec.lengthM;
  const halfLen = lengthM / 2;
  const palette = resolveLiveryPalette(livery, false);
  const group = new THREE.Group();
  group.name = `loco:${spec.id}`;

  const bodyMat = registry.getStdMaterial(`rs:loco-body:${livery}`, {
    color: palette.body,
    roughness: palette.roughness,
    metalness: palette.metalness,
  });
  const roofMat = registry.getStdMaterial(`rs:loco-roof:${livery}`, {
    color: palette.roof,
    roughness: 0.62,
    metalness: 0.25,
  });
  const blueMat = registry.getStdMaterial(`rs:loco-primary:${livery}`, {
    color: palette.primaryStripe,
    roughness: 0.42,
    metalness: 0.2,
  });
  const orangeMat = registry.getStdMaterial(`rs:loco-accent:${livery}`, {
    color: palette.accentStripe,
    roughness: 0.38,
    metalness: 0.15,
  });
  const chassisMat = registry.getStdMaterial('rs:chassis', {
    color: palette.underframe,
    roughness: 0.75,
    metalness: 0.35,
  });
  const grilleMat = registry.getStdMaterial('rs:grille', {
    color: '#334155',
    roughness: 0.72,
    metalness: 0.4,
  });
  const cabGlassMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.14,
    metalness: 0.65,
    emissive: new THREE.Color('#fef3c7'),
    emissiveIntensity: 0.08,
  });
  windowGlowMaterials.push(cabGlassMat);

  const headlightMat = new THREE.MeshBasicMaterial({ color: '#fffbeb' });
  headlightMaterials.push(headlightMat);

  // Chassis & fuel tank
  const chassis = new THREE.Mesh(registry.getBox(CAR_WIDTH, 0.44, lengthM), chassisMat);
  chassis.position.set(0, RAIL_TOP_Y + 1.04, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  const fuelTank = new THREE.Mesh(
    registry.getBox(2.15, 0.56, Math.max(3.6, lengthM * 0.34)),
    chassisMat
  );
  fuelTank.position.set(0, RAIL_TOP_Y + 0.62, 0);
  group.add(fuelTank);

  // Side walkway trim stripe (orange or vintage red)
  const sillStripe = new THREE.Mesh(registry.getBox(CAR_WIDTH + 0.05, 0.16, lengthM - 0.1), orangeMat);
  sillStripe.position.set(0, RAIL_TOP_Y + 1.28, 0);
  group.add(sillStripe);

  // Bogies (Co-Co 3-axle for CC201/CC203/CC206, Bo-Bo 2-axle for BB304)
  const axleCount: 2 | 3 = spec.id === 'BB304' ? 2 : 3;
  const bogieOffset = lengthM * 0.285;
  addBogie(group, registry, bogieOffset, axleCount, wheelSets);
  addBogie(group, registry, -bogieOffset, axleCount, wheelSets);
  addCouplersAndCowcatcher(group, registry, halfLen, true);

  const baseY = RAIL_TOP_Y + 1.26;

  if (spec.id === 'CC206') {
    // GE CM20EMP Dual-Cab Full-Width Heavy Mainliner
    const mainBody = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.06, 2.26, lengthM - 2.2), bodyMat);
    mainBody.position.set(0, baseY + 1.13, 0);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    group.add(mainBody);

    // Side blue & orange livery bands
    const blueBand = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.02, 0.55, lengthM - 2.3), blueMat);
    blueBand.position.set(0, baseY + 0.68, 0);
    group.add(blueBand);

    const orangeBand = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.01, 0.22, lengthM - 2.1), orangeMat);
    orangeBand.position.set(0, baseY + 0.28, 0);
    group.add(orangeBand);

    // Symmetric sloped dual cabs at +Z (front) and -Z (rear)
    for (const end of [1, -1]) {
      const cabLower = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.08, 1.38, 1.45), bodyMat);
      cabLower.position.set(0, baseY + 0.69, end * (halfLen - 0.85));
      cabLower.castShadow = true;
      group.add(cabLower);

      const cabUpper = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.14, 0.92, 1.22), bodyMat);
      cabUpper.position.set(0, baseY + 1.76, end * (halfLen - 1.05));
      cabUpper.rotation.x = end * 0.14;
      group.add(cabUpper);

      const noseBlue = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.04, 0.56, 0.9), blueMat);
      noseBlue.position.set(0, baseY + 0.68, end * (halfLen - 0.62));
      group.add(noseBlue);

      const windshield = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.36, 0.68, 0.18), cabGlassMat);
      windshield.position.set(0, baseY + 1.74, end * (halfLen - 0.44));
      windshield.rotation.x = end * 0.2;
      group.add(windshield);

      // Twin LED headlights
      for (const sx of [-0.72, 0.72]) {
        const hl = new THREE.Mesh(registry.getBox(0.32, 0.18, 0.1), headlightMat);
        hl.position.set(sx, baseY + 0.56, end * (halfLen - 0.08));
        group.add(hl);
      }
      const topLamp = new THREE.Mesh(registry.getBox(0.42, 0.18, 0.1), headlightMat);
      topLamp.position.set(0, baseY + 2.16, end * (halfLen - 0.68));
      group.add(topLamp);
    }

    // Roof radiator hump + 2 big cooling fan cowls
    const roof = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.32, 0.26, lengthM - 2.6), roofMat);
    roof.position.set(0, baseY + 2.38, 0);
    group.add(roof);

    for (const fz of [-2.4, 2.4]) {
      const fan = new THREE.Mesh(registry.getCylinder(0.76, 0.84, 0.2, 12), grilleMat);
      fan.position.set(0, baseY + 2.58, fz);
      group.add(fan);
    }

    // Side dynamic brake & radiator grilles
    for (const side of [-1, 1]) {
      const grille = new THREE.Mesh(registry.getBox(0.08, 0.9, 5.4), grilleMat);
      grille.position.set(side * (CAR_WIDTH / 2 - 0.01), baseY + 1.56, 0);
      group.add(grille);
    }
  } else if (spec.id === 'CC203') {
    // GE U20C Aerodynamic Sloped Nose Hood Unit
    const cab = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.08, 2.22, 2.85), bodyMat);
    cab.position.set(0, baseY + 1.11, halfLen - 3.6);
    cab.castShadow = true;
    group.add(cab);

    // Sculpted aerodynamic sloped nose at +Z
    const noseBase = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.18, 1.32, 2.35), bodyMat);
    noseBase.position.set(0, baseY + 0.66, halfLen - 1.35);
    noseBase.castShadow = true;
    group.add(noseBase);

    const noseSlope = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.24, 0.92, 1.9), blueMat);
    noseSlope.position.set(0, baseY + 1.36, halfLen - 1.7);
    noseSlope.rotation.x = 0.42;
    group.add(noseSlope);

    const frontWindshield = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.36, 0.72, 0.18), cabGlassMat);
    frontWindshield.position.set(0, baseY + 1.76, halfLen - 2.15);
    frontWindshield.rotation.x = 0.28;
    group.add(frontWindshield);

    // Long engine hood (narrower than cab -> classic side walkways!)
    const longHoodLen = lengthM - 5.25;
    const longHood = new THREE.Mesh(registry.getBox(2.04, 1.96, longHoodLen), bodyMat);
    longHood.position.set(0, baseY + 0.98, -halfLen + longHoodLen / 2 + 0.55);
    longHood.castShadow = true;
    group.add(longHood);

    const hoodBlue = new THREE.Mesh(registry.getBox(2.08, 0.5, longHoodLen - 0.2), blueMat);
    hoodBlue.position.set(0, baseY + 0.62, -halfLen + longHoodLen / 2 + 0.55);
    group.add(hoodBlue);

    const hoodRoof = new THREE.Mesh(registry.getBox(1.94, 0.2, longHoodLen + 2.6), roofMat);
    hoodRoof.position.set(0, baseY + 2.08, -0.7);
    group.add(hoodRoof);

    // Radiator grilles on rear of long hood
    for (const side of [-1, 1]) {
      const grille = new THREE.Mesh(registry.getBox(0.08, 0.85, 3.6), grilleMat);
      grille.position.set(side * 1.03, baseY + 1.42, -halfLen + 2.9);
      group.add(grille);

      const sideWin = new THREE.Mesh(registry.getBox(0.08, 0.64, 1.5), cabGlassMat);
      sideWin.position.set(side * (CAR_WIDTH / 2 - 0.03), baseY + 1.66, halfLen - 3.6);
      group.add(sideWin);
    }

    // Front headlights on sloped nose
    for (const sx of [-0.58, 0.58]) {
      const hl = new THREE.Mesh(registry.getBox(0.28, 0.2, 0.12), headlightMat);
      hl.position.set(sx, baseY + 0.72, halfLen - 0.16);
      group.add(hl);
    }
    const topHl = new THREE.Mesh(registry.getBox(0.38, 0.2, 0.12), headlightMat);
    topHl.position.set(0, baseY + 2.06, halfLen - 2.3);
    group.add(topHl);
  } else if (spec.id === 'BB304') {
    // Krupp Diesel-Hydraulic BB304 (Compact, raised offset cab, flood-capable intake)
    const cab = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.1, 2.22, 2.65), bodyMat);
    cab.position.set(0, baseY + 1.11, 1.35);
    cab.castShadow = true;
    group.add(cab);

    const cabRoof = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.16, 0.22, 2.8), roofMat);
    cabRoof.position.set(0, baseY + 2.3, 1.35);
    group.add(cabRoof);

    // Front & rear sloping hydraulic hoods
    const frontHood = new THREE.Mesh(registry.getBox(2.05, 1.46, 3.6), bodyMat);
    frontHood.position.set(0, baseY + 0.73, halfLen - 2.15);
    frontHood.castShadow = true;
    group.add(frontHood);

    const rearHood = new THREE.Mesh(registry.getBox(2.05, 1.56, 5.6), bodyMat);
    rearHood.position.set(0, baseY + 0.78, -halfLen + 3.15);
    rearHood.castShadow = true;
    group.add(rearHood);

    // Hydraulic blue/orange accent stripe along both hoods
    const band = new THREE.Mesh(registry.getBox(2.1, 0.44, lengthM - 1.2), blueMat);
    band.position.set(0, baseY + 0.54, 0);
    group.add(band);

    // Flood-proof high air intake snorkel on roof
    const snorkel = new THREE.Mesh(registry.getBox(0.9, 0.42, 1.1), grilleMat);
    snorkel.position.set(0, baseY + 1.76, -2.6);
    group.add(snorkel);

    // Cab windows front, rear, and sides
    for (const end of [1, -1]) {
      const glass = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.44, 0.62, 0.14), cabGlassMat);
      glass.position.set(0, baseY + 1.74, 1.35 + end * 1.32);
      group.add(glass);

      const hl = new THREE.Mesh(registry.getBox(0.36, 0.24, 0.12), headlightMat);
      hl.position.set(0, baseY + 0.92, end * (halfLen - 0.34));
      group.add(hl);
    }
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(registry.getBox(0.08, 0.62, 1.7), cabGlassMat);
      sw.position.set(side * (CAR_WIDTH / 2 - 0.04), baseY + 1.72, 1.35);
      group.add(sw);
    }
  } else if (spec.id === 'CC205') {
    // EMD GT38ACe Heavy Freight Locomotive — Wide-Nose North American safety cab + long flared radiator hood
    const freightDarkMat = registry.getStdMaterial('rs:cc205-charcoal', {
      color: '#1e293b',
      roughness: 0.48,
      metalness: 0.36,
    });
    const freightOrangeMat = registry.getStdMaterial('rs:cc205-orange', {
      color: '#ea580c',
      roughness: 0.38,
      metalness: 0.18,
    });

    // Wide-nose full-width front safety nose + cab
    const wideNose = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.1, 1.48, 2.35), freightDarkMat);
    wideNose.position.set(0, baseY + 0.74, halfLen - 1.55);
    wideNose.castShadow = true;
    group.add(wideNose);

    const noseStripe = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.06, 0.32, 2.4), freightOrangeMat);
    noseStripe.position.set(0, baseY + 0.44, halfLen - 1.55);
    group.add(noseStripe);

    const cab = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.06, 2.32, 3.05), freightDarkMat);
    cab.position.set(0, baseY + 1.16, halfLen - 4.05);
    cab.castShadow = true;
    group.add(cab);

    const frontGlass = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.42, 0.66, 0.16), cabGlassMat);
    frontGlass.position.set(0, baseY + 1.82, halfLen - 2.52);
    frontGlass.rotation.x = 0.14;
    group.add(frontGlass);

    // Long heavy diesel engine hood + flared rear EMD radiator wing
    const longHoodLen = lengthM - 6.1;
    const longHood = new THREE.Mesh(registry.getBox(2.18, 2.08, longHoodLen), freightDarkMat);
    longHood.position.set(0, baseY + 1.04, -halfLen + longHoodLen / 2 + 0.45);
    longHood.castShadow = true;
    group.add(longHood);

    const hoodBand = new THREE.Mesh(registry.getBox(2.22, 0.34, longHoodLen - 0.1), freightOrangeMat);
    hoodBand.position.set(0, baseY + 0.44, -halfLen + longHoodLen / 2 + 0.45);
    group.add(hoodBand);

    const radWing = new THREE.Mesh(registry.getBox(2.68, 0.92, 4.4), freightDarkMat);
    radWing.position.set(0, baseY + 1.66, -halfLen + 2.95);
    group.add(radWing);

    const roof = new THREE.Mesh(registry.getBox(2.24, 0.22, lengthM - 3.6), roofMat);
    roof.position.set(0, baseY + 2.26, -1.05);
    group.add(roof);

    // Three rooftop dynamic-brake / radiator cooling fans
    for (const fz of [-halfLen + 1.7, -halfLen + 3.2, -halfLen + 4.7]) {
      const fan = new THREE.Mesh(registry.getCylinder(0.62, 0.68, 0.18, 10), grilleMat);
      fan.position.set(0, baseY + 2.42, fz);
      group.add(fan);
    }

    for (const side of [-1, 1]) {
      const sideGlass = new THREE.Mesh(registry.getBox(0.08, 0.64, 1.85), cabGlassMat);
      sideGlass.position.set(side * (CAR_WIDTH / 2 - 0.02), baseY + 1.76, halfLen - 4.05);
      group.add(sideGlass);

      const grille = new THREE.Mesh(registry.getBox(0.08, 0.92, 4.2), grilleMat);
      grille.position.set(side * 1.35, baseY + 1.66, -halfLen + 2.95);
      group.add(grille);
    }

    // Twin nose headlights + ditch lights + upper cab headlight
    for (const sx of [-0.62, 0.62]) {
      const ditch = new THREE.Mesh(registry.getBox(0.24, 0.18, 0.12), headlightMat);
      ditch.position.set(sx, baseY + 0.56, halfLen - 0.34);
      group.add(ditch);
    }
    const topHl = new THREE.Mesh(registry.getBox(0.42, 0.22, 0.12), headlightMat);
    topHl.position.set(0, baseY + 1.24, halfLen - 0.34);
    group.add(topHl);
  } else {
    // CC201 Classic GE U18C Flat-Nose Hood Unit
    const shortHood = new THREE.Mesh(registry.getBox(2.14, 1.52, 2.2), bodyMat);
    shortHood.position.set(0, baseY + 0.76, halfLen - 1.45);
    shortHood.castShadow = true;
    group.add(shortHood);

    const shortBlue = new THREE.Mesh(registry.getBox(2.18, 0.46, 2.22), blueMat);
    shortBlue.position.set(0, baseY + 0.58, halfLen - 1.45);
    group.add(shortBlue);

    const cab = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.08, 2.24, 2.6), bodyMat);
    cab.position.set(0, baseY + 1.12, halfLen - 3.7);
    cab.castShadow = true;
    group.add(cab);

    const longHoodLen = lengthM - 5.35;
    const longHood = new THREE.Mesh(registry.getBox(2.02, 1.98, longHoodLen), bodyMat);
    longHood.position.set(0, baseY + 0.99, -halfLen + longHoodLen / 2 + 0.5);
    longHood.castShadow = true;
    group.add(longHood);

    const longBlue = new THREE.Mesh(registry.getBox(2.06, 0.48, longHoodLen), blueMat);
    longBlue.position.set(0, baseY + 0.58, -halfLen + longHoodLen / 2 + 0.5);
    group.add(longBlue);

    const roof = new THREE.Mesh(registry.getBox(2.1, 0.2, lengthM - 3.0), roofMat);
    roof.position.set(0, baseY + 2.22, -0.95);
    group.add(roof);

    // Classic twin flat windshields + side windows
    const frontGlass = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.36, 0.62, 0.14), cabGlassMat);
    frontGlass.position.set(0, baseY + 1.8, halfLen - 2.38);
    group.add(frontGlass);

    for (const side of [-1, 1]) {
      const sideGlass = new THREE.Mesh(registry.getBox(0.08, 0.62, 1.55), cabGlassMat);
      sideGlass.position.set(side * (CAR_WIDTH / 2 - 0.03), baseY + 1.72, halfLen - 3.7);
      group.add(sideGlass);

      const grille = new THREE.Mesh(registry.getBox(0.08, 0.84, 3.2), grilleMat);
      grille.position.set(side * 1.02, baseY + 1.44, -halfLen + 2.6);
      group.add(grille);
    }

    // Classic flat-nose headlights
    for (const sx of [-0.46, 0.46]) {
      const hl = new THREE.Mesh(registry.getBox(0.24, 0.22, 0.12), headlightMat);
      hl.position.set(sx, baseY + 0.92, halfLen - 0.32);
      group.add(hl);
    }
    const topHl = new THREE.Mesh(registry.getBox(0.36, 0.2, 0.12), headlightMat);
    topHl.position.set(0, baseY + 2.14, halfLen - 2.36);
    group.add(topHl);
  }

  // Side locomotive number plate (e.g. "CC 206", "CC 201", "CC 203", "BB 304")
  const plateTex = createLocoPlateTexture(registry, spec.code);
  if (plateTex) {
    const plateMat = registry.getBasicMaterial(`rs:plate:${spec.id}`, { map: plateTex });
    const plateGeo = registry.getBox(0.04, 0.36, 1.44);
    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(side * (CAR_WIDTH / 2 + 0.01), baseY + 0.96, spec.id === 'CC206' ? 0 : halfLen - 3.7);
      group.add(plate);
    }
  }

  // Rooftop twin air horn trumpets & cab side yellow grab handrails
  const hornMat = registry.getStdMaterial('rs:horn', {
    color: '#cbd5e1',
    metalness: 0.75,
    roughness: 0.28,
  });
  const railHandMat = registry.getStdMaterial('rs:handrail-yellow', {
    color: '#f59e0b',
    metalness: 0.3,
    roughness: 0.42,
  });
  for (const hx of [-0.26, 0.26]) {
    const horn = new THREE.Mesh(registry.getCylinder(0.05, 0.09, 0.44, 8), hornMat);
    horn.rotation.x = Math.PI / 2;
    horn.position.set(hx, baseY + 2.48, spec.id === 'CC206' ? halfLen - 2.6 : halfLen - 3.2);
    group.add(horn);
  }
  const cabHandZ = spec.id === 'CC206' ? halfLen - 1.95 : halfLen - 2.65;
  for (const side of [-1, 1]) {
    const handrail = new THREE.Mesh(registry.getBox(0.05, 1.15, 0.05), railHandMat);
    handrail.position.set(side * (CAR_WIDTH / 2 + 0.03), baseY + 0.95, cabHandZ);
    group.add(handrail);
  }

  return { group, lengthM };
}

/**
 * Builds an authentic low-poly 3D model for any of the 10 Indonesian carriages in CARRIAGE_CATALOG:
 * K3_STD, K3_PREM, K3_NEWGEN, K1_GEN1, K1_GEN2, K1_EXEC, K1_LUXURY, M1_DINING, MP_DINING_POWER, P_POWER.
 */
export function buildCarriage3D(
  carriageSpecId: string,
  livery: LiveryStyle,
  registry: AssetRegistry3D,
  wheelSets: THREE.Object3D[],
  windowGlowMaterials: THREE.MeshStandardMaterial[]
): { group: THREE.Group; lengthM: number } {
  const spec = CARRIAGE_CATALOG[carriageSpecId] ?? CARRIAGE_CATALOG.K3_STD;
  if (spec.tractionType === 'electric_emu') {
    return buildKrlEmuProcedural3D(spec.id, false, registry, wheelSets, [], windowGlowMaterials);
  }
  const lengthM = spec.lengthM;
  const halfLen = lengthM / 2;
  const isStainlessFinish =
    spec.materialFinish === 'brushed_stainless' || spec.materialFinish === 'satin_stainless';
  const isLuxury = spec.id === 'K1_LUXURY';
  const isPower = spec.id === 'P_POWER';
  const isDining = spec.id === 'M1_DINING';
  const isDiningPower = spec.id === 'MP_DINING_POWER';
  const palette = resolveLiveryPalette(livery, isStainlessFinish);

  const group = new THREE.Group();
  group.name = `carriage:${spec.id}`;

  const bodyColor = isLuxury
    ? '#1e293b'
    : isPower
      ? '#cbd5e1'
      : palette.body;
  const bodyMetalness = isLuxury
    ? 0.62
    : isStainlessFinish
      ? 0.62
      : isPower
        ? 0.42
        : palette.metalness;
  const bodyRoughness = isLuxury
    ? 0.28
    : isStainlessFinish
      ? 0.28
      : palette.roughness;

  const sideLiveryTex = createCoachSideLiveryTexture(registry, {
    specId: spec.id,
    code: spec.code,
    livery,
    isStainless: isStainlessFinish,
    isLuxury,
    isDining: isDining || isDiningPower,
    isPower,
  });

  const bodyMat = registry.getStdMaterial(`rs:car-body:${spec.id}:${livery}`, {
    color: sideLiveryTex ? '#ffffff' : bodyColor,
    ...(sideLiveryTex ? { map: sideLiveryTex } : {}),
    metalness: bodyMetalness,
    roughness: bodyRoughness,
  });
  const roofMat = registry.getStdMaterial(`rs:car-roof:${spec.id}:${livery}`, {
    color: isLuxury ? '#0f172a' : palette.roof,
    metalness: 0.28,
    roughness: 0.56,
  });
  const chassisMat = registry.getStdMaterial('rs:chassis', {
    color: '#1e293b',
    roughness: 0.78,
    metalness: 0.35,
  });
  const stripeMainColor = isLuxury
    ? '#d4a13c'
    : isDining || isDiningPower
      ? '#ec7d00'
      : spec.role === 'executive'
        ? '#005a9c'
        : palette.primaryStripe;
  const stripeAccentColor = isLuxury
    ? '#f8fafc'
    : isDining || isDiningPower
      ? '#005a9c'
      : palette.accentStripe;

  const stripeMainMat = registry.getStdMaterial(`rs:car-s1:${stripeMainColor}`, {
    color: stripeMainColor,
    roughness: 0.38,
    metalness: isLuxury ? 0.5 : 0.16,
  });
  const stripeAccentMat = registry.getStdMaterial(`rs:car-s2:${stripeAccentColor}`, {
    color: stripeAccentColor,
    roughness: 0.4,
    metalness: 0.16,
  });
  const louverMat = registry.getStdMaterial('rs:grille', {
    color: '#334155',
    roughness: 0.72,
    metalness: 0.4,
  });
  const gangwayMat = registry.getStdMaterial('rs:gangway', {
    color: '#111827',
    roughness: 0.9,
    metalness: 0.08,
  });

  const winMat = new THREE.MeshStandardMaterial({
    color: spec.generation === 3 || isLuxury ? '#0b1324' : '#1e3a5f',
    roughness: 0.12,
    metalness: 0.65,
    emissive: new THREE.Color(isLuxury || isDining ? '#fcd34d' : '#fef08a'),
    emissiveIntensity: 0.06,
  });
  windowGlowMaterials.push(winMat);

  // Underframe & Bo-Bo bogies (2 axles each)
  const underframe = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.14, 0.42, lengthM - 0.2), chassisMat);
  underframe.position.set(0, RAIL_TOP_Y + 0.96, 0);
  group.add(underframe);

  // Underfloor battery / AC inverter box
  const underBox = new THREE.Mesh(registry.getBox(1.9, 0.46, 5.4), chassisMat);
  underBox.position.set(0, RAIL_TOP_Y + 0.62, 0);
  group.add(underBox);

  const bogieZ = lengthM * 0.34;
  addBogie(group, registry, bogieZ, 2, wheelSets);
  addBogie(group, registry, -bogieZ, 2, wheelSets);
  addCouplersAndCowcatcher(group, registry, halfLen, false);

  // Freight Wagon Procedural Fallbacks (when GLB isn't preloaded, e.g. unit tests / offline fallback)
  if (isFreightCarriageSpec(spec)) {
    const baseY = RAIL_TOP_Y + 1.16;
    const deckMat = registry.getStdMaterial('rs:freight-deck', {
      color: '#1f2937',
      roughness: 0.72,
      metalness: 0.42,
    });
    const steelMat = registry.getStdMaterial('rs:freight-steel', {
      color: '#334155',
      roughness: 0.62,
      metalness: 0.46,
    });
    const orangeMat = registry.getStdMaterial('rs:freight-orange', {
      color: '#ea580c',
      roughness: 0.46,
      metalness: 0.22,
    });
    const blueMat = registry.getStdMaterial('rs:freight-blue', {
      color: '#1d4ed8',
      roughness: 0.46,
      metalness: 0.24,
    });

    if (spec.id === 'GD_FLAT') {
      // Flatbed steel deck + twin 20ft ISO intermodal shipping containers
      const deck = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.16, 0.24, lengthM - 0.3), deckMat);
      deck.position.set(0, baseY + 0.08, 0);
      group.add(deck);
      const cGeo = registry.getBox(2.44, 2.42, Math.min(5.9, (lengthM - 1.4) / 2));
      const cFront = new THREE.Mesh(cGeo, blueMat);
      cFront.position.set(0, baseY + 1.42, lengthM * 0.23);
      cFront.castShadow = true;
      group.add(cFront);
      const cRear = new THREE.Mesh(cGeo, orangeMat);
      cRear.position.set(0, baseY + 1.42, -lengthM * 0.23);
      cRear.castShadow = true;
      group.add(cRear);
    } else if (spec.id === 'GB_BOX') {
      // Corrugated boxcar / parcel wagon with twin side sliding doors
      const boxBody = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.1, 2.38, lengthM - 0.6), orangeMat);
      boxBody.position.set(0, baseY + 1.24, 0);
      boxBody.castShadow = true;
      group.add(boxBody);
      const boxRoof = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.2, 0.2, lengthM - 0.65), steelMat);
      boxRoof.position.set(0, baseY + 2.52, 0);
      group.add(boxRoof);
      for (const side of [-1, 1]) {
        const door = new THREE.Mesh(registry.getBox(0.08, 2.05, 3.2), steelMat);
        door.position.set(side * (CAR_WIDTH / 2 - 0.02), baseY + 1.18, 0);
        group.add(door);
      }
    } else if (spec.id === 'KKW_TANK') {
      // Pressurized cylindrical fuel tanker (BBM) with crimson hazard stripe & dome
      const tankWhiteMat = registry.getStdMaterial('rs:freight-tank-white', {
        color: '#e5e7eb',
        roughness: 0.34,
        metalness: 0.36,
      });
      const hazardRedMat = registry.getStdMaterial('rs:freight-hazard-red', {
        color: '#dc2626',
        roughness: 0.42,
        metalness: 0.16,
      });
      const barrel = new THREE.Mesh(
        registry.getCylinder(1.22, 1.22, lengthM - 1.3, 14),
        tankWhiteMat
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, baseY + 1.34, 0);
      barrel.castShadow = true;
      group.add(barrel);

      const redBand = new THREE.Mesh(
        registry.getCylinder(1.24, 1.24, 1.4, 14),
        hazardRedMat
      );
      redBand.rotation.x = Math.PI / 2;
      redBand.position.set(0, baseY + 1.34, 0);
      group.add(redBand);

      const dome = new THREE.Mesh(registry.getCylinder(0.45, 0.48, 0.42, 10), steelMat);
      dome.position.set(0, baseY + 2.66, 0);
      group.add(dome);
    } else {
      // KKBW_OPEN: Open coal/bulk hopper gondola with heaped matte-black coal load
      const coalMat = registry.getStdMaterial('rs:freight-coal', {
        color: '#111827',
        roughness: 0.94,
        metalness: 0.05,
      });
      const hull = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.14, 1.92, lengthM - 0.7), steelMat);
      hull.position.set(0, baseY + 1.02, 0);
      hull.castShadow = true;
      group.add(hull);
      const coalHeap = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.42, 0.56, lengthM - 1.4), coalMat);
      coalHeap.position.set(0, baseY + 2.18, 0);
      group.add(coalHeap);
    }
    return { group, lengthM };
  }

  // Main Coach Body
  const baseY = RAIL_TOP_Y + 1.16;
  const bodyH = 2.28;
  const body = new THREE.Mesh(registry.getBox(CAR_WIDTH, bodyH, lengthM - 0.45), bodyMat);
  body.position.set(0, baseY + bodyH / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Rounded-profile low-poly roof + end gangway bellows (bordes)
  const roofLower = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.16, 0.24, lengthM - 0.5), roofMat);
  roofLower.position.set(0, baseY + bodyH + 0.12, 0);
  group.add(roofLower);

  const roofCrown = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.68, 0.16, lengthM - 0.6), roofMat);
  roofCrown.position.set(0, baseY + bodyH + 0.3, 0);
  group.add(roofCrown);

  for (const end of [-1, 1]) {
    const bellows = new THREE.Mesh(registry.getBox(1.42, 2.04, 0.56), gangwayMat);
    bellows.position.set(0, baseY + 1.08, end * (halfLen - 0.08));
    group.add(bellows);
  }

  // Horizontal Livery Stripes
  const lowerBand = new THREE.Mesh(
    registry.getBox(CAR_WIDTH + 0.03, 0.34, lengthM - 0.5),
    stripeMainMat
  );
  lowerBand.position.set(0, baseY + 0.38, 0);
  group.add(lowerBand);

  const accentBand = new THREE.Mesh(
    registry.getBox(CAR_WIDTH + 0.04, 0.14, lengthM - 0.5),
    stripeAccentMat
  );
  accentBand.position.set(0, baseY + 0.66, 0);
  group.add(accentBand);

  // Corrugated stainless fluting detail for Gen 2 brushed stainless cars
  if (spec.materialFinish === 'brushed_stainless') {
    const fluteMat = registry.getStdMaterial('rs:flute', {
      color: '#94a3b8',
      metalness: 0.72,
      roughness: 0.24,
    });
    for (const fy of [0.16, 0.84]) {
      const rib = new THREE.Mesh(registry.getBox(CAR_WIDTH + 0.05, 0.05, lengthM - 0.8), fluteMat);
      rib.position.set(0, baseY + fy, 0);
      group.add(rib);
    }
  }

  // Vestibule Doors + vertical boarding grab handrails at both ends of passenger coaches
  const doorMat = registry.getStdMaterial('rs:door', {
    color: isLuxury ? '#334155' : '#475569',
    roughness: 0.45,
    metalness: 0.35,
  });
  const doorRailMat = registry.getStdMaterial('rs:door-handrail', {
    color: isLuxury ? '#e5be67' : '#f59e0b',
    roughness: 0.35,
    metalness: 0.5,
  });
  for (const side of [-1, 1]) {
    for (const dz of [-halfLen + 1.25, halfLen - 1.25]) {
      const door = new THREE.Mesh(registry.getBox(0.06, 1.88, 0.88), doorMat);
      door.position.set(side * (CAR_WIDTH / 2 + 0.01), baseY + 1.0, dz);
      group.add(door);

      const handle = new THREE.Mesh(registry.getBox(0.05, 1.05, 0.05), doorRailMat);
      handle.position.set(side * (CAR_WIDTH / 2 + 0.045), baseY + 0.92, dz + (dz > 0 ? -0.52 : 0.52));
      group.add(handle);
    }
  }

  // Distinct Window & Equipment Architecture per Carriage Spec
  const winY = baseY + 1.46;
  const sideX = CAR_WIDTH / 2 + 0.018;

  if (isPower) {
    // P_POWER: 3 large industrial louver bays + minimal crew windows + twin roof generator mufflers
    for (const side of [-1, 1]) {
      for (const lz of [-4.6, 0, 4.6]) {
        const louver = new THREE.Mesh(registry.getBox(0.07, 1.12, 3.3), louverMat);
        louver.position.set(side * sideX, baseY + 1.38, lz);
        group.add(louver);
      }
      const crewWin = new THREE.Mesh(registry.getBox(0.06, 0.58, 0.9), winMat);
      crewWin.position.set(side * sideX, winY, halfLen - 2.6);
      group.add(crewWin);
    }
    for (const ez of [-3.4, 3.4]) {
      const muffler = new THREE.Mesh(registry.getCylinder(0.28, 0.34, 0.46, 10), louverMat);
      muffler.position.set(0, baseY + bodyH + 0.56, ez);
      group.add(muffler);
    }
  } else if (isDiningPower) {
    // MP_DINING_POWER: Half café windows (+Z) + half generator louvers (-Z) + exhaust stack
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const wz = 1.4 + i * 1.85;
        const win = new THREE.Mesh(registry.getBox(0.06, 0.86, 1.42), winMat);
        win.position.set(side * sideX, winY, wz);
        group.add(win);
      }
      for (const lz of [-2.4, -6.0]) {
        const louver = new THREE.Mesh(registry.getBox(0.07, 1.08, 2.8), louverMat);
        louver.position.set(side * sideX, baseY + 1.38, lz);
        group.add(louver);
      }
    }
    const stack = new THREE.Mesh(registry.getCylinder(0.26, 0.3, 0.42, 10), louverMat);
    stack.position.set(0, baseY + bodyH + 0.52, -4.4);
    group.add(stack);
  } else if (isDining) {
    // M1_DINING: Wide panoramic café windows on +Z half, stainless kitchen wall + service vents on -Z half
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const wz = 0.2 + i * 1.75;
        const win = new THREE.Mesh(registry.getBox(0.06, 0.88, 1.38), winMat);
        win.position.set(side * sideX, winY, wz);
        group.add(win);
      }
      for (const kz of [-3.2, -5.8]) {
        const kWin = new THREE.Mesh(registry.getBox(0.06, 0.46, 0.96), winMat);
        kWin.position.set(side * sideX, winY + 0.16, kz);
        group.add(kWin);
      }
    }
    const kitchenHood = new THREE.Mesh(registry.getBox(1.5, 0.28, 3.6), louverMat);
    kitchenHood.position.set(0, baseY + bodyH + 0.46, -4.4);
    group.add(kitchenHood);
  } else if (spec.id === 'K3_NEWGEN' || spec.id === 'K1_EXEC') {
    // Gen 3 New Gen: Sleek continuous dark panoramic tinted glass ribbon
    const ribbonLen = lengthM - 4.2;
    for (const side of [-1, 1]) {
      const ribbon = new THREE.Mesh(registry.getBox(0.06, 0.88, ribbonLen), winMat);
      ribbon.position.set(side * sideX, winY, 0);
      group.add(ribbon);
    }
  } else if (spec.id === 'K1_GEN2') {
    // K1 Gen 2: Signature 10 small individual "jendela pesawat" (airplane windows)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 10; i++) {
        const wz = -6.75 + i * 1.5;
        const win = new THREE.Mesh(registry.getBox(0.06, 0.62, 0.78), winMat);
        win.position.set(side * sideX, winY, wz);
        group.add(win);
      }
    }
  } else if (isLuxury) {
    // K1_LUXURY: 6 wide private suite panoramic windows with champagne-gold frames
    const trimMat = registry.getStdMaterial('rs:lux-trim', {
      color: '#e5be67',
      metalness: 0.68,
      roughness: 0.28,
    });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const wz = -6.25 + i * 2.5;
        const frame = new THREE.Mesh(registry.getBox(0.05, 0.96, 1.92), trimMat);
        frame.position.set(side * (sideX - 0.006), winY, wz);
        group.add(frame);

        const win = new THREE.Mesh(registry.getBox(0.07, 0.84, 1.78), winMat);
        win.position.set(side * sideX, winY, wz);
        group.add(win);
      }
    }
  } else {
    // K3_STD (9 windows), K3_PREM (8 windows), K1_GEN1 (8 tall classic windows)
    const count = spec.id === 'K3_STD' ? 9 : 8;
    const span = lengthM - 4.4;
    const step = span / count;
    const winW = step * 0.74;
    const winH = spec.id === 'K1_GEN1' ? 0.88 : 0.78;
    for (const side of [-1, 1]) {
      for (let i = 0; i < count; i++) {
        const wz = -span / 2 + step * (i + 0.5);
        const win = new THREE.Mesh(registry.getBox(0.06, winH, winW), winMat);
        win.position.set(side * sideX, winY, wz);
        group.add(win);
      }
    }
  }

  // Roof AC Pods for all passenger & dining coaches
  if (!isPower) {
    const acMat = registry.getStdMaterial('rs:ac-pod', {
      color: isLuxury ? '#334155' : '#94a3b8',
      roughness: 0.5,
      metalness: 0.3,
    });
    const acH = spec.generation === 3 ? 0.22 : 0.32;
    for (const az of [-4.6, 4.6]) {
      const ac = new THREE.Mesh(registry.getBox(1.82, acH, 2.45), acMat);
      ac.position.set(0, baseY + bodyH + 0.36 + acH / 2, az);
      group.add(ac);
    }
  }

  return { group, lengthM };
}

function createLedRunningTextTexture(
  registry: AssetRegistry3D,
  label: string,
  accentHex = '#fbbf24'
): THREE.CanvasTexture | null {
  const key = `rs:led-scroll:${label}:${accentHex}`;
  const tex = registry.getSignTexture(key, 512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#080c14';
    ctx.fillRect(0, 0, w, h);

    // Subtle LED dot-matrix horizontal scan grid
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    for (let y = 4; y < h; y += 6) {
      ctx.fillRect(0, y, w, 1);
    }

    ctx.fillStyle = accentHex;
    ctx.font = signFont(28);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const msg = `◆  ${label.toUpperCase()}  ◆  `;
    ctx.fillText(msg + msg, 12, h / 2 + 1);
  });
  if (tex) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(0.68, 1);
  }
  return tex;
}

function createStaticNameplateTexture(
  registry: AssetRegistry3D,
  label: string
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`rs:static-plate:${label}`, 256, 48, (ctx, w, h) => {
    ctx.fillStyle = '#005a9c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ec7d00';
    ctx.fillRect(0, h - 6, w, 6);
    ctx.fillStyle = '#ffffff';
    ctx.font = signFont(18);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), w / 2, h / 2 - 2, w - 16);
  });
}

/** Which fake interior a vehicle's windows show; locomotives and power cars keep plain glass. */
function resolveInteriorStyle(specId: string): InteriorStyle | 'plain' {
  if (specId.startsWith('KRL_')) return 'commuter';
  const car = CARRIAGE_CATALOG[specId];
  if (!car || isFreightCarriageSpec(car) || specId.startsWith('P_')) return 'plain';
  return 'coach';
}

/**
 * Assembles a complete 3D Trainset Consist (locomotive leading at +Z, followed by carriages in exact order)
 * centered around local Z = 0 so positioning at station platforms is mathematically exact.
 * Newest-generation carriages (K3_NEWGEN, K1_EXEC, K1_LUXURY) receive live animated LED running-text
 * displays at BOTH center-above-windows and center-mid-body!
 */
export function buildTrainConsist3D(
  params: {
    locoSpecId: string;
    secondaryLocoSpecId?: string | null;
    carriageSpecIds: string[];
    livery: LiveryStyle;
    trainLabel?: string;
    /** Player paint per carriage; null keeps the factory livery of the model. */
    carriagePaints?: ReadonlyArray<CustomLivery | null>;
    /** Paint of locomotives and KRL cabs; null keeps the factory livery. */
    locoPaint?: CustomLivery | null;
  },
  registry: AssetRegistry3D
): TrainConsist3DHandle {
  const root = new THREE.Group();
  const wheelSets: THREE.Object3D[] = [];
  const reversedWheelSets = new Set<THREE.Object3D>();
  const headlightMaterials: THREE.MeshBasicMaterial[] = [];
  const headlightBeamMaterials: Array<THREE.ShaderMaterial | THREE.MeshBasicMaterial> = [];
  const windowGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const runningTextTextures: THREE.CanvasTexture[] = [];
  const displayName = (params.trainLabel || 'KA NUSANTARA EKSPRES').trim();

  interface ConsistUnit {
    group: THREE.Group;
    lengthM: number;
    preBaked?: boolean;
    motion?: UnitMotion;
    hasGangway?: boolean;
  }
  const units: ConsistUnit[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const releaseTemplates: Array<() => void> = [];
  /** One window material per look, shared by the whole trainset to limit state changes. */
  const blenderGlass = new Map<string, THREE.MeshStandardMaterial>();
  const adoptGlass = (source: THREE.MeshStandardMaterial, style: InteriorStyle | 'plain') => {
    // Plain panes stay clear where the model has an interior and dark where it has none
    const key = style === 'plain' && source.transparent ? 'clear' : style;
    let glass = blenderGlass.get(key);
    if (!glass) {
      glass = source.clone();
      glass.emissive = new THREE.Color('#fef08a');
      glass.emissiveIntensity = 0.08;
      if (style !== 'plain') {
        // The parallax interior is drawn in the pane itself, so it needs no alpha blending
        setInteriorStyle(glass, style);
        glass.transparent = false;
        glass.opacity = 1;
        glass.depthWrite = true;
      }
      windowGlowMaterials.push(glass);
      disposableMaterials.push(glass);
      blenderGlass.set(key, glass);
    }
    return glass;
  };
  let allUnitsPreBaked = true;

  const adoptBlenderUnit = (
    specId: string,
    lengthM: number,
    isLoco: boolean,
    isReversed = false,
    paint: CustomLivery | null = null
  ): (ConsistUnit & { preBaked: boolean }) | null => {
    const bundle = getCachedRollingStockLodBundle(specId);
    if (!bundle) return null;
    releaseTemplates.push(bundle.release);
    const interiorStyle = resolveInteriorStyle(specId);
    const role = getLiveryRole(specId);
    const variant = paint ? resolveLiveryVariant(paint, role) : null;
    const paintMap =
      paint && variant ? getLiveryPaintTexture(registry, paint, variant, role, getRollingStockTier()) : null;
    if (paint) requestLiveryImages(paint);

    const prepareBranch = (branch: THREE.Group, branchTag: string) => {
      // Ultra models have real seats behind the coach windows instead of the drawn interior
      const showsSeats = branchTag === 'lodultra' && interiorStyle === 'coach';
      const glassStyle = showsSeats ? 'plain' : interiorStyle;
      const paintedMaterials = new Map<THREE.Material, THREE.Material>();
      branch.name = `${isLoco ? 'loco' : 'carriage'}:glb:${specId}:${branchTag}`;
      if (variant) ensureLiveryUv(branch);
      // Share ONE single cloned window-glow material across the whole trainset (cuts shader state swaps!)
      // and preserve each unit's authentic V2 Blender PBR BaseColor + ORM + Normal maps.
      branch.traverse((obj) => {
        if (obj.name.startsWith('WheelSet_')) {
          wheelSets.push(obj);
          if (isReversed) reversedWheelSets.add(obj);
        }
        // Modelled seats can no longer be seen through opaque passenger glass
        if (glassStyle !== 'plain' && obj.name.startsWith('Interior_')) obj.visible = false;
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats = mats.map((m) => {
          if (!(m instanceof THREE.MeshStandardMaterial)) return m;
          const mName = m.name || '';
          if (mName.includes('CabinGlass') || mName.endsWith('_Glass')) {
            return adoptGlass(m, glassStyle);
          }
          if (variant) {
            const known = paintedMaterials.get(m);
            if (known) return known;
            const painted = applyLiveryPaint(m, variant, paintMap);
            if (painted) {
              disposableMaterials.push(painted);
              paintedMaterials.set(m, painted);
              return painted;
            }
          }
          if (params.livery === 'vintage' && (mName.endsWith('_Livery') || mName.includes('RailBodyWhite'))) {
            const cloned = m.clone();
            cloned.color.set('#f4ecd8');
            disposableMaterials.push(cloned);
            return cloned;
          }
          if (params.livery === 'vintage' && mName.includes('RailOrange')) {
            const cloned = m.clone();
            cloned.color.set('#dc2626');
            disposableMaterials.push(cloned);
            return cloned;
          }
          if (params.livery === 'stainless' && mName.includes('RailBodyWhite')) {
            const cloned = m.clone();
            cloned.color.set('#d8dee6');
            cloned.metalness = 0.65;
            cloned.roughness = 0.28;
            disposableMaterials.push(cloned);
            return cloned;
          }
          return m;
        });
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      });
    };

    const { levels } = bundle;
    for (const level of levels) prepareBranch(level.group, `lod${level.lod}`);
    const unit = {
      lengthM,
      preBaked: Boolean(levels[0].group.userData.__surfaceGradientsBaked),
      motion: collectUnitMotion(levels.map((level) => level.group), isReversed),
      hasGangway: interiorStyle !== 'plain',
    };
    if (levels.length === 1) return { ...unit, group: levels[0].group };

    const container = new THREE.Group();
    container.name = `${isLoco ? 'loco' : 'carriage'}:lod:${specId}`;
    const lod = new THREE.LOD();
    for (const level of levels) lod.addLevel(level.group, level.distance);
    container.add(lod);
    return { ...unit, group: container };
  };

  const locoSpec = LOCO_CATALOG[params.locoSpecId] ?? LOCO_CATALOG.CC201;
  const isElectric = locoSpec.tractionType === 'electric_emu';
  const locoPaint = params.locoPaint ?? null;
  const blenderLoco = adoptBlenderUnit(locoSpec.id, locoSpec.lengthM, true, false, locoPaint);
  if (!blenderLoco || !blenderLoco.preBaked) allUnitsPreBaked = false;
  units.push(
    blenderLoco ??
      buildLocomotive3D(
        params.locoSpecId,
        params.livery,
        registry,
        wheelSets,
        headlightMaterials,
        windowGlowMaterials
      )
  );
  // Optional Traksi Ganda (Double Traction): mount trailing secondary locomotive directly behind lead loco, back-to-back!
  const secSpec = params.secondaryLocoSpecId ? LOCO_CATALOG[params.secondaryLocoSpecId] : null;
  if (secSpec) {
    const beforeWheelLen = wheelSets.length;
    const blenderSec = adoptBlenderUnit(secSpec.id, secSpec.lengthM, true, true, locoPaint);
    if (!blenderSec || !blenderSec.preBaked) allUnitsPreBaked = false;
    const secUnit =
      blenderSec ??
      buildLocomotive3D(
        secSpec.id,
        params.livery,
        registry,
        wheelSets,
        headlightMaterials,
        windowGlowMaterials
      );
    if (!blenderSec) {
      for (let wi = beforeWheelLen; wi < wheelSets.length; wi++) {
        reversedWheelSets.add(wheelSets[wi]);
      }
    }
    const secWrap = new THREE.Group();
    secWrap.name = `loco:secondary:${secSpec.id}`;
    secUnit.group.rotation.y = Math.PI;
    secWrap.add(secUnit.group);
    units.push({
      group: secWrap,
      lengthM: secUnit.lengthM,
      preBaked: blenderSec?.preBaked,
      motion: blenderSec?.motion,
    });
  }

  for (let idx = 0; idx < params.carriageSpecIds.length; idx++) {
    const carId = params.carriageSpecIds[idx];
    const isRearEmuCab = isElectric && idx === params.carriageSpecIds.length - 1;
    const specialSpec = MAINTENANCE_RESCUE_CATALOG[carId];
    const carSpec = CARRIAGE_CATALOG[carId] ?? CARRIAGE_CATALOG.K3_STD;
    const effectiveCarId = specialSpec ? specialSpec.id : carSpec.id;
    const effectiveCarLen = specialSpec ? specialSpec.lengthM : carSpec.lengthM;
    let unit: ConsistUnit;

    if (isRearEmuCab) {
      // Authentic Push-Pull 2-Cab KRL: trailing unit renders the matching TC cab rotated 180° around Y!
      const beforeWheelLen = wheelSets.length;
      const rearBlender = adoptBlenderUnit(locoSpec.id, locoSpec.lengthM, true, true, locoPaint);
      if (!rearBlender || !rearBlender.preBaked) allUnitsPreBaked = false;
      const rearInner =
        rearBlender ??
        buildLocomotive3D(
          params.locoSpecId,
          params.livery,
          registry,
          wheelSets,
          headlightMaterials,
          windowGlowMaterials
        );
      if (!rearBlender) {
        for (let wi = beforeWheelLen; wi < wheelSets.length; wi++) {
          reversedWheelSets.add(wheelSets[wi]);
        }
      }
      const flipped = new THREE.Group();
      flipped.name = `carriage:krl-rear-cab:${locoSpec.id}`;
      rearInner.group.rotation.y = Math.PI;
      flipped.add(rearInner.group);
      unit = {
        group: flipped,
        lengthM: locoSpec.lengthM,
        preBaked: rearBlender?.preBaked,
        motion: rearBlender?.motion,
        hasGangway: rearBlender?.hasGangway,
      };
    } else {
      const blenderCar = adoptBlenderUnit(
        effectiveCarId,
        effectiveCarLen,
        false,
        false,
        params.carriagePaints?.[idx] ?? null
      );
      if (!blenderCar || !blenderCar.preBaked) allUnitsPreBaked = false;
      unit =
        blenderCar ??
        buildCarriage3D(carId, params.livery, registry, wheelSets, windowGlowMaterials);
    }

    // Skip passenger LED boards & nameplates on freight wagons and rescue/maintenance cars
    if (!specialSpec && !isFreightCarriageSpec(carSpec)) {
      // Mount animated LED Running-Text displays on Gen 3 Intercity & Gen 3 KRL CLI!
      const isNewestSeries =
        carSpec.id === 'K3_NEWGEN' ||
        carSpec.id === 'K1_EXEC' ||
        carSpec.id === 'K1_LUXURY' ||
        carSpec.id === 'KRL_CLI_M' ||
        carSpec.id === 'KRL_CLI225_M' ||
        (isRearEmuCab && (locoSpec.id === 'KRL_CLI_TC' || locoSpec.id === 'KRL_CLI225_TC'));
      if (isNewestSeries) {
        const isKrlCli =
          carSpec.id === 'KRL_CLI_M' ||
          carSpec.id === 'KRL_CLI225_M' ||
          (isRearEmuCab && (locoSpec.id === 'KRL_CLI_TC' || locoSpec.id === 'KRL_CLI225_TC'));
        const seriesLabel = isKrlCli
          ? `COMMUTER LINE · ${displayName}`
          : carSpec.id === 'K1_LUXURY'
            ? `${displayName} · SUITE LUXURY`
            : carSpec.id === 'K1_EXEC'
              ? `${displayName} · EKSEKUTIF NEW GEN`
              : `${displayName} · EKONOMI NEW GEN`;
        const ledAccent = isKrlCli
          ? '#fb923c'
          : carSpec.id === 'K1_LUXURY'
            ? '#e5d2a3'
            : carSpec.id === 'K1_EXEC'
              ? '#38bdf8'
              : '#fb923c';
        const ledTex = createLedRunningTextTexture(registry, seriesLabel, ledAccent);
        if (ledTex) {
          if (!runningTextTextures.includes(ledTex)) {
            runningTextTextures.push(ledTex);
          }
          const ledMat = registry.getBasicMaterial(`rs:led-mat:${seriesLabel}`, { map: ledTex });
          const topPanelGeo = registry.getBox(0.025, 0.21, isKrlCli ? 1.55 : 3.55);
          const midPanelGeo = registry.getBox(0.025, 0.23, 2.38);
          for (const side of [-1, 1]) {
            // Center above windows (cant-rail LED board)
            const topStrip = new THREE.Mesh(topPanelGeo, ledMat);
            topStrip.position.set(side * (CAR_WIDTH / 2 + 0.058), RAIL_TOP_Y + 3.22, 0);
            unit.group.add(topStrip);

            if (!isKrlCli) {
              // Center mid-body LED destination board (intercity only; KRL uses top side LED)
              const midStrip = new THREE.Mesh(midPanelGeo, ledMat);
              midStrip.position.set(side * (CAR_WIDTH / 2 + 0.058), RAIL_TOP_Y + 2.04, 0);
              unit.group.add(midStrip);
            }
          }
        }
      } else if (carSpec.id !== 'P_POWER' && !isElectric) {
        // Static train nameboard plate on classic Gen 1 / Gen 2 / Dining coaches
        const plateTex = createStaticNameplateTexture(registry, displayName);
        if (plateTex) {
          const plateMat = registry.getBasicMaterial(`rs:plate-mat:${displayName}`, { map: plateTex });
          const plateGeo = registry.getBox(0.022, 0.22, 2.28);
          for (const side of [-1, 1]) {
            const plate = new THREE.Mesh(plateGeo, plateMat);
            plate.position.set(side * (CAR_WIDTH / 2 + 0.048), RAIL_TOP_Y + 2.04, 0);
            unit.group.add(plate);
          }
        }
      }
    }

    units.push(unit);
  }

  const totalLengthM =
    units.reduce((sum, u) => sum + u.lengthM, 0) + Math.max(0, units.length - 1) * CAR_COUPLER_GAP;

  // Place locomotive at front (+Z) and trail carriages behind (-Z), centered at local Z = 0
  // Shared baked Contact-AO ground shadow texture under every vehicle bogie & body (zero-cost grounding on all tiers!)
  const contactAoTex = createContactAoShadowTexture(registry);
  const contactAoMat = registry.getBasicMaterial('rs:contact-ao-shadow', {
    map: contactAoTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const unitPlacements: Array<ConsistUnit & { centerZ: number }> = [];
  let cursorZ = totalLengthM / 2;
  for (const u of units) {
    const centerZ = cursorZ - u.lengthM / 2;
    u.group.position.z = centerZ;

    // Grounded Contact-AO shadow quad just above sleeper crown (curves automatically with unit!)
    const aoGeo = registry.getGeometry(`rs:contact-ao:${u.lengthM.toFixed(1)}`, () => {
      const g = new THREE.PlaneGeometry(3.35, u.lengthM * 1.04);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const aoQuad = new THREE.Mesh(aoGeo, contactAoMat);
    aoQuad.position.set(0, RAIL_TOP_Y - 0.06, 0);
    aoQuad.renderOrder = 2;
    u.group.add(aoQuad);

    root.add(u.group);
    unitPlacements.push({ ...u, centerZ });
    cursorZ -= u.lengthM + CAR_COUPLER_GAP;
  }

  // Flexible gangway bellows across every coupler gap between two passenger cars
  const joints: GangwayJoint[] = [];
  for (let i = 1; i < unitPlacements.length; i++) {
    const front = unitPlacements[i - 1];
    const rear = unitPlacements[i];
    if (!front.hasGangway || !rear.hasGangway) continue;
    joints.push({
      front: front.group,
      rear: rear.group,
      frontZ: -front.lengthM / 2 - GANGWAY_OVERHANG_M,
      rearZ: rear.lengthM / 2 + GANGWAY_OVERHANG_M,
    });
  }
  let bellows: THREE.InstancedMesh | null = null;
  if (joints.length > 0) {
    const bellowsMat = registry.getStdMaterial('rs:gangway-bellows', {
      color: '#272c31',
      roughness: 0.84,
      metalness: 0.02,
    });
    bellows = new THREE.InstancedMesh(
      registry.getGeometry('rs:gangway-bellows', createBellowsGeometry),
      bellowsMat,
      joints.length
    );
    bellows.name = 'gangway-bellows';
    bellows.frustumCulled = false; // Bounds would go stale as the train bends
    root.add(bellows);
    updateBellows(bellows, joints);
  }

  const trainMotion = new TrainMotion(
    unitPlacements.flatMap((u) => (u.motion ? [u.motion] : []))
  );

  // Semboyan 21: Glowing red rear tail marker lights (HDR > 1.0 for subtle UnrealBloom glow!)
  const tailLightMat = registry.getBasicMaterial('rs:tail-semboyan21', {
    color: new THREE.Color('#ef4444').multiplyScalar(1.9),
    toneMapped: false,
  });
  const rearUnit = unitPlacements[unitPlacements.length - 1];
  for (const tx of [-0.95, 0.95]) {
    const tailLamp = new THREE.Mesh(registry.getBox(0.22, 0.22, 0.08), tailLightMat);
    if (rearUnit) {
      tailLamp.position.set(tx, RAIL_TOP_Y + 1.95, -rearUnit.lengthM / 2 - 0.02);
      rearUnit.group.add(tailLamp);
    } else {
      tailLamp.position.set(tx, RAIL_TOP_Y + 1.95, -totalLengthM / 2 - 0.02);
      root.add(tailLamp);
    }
  }

  // GLSL soft-edge Fresnel volumetric headlight beam cone attached to leading locomotive
  const beamGeo = registry.getGeometry(
    'rs:headlight-beam',
    () => new THREE.ConeGeometry(2.65, 16, 14, 1, true)
  );
  const beamMat = createVolumetricBeamShaderMaterial('#fef08a', 0);
  headlightBeamMaterials.push(beamMat);
  disposableMaterials.push(beamMat);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.rotation.x = -Math.PI / 2;
  const leadUnit = unitPlacements[0];
  if (leadUnit) {
    beamMesh.position.set(0, RAIL_TOP_Y + 1.85, leadUnit.lengthM / 2 + 7.8);
    leadUnit.group.add(beamMesh);
  } else {
    beamMesh.position.set(0, RAIL_TOP_Y + 1.85, totalLengthM / 2 + 7.8);
    root.add(beamMesh);
  }

  const exhaustAnchorLocal = new THREE.Vector3(0, RAIL_TOP_Y + 3.65, totalLengthM / 2 - 5.2);

  const alignUnitsToTrackCurve = (
    consistCenterX: number,
    consistCenterZ: number,
    directionSign: 1 | -1,
    sampleX: (worldZ: number) => number
  ) => {
    for (let i = 0; i < unitPlacements.length; i++) {
      const up = unitPlacements[i];
      const worldZ = consistCenterZ + directionSign * up.centerZ;
      const halfBogieSpan = up.lengthM * 0.34;
      const zFront = worldZ + directionSign * halfBogieSpan;
      const zRear = worldZ - directionSign * halfBogieSpan;
      const xFront = sampleX(zFront);
      const xRear = sampleX(zRear);
      const unitWorldX = (xFront + xRear) * 0.5;

      up.group.position.x = directionSign * (unitWorldX - consistCenterX);
      const localFwdX = directionSign * (xFront - xRear);
      const localFwdZ = directionSign * (zFront - zRear); // always positive (= 2 * halfBogieSpan)
      up.group.rotation.y = Math.atan2(localFwdX, localFwdZ);

      // Bogies follow the rail under them, not the chord of the carbody
      if (!up.motion) continue;
      const flip = up.motion.reversed ? -1 : 1;
      for (let b = 0; b < up.motion.bogies.length; b++) {
        const bogie = up.motion.bogies[b];
        const bogieZ = worldZ + directionSign * flip * bogie.z;
        const slope = (sampleX(bogieZ + 1) - sampleX(bogieZ - 1)) / 2;
        bogie.node.rotation.y = Math.atan(slope) - up.group.rotation.y;
      }
    }
    if (bellows) updateBellows(bellows, joints);
  };

  const updateWheels = (distanceDeltaM: number) => {
    if (Math.abs(distanceDeltaM) < 1e-5) return;
    const rad = distanceDeltaM / WHEEL_RADIUS;
    for (let i = 0; i < wheelSets.length; i++) {
      const ws = wheelSets[i];
      ws.rotation.x += reversedWheelSets.has(ws) ? -rad : rad;
    }
  };

  const updateRunningText = (dtSec: number) => {
    if (runningTextTextures.length === 0) return;
    const step = dtSec * 0.16;
    for (let i = 0; i < runningTextTextures.length; i++) {
      runningTextTextures[i].offset.x = (runningTextTextures[i].offset.x + step) % 1;
    }
  };

  const updateMotion = (dtSec: number, state: TrainMotionState) => trainMotion.update(dtSec, state);

  const setNightFactor = (nightFactor: number, enableBeams = true) => {
    const clamped = Math.max(0, Math.min(1, nightFactor));
    // Calibrated HDR emissive intensity > 1.2 at night so warm train windows gently bloom!
    const winEmissive = 0.08 + clamped * 1.48;
    for (let i = 0; i < windowGlowMaterials.length; i++) {
      windowGlowMaterials[i].emissiveIntensity = winEmissive;
    }
    const hlBoost = 1.15 + clamped * 1.35;
    const hlColor = clamped > 0.35 ? '#fef08a' : '#fffbeb';
    for (let i = 0; i < headlightMaterials.length; i++) {
      headlightMaterials[i].color.set(hlColor).multiplyScalar(hlBoost);
    }
    const beamOpacity = enableBeams ? Math.max(0, (clamped - 0.14) * 0.44) : 0;
    for (let i = 0; i < headlightBeamMaterials.length; i++) {
      const bm = headlightBeamMaterials[i];
      if (bm instanceof THREE.ShaderMaterial && bm.uniforms?.uOpacity) {
        bm.uniforms.uOpacity.value = beamOpacity;
      }
      bm.opacity = beamOpacity;
    }
  };

  // Skip redundant vertex-gradient baking when all units were already baked at GLB template load time!
  if (!allUnitsPreBaked) {
    bakeSceneSurfaceGradientsAndLighting(root, { isRollingStock: true });
  }

  const dispose = () => {
    bellows?.dispose();
    for (let i = 0; i < disposableMaterials.length; i++) {
      disposableMaterials[i].dispose();
    }
    // Dispose per-consist procedural window/headlight materials (not owned by AssetRegistry3D)
    for (let i = 0; i < windowGlowMaterials.length; i++) {
      if (!disposableMaterials.includes(windowGlowMaterials[i])) {
        windowGlowMaterials[i].dispose();
      }
    }
    for (let i = 0; i < headlightMaterials.length; i++) {
      if (!disposableMaterials.includes(headlightMaterials[i])) {
        headlightMaterials[i].dispose();
      }
    }
    // Last: lets the template cache evict models no other consist is using
    for (let i = 0; i < releaseTemplates.length; i++) releaseTemplates[i]();
  };

  return {
    group: root,
    units: unitPlacements,
    totalLengthM,
    isElectric,
    wheelSets,
    headlightMaterials,
    headlightBeamMaterials,
    windowGlowMaterials,
    runningTextTextures,
    exhaustAnchorLocal,
    updateWheels,
    updateRunningText,
    setNightFactor,
    updateMotion,
    alignUnitsToTrackCurve,
    dispose,
  };
}

/** Procedural fallback KRL EMU 3D car (used in tests or before Blender GLB finishes loading) */
function buildKrlEmuProcedural3D(
  specId: string,
  isCab: boolean,
  registry: AssetRegistry3D,
  wheelSets: THREE.Object3D[],
  headlightMaterials: THREE.MeshBasicMaterial[],
  windowGlowMaterials: THREE.MeshStandardMaterial[]
): { group: THREE.Group; lengthM: number } {
  const lengthM = 20.0;
  const halfLen = lengthM / 2;
  const group = new THREE.Group();
  group.name = `${isCab ? 'loco' : 'carriage'}:krl:${specId}`;

  const primaryHex = specId.includes('CLI') ? '#d9381e' : '#c81e2b';
  const accentHex = specId.includes('I9000') ? '#1d4ed8' : specId.includes('CLI') ? '#f37021' : '#f59e0b';
  const bodyMat = registry.getStdMaterial(`rs:krl-body:${specId}`, {
    color: '#d4dae0',
    metalness: 0.72,
    roughness: 0.30,
  });
  const stripeMat = registry.getStdMaterial(`rs:krl-stripe:${specId}`, {
    color: primaryHex,
    metalness: 0.14,
    roughness: 0.34,
  });
  const accentMat = registry.getStdMaterial(`rs:krl-accent:${specId}`, {
    color: accentHex,
    metalness: 0.12,
    roughness: 0.34,
  });
  const roofMat = registry.getStdMaterial('rs:krl-roof', {
    color: '#9aa4ac',
    metalness: 0.35,
    roughness: 0.55,
  });
  const frameMat = registry.getStdMaterial('rs:krl-uf', {
    color: '#262c33',
    metalness: 0.42,
    roughness: 0.72,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#192430',
    roughness: 0.14,
    metalness: 0.25,
    emissive: new THREE.Color('#fef08a'),
    emissiveIntensity: 0.08,
  });
  windowGlowMaterials.push(glassMat);

  addBogie(group, registry, -6.9, 2, wheelSets);
  addBogie(group, registry, 6.9, 2, wheelSets);
  addCouplersAndCowcatcher(group, registry, halfLen - 0.15, false);

  const uf = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.12, 0.32, lengthM - 0.3), frameMat);
  uf.position.set(0, RAIL_TOP_Y + 0.98, 0);
  group.add(uf);

  const body = new THREE.Mesh(registry.getBox(CAR_WIDTH, 2.28, lengthM - 0.35), bodyMat);
  body.position.set(0, RAIL_TOP_Y + 2.28, 0);
  body.castShadow = true;
  group.add(body);

  const stripe = new THREE.Mesh(registry.getBox(CAR_WIDTH + 0.02, 0.28, lengthM - 0.34), stripeMat);
  stripe.position.set(0, RAIL_TOP_Y + 1.88, 0);
  group.add(stripe);

  const lowerAccent = new THREE.Mesh(registry.getBox(CAR_WIDTH + 0.02, 0.10, lengthM - 0.34), accentMat);
  lowerAccent.position.set(0, RAIL_TOP_Y + 1.68, 0);
  group.add(lowerAccent);

  const winBand = new THREE.Mesh(registry.getBox(CAR_WIDTH + 0.03, 0.86, lengthM - 1.4), glassMat);
  winBand.position.set(0, RAIL_TOP_Y + 2.58, 0);
  group.add(winBand);

  const roof = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.14, 0.36, lengthM - 0.3), roofMat);
  roof.position.set(0, RAIL_TOP_Y + 3.56, 0);
  group.add(roof);

  if (isCab) {
    const mask = new THREE.Mesh(registry.getBox(CAR_WIDTH - 0.18, 1.04, 0.10), frameMat);
    mask.position.set(0, RAIL_TOP_Y + 2.72, halfLen - 0.14);
    group.add(mask);
    const hlMat = new THREE.MeshBasicMaterial({ color: '#fffbeb' });
    headlightMaterials.push(hlMat);
    for (const hx of [-0.92, 0.92]) {
      const hl = new THREE.Mesh(registry.getBox(0.36, 0.16, 0.08), hlMat);
      hl.position.set(hx, RAIL_TOP_Y + 1.88, halfLen - 0.12);
      group.add(hl);
    }
  } else {
    // 3D Pantograph reaching exact LAA 1500V DC contact wire height Y = 4.82 m!
    const pantoY = -6.2;
    const pantoArm = new THREE.Mesh(registry.getBox(0.12, 0.72, 1.15), frameMat);
    pantoArm.position.set(0, 4.44, pantoY);
    group.add(pantoArm);
    const pantoShoe = new THREE.Mesh(registry.getBox(1.36, 0.05, 0.24), frameMat);
    pantoShoe.position.set(0, 4.80, pantoY);
    group.add(pantoShoe);
  }

  return { group, lengthM };
}
