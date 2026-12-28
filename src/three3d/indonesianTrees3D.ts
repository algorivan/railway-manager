import * as THREE from 'three';
import type { Station } from '../sim/types';
import { AssetRegistry3D } from './assetRegistry';
import { applyVerticalGradientToGeometry, type GradientStopTriplet } from './surfaceGradientAndLighting';

/**
 * Merges an array of simple non-indexed/indexed BufferGeometries (position + normal + optional color)
 * into a single lightweight BufferGeometry so complex multi-part Indonesian tree crowns & fronds
 * render in ONE single GPU InstancedMesh draw call!
 */
function mergeGeometriesWithVertexColor(
  parts: Array<{ geo: THREE.BufferGeometry; gradient?: GradientStopTriplet }>
): THREE.BufferGeometry {
  let totalVerts = 0;
  const prepared = parts.map(({ geo, gradient }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (gradient) {
      applyVerticalGradientToGeometry(g, gradient, true);
    } else if (!g.attributes.color) {
      const n = g.attributes.position.count;
      const white = new Float32Array(n * 3).fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(white, 3));
    }
    totalVerts += g.attributes.position.count;
    return g;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const g of prepared) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const c = g.attributes.color;
    positions.set(p.array as Float32Array, offset * 3);
    normals.set(n.array as Float32Array, offset * 3);
    colors.set(c.array as Float32Array, offset * 3);
    offset += p.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

const BARK_GRADIENT: GradientStopTriplet = {
  bottom: new THREE.Color('#4a3728'),
  mid: new THREE.Color('#6f553f'),
  top: new THREE.Color('#8c7056'),
  midStop: 0.45,
};

const PALM_TRUNK_GRADIENT: GradientStopTriplet = {
  bottom: new THREE.Color('#6e6254'),
  mid: new THREE.Color('#958774'),
  top: new THREE.Color('#b5a996'),
  midStop: 0.55,
};

const BERINGIN_LEAF_GRADIENT: GradientStopTriplet = {
  bottom: new THREE.Color('#133d25'),
  mid: new THREE.Color('#236b3c'),
  top: new THREE.Color('#5ea844'),
  midStop: 0.46,
};

const KETAPANG_LEAF_GRADIENT: GradientStopTriplet = {
  bottom: new THREE.Color('#1a5230'),
  mid: new THREE.Color('#3f9642'),
  top: new THREE.Color('#86cc56'),
  midStop: 0.48,
};

const PALM_FROND_GRADIENT: GradientStopTriplet = {
  bottom: new THREE.Color('#1d5e2f'),
  mid: new THREE.Color('#489c3f'),
  top: new THREE.Color('#87c955'),
  midStop: 0.42,
};

const PISANG_LEAF_GRADIENT: GradientStopTriplet = {
  bottom: new THREE.Color('#27662a'),
  mid: new THREE.Color('#53a339'),
  top: new THREE.Color('#9bd452'),
  midStop: 0.45,
};

// ============================================================================
// SCULPTED GEOMETRY BUILDERS FOR 5 ICONIC INDONESIAN FLORA SPECIES
// ============================================================================

/** 1. Pohon Beringin (Ficus benjamina / Banyan): flared buttress trunk + hanging aerial roots + multi-lobed spreading dome */
function getBeringinGeometries(registry: AssetRegistry3D): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const trunkGeo = registry.getGeometry('flora:beringin-trunk', () => {
    const parts: Array<{ geo: THREE.BufferGeometry; gradient?: GradientStopTriplet }> = [];
    // Wide flared buttress base + gnarled central trunk
    const main = new THREE.CylinderGeometry(0.42, 0.92, 4.0, 8);
    main.translate(0, 2.0, 0);
    parts.push({ geo: main, gradient: BARK_GRADIENT });

    // 3 spreading primary boughs
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + 0.3;
      const limb = new THREE.CylinderGeometry(0.18, 0.34, 2.7, 6);
      limb.rotateZ(0.55);
      limb.rotateY(ang);
      limb.translate(Math.cos(ang) * 0.95, 4.1, Math.sin(ang) * 0.95);
      parts.push({ geo: limb, gradient: BARK_GRADIENT });
    }

    // Hanging aerial roots (akar gantung khas pohon Beringin Indonesia!)
    const rootGrad: GradientStopTriplet = {
      bottom: new THREE.Color('#5c4635'),
      mid: new THREE.Color('#785d46'),
      top: new THREE.Color('#4a392b'),
    };
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.25;
      const rDist = 1.45 + (i % 2) * 0.55;
      const h = 3.2 + (i % 3) * 0.55;
      const root = new THREE.CylinderGeometry(0.035, 0.055, h, 4);
      root.translate(Math.cos(ang) * rDist, 4.8 - h / 2, Math.sin(ang) * rDist);
      parts.push({ geo: root, gradient: rootGrad });
    }
    return mergeGeometriesWithVertexColor(parts);
  });

  const crownGeo = registry.getGeometry('flora:beringin-crown', () => {
    const parts: Array<{ geo: THREE.BufferGeometry; gradient?: GradientStopTriplet }> = [];
    // Massive multi-lobed wide spreading tropical dome
    const lobes: Array<[number, number, number, number, number, number]> = [
      [0, 6.2, 0, 3.6, 2.25, 3.5],
      [2.1, 5.4, 1.1, 2.45, 1.65, 2.35],
      [-2.2, 5.3, 0.8, 2.55, 1.7, 2.4],
      [0.4, 5.5, -2.2, 2.5, 1.65, 2.3],
      [-0.8, 5.4, 2.1, 2.3, 1.55, 2.2],
      [0.2, 7.6, -0.1, 2.4, 1.45, 2.3],
    ];
    for (const [x, y, z, sx, sy, sz] of lobes) {
      const g = new THREE.DodecahedronGeometry(1.0, 1);
      g.scale(sx, sy, sz);
      g.translate(x, y, z);
      parts.push({ geo: g, gradient: BERINGIN_LEAF_GRADIENT });
    }
    return mergeGeometriesWithVertexColor(parts);
  });

  return { trunkGeo, crownGeo };
}

/** 2. Pohon Ketapang Kencana (Terminalia mantaly): slender trunk + 4 signature horizontal pagoda umbrella leaf tiers */
function getKetapangGeometries(registry: AssetRegistry3D): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const trunkGeo = registry.getGeometry('flora:ketapang-trunk', () => {
    const g = new THREE.CylinderGeometry(0.11, 0.24, 6.4, 7);
    g.translate(0, 3.2, 0);
    return mergeGeometriesWithVertexColor([{ geo: g, gradient: BARK_GRADIENT }]);
  });

  const crownGeo = registry.getGeometry('flora:ketapang-crown', () => {
    const parts: Array<{ geo: THREE.BufferGeometry; gradient?: GradientStopTriplet }> = [];
    // Iconic horizontal pagoda whorls (widest lower canopy -> crisp slender crown top)
    const tiers: Array<{ y: number; rad: number; h: number }> = [
      { y: 3.1, rad: 2.55, h: 0.42 },
      { y: 4.35, rad: 2.2, h: 0.4 },
      { y: 5.5, rad: 1.7, h: 0.38 },
      { y: 6.45, rad: 1.05, h: 0.36 },
    ];
    tiers.forEach((tier, idx) => {
      const disc = new THREE.CylinderGeometry(tier.rad * 0.78, tier.rad, tier.h, 9);
      disc.rotateY(idx * 0.4);
      disc.translate(0, tier.y, 0);
      parts.push({ geo: disc, gradient: KETAPANG_LEAF_GRADIENT });
    });
    return mergeGeometriesWithVertexColor(parts);
  });

  return { trunkGeo, crownGeo };
}

/** 3. Pohon Palem Raja / Kelapa (Roystonea regia / Cocos nucifera): gracefully curved ringed trunk + green crownshaft + 7 arched fronds */
function getPalmGeometries(registry: AssetRegistry3D): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const trunkGeo = registry.getGeometry('flora:palm-trunk', () => {
    const parts: Array<{ geo: THREE.BufferGeometry; gradient?: GradientStopTriplet }> = [];
    // 4 slightly curved stacked trunk segments for natural swaying palm silhouette
    const segs: Array<[number, number, number, number, number]> = [
      [0.0, 0.9, 0.3, 0.25, 0.05],
      [0.12, 2.7, 0.25, 0.22, 0.08],
      [0.28, 4.5, 0.22, 0.19, 0.06],
      [0.42, 6.2, 0.19, 0.17, 0.03],
    ];
    for (const [x, y, rBot, rTop, tilt] of segs) {
      const seg = new THREE.CylinderGeometry(rTop, rBot, 1.9, 7);
      seg.rotateZ(-tilt);
      seg.translate(x, y, 0);
      parts.push({ geo: seg, gradient: PALM_TRUNK_GRADIENT });
    }
    // Signature glossy green palm crownshaft (pelepah atas Palem Raja)
    const shaft = new THREE.CylinderGeometry(0.18, 0.21, 1.15, 7);
    shaft.translate(0.46, 7.55, 0);
    parts.push({
      geo: shaft,
      gradient: {
        bottom: new THREE.Color('#2a6e38'),
        mid: new THREE.Color('#479447'),
        top: new THREE.Color('#6db852'),
      },
    });
    return mergeGeometriesWithVertexColor(parts);
  });

  const crownGeo = registry.getGeometry('flora:palm-fronds', () => {
    const parts: Array<{ geo: THREE.BufferGeometry; gradient?: GradientStopTriplet }> = [];
    // 7 radiating arched palm fronds (2-segment upward arch + drooping tip blade)
    const frondCount = 7;
    for (let i = 0; i < frondCount; i++) {
      const ang = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.14;
      const pitch = i % 2 === 0 ? 0.34 : 0.62;

      // Inner rising frond arch
      const inner = new THREE.BoxGeometry(1.55, 0.08, 0.62);
      inner.translate(0.75, 0, 0);
      inner.rotateZ(pitch);
      inner.rotateY(ang);
      inner.translate(0.46, 8.05, 0);
      parts.push({ geo: inner, gradient: PALM_FROND_GRADIENT });

      // Outer drooping palm leaf tip
      const outer = new THREE.ConeGeometry(0.36, 1.65, 4);
      outer.rotateZ(-Math.PI / 2 - 0.55);
      const midX = Math.cos(pitch) * 1.48;
      const midY = Math.sin(pitch) * 1.48;
      outer.translate(midX + 0.68, midY - 0.42, 0);
      outer.rotateY(ang);
      outer.translate(0.46, 8.05, 0);
      parts.push({ geo: outer, gradient: PALM_FROND_GRADIENT });
    }
    return mergeGeometriesWithVertexColor(parts);
  });

  return { trunkGeo, crownGeo };
}

/** 4. Pohon Trembesi & Tabebuya / Flamboyan: wide flat-topped umbrella rain-tree silhouette */
function getTrembesiGeometries(registry: AssetRegistry3D): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const trunkGeo = registry.getGeometry('flora:trembesi-trunk', () => {
    const parts: Array<{ geo: THREE.BufferGeometry; gradient?: GradientStopTriplet }> = [];
    const base = new THREE.CylinderGeometry(0.28, 0.44, 3.2, 7);
    base.translate(0, 1.6, 0);
    parts.push({ geo: base, gradient: BARK_GRADIENT });

    // Forked Y-branches supporting wide umbrella canopy
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const br = new THREE.CylinderGeometry(0.14, 0.24, 2.3, 6);
      br.rotateZ(0.58);
      br.rotateY(ang);
      br.translate(Math.cos(ang) * 0.72, 3.7, Math.sin(ang) * 0.72);
      parts.push({ geo: br, gradient: BARK_GRADIENT });
    }
    return mergeGeometriesWithVertexColor(parts);
  });

  const crownGeo = registry.getGeometry('flora:trembesi-crown', () => {
    const parts: Array<{ geo: THREE.BufferGeometry; gradient?: GradientStopTriplet }> = [];
    // Wide flat-topped umbrella crown (neutral white-to-light tint base so instance colors work cleanly for green Trembesi & pink/gold/orange Tabebuya/Flamboyan!)
    const neutralGrad: GradientStopTriplet = {
      bottom: new THREE.Color('#6a7668'),
      mid: new THREE.Color('#d2dbd0'),
      top: new THREE.Color('#ffffff'),
      midStop: 0.46,
    };
    const lobes: Array<[number, number, number, number, number, number]> = [
      [0, 5.25, 0, 3.5, 1.15, 3.4],
      [1.9, 4.95, 0.9, 2.1, 0.95, 2.0],
      [-1.85, 4.9, 0.7, 2.15, 0.95, 2.05],
      [0.2, 5.0, -1.9, 2.2, 0.95, 1.95],
      [-0.4, 5.05, 1.85, 2.0, 0.9, 1.9],
    ];
    for (const [x, y, z, sx, sy, sz] of lobes) {
      const g = new THREE.DodecahedronGeometry(1.0, 1);
      g.scale(sx, sy, sz);
      g.translate(x, y, z);
      parts.push({ geo: g, gradient: neutralGrad });
    }
    return mergeGeometriesWithVertexColor(parts);
  });

  return { trunkGeo, crownGeo };
}

/** 5. Rumpun Pohon Pisang (Indonesian Banana Palm Clump) — broad fanning emerald leaves for kampung & embankments */
function getPisangGeometry(registry: AssetRegistry3D): THREE.BufferGeometry {
  return registry.getGeometry('flora:pisang-clump', () => {
    const parts: Array<{ geo: THREE.BufferGeometry; gradient?: GradientStopTriplet }> = [];
    // Pseudostem (batang semu hijau)
    const stem = new THREE.CylinderGeometry(0.14, 0.2, 2.1, 6);
    stem.translate(0, 1.05, 0);
    parts.push({
      geo: stem,
      gradient: {
        bottom: new THREE.Color('#3f612d'),
        mid: new THREE.Color('#648f3e'),
        top: new THREE.Color('#80b349'),
      },
    });
    // 6 broad arching banana leaves
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const leaf = new THREE.BoxGeometry(1.75, 0.06, 0.52);
      leaf.translate(0.88, 0, 0);
      leaf.rotateZ(0.45 - (i % 2) * 0.28);
      leaf.rotateY(ang);
      leaf.translate(0, 1.95, 0);
      parts.push({ geo: leaf, gradient: PISANG_LEAF_GRADIENT });
    }
    return mergeGeometriesWithVertexColor(parts);
  });
}

export interface IndonesianFloraOptions {
  /** Corridor safe zone to avoid placing trees on tracks/platforms */
  westSafeX: number;
  eastSafeX: number;
  /** Optional avenue/sidewalk X lines for neatly aligned Ketapang Kencana & Palem Raja boulevards */
  avenueXs?: number[];
  /** Total tree budget scaled by graphics profile */
  maxTrees: number;
  /** True for Stasiun Gambir (adds lush Medan Merdeka Park Beringin & Palem Raja grove on West) */
  isGambirMedanMerdeka?: boolean;
  /** Only plants the rows of `avenueXs` */
  avenueOnly?: boolean;
  /** Extra trees at known positions, with a mix of species */
  positions?: ReadonlyArray<{ x: number; z: number }>;
}

interface TreePlacement {
  x: number;
  z: number;
  scale: number;
  rotY: number;
  tint: THREE.Color;
}

/**
 * Populates the station forecourt, boulevards, parking islands, Medan Merdeka Park, kampung yards,
 * and railway corridor edges with 5 authentic Indonesian local tree species — all vertex-gradient
 * shaded and GPU-instanced (~9 draw calls total for 80–220 lush varied trees!).
 */
export function addIndonesianFlora(
  root: THREE.Group,
  registry: AssetRegistry3D,
  station: Station,
  options: IndonesianFloraOptions
): void {
  const { westSafeX, eastSafeX, avenueXs = [], maxTrees, isGambirMedanMerdeka = false } = options;

  let seed = 0;
  for (let i = 0; i < station.id.length; i++) {
    seed = (seed * 33 + station.id.charCodeAt(i)) >>> 0;
  }
  seed = (seed ^ 0x51a7f3) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const beringinList: TreePlacement[] = [];
  const ketapangList: TreePlacement[] = [];
  const palmList: TreePlacement[] = [];
  const trembesiList: TreePlacement[] = [];
  const pisangList: TreePlacement[] = [];

  // 1. Formal Boulevard Trees along Station Sidewalks (Trotoar) & Parking Aprons:
  //    Alternating Pohon Ketapang Kencana, Palem Raja, and occasional blooming Tabebuya!
  const stepZ = maxTrees < 55 ? 28 : 19;
  for (const ax of avenueXs) {
    let idx = 0;
    for (let z = -148; z <= 148; z += stepZ) {
      // Keep main entrance lobby drop-off sightline & zebra crossings open
      if (Math.abs(z) < 16 || Math.abs(Math.abs(z) - 26) < 4.5) continue;
      idx++;
      const jitterX = (rand() - 0.5) * 0.6;
      const rotY = rand() * Math.PI * 2;
      if (idx % 4 === 0) {
        // Formal Palem Raja sentinel
        palmList.push({
          x: ax + jitterX,
          z,
          scale: 0.92 + rand() * 0.28,
          rotY,
          tint: new THREE.Color('#eef7e8'),
        });
      } else if (idx % 5 === 0) {
        // Iconic Indonesian flowering Tabebuya (pink/gold) or Flamboyan (crimson-orange) along street
        const bloomRoll = rand();
        const bloomColor =
          bloomRoll < 0.45
            ? new THREE.Color('#f497b6') // Tabebuya Pink (Surabaya / Jakarta / Bandung)
            : bloomRoll < 0.8
              ? new THREE.Color('#f6d34a') // Tabebuya Kuning Emas
              : new THREE.Color('#f26a2e'); // Flamboyan Merah-Oranye
        trembesiList.push({
          x: ax + jitterX,
          z,
          scale: 0.72 + rand() * 0.22,
          rotY,
          tint: bloomColor,
        });
      } else {
        // Signature KAI station Ketapang Kencana pagoda shade tree
        const ketTint = new THREE.Color().setHSL(0.28 + (rand() - 0.5) * 0.04, 0.14, 0.95 + (rand() - 0.5) * 0.08);
        ketapangList.push({
          x: ax + jitterX,
          z,
          scale: 0.86 + rand() * 0.28,
          rotY,
          tint: ketTint,
        });
      }
    }
  }

  for (const { x, z } of options.positions ?? []) {
    const list = [beringinList, ketapangList, trembesiList, ketapangList][Math.floor(rand() * 4)];
    const tint = list === trembesiList ? '#3f8a42' : '#e8f3e2';
    list.push({
      x,
      z,
      scale: 0.7 + rand() * 0.35,
      rotY: rand() * Math.PI * 2,
      tint: new THREE.Color(tint),
    });
  }

  // 2. Natural Biome Trees distributed across Park / Kampung / Embankment / Mountain Foothills
  const scatterBudget = options.avenueOnly ? 0 : Math.max(36, Math.round(maxTrees * 1.45));
  for (let i = 0; i < scatterBudget; i++) {
    const placeWest =
      station.terrain === 'coastal'
        ? rand() < 0.76
        : isGambirMedanMerdeka
          ? rand() < 0.76
          : i % 2 === 0;
    const tx = placeWest
      ? westSafeX - 8 - rand() * (isGambirMedanMerdeka ? 128 : 108)
      : station.terrain === 'coastal'
        ? eastSafeX + 19 + rand() * 4.5
        : eastSafeX + 8 + rand() * (isGambirMedanMerdeka ? 68 : 108);
    const tz = (rand() - 0.5) * 430;

    // Keep Monas monument courtyard clear in Medan Merdeka Park
    if (isGambirMedanMerdeka && Math.abs(tx - (westSafeX - 132)) < 26 && Math.abs(tz + 24) < 26) {
      continue;
    }

    const r = rand();
    const rotY = rand() * Math.PI * 2;
    const terrain = station.terrain;

    if (terrain === 'coastal') {
      // Coastal Java (Jakarta Kota, Semarang, Tanjung Priok, Cilacap): heavy Kelapa / Palem + Ketapang + Beringin
      if (r < 0.44) {
        palmList.push({ x: tx, z: tz, scale: 0.9 + rand() * 0.55, rotY, tint: new THREE.Color('#edf7e4') });
      } else if (r < 0.68) {
        ketapangList.push({ x: tx, z: tz, scale: 0.85 + rand() * 0.45, rotY, tint: new THREE.Color('#ebf4e4') });
      } else if (r < 0.86) {
        beringinList.push({ x: tx, z: tz, scale: 0.9 + rand() * 0.45, rotY, tint: new THREE.Color('#e6f2e2') });
      } else {
        pisangList.push({ x: tx, z: tz, scale: 0.9 + rand() * 0.45, rotY, tint: new THREE.Color('#eef7e2') });
      }
    } else if (terrain === 'highland') {
      // Priangan / Highland (Bandung, Bogor, Sukabumi): lush Beringin, Trembesi, Flamboyan & Banana clumps
      if (r < 0.34) {
        beringinList.push({ x: tx, z: tz, scale: 0.95 + rand() * 0.55, rotY, tint: new THREE.Color('#dcedd8') });
      } else if (r < 0.66) {
        const isFlowering = rand() < 0.16;
        const tint = isFlowering
          ? new THREE.Color(rand() < 0.55 ? '#f27038' : '#f49db8')
          : new THREE.Color('#2f803c').lerp(new THREE.Color('#4fa345'), rand());
        trembesiList.push({ x: tx, z: tz, scale: 0.85 + rand() * 0.5, rotY, tint });
      } else if (r < 0.82) {
        ketapangList.push({ x: tx, z: tz, scale: 0.85 + rand() * 0.4, rotY, tint: new THREE.Color('#e4f2de') });
      } else {
        pisangList.push({ x: tx, z: tz, scale: 0.95 + rand() * 0.45, rotY, tint: new THREE.Color('#edf7e0') });
      }
    } else if (terrain === 'valley') {
      // Javanese Rice Paddy Valley: Kelapa, Pisang clumps, Beringin & Trembesi
      if (r < 0.34) {
        palmList.push({ x: tx, z: tz, scale: 0.9 + rand() * 0.5, rotY, tint: new THREE.Color('#edf7e2') });
      } else if (r < 0.62) {
        pisangList.push({ x: tx, z: tz, scale: 0.95 + rand() * 0.5, rotY, tint: new THREE.Color('#f0f9e0') });
      } else if (r < 0.82) {
        beringinList.push({ x: tx, z: tz, scale: 0.9 + rand() * 0.5, rotY, tint: new THREE.Color('#e2f0dc') });
      } else {
        const tint = new THREE.Color('#35853d').lerp(new THREE.Color('#5da844'), rand());
        trembesiList.push({ x: tx, z: tz, scale: 0.85 + rand() * 0.45, rotY, tint });
      }
    } else {
      // Urban Java (Gambir, Yogya, Solo, Surabaya): iconic Beringin, Palem Raja, Ketapang Kencana, Trembesi/Tabebuya & Pisang
      if (r < 0.28) {
        beringinList.push({ x: tx, z: tz, scale: 0.95 + rand() * 0.55, rotY, tint: new THREE.Color('#e6f2e2') });
      } else if (r < 0.52) {
        palmList.push({ x: tx, z: tz, scale: 0.9 + rand() * 0.48, rotY, tint: new THREE.Color('#eef7e6') });
      } else if (r < 0.72) {
        ketapangList.push({ x: tx, z: tz, scale: 0.85 + rand() * 0.42, rotY, tint: new THREE.Color('#edf6e6') });
      } else if (r < 0.9) {
        const isBloom = rand() < 0.22;
        const tint = isBloom
          ? new THREE.Color(rand() < 0.5 ? '#f49ab8' : rand() < 0.8 ? '#f5d24c' : '#ef6c33')
          : new THREE.Color('#2f803d').lerp(new THREE.Color('#55a446'), rand());
        trembesiList.push({ x: tx, z: tz, scale: 0.85 + rand() * 0.45, rotY, tint });
      } else {
        pisangList.push({ x: tx, z: tz, scale: 0.9 + rand() * 0.42, rotY, tint: new THREE.Color('#eff8e2') });
      }
    }
  }

  // Shared vertex-colored PBR materials (vertexColors: true so per-species gradients shine naturally!)
  // Bark uses subtle stucco/bark noise relief; leaves carry __foliageSss + __fresnelRim for backlit tropical glow!
  const barkMat = registry.getStdMaterial('flora:bark-vc', {
    color: '#ffffff',
    roughness: 0.92,
    metalness: 0.02,
    vertexColors: true,
  });
  const leafMat = registry.getStdMaterial('flora:leaf-vc', {
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0.02,
    vertexColors: true,
  });
  leafMat.userData.__foliageSss = true;
  leafMat.userData.__fresnelRim = true;
  leafMat.userData.__rimStrength = 0.28;
  const dummy = new THREE.Object3D();

  const mountTwoPartSpecies = (
    list: TreePlacement[],
    trunkGeo: THREE.BufferGeometry,
    crownGeo: THREE.BufferGeometry,
    castShadowCrown: boolean
  ) => {
    if (list.length === 0) return;
    const instTrunks = new THREE.InstancedMesh(trunkGeo, barkMat, list.length);
    const instCrowns = new THREE.InstancedMesh(crownGeo, leafMat, list.length);
    instTrunks.castShadow = true;
    instTrunks.receiveShadow = true;
    instCrowns.castShadow = castShadowCrown;
    instCrowns.receiveShadow = true;

    list.forEach((p, i) => {
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      instTrunks.setMatrixAt(i, dummy.matrix);
      instCrowns.setMatrixAt(i, dummy.matrix);
      instCrowns.setColorAt(i, p.tint);
    });
    instTrunks.instanceMatrix.needsUpdate = true;
    instCrowns.instanceMatrix.needsUpdate = true;
    if (instCrowns.instanceColor) instCrowns.instanceColor.needsUpdate = true;
    root.add(instTrunks, instCrowns);
  };

  // Mount all 5 Indonesian flora species!
  const beringin = getBeringinGeometries(registry);
  mountTwoPartSpecies(beringinList, beringin.trunkGeo, beringin.crownGeo, true);

  const ketapang = getKetapangGeometries(registry);
  mountTwoPartSpecies(ketapangList, ketapang.trunkGeo, ketapang.crownGeo, false);

  const palm = getPalmGeometries(registry);
  mountTwoPartSpecies(palmList, palm.trunkGeo, palm.crownGeo, false);

  const trembesi = getTrembesiGeometries(registry);
  mountTwoPartSpecies(trembesiList, trembesi.trunkGeo, trembesi.crownGeo, true);

  if (pisangList.length > 0) {
    const pisangGeo = getPisangGeometry(registry);
    const instPisang = new THREE.InstancedMesh(pisangGeo, leafMat, pisangList.length);
    instPisang.receiveShadow = true;
    pisangList.forEach((p, i) => {
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      instPisang.setMatrixAt(i, dummy.matrix);
      instPisang.setColorAt(i, p.tint);
    });
    instPisang.instanceMatrix.needsUpdate = true;
    if (instPisang.instanceColor) instPisang.instanceColor.needsUpdate = true;
    root.add(instPisang);
  }
}
