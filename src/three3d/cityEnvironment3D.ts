import * as THREE from 'three';
import type { Station } from '../sim/types';
import { AssetRegistry3D } from './assetRegistry';
import { createHeritageWallPbrMaps } from './proceduralNoise';

/**
 * Generates high-detail per-window Skyscraper facade textures (diffuse + matching emissive
 * night-window mask) and dense Indonesian Kampung residential textures, then instances
 * hundreds of detailed urban/kampung buildings in < 10 draw calls total!
 */

function createSkyscraperWindowTextures(
  registry: AssetRegistry3D,
  variant: 0 | 1 | 2
): { map: THREE.CanvasTexture | null; emissiveMap: THREE.CanvasTexture | null } {
  const palettes = [
    { wall: '#cbd5e1', mullion: '#475569', glassOff: '#1e3a5f', glassOn: '#fef08a', cols: 8, rows: 16 },
    { wall: '#e2e8f0', mullion: '#64748b', glassOff: '#172554', glassOn: '#fde68a', cols: 10, rows: 20 },
    { wall: '#d6d3cb', mullion: '#57534e', glassOff: '#1f2937', glassOn: '#fed7aa', cols: 6, rows: 14 },
  ];
  const cfg = palettes[variant];
  let seed = 8000 + variant * 919;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Pre-roll lit state per individual window pane so diffuse & emissive stay 100% aligned
  const litMatrix: boolean[][] = [];
  for (let r = 0; r < cfg.rows; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < cfg.cols; c++) {
      row.push(rand() > 0.42);
    }
    litMatrix.push(row);
  }

  const map = registry.getSignTexture(`city:tower-diff:${variant}`, 256, 512, (ctx, w, h) => {
    ctx.fillStyle = cfg.wall;
    ctx.fillRect(0, 0, w, h);

    const cellW = w / cfg.cols;
    const cellH = h / cfg.rows;
    const padX = cellW * 0.16;
    const padY = cellH * 0.22;

    for (let r = 0; r < cfg.rows; r++) {
      // Concrete spandrel slab line between floors
      ctx.fillStyle = cfg.mullion;
      ctx.fillRect(0, r * cellH, w, Math.max(2, cellH * 0.14));

      for (let c = 0; c < cfg.cols; c++) {
        const wx = c * cellW + padX;
        const wy = r * cellH + padY;
        const ww = cellW - padX * 2;
        const wh = cellH - padY * 1.5;

        // Individual window outer frame
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(wx - 1, wy - 1, ww + 2, wh + 2);

        // Glass pane with subtle interior blind/reflection gradient
        const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        grad.addColorStop(0, '#334155');
        grad.addColorStop(0.55, cfg.glassOff);
        grad.addColorStop(1, '#0f172a');
        ctx.fillStyle = grad;
        ctx.fillRect(wx, wy, ww, wh);

        // Thin vertical inner window mullion
        ctx.fillStyle = 'rgba(203, 213, 225, 0.25)';
        ctx.fillRect(wx + ww * 0.5 - 0.5, wy, 1, wh);
      }
    }
  });

  const emissiveMap = registry.getSignTexture(`city:tower-emis:${variant}`, 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    const cellW = w / cfg.cols;
    const cellH = h / cfg.rows;
    const padX = cellW * 0.18;
    const padY = cellH * 0.24;

    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        if (!litMatrix[r][c]) continue;
        const wx = c * cellW + padX;
        const wy = r * cellH + padY;
        const ww = cellW - padX * 2;
        const wh = cellH - padY * 1.6;
        ctx.fillStyle = (r + c) % 3 === 0 ? '#e0f2fe' : cfg.glassOn;
        ctx.fillRect(wx, wy, ww, wh);
      }
    }
  });

  return { map, emissiveMap };
}

function createKampungHouseTextures(
  registry: AssetRegistry3D
): { map: THREE.CanvasTexture | null; emissiveMap: THREE.CanvasTexture | null } {
  const map = registry.getSignTexture('city:kampung-wall', 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f3ece0';
    ctx.fillRect(0, 0, w, h);
    // Lower damp concrete plinth along street edge
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(0, h - 18, w, 18);

    // Individual wooden front door + 2 side windows with wooden frames & ventilation bovenlicht
    // Door
    ctx.fillStyle = '#78350f';
    ctx.fillRect(28, 42, 34, 68);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 42, 34, 68);
    // Windows
    for (const wx of [92, 166]) {
      ctx.fillStyle = '#451a03';
      ctx.fillRect(wx - 4, 44, 44, 42);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wx, 48, 36, 34);
      // Window cross-bar mullion
      ctx.fillStyle = '#92400e';
      ctx.fillRect(wx + 17, 48, 3, 34);
      ctx.fillRect(wx, 64, 36, 3);
      // Bovenlicht ventilation slots above window
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx + 2, 32, 32, 7);
    }
  });

  const emissiveMap = registry.getSignTexture('city:kampung-emis', 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(94, 50, 32, 30);
    ctx.fillRect(168, 50, 32, 30);
  });

  return { map, emissiveMap };
}

function makeGableRoofGeometry(registry: AssetRegistry3D): THREE.BufferGeometry {
  return registry.getGeometry('city:kampung-gable', () => {
    const g = new THREE.ConeGeometry(0.76, 0.52, 4);
    g.rotateY(Math.PI / 4);
    return g;
  });
}

/**
 * Adds a richly detailed Indonesian cityscape surrounding any station:
 * - High-rise skyscrapers with individual per-floor framed windows & glowing night rooms
 * - Dense residential Kampung neighborhoods (`rumah padat penduduk`) with individual
 *   framed windows/doors & varied terracotta/zinc pitched roofs
 * All heavily instanced (<= 12 draw calls total!) and scaled cleanly by `densityScale`.
 */
export function addDetailedCityAndKampung(
  root: THREE.Group,
  registry: AssetRegistry3D,
  station: Station,
  options: {
    westEdgeX: number;
    eastEdgeX: number;
    densityScale: number; // 0.55 on Android low, 1.0 on Desktop High, 1.3 on Desktop Ultra
    nightGlowMaterials: THREE.MeshStandardMaterial[];
  }
): void {
  const { westEdgeX, eastEdgeX, densityScale, nightGlowMaterials } = options;
  let seed = 0;
  for (let i = 0; i < station.id.length; i++) {
    seed = (seed * 31 + station.id.charCodeAt(i)) >>> 0;
  }
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const isUrban = station.terrain === 'urban' || station.stationClass === 'besar';
  const dummy = new THREE.Object3D();

  // ============================================================================
  // 1. DETAILED PER-WINDOW SKYSCRAPERS (3 Architectural Styles, Instanced!)
  // ============================================================================
  if (isUrban) {
    const towerCount = Math.round(
      (station.stationClass === 'besar' ? 34 : 18) * Math.max(0.6, densityScale)
    );
    const towerGeo = registry.getBox(1, 1, 1);
    const penthouseGeo = registry.getBox(0.56, 0.14, 0.56);
    const beaconGeo = registry.getBox(0.32, 0.32, 0.32);
    const roofMat = registry.getStdMaterial('city:tower-roof', {
      color: '#475569',
      roughness: 0.72,
      metalness: 0.25,
    });
    const beaconMat = registry.getBasicMaterial('city:aviation-beacon', { color: '#ef4444' });

    const buckets: Array<Array<{ x: number; z: number; w: number; h: number; d: number }>> = [[], [], []];
    const tallSpireCoords: Array<[number, number, number]> = [];

    for (let i = 0; i < towerCount; i++) {
      // Keep West side clear for Medan Merdeka Park + Monas at Gambir (GMR), and East side open ocean on Coastal stations!
      const placeEast =
        station.terrain === 'coastal' ? false : station.id === 'GMR' ? rand() > 0.18 : i % 2 === 0;
      const bw = 11 + rand() * 14;
      const bd = 11 + rand() * 15;
      const bh = (station.stationClass === 'besar' ? 22 : 14) + rand() * (station.stationClass === 'besar' ? 56 : 26);
      const bx = placeEast
        ? eastEdgeX + 46 + rand() * 125
        : westEdgeX - 66 - rand() * 120;
      const bz = (rand() - 0.5) * 440;
      buckets[i % 3].push({ x: bx, z: bz, w: bw, h: bh, d: bd });
      if (bh > 48) {
        tallSpireCoords.push([bx, bh + 4.8, bz]);
      }
    }

    buckets.forEach((items, vIdx) => {
      if (items.length === 0) return;
      const texSet = createSkyscraperWindowTextures(registry, vIdx as 0 | 1 | 2);
      const mat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        ...(texSet.map ? { map: texSet.map } : {}),
        ...(texSet.emissiveMap ? { emissiveMap: texSet.emissiveMap } : {}),
        emissive: new THREE.Color('#fffbeb'),
        emissiveIntensity: 0.12,
        roughness: 0.36,
        metalness: 0.28,
      });
      nightGlowMaterials.push(mat);

      const instTowers = new THREE.InstancedMesh(towerGeo, mat, items.length);
      const instPenthouses = new THREE.InstancedMesh(penthouseGeo, roofMat, items.length);

      items.forEach((b, idx) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(b.x, b.h / 2, b.z);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        instTowers.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(b.x, b.h + b.h * 0.055, b.z);
        dummy.scale.set(b.w, Math.min(28, b.h), b.d);
        dummy.updateMatrix();
        instPenthouses.setMatrixAt(idx, dummy.matrix);
      });
      instTowers.instanceMatrix.needsUpdate = true;
      instPenthouses.instanceMatrix.needsUpdate = true;
      root.add(instTowers, instPenthouses);
    });

    // Red aviation beacons atop tallest skyscrapers
    if (tallSpireCoords.length > 0) {
      const spireMat = registry.getStdMaterial('city:spire', { color: '#94a3b8', metalness: 0.6, roughness: 0.4 });
      const spireGeo = registry.getCylinder(0.08, 0.16, 6.5, 6);
      const instSpires = new THREE.InstancedMesh(spireGeo, spireMat, tallSpireCoords.length);
      const instBeacons = new THREE.InstancedMesh(beaconGeo, beaconMat, tallSpireCoords.length);
      tallSpireCoords.forEach(([sx, sy, sz], i) => {
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.position.set(sx, sy - 1.5, sz);
        dummy.updateMatrix();
        instSpires.setMatrixAt(i, dummy.matrix);

        dummy.position.set(sx, sy + 1.9, sz);
        dummy.updateMatrix();
        instBeacons.setMatrixAt(i, dummy.matrix);
      });
      instSpires.instanceMatrix.needsUpdate = true;
      instBeacons.instanceMatrix.needsUpdate = true;
      root.add(instSpires, instBeacons);
    }
  }

  // ============================================================================
  // 2. DENSE INDONESIAN RESIDENTIAL KAMPUNG (`RUMAH PADAT PENDUDUK`) — INSTANCED!
  // ============================================================================
  const houseTarget = Math.round(160 * Math.max(0.55, densityScale));
  const houseCoords: Array<{ x: number; z: number; w: number; h: number; d: number; rotY: number }> = [];

  for (let i = 0; i < houseTarget; i++) {
    // Pack tightly in Indonesian neighborhood grid clusters right behind the station corridor!
    const side =
      station.id === 'GMR'
        ? 1 // East dense residential/office kampung behind Jl. Medan Merdeka Timur
        : station.terrain === 'coastal'
          ? -1 // Landward side opposite Java Sea
          : i % 2 === 0
            ? 1
            : -1;

    const clusterIdx = Math.floor(i / 10);
    const localIdx = i % 10;
    const row = Math.floor(localIdx / 5);
    const col = localIdx % 5;

    const baseZ = ((clusterIdx * 47) % 380) - 190;
    const baseDist = 20 + (clusterIdx % 4) * 16;
    const x =
      side === 1
        ? eastEdgeX + baseDist + row * 7.8 + (rand() - 0.5) * 1.4
        : westEdgeX - baseDist - row * 7.8 + (rand() - 0.5) * 1.4;
    const z = baseZ + col * 7.4 + (rand() - 0.5) * 1.2;

    const w = 5.4 + rand() * 2.4;
    const d = 5.8 + rand() * 2.6;
    const h = rand() > 0.62 ? 5.8 + rand() * 1.8 : 3.4 + rand() * 1.1; // 1-story & 2-story tight kampung houses!
    const rotY = Math.floor(rand() * 4) * (Math.PI / 2);

    houseCoords.push({ x, z, w, h, d, rotY });
  }

  if (houseCoords.length > 0) {
    const kTex = createKampungHouseTextures(registry);
    const stuccoPbr = createHeritageWallPbrMaps(registry);
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      ...(kTex.map ? { map: kTex.map } : {}),
      ...(kTex.emissiveMap ? { emissiveMap: kTex.emissiveMap } : {}),
      normalMap: stuccoPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: stuccoPbr.ormMap,
      aoMap: stuccoPbr.ormMap,
      aoMapIntensity: 0.75,
      emissive: new THREE.Color('#fef3c7'),
      emissiveIntensity: 0.1,
      roughness: 1.0,
      metalness: 0.02,
    });
    nightGlowMaterials.push(wallMat);

    const roofMat = registry.getStdMaterial('city:kampung-roof', {
      color: '#ffffff',
      roughness: 0.78,
      metalness: 0.1,
    });

    const wallGeo = registry.getBox(1, 1, 1);
    const roofGeo = makeGableRoofGeometry(registry);

    const instWalls = new THREE.InstancedMesh(wallGeo, wallMat, houseCoords.length);
    const instRoofs = new THREE.InstancedMesh(roofGeo, roofMat, houseCoords.length);

    const wallColors = [
      new THREE.Color('#f7f0e2'),
      new THREE.Color('#eef2e6'),
      new THREE.Color('#f6e5d5'),
      new THREE.Color('#e6eff5'),
      new THREE.Color('#f3ead8'),
    ];
    const roofColors = [
      new THREE.Color('#a84624'), // Terracotta clay tile (genteng)
      new THREE.Color('#8c381c'), // Weathered clay tile
      new THREE.Color('#b8542a'), // Fresh reddish clay tile
      new THREE.Color('#64748b'), // Corrugated zinc (seng)
      new THREE.Color('#475569'), // Dark weathered metal roof
    ];

    houseCoords.forEach((h, i) => {
      dummy.position.set(h.x, h.h / 2, h.z);
      dummy.rotation.set(0, h.rotY, 0);
      dummy.scale.set(h.w, h.h, h.d);
      dummy.updateMatrix();
      instWalls.setMatrixAt(i, dummy.matrix);
      instWalls.setColorAt(i, wallColors[i % wallColors.length]);

      const roofH = 2.1 + (i % 3) * 0.45;
      dummy.position.set(h.x, h.h + roofH * 0.48, h.z);
      dummy.scale.set(h.w * 1.12, roofH * 1.8, h.d * 1.12);
      dummy.updateMatrix();
      instRoofs.setMatrixAt(i, dummy.matrix);
      instRoofs.setColorAt(i, roofColors[i % roofColors.length]);
    });

    instWalls.instanceMatrix.needsUpdate = true;
    instRoofs.instanceMatrix.needsUpdate = true;
    if (instWalls.instanceColor) instWalls.instanceColor.needsUpdate = true;
    if (instRoofs.instanceColor) instRoofs.instanceColor.needsUpdate = true;
    root.add(instWalls, instRoofs);
  }
}
